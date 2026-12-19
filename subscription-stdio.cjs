// One newline-delimited MCP stream per Codex process. No profile access.
const socket = require('node:net').connect(process.argv[2]);
socket.on('error', () => process.exit(1));
process.stdout.on('error', () => socket.destroy());
socket.on('close', () => process.stdin.destroy());
process.stdin.pipe(socket).pipe(process.stdout);
