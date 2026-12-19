import test from 'node:test';
import assert from 'node:assert/strict';
import { mapModels } from './codex-usage.js';
import { claudeModels } from './cli.js';
import { agentArgs } from './agent-runner.js';

const codex = levels => mapModels({ data:[{
  id:'example', supportedReasoningEfforts:levels.map(reasoningEffort => ({ reasoningEffort })),
  defaultReasoningEffort:'low',
}] })[0];
const opts = { cwd:'/project', permissionMode:'workspace-write', model:'example' };

test('Codex reports only the ordered levels of this model', () => {
  const { reasoning } = codex(['low','xhigh','ultra','ultra','--config',null]);
  assert.deepEqual(reasoning.efforts.map(e => e.id), ['low','xhigh','ultra']);
  assert.equal(reasoning.defaultEffort, 'low');
  assert.equal(reasoning.efforts[1].name, 'XHigh');
});

test('missing levels and unlisted defaults stay absent', () => {
  assert.equal(codex([]).reasoning, undefined);
  assert.equal(codex(['medium']).reasoning.defaultEffort, undefined);
});

test('Claude only offers levels advertised by initialize', () => {
  const models = [{ value:'opus', supportedEffortLevels:['low','max'], supportsEffort:true },
    { value:'other', supportedEffortLevels:['low'], supportsEffort:false }];
  const rows = claudeModels({ stdout:JSON.stringify({ type:'control_response', response:{ request_id:'models', response:{ models } } }) });
  assert.deepEqual(rows[0].reasoning.efforts.map(e => e.id), ['low','max']);
  assert.equal(rows[1].reasoning, undefined);
});

for (const provider of ['codex','claude']) {
  test(provider + ' uses effort on new and resumed sessions only when supplied', () => {
    for (const threadId of [undefined, '00000000-0000-4000-8000-000000000001']) {
      const args = agentArgs(provider, { ...opts, threadId, reasoningEffort:'high' });
      if (provider === 'codex') assert.ok(args.includes('model_reasoning_effort="high"'));
      else assert.equal(args[args.indexOf('--effort') + 1], 'high');
      assert.ok(!agentArgs(provider, { ...opts, threadId }).some(s => s.includes('effort')));
    }
    assert.throws(() => agentArgs(provider, { ...opts, reasoningEffort:'high"\nfoo=1' }), /effort/i);
  });
}
