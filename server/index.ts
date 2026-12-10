// Le pont entre l'école (le navigateur) et Claude Code. Il sert l'école compilée (dossier dist/), ouvre une connexion
// WebSocket sur /ws et quelques routes /api (cours, exécution de code). Il n'écoute que sur ton ordinateur (127.0.0.1)
// et refuse toute page qui ne vient pas de l'école elle-même : un site web ne peut pas lancer une séance à ta place.
//   node server/index.ts           l'école sur http://localhost:4850
//   node server/index.ts --open    … et l'ouvre dans le navigateur
//   node server/index.ts --dev     seulement le pont (l'école est servie par Vite, port 5176)
import { execFile } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { isSubject } from '../shared/protocol.ts';
import type { ClientMsg, ServerMsg, SubjectId } from '../shared/protocol.ts';
import { TEACHERS } from '../shared/teachers.ts';
import { findClaude } from './claude.ts';
import { MAX_UPLOAD, deleteCourse, listCourses, safeName, saveCourse } from './courses.ts';
import { runCode } from './exec.ts';
import { ROOT, addCard, answerCard, dueCards, loadCards, loadUnfinished, overview, progressView } from './memory.ts';
import { Session } from './session.ts';

const DIST = path.join(ROOT, 'dist');
const args = new Set(process.argv.slice(2));
const DEV = args.has('--dev');
const PORT = Number(process.env.PORT ?? 4850);
const HOST = '127.0.0.1';
const DEV_PORT = 5176;

const CSP = ["default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
  `connect-src 'self' ws://localhost:${PORT} ws://127.0.0.1:${PORT}`, "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'"].join('; ');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon' };
const allowed = new Set([`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`, ...(DEV ? [`http://localhost:${DEV_PORT}`, `http://127.0.0.1:${DEV_PORT}`] : [])]);

const claude = await findClaude();
const BUILD = (() => { try { return String(Math.round(statSync(path.join(DIST, 'index.html')).mtimeMs)); } catch { return 'dev'; } })();
const clients = new Set<WebSocket>();
const broadcast = (m: ServerMsg) => { const s = JSON.stringify(m); for (const c of clients) if (c.readyState === c.OPEN) c.send(s); };

let session: Session | null = null; // une seule séance à la fois

const json = (res: http.ServerResponse, code: number, body: unknown) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }).end(JSON.stringify(body)); };
function readBody(req: http.IncomingMessage, max: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const parts: Buffer[] = []; let n = 0;
    req.on('data', (b: Buffer) => { n += b.length; if (n > max) { reject(new Error('Fichier trop gros')); req.destroy(); } else parts.push(b); });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}

async function api(req: http.IncomingMessage, res: http.ServerResponse, url: URL) {
  // Les routes /api ne répondent qu'à l'école elle-même (même origine), jamais à un autre site.
  const origin = req.headers.origin;
  if (req.method !== 'GET' && (!origin || !allowed.has(origin))) return json(res, 403, { error: 'Origine refusée' });
  if (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(String(req.headers['sec-fetch-site'])) && !DEV) return json(res, 403, { error: 'Origine refusée' });
  const parts = url.pathname.split('/').filter(Boolean); // api, cours, <matière>
  if (parts[1] === 'cours' && isSubject(parts[2])) {
    const s = parts[2] as SubjectId;
    if (req.method === 'GET') return json(res, 200, { files: await listCourses(s) });
    if (req.method === 'POST') {
      const name = safeName(url.searchParams.get('name') ?? '');
      if (!name) return json(res, 400, { error: 'Fichier non pris en charge (PDF, .md ou .txt).' });
      try { await saveCourse(s, name, await readBody(req, MAX_UPLOAD)); } catch (e) { return json(res, 413, { error: e instanceof Error ? e.message : 'Échec' }); }
      const files = await listCourses(s); broadcast({ type: 'courses', subject: s, files });
      return json(res, 200, { files });
    }
    if (req.method === 'DELETE') {
      await deleteCourse(s, url.searchParams.get('name') ?? '');
      const files = await listCourses(s); broadcast({ type: 'courses', subject: s, files });
      return json(res, 200, { files });
    }
  }
  if (parts[1] === 'run' && req.method === 'POST') {
    try {
      const body = JSON.parse((await readBody(req, 60_000)).toString());
      if ((body.lang !== 'python' && body.lang !== 'sql') || typeof body.code !== 'string') return json(res, 400, { error: 'Requête invalide' });
      return json(res, 200, await runCode(body.lang, body.code));
    } catch { return json(res, 400, { error: 'Requête invalide' }); }
  }
  return json(res, 404, { error: 'Introuvable' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (DEV) { res.writeHead(404).end(`Mode développement : l'école est sur http://localhost:${DEV_PORT}`); return; }
    let file = path.normalize(path.join(DIST, decodeURIComponent(url.pathname)));
    if (file !== DIST && !file.startsWith(DIST + path.sep)) { res.writeHead(403).end(); return; }
    if (!existsSync(file) || file === DIST || file.endsWith(path.sep)) file = path.join(DIST, 'index.html');
    const ext = path.extname(file);
    res.writeHead(200, { 'Content-Type': TYPES[ext] ?? 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff', ...(ext === '.html' ? { 'Content-Security-Policy': CSP } : {}) });
    res.end(await readFile(file));
  } catch { if (!res.headersSent) res.writeHead(500).end('L’école n’est pas compilée : lance « npm start ».'); }
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 100_000 });
server.on('upgrade', (req, socket, head) => {
  if (new URL(req.url ?? '/', 'http://x').pathname !== '/ws' || !allowed.has(req.headers.origin ?? '')) { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

function hello(): ServerMsg {
  return { type: 'hello', claude: claude?.version ?? null, build: BUILD, teachers: Object.values(TEACHERS), overview: overview() };
}

wss.on('connection', (ws) => {
  clients.add(ws);
  ws.on('close', () => clients.delete(ws));
  const send = (m: ServerMsg) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(m));
  send(hello());
  if (session && !session.finished) send({ type: 'session', session: { ...session.st.state, resumed: true } });
  ws.on('message', async (data) => {
    let m: ClientMsg;
    try { m = JSON.parse(String(data)); } catch { return; }
    try {
      switch (m.type) {
        case 'start': {
          if (!isSubject(m.subject)) return;
          if (!claude) { send({ type: 'error', message: 'Claude Code est introuvable : installe-le et connecte-toi, puis relance l’école.' }); return; }
          if (session?.isBusy) { send({ type: 'error', message: 'Le prof est en train de répondre.' }); return; }
          if (session && !session.finished && session.subject === m.subject && !m.fresh) { broadcast({ type: 'session', session: { ...session.st.state, resumed: true } }); return; }
          const stored = !m.fresh ? loadUnfinished(m.subject) : null;
          if (stored) {
            session = new Session(claude.path, stored, broadcast);
            broadcast({ type: 'session', session: { ...stored.state, resumed: true } });
          } else {
            session = Session.create(claude.path, m.subject, broadcast);
            broadcast({ type: 'session', session: session.st.state });
            void session.open();
          }
          return;
        }
        case 'say': if (session && typeof m.text === 'string' && m.text.trim()) void session.say(m.text.trim().slice(0, 6000)); return;
        case 'flag': void session?.flag(); return;
        case 'end': void session?.end(); return;
        case 'stop': session?.stop(); return;
        case 'progress': if (isSubject(m.subject)) send({ type: 'progress', progress: progressView(m.subject) }); return;
        case 'cards': if (isSubject(m.subject)) send({ type: 'cards', subject: m.subject, due: dueCards(m.subject), total: loadCards(m.subject).length }); return;
        case 'cardAdd': if (isSubject(m.subject) && typeof m.q === 'string' && typeof m.r === 'string') { addCard(m.subject, m.q, m.r, m.chapter); send({ type: 'cards', subject: m.subject, due: dueCards(m.subject), total: loadCards(m.subject).length }); } return;
        case 'cardAnswer': if (isSubject(m.subject)) { answerCard(m.subject, String(m.id), !!m.ok); send({ type: 'cards', subject: m.subject, due: dueCards(m.subject), total: loadCards(m.subject).length }); } return;
        case 'courses': if (isSubject(m.subject)) send({ type: 'courses', subject: m.subject, files: await listCourses(m.subject) }); return;
      }
    } catch (e) { send({ type: 'error', message: e instanceof Error ? e.message : String(e) }); }
  });
});

server.listen(PORT, HOST, () => {
  const url = `http://localhost:${PORT}`;
  console.log(`L'École des agents : ${DEV ? `pont sur ${HOST}:${PORT} (l'école : http://localhost:${DEV_PORT})` : url}`);
  console.log(claude ? `Claude Code ${claude.version}` : 'Claude Code introuvable : installe-le et connecte-toi.');
  if (args.has('--open') && !DEV) execFile('open', [url], () => {});
});
