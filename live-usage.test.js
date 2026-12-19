import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as flush } from 'node:timers/promises';
import { makeService, remaining } from './accounts.js';

const sample = (usedPercent, label = '5 часов') => ({updatedAt:Date.now(), windows:[{label,usedPercent}]});

async function live(t, read, provider = 'codex') {
  t.mock.timers.enable({apis:['setInterval']});
  const root = await mkdtemp(join(tmpdir(), 'dsh-usage-'));
  const id = randomUUID();
  const account = {id,number:1,provider,enabled:true,testPassed:true,status:'ready',usage:sample(10)};
  await writeFile(join(root,'accounts.json'), JSON.stringify({next:2,accounts:[account]}));
  const started = Promise.withResolvers(), end = Promise.withResolvers();
  let active = false;
  const service = await makeService(root, {
    executable:async () => '/mock',
    readCodexModels:async () => [],
    readCodexUsage:async opts => active ? read(opts) : undefined,
    run:async (_,args,opts) => {
      if (provider === 'codex') return {code:0,stdout:'Logged in using ChatGPT',stderr:''};
      const status = {loggedIn:true,authMethod:'claude.ai'};
      const reply = active && opts.input?.includes('get_usage') ? read(opts) : status;
      return {code:0,stdout:JSON.stringify(reply),stderr:''};
    },
    runAgent:async spec => { active = true; started.resolve(spec); await end.promise; active = false; return {text:'ok'}; },
  });
  const turn = service.runAgentTurn(id,{});
  t.after(async () => { end.resolve(); await turn; await service.dispose(); await rm(root,{recursive:true,force:true}); });
  const spec = await started.promise;
  const list = async () => (await service.action({action:'list'})).accounts[0];
  const tick = async () => { t.mock.timers.tick(10000); await flush(); return list(); };
  return {tick,list,spec,finish:async () => { end.resolve(); await turn; }};
}

test('updates Codex quota during a running turn without replacing its lock', async t => {
  const {tick} = await live(t, () => sample(42));
  const row = await tick();
  assert.equal(row.busy,'delegate');
  assert.equal(row.remainingPercent,58);
});
test('failed reads keep the last sample and recover on subsequent ticks', async t => {
  let n = 0;
  const {tick} = await live(t, () => { if (++n === 2) throw Error('offline'); return sample(n*20); });
  for (const left of [80,80,40]) assert.equal((await tick()).remainingPercent,left);
});
test('partial samples preserve the original timestamp of missing windows', async t => {
  const {list,tick} = await live(t, () => sample(55,'7 дней'));
  const first = (await list()).usage.updatedAt;
  const row = await tick();
  assert.equal(row.usage.windows.length,2);
  assert.equal(row.usage.windows.find(w=>w.label==='5 часов').sampledAt,first);
});
test('slow reads never overlap and stop with the turn', async t => {
  const signals = [];
  const {tick,finish} = await live(t, ({signal}) => new Promise(resolve => {
    signals.push(signal);
    signal.addEventListener('abort',()=>resolve(sample(99)),{once:true});
  }));
  await tick(); await tick();
  assert.equal(signals.length,1);
  await finish();
  assert.equal(signals[0].aborted,true);
  assert.equal((await tick()).remainingPercent,90);
});
test('late polling cannot overwrite an intervening quota event', async t => {
  const gate = Promise.withResolvers();
  const {tick,spec,list} = await live(t, () => gate.promise);
  await tick();
  await spec.onEvent({type:'quota',usage:sample(75)});
  gate.resolve(sample(5));
  await flush();
  assert.equal((await list()).remainingPercent,25);
});
test('Claude refreshes usage without sending an inference prompt', async t => {
  const read = Promise.withResolvers();
  const {tick,list} = await live(t, () => {
    read.resolve();
    return {type:'control_response',response:{subtype:'success',request_id:'usage',
    response:{rate_limits_available:true,rate_limits:{five_hour:{utilization:65,resets_at:'2099-01-01T00:00:00Z'}}}}};
  }, 'claude');
  await tick();
  await read.promise;
  await flush();
  assert.equal((await list()).remainingPercent,35);
});

test('a stale display window cannot mask a fresh exhausted quota', () => {
  const usage = sample(100);
  usage.windows.push({label:'7 дней',usedPercent:5,sampledAt:Date.now()-400_000});
  assert.equal(remaining({usage}),0);
});
