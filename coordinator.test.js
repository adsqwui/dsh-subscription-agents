import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { existsSync } from 'node:fs';
import { createCoordinator } from './coordinator.js';
import { agentArgs } from './agent-runner.js';

const msg = (role, text, kind = role) => ({ role, source: { kind }, content: [{ type: 'text', text }] });
const selection = { provider: 'dsh-subscription-codex-5', model: 'astra', reasoningEffort: 'ultra' };
function fixture() {
  const parent = { id: 'parent', session: { header: {} }, model: { current: () => selection } };
  const worker = {
    id: 'worker',
    session: { header: { origin: 'subagent', parentSession: 'parent' } },
    status: 'running',
    inbox: { nextStep: [msg('user', 'clarification', 'agent-message')], nextTurn: [] },
  };
  const calls = [];
  const ctx = {
    sandboxPolicy: { resolve: () => ({ mode: 'danger-full-access' }) },
    agents: { get: id => [parent, worker].find(a => a.id === id) },
    subagents: {
      listDescendants: async () =>
        ['worker', 'sibling', 'foreign', 'native'].map(id => ({
          id,
          parentId: id === 'foreign' ? 'someone-else' : parent.id,
          kind: 'child',
          mode: 'continuable',
        })),
      sendMessage: async (...args) => {
        calls.push(args);
        return 'received';
      },
      interrupt: (...args) => calls.push(args),
    },
    get: () => ({
      observeSession: async id => ({
        events: [
          { type: 'subagent/descriptor', data: { provider: id === 'native' ? 'spawn' : 'subscription-cli' } },
          { type: 'model/selection', data: selection },
          { type: 'user/message', data: msg('user', 'task', 'agent-message') },
          { type: 'tool/call', data: { name: 'Bash', arguments: 'private tool data' } },
          { type: 'assistant/message', data: { message: msg('assistant', 'answer') } },
          { type: 'turn/end', data: { reason: { kind: 'completed' } } },
        ],
        [Symbol.dispose]() {},
      }),
    }),
  };
  const accounts = [
    { id: 'a', number: 5, name: '#2', provider: 'codex', note: 'private diagnostic', loginUrl: 'private link' },
  ];
  const coordinator = createCoordinator(
    ctx,
    { action: async () => ({ ok: true, accounts }) },
    () => ({ route: () => selection.provider }),
    true,
  );
  const run = args => coordinator.tool.execute(args, { agent: parent });
  return { ctx, worker, parent, coordinator, calls, run };
}

async function connect(t, coordinator, agent) {
  const server = await coordinator.open(agent, 'a', [], new AbortController().signal);
  const { command, args } = server.config;
  const proc = spawn(command, args, { stdio: ['pipe', 'pipe', 'inherit'] });
  const reader = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
  t.after(async () => {
    proc.stdin.end();
    await server.close();
    if (process.platform !== 'win32') assert.equal(existsSync(args[1]), false);
  });
  let id = 0;
  async function rpc(method, params) {
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n');
    const reply = JSON.parse((await reader.next()).value);
    assert.equal(reply.id, id);
    return reply.result;
  }
  assert.equal((await rpc('initialize', { protocolVersion: '2025-06-18' })).serverInfo.name, 'dsh_subscription');
  const [tool] = (await rpc('tools/list')).tools;
  assert.equal(tool.name, 'subscription_agent');
  async function call(args) {
    const result = await rpc('tools/call', { name: tool.name, arguments: args });
    return JSON.parse(result.content[0].text);
  }
  return { call, tool, config: server.config };
}

test('stdio MCP discovers self, omits diagnostics and enforces live full-access authority', async t => {
  const { ctx, parent, coordinator } = fixture();
  const { call, tool, config } = await connect(t, coordinator, parent);
  assert.ok(tool.inputSchema.properties.action.enum.includes('spawn'));
  const listed = await call({ action: 'list' });
  assert.equal(listed.self.number, 5);
  assert.equal(listed.self.reasoningEffort, 'ultra');
  assert.doesNotMatch(JSON.stringify(listed), /private/);
  assert.equal((await call({ action: 'delegate', prompt: 'x' })).ok, false);
  const argv = permissionMode => agentArgs('codex', { cwd: process.cwd(), permissionMode, subscriptionMcp: config });
  assert.ok(argv('danger-full-access').some(v => v.startsWith('mcp_servers.dsh_subscription.command=')));
  assert.ok(!argv('read-only').some(v => v.includes('dsh_subscription')));
  ctx.sandboxPolicy.resolve = () => ({ mode: 'read-only' });
  assert.equal((await call({ action: 'list' })).ok, false);
});

test('direct-child control reads durable results, waits with timeout, sends and interrupts as ancestor', async () => {
  const { coordinator, run, calls, parent } = fixture();
  coordinator.progress.set('worker', 'working');
  const { agents } = await run({ action: 'list_agents' });
  assert.deepEqual(
    agents.map(a => a.childId),
    ['worker', 'sibling'],
  );
  assert.equal(agents[0].progress, 'working');
  const waited = await run({ action: 'wait', childIds: ['worker', 'sibling'], timeout_ms: 0 });
  assert.equal(waited.timedOut, true);
  assert.equal(waited.agents[1].status, 'completed');
  assert.equal(waited.agents[1].messages.at(-1).text, 'answer');
  assert.doesNotMatch(JSON.stringify(waited), /private tool/);
  assert.equal((await run({ action: 'wait', childId: 'sibling' })).timedOut, false);
  for (const childId of ['foreign', 'native'])
    for (const action of ['read', 'send', 'resume', 'stop'])
      assert.equal((await run({ action, childId, message: 'bad' })).ok, false);
  assert.equal(calls.length, 0);
  assert.equal((await run({ action: 'resume', childId: 'sibling', message: 'more' })).messageId, 'received');
  assert.equal(calls[0][0], parent);
  await run({ action: 'stop', childId: 'worker' });
  assert.deepEqual(calls[1], ['worker', { kind: 'ancestor', agent: parent }]);
});

test('worker MCP cannot recurse, can report and needs a one-shot peer grant', async t => {
  const { worker, coordinator, calls, run } = fixture();
  const { call, tool } = await connect(t, coordinator, worker);
  assert.deepEqual(tool.inputSchema.properties.action.enum, ['inbox', 'report', 'send_peer']);
  assert.equal((await call({ action: 'spawn', number: 1, prompt: 'x' })).ok, false);
  assert.deepEqual((await call({ action: 'inbox' })).messages, ['clarification']);
  assert.ok((await call({ action: 'report', message: 'question' })).ok);
  assert.equal(calls[0][1], 'parent');
  const send = () => call({ action: 'send_peer', peerId: 'sibling', message: 'ready' });
  assert.equal((await send()).ok, false);
  assert.equal((await run({ action: 'grant_peer', childId: 'worker', peerId: 'foreign' })).ok, false);
  assert.ok((await run({ action: 'grant_peer', childId: 'worker', peerId: 'sibling' })).ok);
  assert.equal((await send()).ok, true);
  assert.equal(calls[1][1], 'sibling');
  assert.equal((await send()).ok, false);
});
