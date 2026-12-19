import { join } from 'node:path';
import { makeService } from './accounts.js';
import { installNativeBridge } from './native-bridge.js';
import { randomUUID } from 'node:crypto';
import { assertHostApi, missingDelegationApi } from './compat.js';

export const inject = ['connection','tools','profileContext','subagents','agentDefaultModel','llm','agents','sandboxPolicy','workingDirectory'];
const path = '/api/subscription-agents';
const json = (value, status=200) => Response.json(value, {status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});

export async function apply(ctx) {
  assertHostApi(ctx);
  const unavailable = missingDelegationApi(ctx);
  const delegation = unavailable.length === 0;
  if (!delegation) ctx.logger.warn('Subscription delegation disabled: missing ' + unavailable.join(', '));
  let bridge;
  const service = await makeService(join(ctx.profileContext.dir, 'subscription-agents'), {
    onCatalogChanged(provider) {
      try { bridge?.sync(provider); ctx.emit('llm/models-updated', `dsh-subscription-${provider}`); }
      catch (error) { ctx.logger.warn(error); }
    },
  });
  ctx.effect(() => () => service.dispose());
  bridge = await installNativeBridge(ctx, service, { delegation });
  ctx.effect(() => ctx.connection.fetch.register({
    path, methods:['POST'], requestBody:'streaming',
    async fetch(request) {
      if (request.headers.get('x-dsh-subscription-agents') !== '1' || request.headers.get('sec-fetch-site') === 'cross-site' || request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
        return json({ok:false,error:'Запрос отклонён.'},403);
      }
      try {
        const reader = request.body?.getReader();
        if (!reader) return json({ok:false,error:'Пустой запрос.'},400);
        const chunks = []; let size = 0;
        while (true) {
          const {done,value} = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 8192) { await reader.cancel(); return json({ok:false,error:'Слишком большой запрос.'},413); }
          chunks.push(value);
        }
        let data;
        try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
        catch { return json({ok:false,error:'Неверный JSON.'},400); }
        return json(await service.action(data, {user:true,signal:request.signal}));
      } catch {
        return json({ok:false,error:'Не удалось выполнить действие. Проверьте состояние аккаунта.'},500);
      }
    },
  }));
  const properties = {action:{enum:['list','refresh','test','delegate'],type:'string'},id:{type:'string',description:'Account ID for refresh, test or an exact delegate target.'},number:{type:'integer',minimum:1,description:'Optional exact account number from list for delegate.'},provider:{enum:['codex','claude'],type:'string',description:'Optional CLI preference; omit to pick the available account with most fresh quota.'},model:{type:'string',description:'Optional model id from the account models that list returns; omit for the account default model.',maxLength:100},prompt:{type:'string',description:'Task for a full CLI agent. It starts in the current project and, like this Full access session, can read, change and run anything on this computer with its built-in file and command tools. Specify the files it owns; avoid concurrent edits to the same files.',maxLength:70000},name:{type:'string',description:'Optional short agent name, lower-case letters, digits and hyphens.'},description:{type:'string',description:'Short task label displayed in the child chat.'}};
  properties.reasoningEffort = {
    type:'string', maxLength:32,
    description:'For delegate, set this child’s reasoning effort, e.g. "high" or "ultra". Use an ID from action=list → accounts[].models[].reasoning.efforts[].id. Omit for the selected model default.',
  };
  if (!delegation) properties.action.enum = ['list', 'refresh', 'test'];
  ctx.effect(() => ctx.tools.register({
    name:'subscription_agent',
    description: !delegation ? 'List, refresh or test subscription accounts. Delegation is unavailable on this DSH build.' : 'Delegate project work to a full Codex or Claude Code agent using an enabled subscription account. Choose reasoningEffort separately for each child at creation. Use action=list to check supported effort IDs for its model. Omit id and number for automatic parallel distribution. Waits up to 180 seconds for a matching free account; a completion notice follows. Its ordinary DSH child chat preserves prompts, replies and CLI tool activity. Follow up with send_message, inspect list_agents, and interrupt through native subagent controls. Prefer this for independent project tasks; review the final diff and tests yourself. Never retry a quota failure through another account automatically.',
    parameters:{type:'object',properties,required:['action'],additionalProperties:false},
    output:{schema:{type:'object',properties:{ok:{type:'boolean'},error:{type:'string'},text:{type:'string'},accounts:{type:'array'},available:{type:'object'},account:{type:'object'},childId:{type:'string'},name:{type:'string'},messageId:{type:'string'}},required:['ok'],additionalProperties:false}, render(_args,value){return [{type:'text',text:JSON.stringify(value)}];}},
    timeoutMs:205000,
    isConcurrencySafe:()=>true,
    async execute(args,exec) {
      let lease;
      try {
        if (args?.action !== 'delegate') return await service.action(args,{signal:exec.signal});
        if (!delegation) return { ok:false, error:'Делегирование недоступно в этой сборке DSH.' };
        if (!exec.agent || typeof args.prompt !== 'string' || !args.prompt.trim() || args.prompt.length > 70000 || (args.provider !== undefined && !['codex','claude'].includes(args.provider))) return {ok:false,error:'Некорректная задача агента.'};
        const parent = exec.agent;
        if (ctx.sandboxPolicy.resolve({session:parent.session}).mode !== 'danger-full-access') return {ok:false,error:'Полноценный CLI-агент пока доступен только в сессии с полным доступом. Ограничения DSH не будут обходиться.'};
        const requested = typeof args.reasoningEffort === 'string'
          ? args.reasoningEffort.trim().toLowerCase() : undefined;
        if (args.reasoningEffort !== undefined && !requested) {
          return { ok:false, error:'Укажите reasoningEffort из action=list или пропустите параметр.' };
        }
        const childId = randomUUID();
        try {
          lease = await service.reserve({ ...args, reasoningEffort:requested }, childId, exec.signal);
        } catch (error) {
          return { ok:false, error:error.name === 'TimeoutError' ? 'Все подходящие аккаунты заняты более 180 секунд.'
            : exec.signal?.aborted ? 'Ожидание отменено.' : 'Нет подходящего включённого аккаунта с нужной моделью, уровнем усилия и квотой. Проверьте models[].reasoning.efforts в action=list.' };
        }
        const { account } = lease;
        const models = bridge.models(account);
        const selected = args.model === undefined
          ? models.find(m => m.isDefault) ?? models[0]
          : models.find(m => m.id === args.model);
        if (!selected) return { ok:false, error:'Модель недоступна. Проверьте action=list.' };
        const model = selected.id;
        const reasoningEffort = requested ?? selected.reasoning?.defaultEffort;
        const effort = reasoningEffort === undefined ? {} : { reasoningEffort };
        const cwd = await ctx.workingDirectory.ensure(parent, exec.signal);
        exec.signal?.throwIfAborted();
        if (ctx.sandboxPolicy.resolve({session:parent.session}).mode !== 'danger-full-access') return {ok:false,error:'Требуется полный доступ.'};
        const activation = await ctx.subagents.startActivation({
          provider:'subscription-cli', childId, parent, signal:exec.signal,
          prompt:[{type:'text',text:args.prompt}], label:typeof args.description==='string' ? args.description.trim().slice(0,120) || `${account.provider} · ${account.name}` : `${account.provider} · ${account.name}`,
          ...(args.name ? {name:args.name} : {}), delivery:'parent',
          cwd,
          agentOptions:{ provider:bridge.route(account), model, ...effort },
          maxDepth:ctx.subagents.resolveMaxDepth(),
        });
        activation.result.then(lease.release, lease.release);
        lease = undefined;
        return {ok:true,childId:activation.childId,name:activation.name,messageId:activation.messageId,account:{number:account.number,provider:account.provider,name:account.name,model,...effort}};
      }
      catch { return {ok:false,error:'Не удалось выполнить операцию подписки.'}; }
      finally { lease?.release(); }
    },
  }));
}
