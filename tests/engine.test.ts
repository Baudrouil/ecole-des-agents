// Tests du moteur : ligne de contrôle, mémoire (niveau, carnet d'erreurs, rappels espacés), recherche dans les cours, exécution de code.
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

const tmp = mkdtempSync(path.join(os.tmpdir(), 'ecole-test-'));
process.env.ECOLE_DATA = path.join(tmp, 'data');
process.env.ECOLE_COURS = path.join(tmp, 'cours');

const { visible, parseControl } = await import('../server/session.ts');
const mem = await import('../server/memory.ts');
const { searchCourses, listCourses } = await import('../server/courses.ts');
const { runCode } = await import('../server/exec.ts');
const { today, addDays, levelFromXp } = await import('../shared/protocol.ts');

test('la ligne de contrôle est cachée, même à moitié écrite', () => {
  assert.equal(visible('Bonjour <etat>{"phase":"x"}</etat>'), 'Bonjour');
  assert.equal(visible('Bonjour <eta'), 'Bonjour');
  assert.equal(visible('Si x < 3 alors'), 'Si x < 3 alors');
});
test('la ligne de contrôle se lit, même abîmée', () => {
  assert.deepEqual(parseControl('Salut\n<etat>{"phase":"pratique","chapter":"suites"}</etat>'), { phase: 'pratique', chapter: 'suites' });
  assert.deepEqual(parseControl('<etat>```json\n{"phase":"bilan"}\n```</etat>'), { phase: 'bilan' });
  assert.equal(parseControl('pas de contrôle'), null);
  assert.equal(parseControl('<etat>n importe quoi</etat>'), null);
});

test('un chapitre monte avec les bonnes réponses et descend avec les fausses', () => {
  const ev = (result: any) => mem.recordEval('maths', { chapter: 'suites', phase: 'pratique', result, notion: 'raisonnement par récurrence', erreur: result === 'faux' ? 'oubli de l\'initialisation' : '', revise: null });
  ev('faux');
  let p = mem.loadProfile('maths');
  assert.equal(p.chapters.suites!.level, 25);
  ev('juste'); ev('juste'); ev('juste');
  p = mem.loadProfile('maths');
  assert.ok(p.chapters.suites!.level! > 60, `niveau ${p.chapters.suites!.level}`);
  assert.equal(p.chapters.suites!.attempts, 4);
  assert.equal(p.notions['raisonnement par recurrence']!.asked, 4);
});

test('une erreur entre au carnet, puis monte les paliers de rappel et finit maîtrisée', () => {
  const errs = mem.loadErrors('maths');
  assert.equal(errs.length, 1);
  const id = errs[0]!.id;
  assert.equal(errs[0]!.nextDue, addDays(today(), 1));
  const review = (result: any) => mem.recordEval('maths', { chapter: 'suites', phase: 'erreurs', result, notion: 'raisonnement par récurrence', erreur: '', revise: id });
  review('juste'); // 1 jour -> 3 jours
  assert.equal(mem.loadErrors('maths')[0]!.nextDue, addDays(today(), 3));
  review('faux');  // retour au début
  assert.equal(mem.loadErrors('maths')[0]!.stage, 0);
  for (let i = 0; i < 5; i++) review('juste');
  assert.equal(mem.loadErrors('maths')[0]!.mastered, true);
});

test('la même erreur répétée ne crée pas de doublon', () => {
  const ev = () => mem.recordEval('nsi', { chapter: 'recursivite', phase: 'pratique', result: 'faux', notion: 'cas de base', erreur: 'pas de cas de base', revise: null });
  ev(); ev();
  const e = mem.loadErrors('nsi');
  assert.equal(e.length, 1); assert.equal(e[0]!.count, 2);
});

test('le diagnostic d\'un chapitre se ferme après 2 questions', () => {
  const ev = (r: any) => mem.recordEval('anglais', { chapter: 'pitch', phase: 'diagnostic', result: r, notion: 'structure', erreur: '', revise: null });
  ev('juste'); assert.equal(mem.loadProfile('anglais').chapters.pitch!.diagDone, false);
  ev('juste'); assert.equal(mem.loadProfile('anglais').chapters.pitch!.diagDone, true);
});

test('les cartes suivent les boîtes de Leitner', () => {
  const c = mem.addCard('maths', 'Dérivée de ln(u) ?', "u'/u")!;
  assert.equal(mem.addCard('maths', 'derivee de ln(u)', 'doublon'), null);
  mem.answerCard('maths', c.id, true);
  assert.equal(mem.loadCards('maths')[0]!.due, addDays(today(), 1));
  mem.answerCard('maths', c.id, false);
  assert.equal(mem.loadCards('maths')[0]!.box, 0);
});

test('le niveau du joueur augmente avec le XP', () => {
  assert.equal(levelFromXp(0).level, 1);
  assert.ok(levelFromXp(500).level > levelFromXp(100).level);
});

test('un chapitre n\'est « solide » qu\'avec des preuves (3 réponses minimum)', () => {
  assert.equal(mem.chapterStatus({ level: 80, attempts: 1, correct: 1, hints: 0, diagAsked: 0, diagFailed: 0, diagDone: false, lastSeen: null }), 'en cours');
  assert.equal(mem.chapterStatus({ level: 80, attempts: 4, correct: 4, hints: 0, diagAsked: 0, diagFailed: 0, diagDone: false, lastSeen: null }), 'solide');
  assert.equal(mem.chapterStatus({ level: 30, attempts: 4, correct: 1, hints: 0, diagAsked: 0, diagFailed: 0, diagDone: false, lastSeen: null }), 'fragile');
});

test('la vue de suivi se construit', () => {
  const v = mem.progressView('maths');
  assert.equal(v.chapters.length, 11);
  assert.ok(v.xp > 0); assert.equal(v.perWeek.length, 8);
});

test('les cours déposés sont retrouvés par la question', async () => {
  mkdirSync(path.join(process.env.ECOLE_COURS!, 'maths'), { recursive: true });
  writeFileSync(path.join(process.env.ECOLE_COURS!, 'maths', 'derivation.md'),
    'La dérivée d\'une fonction composée u(v(x)) est v\'(x) × u\'(v(x)). Exemple : la dérivée de ln(2x) est 1/x.\n\nLe théorème des valeurs intermédiaires garantit une solution pour une fonction continue.');
  assert.equal((await listCourses('maths')).length, 1);
  const r = await searchCourses('maths', 'dérivée fonction composée', 2);
  assert.ok(r.length >= 1 && r[0]!.file === 'derivation.md');
  assert.deepEqual(await searchCourses('nsi', 'tri fusion'), []);
});

test('le code Python s\'exécute, et ne peut ni tourner sans fin ni sortir sur le réseau', async () => {
  const ok = await runCode('python', 'print(sum(range(5)))');
  assert.equal(ok.output, '10'); assert.equal(ok.ok, true);
  const err = await runCode('python', '1/0');
  assert.equal(err.ok, false); assert.match(err.output, /ZeroDivisionError/);
  const net = await runCode('python', 'import urllib.request\nurllib.request.urlopen("http://example.com", timeout=3)');
  assert.equal(net.ok, false);
  const wr = await runCode('python', 'open("/Users/Shared/ecole-intrus.txt","w").write("x")');
  assert.equal(wr.ok, false);
});
test('le SQL s\'exécute sur une base temporaire', async () => {
  const r = await runCode('sql', 'CREATE TABLE e(nom TEXT, n INT);\nINSERT INTO e VALUES ("Léa", 17),("Tom", 15);\nSELECT nom FROM e WHERE n > 16;');
  assert.equal(r.ok, true); assert.match(r.output, /Léa/); assert.doesNotMatch(r.output, /Tom/);
});
