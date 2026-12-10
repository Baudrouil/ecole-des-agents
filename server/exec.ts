// Exécuter le code du tableau (Python et SQL) sur ton Mac, seulement quand TU cliques sur « Exécuter ».
// Précautions : Python en mode isolé (-I), dossier temporaire vide, 8 secondes maximum, sortie limitée,
// et sur macOS un bac à sable (sandbox-exec) qui interdit le réseau et l'écriture hors du dossier temporaire.
import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const LIMIT = 20_000;
const TIMEOUT = 8000;
const SANDBOX = '/usr/bin/sandbox-exec';

/** Le vrai Python (sur Mac, /usr/bin/python3 n'est qu'un raccourci qui veut écrire un cache : le bac à sable le refuserait). */
let python: Promise<string> | null = null;
function findPython(): Promise<string> {
  python ??= new Promise((resolve) => {
    const fallback = ['/opt/homebrew/bin/python3', '/usr/local/bin/python3', '/usr/bin/python3'].find((p) => existsSync(p)) ?? 'python3';
    if (process.platform !== 'darwin') return resolve(fallback);
    execFile('/usr/bin/xcrun', ['-f', 'python3'], { timeout: 10_000 }, (e, out) => resolve(!e && out.trim() && existsSync(out.trim()) ? out.trim() : fallback));
  });
  return python;
}

const SQL_RUNNER = `
import sqlite3, sys
db = sqlite3.connect(':memory:')
script = sys.stdin.read()
buf = ''
for line in script.splitlines(keepends=True):
    buf += line
    if sqlite3.complete_statement(buf):
        stmt, buf = buf, ''
        cur = db.execute(stmt)
        if cur.description:
            head = [d[0] for d in cur.description]
            rows = cur.fetchall()
            print(' | '.join(head))
            print('-' * max(3, len(' | '.join(head))))
            for r in rows: print(' | '.join(str(x) for x in r))
            print('(%d ligne%s)' % (len(rows), 's' if len(rows) > 1 else ''))
if buf.strip():
    cur = db.execute(buf)
    if cur.description:
        for r in cur.fetchall(): print(r)
db.commit()
`;

export async function runCode(lang: 'python' | 'sql', code: string): Promise<{ output: string; ok: boolean; timedOut: boolean }> {
  if (code.length > 20_000) return { output: 'Code trop long.', ok: false, timedOut: false };
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'ecole-run-'));
  try {
    const py = ['-I', '-B', ...(lang === 'sql' ? ['-c', SQL_RUNNER] : ['-'])];
    let cmd = await findPython(); let args = py;
    if (process.platform === 'darwin' && existsSync(SANDBOX)) {
      const real = await import('node:fs/promises').then((f) => f.realpath(tmp));
      const profile = `(version 1)(allow default)(deny network*)(deny file-write* (require-not (require-any (subpath "${real}") (literal "/dev/null") (literal "/dev/dtracehelper"))))`;
      args = ['-p', profile, cmd, ...py]; cmd = SANDBOX;
    }
    return await new Promise((resolve) => {
      const p = spawn(cmd, args, { cwd: tmp, env: { PATH: '/usr/bin:/bin', LANG: 'en_US.UTF-8', PYTHONIOENCODING: 'utf-8', HOME: tmp }, stdio: ['pipe', 'pipe', 'pipe'] });
      let out = ''; let timedOut = false;
      const add = (b: Buffer) => { if (out.length < LIMIT) out += b.toString(); };
      p.stdout.on('data', add); p.stderr.on('data', add);
      const timer = setTimeout(() => { timedOut = true; p.kill('SIGKILL'); }, TIMEOUT);
      p.on('error', (e) => { clearTimeout(timer); resolve({ output: `Impossible de lancer Python : ${e.message}`, ok: false, timedOut: false }); });
      p.on('close', (c) => {
        clearTimeout(timer);
        let output = out.length >= LIMIT ? out.slice(0, LIMIT) + '\n… (sortie coupée)' : out;
        if (timedOut) output += '\n⏱ Arrêté : plus de 8 secondes (boucle infinie ?).';
        resolve({ output: output.trim() || '(rien affiché)', ok: c === 0 && !timedOut, timedOut });
      });
      p.stdin.on('error', () => {});
      p.stdin.end(lang === 'sql' ? code : code);
    });
  } finally { await rm(tmp, { recursive: true, force: true }).catch(() => {}); }
}
