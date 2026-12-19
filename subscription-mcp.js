import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executable } from './cli.js';

// The CLI starts a transport only. Authority, account selection and all DSH
// objects stay in the host, bound to this exact adapter invocation.
export async function openSubscriptionMcp(tool, execute, signal) {
  const command = process.versions.electron ? await executable('node') : process.execPath;
  if (!command) throw new Error('dsh_subscription requires Node.js on PATH.');
  // macOS sockaddr_un paths are short. mkdtemp creates a private 0700 directory.
  const dir = process.platform === 'win32' ? undefined : await mkdtemp('/tmp/dsh-sub-');
  const address = dir ? join(dir, 'rpc') : '\\\\.\\pipe\\dsh-sub-' + randomUUID();
  const sockets = new Set();
  const server = createServer(socket => {
    // One relay owns the entire turn. Retire the address on acceptance.
    server.close();
    sockets.add(socket);
    const calls = new Map();
    socket.on('error', () => socket.destroy());
    socket.on('close', () => {
      sockets.delete(socket);
      for (const controller of calls.values()) controller.abort();
    });
    let pending = '';
    socket.setEncoding('utf8');
    socket.on('data', chunk => {
      pending += chunk;
      let end;
      while ((end = pending.indexOf('\n')) >= 0) {
        if (end > 512_000) return socket.destroy();
        const line = pending.slice(0, end);
        pending = pending.slice(end + 1);
        let msg;
        try {
          msg = JSON.parse(line);
        } catch {
          return socket.destroy();
        }
        if (!msg || msg.jsonrpc !== '2.0') return socket.destroy();
        void dispatch(msg).catch(() => socket.destroy());
      }
      if (pending.length > 512_000) socket.destroy();
    });
    async function dispatch({ id, method, params }) {
      if (method === 'notifications/cancelled') calls.get(params?.requestId)?.abort();
      if (id == null) return;
      const send = body => {
        if (!socket.destroyed) socket.write(JSON.stringify({ jsonrpc: '2.0', id, ...body }) + '\n');
      };
      if (method === 'initialize')
        return send({
          result: {
            protocolVersion: params?.protocolVersion ?? '2025-06-18',
            capabilities: { tools: {} },
            serverInfo: { name: 'dsh_subscription', version: '1.0.0' },
          },
        });
      if (method === 'ping') return send({ result: {} });
      if (method === 'tools/list') return send({ result: { tools: [tool] } });
      if (method !== 'tools/call' || params?.name !== tool.name)
        return send({ error: { code: -32601, message: 'Unknown method or tool' } });
      if (calls.size >= 32 || calls.has(id))
        return send({ error: { code: -32600, message: 'Busy or duplicate request' } });
      const controller = new AbortController();
      calls.set(id, controller);
      let value;
      try {
        value = await execute(params.arguments, AbortSignal.any([signal, controller.signal]));
      } catch {
        value = { ok: false, error: 'Subscription request failed or cancelled.' };
      } finally {
        calls.delete(id);
      }
      send({ result: { content: [{ type: 'text', text: JSON.stringify(value) }], isError: !value.ok } });
    }
  });
  server.maxConnections = 1;
  async function close() {
    for (const socket of sockets) socket.destroy();
    if (server.listening) await new Promise(resolve => server.close(resolve));
    if (dir) await rm(dir, { recursive: true, force: true });
  }
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(address, resolve);
    });
    signal.throwIfAborted();
    return {
      config: { command, args: [fileURLToPath(new URL('./subscription-stdio.cjs', import.meta.url)), address] },
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}
