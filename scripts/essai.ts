// Essai en ligne de commande : une vraie séance (appels à Claude) dans un dossier de données temporaire.
//   node scripts/essai.ts maths "réponse 1" "réponse 2" ...
import os from 'node:os'; import path from 'node:path'; import { mkdtempSync } from 'node:fs';
process.env.ECOLE_DATA ??= mkdtempSync(path.join(os.tmpdir(), 'ecole-essai-'));
const { findClaude } = await import('../server/claude.ts');
const { Session } = await import('../server/session.ts');
const [subject, ...replies] = process.argv.slice(2);
const claude = await findClaude(); if (!claude) throw new Error('Claude introuvable');
let done: (() => void) | null = null;
const wait = () => new Promise<void>((r) => { done = r; });
const s = Session.create(claude.path, (subject ?? 'maths') as any, (m) => {
  if (m.type === 'teacher') { console.log(`\n── ${m.phase} / ${m.chapter} (xp ${m.xp}, ${m.correct}/${m.asked})\n${m.msg.text}\n`); console.log('   méta:', JSON.stringify(m.msg.meta)); done?.(); }
  if (m.type === 'error') { console.log('ERREUR', m.message); done?.(); }
  if (m.type === 'finished') { console.log('\n== BILAN', JSON.stringify(m.summary, null, 1)); done?.(); }
});
let w = wait(); void s.open(); await w;
for (const r of replies) { console.log(`\n>> Élève : ${r}`); w = wait(); void s.say(r); await w; }
if (process.env.FIN) { w = wait(); void s.end(); await w; if (!s.finished) await wait(); }
console.log('\ndata :', process.env.ECOLE_DATA);
