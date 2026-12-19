import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeService } from './accounts.js';

async function fixture(t, runAgent = async () => ({ text: 'ok' })) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-parallel-'));
  const accounts = [4, 5, 6].map(number => ({
    id: randomUUID(), number, provider: 'codex', enabled: true, testPassed: true,
    status: 'ready', models: [{ id: 'common' }, { id: 'model-' + number }], modelsAt: Date.now(),
  }));
  await writeFile(join(root, 'accounts.json'), JSON.stringify({ next: 7, accounts }));
  const service = await makeService(root, {
    executable: async () => '/mock', runAgent,
    run: async () => ({ code: 0, stdout: 'Logged in using ChatGPT', stderr: '' }),
    readCodexUsage: async () => undefined,
  });
  t.after(async () => {
    await service.dispose();
    await rm(root, { recursive: true, force: true });
  });
  return { service, accounts };
}

test('simultaneous children get distinct accounts before any CLI starts', async t => {
  const { service } = await fixture(t);
  const leases = await Promise.all(['a','b','c'].map(key => service.reserve({ provider:'codex' }, key)));
  assert.deepEqual(leases.map(l => l.account.number).sort(), [4,5,6]);
  const fourth = service.reserve({}, 'd');
  leases[1].release();
  assert.equal((await fourth).account.id, leases[1].account.id);
});

test('three CLI turns actually overlap and a fourth waits for a slot', { timeout: 5000 }, async t => {
  const gate = Promise.withResolvers();
  const ready = Promise.withResolvers();
  const starts = [];
  const { service } = await fixture(t, async spec => {
    starts.push(spec.env.CODEX_HOME);
    if (starts.length === 3) ready.resolve();
    await gate.promise;
    return { text: 'ok' };
  });
  const jobs = ['a','b','c'].map(async childId => {
    const lease = await service.reserve({}, childId);
    return service.runAgentTurn(lease.account.id, { childId });
  });
  await ready.promise;
  const next = service.reserve({}, 'four');
  gate.resolve();
  await Promise.all(jobs);
  assert.equal(new Set(starts).size, 3);
  assert.ok((await next).account);
});

test('explicit account and model filters never silently switch', async t => {
  const { service, accounts } = await fixture(t);
  assert.equal((await service.reserve({ id:accounts[1].id }, 'a')).account.number, 5);
  assert.equal((await service.reserve({ model:'model-6' }, 'b')).account.number, 6);
  await assert.rejects(service.reserve({ number:4, model:'model-5' }, 'c'));
  await assert.rejects(service.reserve({ provider:'claude' }, 'd'));
});

test('cancelled waiter leaves no orphan; late release cannot free another child', async t => {
  const { service } = await fixture(t);
  const owner = await service.reserve({ number:4 }, 'first');
  const controller = new AbortController();
  const pending = service.reserve({ number:4 }, 'cancel', controller.signal);
  controller.abort();
  await assert.rejects(pending, { name:'AbortError' });
  owner.release();
  const next = await service.reserve({ number:4 }, 'next');
  owner.release();
  const other = await service.reserve({}, 'other');
  assert.notEqual(other.account.id, next.account.id);
});

test('a follow-up waits for its own account without stealing a reservation', async t => {
  let starts = 0;
  const { service } = await fixture(t, async () => { starts++; return { text:'ok' }; });
  const lease = await service.reserve({ number:4 }, 'first');
  const turn = service.runAgentTurn(lease.account.id, { childId:'old', threadId:'existing' });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(starts, 0);
  lease.release();
  await turn;
  assert.equal(starts, 1);
});

test('failed CLI releases account without retrying on a different profile', async t => {
  let starts = 0;
  const { service } = await fixture(t, async () => { starts++; throw new Error('test failure'); });
  const lease = await service.reserve({ number:4 }, 'one');
  await assert.rejects(service.runAgentTurn(lease.account.id, { childId:'one' }), /test failure/);
  assert.equal((await service.reserve({ number:4 }, 'two')).account.number, 4);
  assert.equal(starts, 1);
});

test('disabling a reserved account rejects its pinned waiters', async t => {
  const { service } = await fixture(t);
  const first = await service.reserve({ number:4 }, 'one');
  const rejected = assert.rejects(service.reserve({ number:4 }, 'two'));
  await service.action({ action:'toggle', id:first.account.id, enabled:false }, { user:true });
  await rejected;
});

test('a queued turn rechecks access before launching the CLI', async t => {
  let starts = 0;
  const { service } = await fixture(t, async () => { starts++; return { text:'ok' }; });
  const first = await service.reserve({ number:4 }, 'one');
  const pending = service.runAgentTurn(first.account.id, {
    childId: 'two',
    checkAccess() { throw new Error('access revoked'); },
  });
  first.release();
  await assert.rejects(pending, /access revoked/);
  assert.equal(starts, 0);
  assert.equal((await service.reserve({ number:4 }, 'three')).account.number, 4);
});

test('a cancelled pinned turn does not start after another child releases', async t => {
  let starts = 0;
  const { service } = await fixture(t, async () => { starts++; return { text:'ok' }; });
  const first = await service.reserve({ number:4 }, 'one');
  const controller = new AbortController();
  const pending = service.runAgentTurn(first.account.id, { childId:'two', signal:controller.signal });
  controller.abort();
  first.release();
  await assert.rejects(pending, { name:'AbortError' });
  assert.equal(starts, 0);
});

test('unsupported effort never launches a CLI or falls back to another account', async t => {
  let starts = 0;
  const { service, accounts } = await fixture(t, async () => { starts++; return { text:'ok' }; });
  await assert.rejects(service.runAgentTurn(accounts[0].id, { model:'common', reasoningEffort:'ultra' }), /усили/i);
  await assert.rejects(service.reserve({ model:'common', reasoningEffort:'ultra' }, 'a'));
  assert.equal(starts, 0);
});

test('quota failure blocks only the exhausted profile and reports cooldown', async t=>{
  const {service,accounts}=await fixture(t,async spec=>{
    if (spec.env.CODEX_HOME.endsWith(accounts[0].id)) throw new Error('CLI quota limit reached (429)');
    return {text:'ok'};
  });
  const result = await Promise.allSettled(accounts.slice(0,2).map(account=>service.runAgentTurn(account.id,{})));
  assert.deepEqual(result.map(r=>r.status),['rejected','fulfilled']);
  const list=await service.action({action:'list'});
  assert.equal(list.accounts[0].available,false);
  assert.ok(list.accounts[0].cooldownUntil>Date.now());
  assert.equal(list.accounts[1].available,true);
  await assert.rejects(service.reserve({number:4},'never'));
});
