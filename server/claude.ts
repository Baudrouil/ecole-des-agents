// Un prof = un vrai appel à Claude Code, sans interface (« -p »), sans aucun outil : il ne voit que le dossier
// qu'on lui donne et répond par du texte, qu'on peut recevoir au fil de l'eau. Il tourne avec ton compte
// Claude Code (on retire toute clé API de son environnement pour ne jamais passer en facturation à l'usage).
import { spawn, execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export async function findClaude(): Promise<{ path: string; version: string } | null> {
  const home = os.homedir();
  const fromPath = (process.env.PATH ?? '').split(path.delimiter).filter(Boolean).map((d) => path.join(d, 'claude'));
  const candidates = [process.env.CLAUDE_BIN, ...fromPath, path.join(home, '.local/bin/claude'), path.join(home, '.claude/local/claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude'];
  for (const c of new Set(candidates.filter((x): x is string => !!x))) {
    if (!existsSync(c)) continue;
    try {
      const out = await new Promise<string>((res, rej) => execFile(c, ['--version'], { timeout: 15000 }, (e, o) => (e ? rej(e) : res(o))));
      return { path: c, version: out.trim().split(/\s+/)[0] ?? out.trim() };
    } catch { /* suivant */ }
  }
  return null;
}

export interface Ask { bin: string; cwd: string; prompt: string; model?: string; signal: AbortSignal; onText?: (soFar: string) => void }

/** Pose une question à Claude et rend sa réponse en texte ; `onText` reçoit le texte déjà écrit au fil de l'eau. */
export function ask({ bin, cwd, prompt, model, signal, onText }: Ask): Promise<string> {
  return new Promise((resolve, reject) => {
    const args = ['-p', '--restricted', '--tools', '', '--no-session-persistence', '--disable-slash-commands', '--setting-sources', ''];
    if (onText) args.push('--output-format', 'stream-json', '--include-partial-messages', '--verbose');
    if (model) args.push('--model', model, '--fallback-model', 'sonnet');
    const env = { ...process.env };
    delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
    const p = spawn(bin, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], signal });
    let out = ''; let err = ''; let acc = ''; let final: string | null = null; let failure: string | null = null; let buf = '';
    const line = (l: string) => {
      let o: any;
      try { o = JSON.parse(l); } catch { return; }
      if (o.type === 'stream_event' && o.event?.type === 'content_block_delta' && o.event.delta?.type === 'text_delta') {
        acc += o.event.delta.text; onText?.(acc);
      } else if (o.type === 'result') {
        if (o.is_error) failure = String(o.result ?? 'Erreur de Claude');
        else if (typeof o.result === 'string') final = o.result;
      }
    };
    p.stdout.on('data', (b: Buffer) => {
      if (!onText) { out += b.toString(); return; }
      buf += b.toString();
      let i: number;
      while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); }
    });
    p.stderr.on('data', (b: Buffer) => { err = (err + b.toString()).slice(-2000); });
    p.on('error', (e) => reject(e));
    p.on('close', (code) => {
      if (onText && buf.trim()) line(buf);
      const text = (onText ? (final ?? acc) : out).trim();
      if (failure) reject(new Error(failure));
      else if (code === 0 && text) resolve(text);
      else reject(new Error(err.trim().split('\n').filter((l) => !/^Warning:/.test(l)).pop() || `Claude s'est arrêté (code ${code})`));
    });
    p.stdin.on('error', () => { /* déjà parti */ });
    p.stdin.end(prompt);
  });
}
