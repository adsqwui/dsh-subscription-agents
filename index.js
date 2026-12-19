import { join } from 'node:path';
import { makeService } from './accounts.js';
import { installNativeBridge } from './native-bridge.js';
import { createCoordinator } from './coordinator.js';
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
  const coordinator = createCoordinator(ctx, service, () => bridge, delegation);
  bridge = await installNativeBridge(ctx, service, { delegation, coordinator });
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
  ctx.effect(() => ctx.tools.register(coordinator.tool));
}
