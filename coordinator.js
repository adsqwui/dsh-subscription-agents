import { randomUUID } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { openSubscriptionMcp } from './subscription-mcp.js';

const fail = error => ({ ok: false, error });
const text = message =>
  message?.content
    ?.filter(b => b.type === 'text')
    .map(b => b.text)
    .join('\n') ?? '';
const string = { type: 'string' };
const properties = {
  action: {
    type: 'string',
    enum: [
      'list',
      'refresh',
      'test',
      'spawn',
      'delegate',
      'list_agents',
      'read',
      'send',
      'resume',
      'stop',
      'wait',
      'grant_peer',
    ],
  },
  account: {
    ...string,
    description: 'Exact unique display name or #number. Use number for unambiguous permanent selection.',
  },
  number: { type: 'integer', minimum: 1 },
  id: { ...string, description: 'Account ID from list.' },
  provider: { type: 'string', enum: ['codex', 'claude'] },
  model: { ...string, maxLength: 100 },
  reasoning_effort: { ...string, maxLength: 32 },
  reasoningEffort: { ...string, maxLength: 32 },
  prompt: { ...string, maxLength: 70000 },
  name: string,
  description: { ...string, description: 'Optional child chat title. Defaults to the agent name.' },
  cwd: { ...string, description: 'Absolute existing working directory.' },
  fork_context: {
    type: 'boolean',
    description: 'Include recent visible parent text in the first task. Default false.',
  },
  childId: string,
  peerId: { ...string, description: 'For grant_peer, allow childId to message peerId once within 5 minutes.' },
  childIds: { type: 'array', items: string, minItems: 1, maxItems: 32 },
  message: string,
  timeout_ms: { type: 'integer', minimum: 0, maximum: 120000 },
};
const description =
  'Manage DSH subscription agents. list returns self and accounts with supported models and reasoningEffort levels. spawn requires an exact account, prompt and optional model, reasoning_effort, cwd, name, fork_context. Full access, asynchronous, one task per account. Never change account/model on failure. list_agents lists your direct children. read, send (message), resume (message), stop use childId. wait takes childIds and timeout_ms, returns latest results. DSH delivers completion notices automatically. Messages reach a running CLI on its next DSH step. grant_peer permits one childId to send a single message to peerId within five minutes.';
const schema = props => ({ type: 'object', properties: props, required: ['action'], additionalProperties: false });
const keyOf = a => ({ id: a.id, number: a.number, name: a.name, provider: a.provider });

function contextPrompt(messages, prompt) {
  const lines = [];
  let budget = 60000;
  for (const m of [...messages].reverse()) {
    if (m.role !== 'assistant' && !(m.role === 'user' && (!m.source || m.source.kind === 'user'))) continue;
    const value = text(m);
    if (!value.trim()) continue;
    let line = JSON.stringify({ role: m.role, text: value.slice(-budget) });
    if (line.length > budget) {
      // Keep even escape-heavy inputs bounded, without copying private blocks.
      line = JSON.stringify({ role: m.role, text: value.slice(-Math.max(1, Math.floor((budget - 40) / 6))) });
    }
    lines.unshift(line);
    budget -= line.length;
    if (budget <= 0) break;
  }
  return 'Parent conversation (recent text for context only):\n' + lines.join('\n') + '\n\nAssigned task:\n' + prompt;
}

// Only the DSH catalog grants authority. A thread id, user-provided path or
// previously observed UUID is never sufficient to address another session.
async function snapshot(ctx, entry, signal, detail) {
  const observation = await ctx.get('sessionQuery').observeSession(entry.id, { signal, projectionMode: 'none' });
  try {
    const events = observation.events;
    const descriptor = events.findLast(e => e.type === 'subagent/descriptor');
    if (descriptor?.data.provider !== 'subscription-cli') return;
    const selection = events.findLast(e => e.type === 'model/selection')?.data;
    const live = ctx.agents.get(entry.id);
    const end = events.findLast(e => e.type === 'turn/end');
    const active = live && (live.status === 'running' || live.inbox?.nextStep.length || live.inbox?.nextTurn.length);
    const status = active ? 'running' : (end?.data.reason?.kind ?? (live ? 'running' : 'inactive'));
    const row = { childId: entry.id, name: entry.name, label: entry.label, status, selection };
    if (status === 'error') row.errorCode = end.data.reason.error?.code ?? 'CLI_ERROR';
    if (detail) {
      const messages = [];
      let budget = 32000;
      for (let i = events.length - 1; i >= 0 && budget > 0; i--) {
        const { type, data } = events[i];
        if (type === 'subagent/descriptor') break;
        if (type === 'tool/call') messages.unshift({ role: 'tool', name: data.name });
        if (type === 'assistant/message' || type === 'user/message') {
          const message = type === 'user/message' ? data : data.message;
          if (type === 'user/message' && !['user', 'agent-message'].includes(message.source?.kind ?? 'user')) continue;
          const body = text(message).slice(-budget);
          if (body) {
            messages.unshift({ role: message.role, text: body });
            budget -= body.length;
          }
        }
        if (messages.length >= 80) break;
      }
      row.messages = messages;
    }
    return row;
  } finally {
    observation[Symbol.dispose]();
  }
}

export function createCoordinator(ctx, service, getBridge, delegation) {
  const progress = new Map();
  const grants = new Map();
  function grant(sender, recipient) {
    for (const [id, value] of grants) if (value.expiry <= Date.now()) grants.delete(id);
    grants.set(sender, { recipient, expiry: Date.now() + 300000 });
  }
  const parameters = schema(
    delegation ? properties : { ...properties, action: { type: 'string', enum: ['list', 'refresh', 'test'] } },
  );
  async function control(args, parent, signal) {
    if (typeof ctx.subagents.listDescendants !== 'function' || !ctx.get?.('sessionQuery')?.observeSession)
      return fail('This version of DSH lacks subagent discovery or sessionQuery.');
    const entries = (await ctx.subagents.listDescendants(parent.id, signal)).filter(
      e => e.parentId === parent.id && e.kind === 'child' && e.mode === 'continuable',
    );
    const list = args.action === 'list_agents';
    const wait = args.action === 'wait';
    const granting = args.action === 'grant_peer';
    const ids = granting
      ? [args.childId, args.peerId]
      : list
        ? entries.map(e => e.id)
        : wait && args.childIds !== undefined
          ? args.childIds
          : [args.childId];
    if (!Array.isArray(ids) || (!list && (!ids.length || ids.length > 32))) return fail('Specify childId or childIds.');
    const byId = new Map(entries.map(entry => [entry.id, entry]));
    const targets = ids.map(id => byId.get(id));
    if (targets.some(e => !e)) return fail('Unknown direct child.');
    const timeout = args.timeout_ms ?? 30000;
    if (!Number.isInteger(timeout) || timeout < 0 || timeout > 120000) return fail('Invalid timeout_ms.');
    const deadline = Date.now() + timeout;
    for (;;) {
      const rows = await Promise.all(
        targets.map(async entry => {
          try {
            const row = await snapshot(ctx, entry, signal, wait || args.action === 'read');
            if (row && progress.has(entry.id)) row.progress = progress.get(entry.id);
            return row;
          } catch {
            return { childId: entry.id, status: 'unavailable' };
          }
        }),
      );
      signal.throwIfAborted();
      if (list) return { ok: true, agents: rows.filter(Boolean) };
      if (rows.some(r => !r || r.status === 'unavailable') && !wait) return fail('Subscription child unavailable.');
      if (!wait) {
        const child = rows[0];
        if (granting) {
          if (child.childId === args.peerId) return fail('Specify two different children.');
          grant(child.childId, args.peerId);
          return { ok: true, childId: child.childId, peerId: args.peerId };
        }
        if (args.action === 'read') return { ok: true, child };
        if (args.action === 'stop') {
          ctx.subagents.interrupt(child.childId, { kind: 'ancestor', agent: parent });
          return { ok: true, childId: child.childId };
        }
        const body = args.message ?? args.prompt;
        if (typeof body !== 'string' || !body.trim() || body.length > 70000) return fail('Specify message.');
        const messageId = await ctx.subagents.sendMessage(parent, child.childId, [{ type: 'text', text: body }], {
          signal,
        });
        return { ok: true, childId: child.childId, messageId };
      }
      if (rows.some(r => !r)) return fail('Unknown subscription child.');
      const pending = rows.some(r => r.status === 'running');
      if (!pending || Date.now() >= deadline) {
        // Keep multi-worker waits small. read returns the longer transcript.
        for (const row of rows)
          if (row.messages) {
            row.messages = row.messages
              .filter(m => m.role === 'assistant')
              .slice(-2)
              .map(m => ({ ...m, text: m.text.slice(-Math.min(8000, Math.floor(32000 / rows.length))) }));
          }
        return { ok: true, agents: rows, timedOut: pending };
      }
      await sleep(500, undefined, { signal });
    }
  }

  async function execute(args, { agent: parent, signal = new AbortController().signal, accountId, messages }) {
    let lease;
    try {
      if (
        !args ||
        !parameters.properties.action.enum.includes(args.action) ||
        Object.keys(args).some(k => !Object.hasOwn(properties, k))
      )
        return fail('Invalid subscription_agent request.');
      if (args.action === 'list') {
        const result = await service.action({ action: 'list' }, { signal });
        const selection = parent?.model?.current();
        const own = result.accounts?.find(a =>
          accountId ? a.id === accountId : getBridge().route(a) === selection?.provider || a.id === selection?.model,
        );
        // CLI diagnostics may contain account-specific information.
        const accounts = result.accounts?.map(({ note, loginUrl, ...safe }) => safe);
        return {
          ...result,
          accounts,
          self: own ? { ...keyOf(own), model: selection?.model, reasoningEffort: selection?.reasoningEffort } : null,
        };
      }
      if (['refresh', 'test'].includes(args.action)) {
        if (args.account !== undefined || args.number !== undefined)
          return fail('Use id from list for refresh or test.');
        return await service.action({ action: args.action, id: args.id }, { signal });
      }
      if (
        !parent ||
        parent.session.header?.origin === 'subagent' ||
        ctx.sandboxPolicy.resolve({ session: parent.session }).mode !== 'danger-full-access'
      )
        return fail('Full access coordinator required.');
      if (!['spawn', 'delegate'].includes(args.action)) {
        if (
          [
            'model',
            'provider',
            'number',
            'account',
            'id',
            'reasoning_effort',
            'reasoningEffort',
            'cwd',
            'fork_context',
          ].some(k => args[k] !== undefined)
        )
          return fail('Existing agents keep their DSH selection and directory.');
        return await control(args, parent, signal);
      }
      const { prompt, provider, model, number, id, cwd, name, fork_context: fork = false } = args;
      if (
        typeof prompt !== 'string' ||
        !prompt.trim() ||
        prompt.length > 70000 ||
        (provider !== undefined && !['codex', 'claude'].includes(provider)) ||
        (number !== undefined && (!Number.isSafeInteger(number) || number < 1)) ||
        (id !== undefined && (typeof id !== 'string' || !id)) ||
        (model !== undefined && (typeof model !== 'string' || !model)) ||
        (name !== undefined && (typeof name !== 'string' || !name.trim())) ||
        typeof fork !== 'boolean'
      )
        return fail('Invalid task or selector.');
      if (cwd !== undefined && (typeof cwd !== 'string' || !isAbsolute(cwd) || !(await stat(cwd)).isDirectory()))
        return fail('Invalid cwd.');
      const effort = args.reasoning_effort ?? args.reasoningEffort;
      if (
        (args.reasoning_effort !== undefined && args.reasoningEffort !== undefined) ||
        (effort !== undefined && (typeof effort !== 'string' || !effort.trim())) ||
        args.reasoning_effort === null
      )
        return fail('Invalid reasoning effort.');
      const requested = effort?.trim().toLowerCase();
      let target = id;
      if (args.account !== undefined) {
        const { accounts } = await service.action({ action: 'list' }, { signal });
        const matches = accounts.filter(a => a.name === args.account || '#' + a.number === args.account);
        if (matches.length !== 1 || (id !== undefined && matches[0].id !== id))
          return fail('Unknown or ambiguous account. Use number from list.');
        target = matches[0].id;
      }
      if ((accountId || args.action === 'spawn') && target === undefined && number === undefined)
        return fail('spawn requires an exact account from list.');
      const childId = randomUUID();
      try {
        lease = await service.reserve(
          {
            id: target,
            number,
            provider,
            model,
            reasoningEffort: requested,
            immediate: args.action === 'spawn',
            excludeId: accountId,
          },
          childId,
          signal,
        );
      } catch (error) {
        return fail(
          error.name === 'TimeoutError'
            ? 'Account busy for 180s.'
            : 'Account busy, unavailable, current coordinator, out of quota or unsupported model/effort. Check list.',
        );
      }
      const { account } = lease;
      const bridge = getBridge();
      const models = bridge.models(account);
      const selected =
        model === undefined ? (models.find(m => m.isDefault) ?? models[0]) : models.find(m => m.id === model);
      if (!selected) return fail('Model unavailable. Check list.');
      const reasoningEffort = requested ?? selected.reasoning?.defaultEffort;
      const selection = {
        provider: bridge.route(account),
        model: selected.id,
        ...(reasoningEffort ? { reasoningEffort } : {}),
      };
      const directory = cwd ?? (await ctx.workingDirectory.ensure(parent, signal));
      const title = typeof args.description === 'string' ? args.description.trim() : '';
      const label = (title || name?.trim() || 'Subagent').slice(0, 160);
      const slug = name
        ?.trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .slice(0, 32);
      let task = prompt;
      if (fork) {
        const history =
          messages ??
          (await parent.session.readEvents()).flatMap(e => {
            if (e.type === 'user/message') return [e.data];
            if (e.type === 'assistant/message') return [e.data.message];
            return [];
          });
        task = contextPrompt(history, prompt);
      }
      signal.throwIfAborted();
      if (ctx.sandboxPolicy.resolve({ session: parent.session }).mode !== 'danger-full-access')
        return fail('Full access required.');
      const activation = await ctx.subagents.startActivation({
        provider: 'subscription-cli',
        childId,
        parent,
        signal,
        label,
        delivery: 'parent',
        cwd: directory,
        ...(slug && /^[a-z]/.test(slug) && slug !== 'lead' ? { name: slug } : {}),
        prompt: [{ type: 'text', text: task }],
        agentOptions: selection,
        maxDepth: ctx.subagents.resolveMaxDepth(),
      });
      activation.result.then(lease.release, lease.release);
      lease = undefined;
      return {
        ok: true,
        childId: activation.childId,
        name: activation.name,
        messageId: activation.messageId,
        account: { ...keyOf(account), model: selected.id, reasoningEffort },
      };
    } catch {
      return fail(
        signal.aborted
          ? 'Cancelled.'
          : 'DSH operation failed. Check account, directory, unique name and subagent capacity.',
      );
    } finally {
      lease?.release();
    }
  }
  const tool = {
    name: 'subscription_agent',
    description: delegation
      ? description + ' Legacy delegate allows automatic allocation when no account is specified.'
      : 'List, refresh or test subscriptions.',
    parameters,
    output: {
      schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: true },
      render(_args, value) {
        return [{ type: 'text', text: JSON.stringify(value) }];
      },
    },
    timeoutMs: 205000,
    isConcurrencySafe: () => true,
    execute,
  };
  return {
    tool,
    progress,
    async open(agent, accountId, messages, signal) {
      const child = agent.session.header?.origin === 'subagent';
      const spec = child
        ? {
            name: 'subscription_agent',
            description:
              'Read pending instructions with inbox or send progress/questions to your DSH coordinator with report and message. send_peer requires a one-use coordinator grant and peerId.',
            inputSchema: schema({
              action: { type: 'string', enum: ['inbox', 'report', 'send_peer'] },
              message: string,
              peerId: string,
            }),
          }
        : {
            name: tool.name,
            description,
            inputSchema: schema({
              ...properties,
              action: { type: 'string', enum: properties.action.enum.filter(action => action !== 'delegate') },
            }),
          };
      return openSubscriptionMcp(
        spec,
        async (args, callSignal) => {
          if (
            ctx.agents.get(agent.id) !== agent ||
            ctx.sandboxPolicy.resolve({ session: agent.session }).mode !== 'danger-full-access'
          )
            return fail('Session unavailable.');
          if (!spec.inputSchema.properties.action.enum.includes(args?.action)) return fail('Action unavailable.');
          if (!child) return execute(args, { agent, accountId, messages, signal: callSignal });
          if (args?.action === 'inbox') return { ok: true, messages: agent.inbox.nextStep.map(text) };
          if (typeof args.message !== 'string' || !args.message.trim() || args.message.length > 16000)
            return fail('Invalid report.');
          let to = agent.session.header.parentSession;
          if (args.action === 'send_peer') {
            const permission = grants.get(agent.id);
            if (!permission || permission.expiry <= Date.now() || permission.recipient !== args.peerId)
              return fail('No peer grant.');
            grants.delete(agent.id);
            to = permission.recipient;
          }
          const messageId = await ctx.subagents.sendMessage(agent, to, [{ type: 'text', text: args.message }], {
            signal: callSignal,
          });
          return { ok: true, messageId };
        },
        signal,
      );
    },
  };
}
