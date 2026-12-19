import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';
import { makeService } from './accounts.js';
import { assertHostApi, missingDelegationApi } from './compat.js';
import { agentArgs } from './agent-runner.js';

async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-delegate-'));
  const effects = [], activations = [];
  t.after(async () => {
    for (const dispose of effects.reverse()) await dispose?.();
    await rm(root, { recursive:true, force:true });
  });
  const accounts = [4,5,6].map(number => ({
    number, id:randomUUID(), name:'Test', provider:'codex', enabled:true, testPassed:true,
    status:'ready', modelFormat:2, modelsAt:Date.now(),
    models:[{ id:'astra', isDefault:true, reasoning:{
      efforts:['medium','high','ultra'].map(id => ({ id, name:id })), defaultEffort:'medium',
    } }, { id:'plain' }],
  }));
  await writeFile(join(root,'accounts.json'), JSON.stringify({ next:7, accounts }));
  const service = await makeService(root, {
    executable:async () => '/mock', readCodexUsage:async () => undefined,
    run:async () => ({ code:0, stdout:'Logged in using ChatGPT', stderr:'' }),
    runAgent:async spec => ({ argv:agentArgs('codex', spec) }),
  });
  const source = await readFile(new URL('./index.js', import.meta.url), 'utf8');
  const scope = {
    join, randomUUID, assertHostApi, missingDelegationApi, makeService:async () => service,
    installNativeBridge:async () => ({ models:a => a.models, route:a => 'dsh-subscription-codex-' + a.number }),
  };
  vm.runInNewContext(source.replace(/^import .*;$/gm,'').replace(/^export /gm,''), scope);
  let tool;
  const parent = { session:{}, reasoningEffort:'low' };
  await scope.apply({
    profileContext:{dir:root}, effect:fn => effects.push(fn()), on(){}, emit(){},
    tools:{register(value){ tool=value; }}, connection:{fetch:{register(){}}},
    agentDefaultModel:{currentSelection(){}}, llm:{registerAdapter(){}},
    agents:{list(){},get(){},turnBoundaryOf(){}}, workingDirectory:{ensure:async () => root,get(){}},
    sandboxPolicy:{resolve:() => ({ mode:'danger-full-access' })},
    subagents:{registerProvider(){}, resolveMaxDepth:() => 3, async startActivation(spec) {
      activations.push(spec);
      return { childId:spec.childId, result:new Promise(() => {}) };
    }},
  });
  const delegate = args => tool.execute({ action:'delegate', prompt:'test', ...args }, { agent:parent });
  return { delegate, tool, parent, activations, accounts, service };
}

test('coordinator sees the effort parameter and catalog IDs', async t => {
  const { tool } = await setup(t);
  assert.match(tool.description, /reasoningEffort/);
  const list = await tool.execute({ action:'list' }, {});
  assert.equal(list.accounts[0].models[0].reasoning.efforts[2].id, 'ultra');
});

test('three parallel children have independent efforts through CLI argument construction', async t => {
  const { delegate, parent, activations, accounts, service } = await setup(t);
  const levels = ['ultra','medium','high'];
  const replies = await Promise.all(levels.map((reasoningEffort, i) => delegate({ number:i+4, reasoningEffort })));
  for (const [i, reply] of replies.entries()) {
    assert.equal(reply.account.reasoningEffort, levels[i]);
    const activation = activations.find(a => a.childId === reply.childId);
    assert.equal(activation.agentOptions.reasoningEffort, levels[i]);
    const result = await service.runAgentTurn(accounts[i].id, {
      ...activation.agentOptions, childId:reply.childId, cwd:activation.cwd, permissionMode:'workspace-write',
    });
    assert.ok(result.argv.includes('model_reasoning_effort="' + levels[i] + '"'));
  }
  assert.equal(parent.reasoningEffort, 'low');
});

test('display casing is normalized for an explicit model', async t => {
  const { delegate, activations } = await setup(t);
  assert.ok((await delegate({ model:'astra', reasoningEffort:'Ultra' })).ok);
  assert.equal(activations[0].agentOptions.reasoningEffort, 'ultra');
});

test('model default overrides the coordinator effort', async t => {
  const { delegate, activations } = await setup(t);
  await delegate({});
  assert.equal(activations[0].agentOptions.reasoningEffort, 'medium');
});

test('unavailable levels do not create a child or take the account', async t => {
  const { delegate, activations } = await setup(t);
  const result = await delegate({ number:4, model:'plain', reasoningEffort:'ultra' });
  assert.equal(result.ok, false);
  assert.match(result.error, /list/);
  assert.equal(activations.length, 0);
  assert.ok((await delegate({ number:4, model:'plain' })).ok);
  assert.equal(Object.hasOwn(activations[0].agentOptions, 'reasoningEffort'), false);
});
