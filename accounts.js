import { mkdir, chmod, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { cliEnv, command, executable, inference, run, subscribed, codexPrefix, callTimeout, claudeModels, claudeModelsRequest, claudeContextWindow, claudeUsage, claudeUsageRequest } from './cli.js';
import { readCodexModels, readCodexUsage } from './codex-usage.js';
import { runAgent } from './agent-runner.js';

const providers = ['codex','claude'];
const names = {codex:'ChatGPT / Codex',claude:'Claude Code'};
const fail = message => ({ok:false,error:message});
const ok = value => ({ok:true,...value});
const FRESH = 6 * 60_000;
const MODEL_FORMAT = 2;
const MODELS_FRESH = 6 * 60 * 60_000;
export function remaining(a, now = Date.now()) {
  if (!a.usage || now - a.usage.updatedAt >= FRESH) return undefined;
  const fresh = a.usage.windows.filter(w =>
    now - (w.sampledAt ?? a.usage.updatedAt) < FRESH && (!w.resetAt || w.resetAt > now));
  return fresh.length ? Math.min(...fresh.map(w => 100 - w.usedPercent)) : undefined;
}
function eligible(a, provider, now) {
  return a.enabled && a.status === 'ready' && !(a.cooldown > now)
    && (!provider || a.provider === provider) && remaining(a, now) !== 0;
}
export function pickAccount(accounts, provider, now = Date.now()) {
  return accounts.filter(a => !a.busy && eligible(a, provider, now))
    .sort((a,b) => (remaining(b, now) ?? -1) - (remaining(a, now) ?? -1) || (a.lastUsed ?? 0)-(b.lastUsed ?? 0) || a.number-b.number)[0];
}
export async function makeService(root, options = {}) {
  if (!isAbsolute(root)) throw new Error('Expected an absolute profile directory');
  const cliRun = options.run ?? run, resolve = options.executable ?? executable, getUsage = options.readCodexUsage ?? readCodexUsage, getModels = options.readCodexModels ?? readCodexModels;
  const life = new AbortController();
  const cwd = join(root,'empty');
  const file = join(root,'accounts.json');
  await mkdir(cwd,{recursive:true,mode:0o700}); await chmod(root,0o700);
  let db;
  try { db = JSON.parse(await readFile(file,'utf8')); } catch(e) { if (e.code !== 'ENOENT') throw e; db = {next:1, accounts:[]}; }
  if (!Number.isSafeInteger(db.next) || db.next < 1 || !Array.isArray(db.accounts) || db.accounts.some(a => !/^[a-f0-9-]{36}$/.test(a.id) || !providers.includes(a.provider))) throw new Error('Invalid subscription account data');
  const active = new Map();
  const reservations = new Map();
  const waiting = new Set();

  function dispatch() {
    for (const tryAssign of waiting) tryAssign();
  }

  function matchesSelection(account, model, effort) {
    const models = account.models ?? [];
    const selected = model === undefined
      ? models.find(m => m.isDefault) ?? models[0]
      : models.find(m => m.id === model);
    if (!selected) return !models.length && (model === undefined || model === 'default') && effort === undefined;
    return effort === undefined || selected.reasoning?.efforts?.some(level => level.id === effort);
  }

  function reserve({ id, number, provider, model, reasoningEffort, immediate = false, excludeId }, childId, signal) {
    const stop = AbortSignal.any([life.signal, AbortSignal.timeout(180_000), ...(signal ? [signal] : [])]);
    return new Promise((resolve, reject) => {
      function finish() {
        waiting.delete(tryAssign);
        stop.removeEventListener('abort', cancel);
      }
      function cancel() {
        finish();
        reject(stop.reason);
      }
      function tryAssign() {
        if (stop.aborted) return cancel();
        const now = Date.now();
        const candidates = db.accounts.filter(a =>
          a.id !== excludeId && a.testPassed === true && eligible(a, provider, now)
          && (id === undefined || a.id === id)
          && (number === undefined || a.number === number)
          && matchesSelection(a, model, reasoningEffort));
        if (!candidates.length) {
          finish();
          reject(new Error('Нет подходящего включённого аккаунта с доступной моделью и квотой.'));
          return;
        }
        const account = pickAccount(candidates, provider, now);
        if (!account) {
          if (immediate) { finish(); reject(new Error('Account busy')); }
          return;
        }
        finish();
        const lease = {
          childId,
          account: view(account),
          release() {
            if (reservations.get(account.id) !== lease) return;
            reservations.delete(account.id);
            delete account.busy;
            dispatch();
          },
        };
        account.busy = 'delegate';
        reservations.set(account.id, lease);
        resolve(lease);
      }
      waiting.add(tryAssign);
      stop.addEventListener('abort', cancel, { once:true });
      tryAssign();
    });
  }

  const modelAccounts = provider => db.accounts
    .filter(a => a.provider === provider && a.enabled && a.status === 'ready' && a.testPassed === true)
    .map(({id,name,provider,number,models}) => ({id,name,provider,number,models:models ?? []}));
  const catalogs = new Map(providers.map(provider => [provider,JSON.stringify(modelAccounts(provider))]));
  function publishCatalogChanges() {
    for (const provider of providers) {
      const catalog = JSON.stringify(modelAccounts(provider));
      if (catalog === catalogs.get(provider)) continue;
      catalogs.set(provider,catalog);
      options.onCatalogChanged?.(provider);
    }
  }
  let writes = Promise.resolve();
  const persist = () => {
    const serialized = JSON.stringify(db, (k,v) => ['busy','loginUrl'].includes(k) ? undefined : v);
    const commit = writes.catch(() => {}).then(async () => {
      const temp = join(root,'accounts.tmp');
      await writeFile(temp,serialized,{mode:0o600}); await rename(temp,file);
      publishCatalogChanges();
    });
    writes = commit; return commit;
  };
  let lastDiscovery = 0, discovered = {};
  async function availability() {
    if (Date.now()-lastDiscovery > 15_000) {
      discovered = Object.fromEntries(await Promise.all(providers.map(async provider => [provider,await resolve(provider)])));
      lastDiscovery = Date.now();
    }
    return discovered;
  }
  const dir = a => join(root, a.id);
  const contextWindows = new Map();
  async function contextWindow(id, model, signal) {
    const account = db.accounts.find(a => a.id === id);
    if (!account) return;
    const key = JSON.stringify([id, model]);
    const cached = contextWindows.get(key);
    if (cached?.expires > Date.now()) return cached.value;
    let value;
    try {
      if (account.provider === 'codex') {
        const catalog = JSON.parse(await readFile(join(dir(account), 'models_cache.json'), 'utf8'));
        const entry = catalog.models.find(row => row.slug === model);
        if (!entry) return;
        value = Math.floor(entry.context_window * (entry.effective_context_window_percent ?? 100) / 100);
      } else {
        const exe = (await availability()).claude;
        if (!exe) return;
        const args = [...command('claude','models'), ...(model ? ['--model', model] : [])];
        const input = JSON.stringify({type:'control_request', request_id:'context', request:{subtype:'get_context_usage'}}) + '\n';
        value = claudeContextWindow(await cliRun(exe,args,{cwd,env:cliEnv('claude',dir(account)),input,signal:signal ? AbortSignal.any([signal,life.signal]) : life.signal}));
      }
    } catch { /* Older CLIs may not provide capacity metadata. */ }
    if (!Number.isSafeInteger(value) || value <= 0) return;
    contextWindows.set(key, { value, expires: Date.now() + MODELS_FRESH });
    return value;
  }
  function view(a, user = false) {
    return Object.fromEntries(['id','number','provider','name','enabled','status','busy','note','usage','models','checkedAt','testPassed',...(user ? ['loginUrl'] : [])].filter(k=>a[k]!==undefined).map(k=>[k,a[k]]));
  }
  function start(a, busy, fn, parent) {
    if (active.has(a.id)) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([life.signal, controller.signal, ...(parent ? [parent] : [])]);
    a.busy = busy;
    const task = Promise.resolve().then(() => fn(signal)).catch(e => {
      a.note = signal.aborted ? 'Операция отменена.' : e.message;
      if (busy === 'login') a.status = 'error';
      return fail(a.note);
    }).finally(async () => {
      delete a.loginUrl;
      try { await persist(); } finally {
        active.delete(a.id);
        delete a.busy;
        dispatch();
      }
    });
    active.set(a.id,{controller,task,busy});
    return task;
  }
  async function execute(a, op, signal, opts) {
    const exe = (await availability())[a.provider];
    if (!exe) throw new Error(`Не найден официальный CLI: ${names[a.provider]}.`);
    const profile = dir(a);
    await mkdir(profile,{mode:0o700,recursive:true});
    return cliRun(exe, command(a.provider,op), { cwd, env:cliEnv(a.provider,profile), signal, ...opts });
  }
  async function status(a, signal) {
    const valid = subscribed(a.provider, await execute(a,'status',signal));
    a.checkedAt = Date.now();
    a.status = valid ? 'ready' : 'new';
    if (!valid) { delete a.usage; a.note = 'CLI не подтвердил вход по подписке.'; }
    return valid;
  }
  function mergeUsage(a, usage) {
    if (!usage?.windows?.length) return;
    const windows = new Map();
    for (const w of a.usage?.windows ?? []) {
      windows.set(w.label, {...w, sampledAt:w.sampledAt ?? a.usage.updatedAt});
    }
    for (const w of usage.windows) windows.set(w.label, {...w, sampledAt:usage.updatedAt});
    a.usage = {...usage, windows:[...windows.values()]};
  }
  async function quota(a, signal) {
    const previous = a.usage;
    try {
      let usage;
      if (a.provider === 'claude') {
        usage = claudeUsage(await execute(a,'usage',signal,{input:claudeUsageRequest,timeout:10_000}));
      } else {
        const exe = (await availability())[a.provider];
        if (!exe || signal.aborted) return;
        usage = await getUsage({exe,argsPrefix:codexPrefix,cwd,env:cliEnv(a.provider,dir(a)),signal});
      }
      // Не затираю более свежее событие CLI ответом начатого раньше запроса.
      if (!signal.aborted && a.usage === previous) mergeUsage(a,usage);
    } catch { /* An unavailable snapshot is not zero usage. */ }
  }
  function watchQuota(a, parent) {
    const stop = new AbortController();
    const signal = AbortSignal.any([parent, stop.signal]);
    let pending;
    function update() {
      if (pending || signal.aborted) return;
      pending = quota(a,signal).finally(() => { pending = undefined; });
    }
    const timer = setInterval(update,10_000);
    timer.unref?.();
    if (remaining(a) === undefined) update();
    return () => {
      clearInterval(timer);
      stop.abort();
      return pending;
    };
  }
  /** Refresh the account's model list; a failed read keeps the previous list. */
  async function catalog(a, signal, force = false) {
    if (!force && a.modelFormat === MODEL_FORMAT && a.models?.length && Date.now() - (a.modelsAt ?? 0) < MODELS_FRESH) return;
    const exe = (await availability())[a.provider];
    if (!exe) return;
    try {
      const models = a.provider === 'codex'
        ? await getModels({exe,argsPrefix:codexPrefix,cwd,env:cliEnv(a.provider,dir(a)),signal})
        : claudeModels(await execute(a,'models',signal,{input:claudeModelsRequest,timeout:30_000}));
      if (models?.length) { a.models = models; a.modelFormat = MODEL_FORMAT; a.modelsAt = Date.now(); }
    } catch { /* The previous list, or the CLI default model, stays usable. */ }
  }
  async function invoke(a, prompt, signal, testing = false) {
    if (testing) {
      a.testPassed = false;
      publishCatalogChanges();
    }
    if (!await status(a,signal)) return fail(a.note);
    const raw = await execute(a,'infer',signal,{input:prompt,timeout: testing ? 75_000 : callTimeout});
    const reply = inference(a.provider,raw);
    mergeUsage(a,reply.usage);
    await quota(a,signal);
    if (testing) await catalog(a,signal,true);
    if (signal.aborted) return fail('Операция отменена.');
    a.lastUsed = Date.now();
    if (reply.error || (testing && reply.text !== 'OK')) {
      a.note = reply.error === 'quota' ? 'CLI сообщил о лимите. Повтор автоматически не запускается.' : reply.error === 'auth' ? 'Авторизация CLI не подтверждена. Войдите заново.' : testing && reply.text ? 'CLI ответил, но не вернул ожидаемое OK.' : 'CLI не вернул результат.';
      if (reply.error === 'auth') a.status = 'new';
      if (reply.error === 'quota') a.cooldown = Date.now() + 5*60_000;
      return fail(a.note);
    }
    delete a.cooldown;
    if (testing) a.testPassed = true;
    a.note = testing ? 'Проверка пройдена: CLI ответил OK.' : 'Последняя задача завершена.';
    return ok({account:{number:a.number,provider:a.provider,name:a.name},text:reply.text});
  }
  function refresh(a) {
    if (a.busy || a.status !== 'ready') return;
    return start(a,'refresh',async signal => { if (await status(a,signal)) { await quota(a,signal); await catalog(a,signal); } });
  }
  function background(p) { p?.catch(() => {}); }
  const interval = setInterval(() => { for (const a of db.accounts) background(refresh(a)); },60_000);
  interval.unref?.();
  async function action(body, {user=false, signal}={}) {
    if (life.signal.aborted || !body || typeof body !== 'object' || Array.isArray(body)) return fail('Некорректный запрос.');
    if (!user && !['list','refresh','test','delegate'].includes(body.action)) return fail('Это действие доступно только пользователю в панели.');
    if (body.action === 'list') {
      const av = await availability();
      return ok({accounts:db.accounts.map(a=>user ? view(a,true) : {
        ...view(a), remainingPercent:remaining(a) ?? null, cooldownUntil:a.cooldown ?? null,
        available:Boolean(av[a.provider] && !a.busy && a.testPassed && eligible(a,a.provider,Date.now())),
      }),available:Object.fromEntries(providers.map(p=>[p,Boolean(av[p])]))});
    }
    if (body.action === 'add') {
      if (!providers.includes(body.provider) || !(await availability())[body.provider]) return fail('CLI не найден, выбран неверный тип.');
      const number = db.next++;
      const a = {id:randomUUID(),number,provider:body.provider,name:cleanName(body.name) || `${names[body.provider]} #${number}`,enabled:false,status:'new'};
      db.accounts.push(a); await persist(); return ok({account:view(a)});
    }
    if (body.action === 'delegate') {
      if (user || typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > 70_000 || (body.provider != null && !providers.includes(body.provider))) return fail('Неверный запрос делегирования.');
      const a = pickAccount(db.accounts,body.provider);
      if (!a) return fail('Нет подключённого свободного аккаунта с разрешением на делегирование.');
      return fail('Для делегирования используйте управляемую дочернюю сессию.');
    }
    if (body.action === 'refresh' && !body.id) { for (const a of db.accounts) background(refresh(a)); return ok({}); }
    const a = db.accounts.find(x => x.id === body.id);
    if (!a) return fail('Аккаунт не найден.');
    if (body.action === 'cancel') {
      const work = active.get(a.id);
      if (work && ['login','test','refresh'].includes(work.busy)) work.controller.abort();
      return ok({});
    }
    if (body.action === 'toggle' && body.enabled === false) {
      a.enabled = false;
      reservations.get(a.id)?.release();
      dispatch();
      const work = active.get(a.id);
      if (work?.busy === 'delegate') work.controller.abort();
      await persist(); return ok({});
    }
    if (a.busy) return fail('Аккаунт занят.');
    if (body.action === 'rename') {
      if (!cleanName(body.name)) return fail('Введите имя аккаунта.');
      a.name = cleanName(body.name); await persist(); return ok({});
    }
    if (body.action === 'toggle') {
      if (a.status !== 'ready' || a.testPassed !== true || body.enabled !== true) return fail('Сначала войдите в аккаунт и пройдите проверку CLI.');
      a.enabled = true; dispatch(); await persist(); return ok({});
    }
    if (body.action === 'login') {
      if (db.accounts.some(x=>x.busy === 'login')) return fail('Сначала завершите предыдущий вход.');
      a.enabled = false;
      reservations.get(a.id)?.release();
      dispatch(); a.testPassed = false; a.status = 'login'; delete a.usage;
      publishCatalogChanges();
      a.note = 'Завершите вход в браузере на этом компьютере.';
      background(start(a,'login',async signal => {
        const result = await execute(a,'login',signal,{timeout:300_000,onOutput:(out,err)=>{
          if (!a.loginUrl) a.loginUrl = officialLoginUrl(a.provider,out+'\n'+err);
        }});
        if (result.code !== 0 || !await status(a,signal)) {a.status='error'; a.note='CLI не подтвердил вход. Попробуйте снова.'; return;}
        a.busy = 'test'; delete a.loginUrl;
        a.note = 'Вход подтверждён. Выполняется проверка CLI.';
        const resultTest = await invoke(a,'Reply with exactly OK. No explanation.',signal,true).catch(e => fail(e.message));
        if (!resultTest.ok && a.status === 'ready') a.note = `Вход выполнен. ${a.note}`;
      }));
      return ok({});
    }
    if (body.action === 'refresh') {
      background(start(a,'refresh',async signal => {if (await status(a,signal)) { await quota(a,signal); await catalog(a,signal,true); }})); return ok({});
    }
    if (body.action === 'test') {
      if (!user && !a.enabled) return fail('Сначала разрешите делегирование для этого аккаунта в панели.');
      const task = start(a,'test',signal=>invoke(a,'Reply with exactly OK. No explanation.',signal,true));
      if (!user) return task;
      background(task); return ok({});
    }
    if (body.action === 'remove') {
      return start(a,'remove',async signal => {
        if (a.status === 'ready' || a.checkedAt || a.provider === 'claude') {
          const result = await execute(a,'logout',signal);
          if (result.code !== 0) return fail('CLI не подтвердил выход; аккаунт не удалён.');
        }
        // Only a validated UUID child of our private state directory may be removed.
        const target = dir(a);
        if (target !== join(root,a.id) || !/^[a-f0-9-]{36}$/.test(a.id)) return fail('Неверный каталог аккаунта.');
        await rm(target,{recursive:true,force:true});
        db.accounts = db.accounts.filter(x=>x!==a);
        return ok({});
      });
    }
    return fail('Неизвестное действие.');
  }
  for (const a of db.accounts) if (a.status === 'login') { a.status='new'; a.note='Прошлый вход был прерван.'; }
  for (const a of db.accounts) if (a.provider === 'codex' || !a.models?.length || a.modelFormat !== MODEL_FORMAT) background(refresh(a));
  async function runAgentTurn(id, spec) {
    const a = db.accounts.find(a=>a.id===id);
    if (a && spec.expectedProvider !== undefined && a.provider !== spec.expectedProvider) throw new Error('Аккаунт не относится к выбранному провайдеру.');
    if (!a || !a.enabled || a.status !== 'ready' || a.testPassed !== true) throw new Error('Аккаунт отключён или не прошёл проверку CLI.');
    if (spec.model !== undefined && !a.models?.some(m => m.id === spec.model)) throw new Error('Эта модель недоступна в подписке аккаунта. Выберите другую модель.');
    if (spec.reasoningEffort !== undefined && (!spec.model || !matchesSelection(a, spec.model, spec.reasoningEffort))) {
      throw new Error('Выбранный уровень усилия недоступен для этой модели. Обновите список моделей.');
    }
    if (a.cooldown > Date.now() || remaining(a) === 0) throw new Error('Лимит аккаунта исчерпан. Дождитесь обновления лимитов; другой аккаунт автоматически не используется.');
    let lease = reservations.get(id);
    if (!lease || !spec.childId || lease.childId !== spec.childId) {
      lease = await reserve({ id, model:spec.model, reasoningEffort:spec.reasoningEffort }, spec.childId, spec.signal);
    }
    if (reservations.get(id) !== lease) throw new Error('Резерв аккаунта отменён.');
    if (spec.signal?.aborted || life.signal.aborted) {
      lease.release();
      throw spec.signal?.reason ?? life.signal.reason;
    }
    // Передаю резерв операции без ожидания и без повторного запуска очереди.
    reservations.delete(id);
    const result = await start(a,'delegate',async signal => {
      signal.throwIfAborted();
      spec.checkAccess?.();
      if (!await status(a,signal)) throw new Error(a.note);
      const exe = (await availability())[a.provider];
      if (!exe) throw new Error(`Не найден официальный CLI: ${names[a.provider]}.`);
      signal.throwIfAborted();
      spec.checkAccess?.();
      let reply;
      const stopWatching = watchQuota(a,signal);
      try {
        reply = await (options.runAgent ?? runAgent)({ ...spec, provider:a.provider, exe, env:cliEnv(a.provider,dir(a)), signal,
          onEvent:async event=>{
            if (event.type === 'quota' && event.usage?.windows?.length) {
              mergeUsage(a,event.usage);
              await persist();
              return;
            }
            await spec.onEvent(event);
          },
        });
      } catch (error) {
        if (/rate.limit|usage limit|quota|hit your limit|too many requests|\b429\b/i.test(error.message)) a.cooldown = Date.now() + 5*60_000;
        throw error;
      } finally {
        await stopWatching();
      }
      a.lastUsed = Date.now();
      a.note = 'Последняя задача агента завершена.';
      await quota(a,signal);
      return reply;
    },spec.signal);
    if (!result || result.ok === false) throw new Error(result?.error || 'CLI не завершил задачу.');
    return result;
  }
  return {action, reserve, modelAccounts, contextWindow, runAgentTurn,
    hasEnabled:()=>db.accounts.some(a=>a.enabled && a.status==='ready'),
    async dispose() {
      clearInterval(interval);
      life.abort();
      for (const lease of reservations.values()) lease.release();
      await Promise.allSettled([...active.values()].map(w => w.task));
      await writes.catch(() => {});
    },
  };
}
function cleanName(name) { return typeof name === 'string' ? name.replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,70) : ''; }
export function officialLoginUrl(provider, text) {
  const hosts = provider === 'codex' ? ['auth.openai.com','login.openai.com'] : ['claude.ai','console.anthropic.com','platform.claude.com'];
  for (const raw of text.match(/https:\/\/[^\s<>"\u001b]+/g) ?? []) {
    try { const url = new URL(raw); if (hosts.includes(url.hostname) && !url.port && !url.username && !url.password && /oauth|authorize/.test(url.pathname) && raw.length < 8192) return url.href; } catch {}
  }
}
