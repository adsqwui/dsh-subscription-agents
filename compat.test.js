import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REQUIRED_HOST_API, missingHostApi, assertHostApi, missingDelegationApi, DELEGATION_API } from './compat.js';

function fakeHost() {
  const ctx = { profileContext: { dir: '/tmp/profile' } };
  for (const path of [...REQUIRED_HOST_API, ...DELEGATION_API]) {
    const parts = path.split('.');
    let owner = ctx;
    for (const part of parts.slice(0, -1)) owner = owner[part] ??= {};
    owner[parts.at(-1)] = () => {};
  }
  return ctx;
}

test('a host with every required method passes', () => {
  assert.deepEqual(missingHostApi(fakeHost()), []);
  assert.doesNotThrow(() => assertHostApi(fakeHost()));
});

test('a renamed host method is reported by name before anything registers', () => {
  const ctx = fakeHost();
  delete ctx.agents.turnBoundaryOf;
  ctx.subagents.startActivation = 'not a function';
  assert.deepEqual(missingHostApi(ctx), ['agents.turnBoundaryOf']);
  assert.throws(() => assertHostApi(ctx), /agents\.turnBoundaryOf/);
});

test('manifest covers both host contracts and no absolute paths remain', () => {
  const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
  assert.equal(manifest.engines.dsh, '>=0.2.2-rc.3 <0.3.0-0 || >=0.3.0-rc.1 <0.4.0-0');
  assert.equal(manifest.peerDependencies['@deepseek-ai/dsh-llm'], manifest.engines.dsh);
  const patch = readFileSync(new URL('./cordis.patch.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(patch, /name: '\//);
});

test('missing child APIs leave ordinary chat available', () => {
  const ctx = fakeHost();
  delete ctx.subagents;
  assert.doesNotThrow(() => assertHostApi(ctx));
  assert.deepEqual(missingDelegationApi(ctx), DELEGATION_API.filter(key => key.startsWith('subagents.')));
});

test('missing directory initialization disables delegation only', () => {
  const ctx = fakeHost();
  delete ctx.workingDirectory.ensure;
  assert.deepEqual(missingDelegationApi(ctx), ['workingDirectory.ensure']);
  assert.doesNotThrow(() => assertHostApi(ctx));
});

test('missing policy checks always prevent startup', () => {
  const ctx = fakeHost();
  delete ctx.sandboxPolicy.resolve;
  assert.throws(() => assertHostApi(ctx), /sandboxPolicy.resolve/);
});

test('default selection is checked before registration', () => {
  const ctx = fakeHost();
  delete ctx.agentDefaultModel.currentSelection;
  assert.throws(() => assertHostApi(ctx), /agentDefaultModel.currentSelection/);
});
