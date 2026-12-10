// npm run dev : le serveur (4850) et Vite (5176, rechargement à chaud).
import { spawn } from 'node:child_process';
const run = (cmd: string, args: string[]) => spawn(cmd, args, { stdio: 'inherit' });
const a = run('node', ['server/index.ts', '--dev']);
const b = run('npx', ['vite']);
const stop = () => { a.kill(); b.kill(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
