// La mémoire des profs : des fichiers JSON locaux, un dossier par matière (data/<matière>/).
//   profile.json   niveau par chapitre, notions, XP, série de jours
//   errors.json    le carnet d'erreurs, avec le planning de rappels (répétition espacée)
//   cards.json     les cartes de révision (système de Leitner)
//   sessions/      une séance = un fichier (transcription, événements, bilan)
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CARD_INTERVALS, ERROR_INTERVALS, addDays, levelFromXp, today, SUBJECTS,
} from '../shared/protocol.ts';
import type {
  Card, Chapter, ChapterState, ChapterView, Challenge, ErrorEntry, Profile, ProgressView, Result, SessionState, SessionSummary, SubjectId,
} from '../shared/protocol.ts';
import { TEACHERS } from '../shared/teachers.ts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = process.env.ECOLE_DATA ?? path.join(ROOT, 'data');
export const COURS = process.env.ECOLE_COURS ?? path.join(ROOT, 'cours');

const dir = (s: SubjectId, ...rest: string[]) => path.join(DATA, s, ...rest);

function readJson<T>(file: string, fallback: T): T {
  try { return JSON.parse(readFileSync(file, 'utf8')) as T; } catch { return fallback; }
}
function writeJson(file: string, value: unknown) {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2));
  renameSync(tmp, file);
}

const chaptersCache = new Map<SubjectId, Chapter[]>();
export function loadChapters(s: SubjectId): Chapter[] {
  let c = chaptersCache.get(s);
  if (!c) { c = readJson<Chapter[]>(path.join(ROOT, 'content', s, 'chapters.json'), []); chaptersCache.set(s, c); }
  return c;
}

export const normalize = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80);
const blankChapter = (): ChapterState => ({ level: null, attempts: 0, correct: 0, hints: 0, diagAsked: 0, diagFailed: 0, diagDone: false, lastSeen: null });
const blankDaily = (): Profile['daily'] => ({ date: today(), sessions: 0, correct: 0, reviews: 0, claimed: [] });

export function loadProfile(s: SubjectId): Profile {
  const p = readJson<Profile>(dir(s, 'profile.json'), {
    subject: s, chapters: {}, notions: {}, xp: 0, streak: 0, bestStreak: 0, lastDay: null, sessionsDone: 0, minutesTotal: 0, daily: blankDaily(),
  });
  for (const c of loadChapters(s)) p.chapters[c.id] ??= blankChapter();
  if (p.daily.date !== today()) p.daily = blankDaily();
  return p;
}
export const saveProfile = (p: Profile) => writeJson(dir(p.subject, 'profile.json'), p);
export const loadErrors = (s: SubjectId) => readJson<ErrorEntry[]>(dir(s, 'errors.json'), []);
const saveErrors = (s: SubjectId, e: ErrorEntry[]) => writeJson(dir(s, 'errors.json'), e);
export const loadCards = (s: SubjectId) => readJson<Card[]>(dir(s, 'cards.json'), []);
const saveCards = (s: SubjectId, c: Card[]) => writeJson(dir(s, 'cards.json'), c);

// ---------- séances ----------
export interface StoredSession {
  state: SessionState; finished: boolean; summary: SessionSummary | null;
  events: string[];                      // ce qui s'est passé, en une ligne chacun (le prof s'en sert à la place de l'historique ancien)
  pendingAsk: { notion: string; revise: string | null; chapter: string | null } | null;
  chaptersSeen: string[];
  activeMs: number; lastAt: number;      // temps réellement passé en séance (les pauses longues ne comptent pas)
}
const sessionFile = (s: SubjectId, id: string) => dir(s, 'sessions', `${id}.json`);
export const saveSession = (st: StoredSession) => writeJson(sessionFile(st.state.subject, st.state.id), st);
export function listSessions(s: SubjectId): StoredSession[] {
  const d = dir(s, 'sessions');
  if (!existsSync(d)) return [];
  return readdirSync(d).filter((f) => f.endsWith('.json')).sort()
    .map((f) => readJson<StoredSession | null>(path.join(d, f), null)).filter((x): x is StoredSession => !!x);
}
/** Une séance commencée il y a moins de 8 heures et pas finie : on la reprend. */
export function loadUnfinished(s: SubjectId): StoredSession | null {
  const open = listSessions(s).filter((x) => !x.finished && Date.now() - x.state.startedAt < 8 * 3600_000);
  return open.length ? open[open.length - 1]! : null;
}
export const summaries = (s: SubjectId): SessionSummary[] => listSessions(s).filter((x) => x.finished && x.summary).map((x) => x.summary!);

// ---------- niveau, séries, défis ----------
function touchDay(p: Profile) {
  const t = today();
  if (p.lastDay === t) return;
  p.streak = p.lastDay === addDays(t, -1) ? p.streak + 1 : 1;
  p.bestStreak = Math.max(p.bestStreak, p.streak);
  p.lastDay = t;
}

const CHALLENGES: { id: string; label: string; goal: number; xp: number; key: 'sessions' | 'correct' | 'reviews' }[] = [
  { id: 'seance', label: 'Faire une séance', goal: 1, xp: 20, key: 'sessions' },
  { id: 'reussir5', label: 'Réussir 5 questions', goal: 5, xp: 25, key: 'correct' },
  { id: 'revoir2', label: 'Réussir 2 rappels d\'erreurs', goal: 2, xp: 25, key: 'reviews' },
];
function claimChallenges(p: Profile): string[] {
  const done: string[] = [];
  for (const c of CHALLENGES) {
    if (p.daily[c.key] >= c.goal && !p.daily.claimed.includes(c.id)) { p.daily.claimed.push(c.id); p.xp += c.xp; done.push(c.label); }
  }
  return done;
}

export interface EvalInput { chapter: string | null; phase: string; result: Result; notion: string; erreur: string; revise: string | null }
export interface EvalOutcome { xpGain: number; levelUp: { level: number; title: string } | null; challengesDone: string[] }

const XP: Record<Result, number> = { juste: 10, partiel: 5, indice: 4, faux: 2 };
const FIRST_LEVEL: Record<Result, number> = { juste: 62, partiel: 48, indice: 42, faux: 25 };
const TARGET: Record<Result, number> = { juste: 100, partiel: 60, indice: 50, faux: 0 };

/** Enregistre l'évaluation d'une réponse de l'élève : niveau du chapitre, notion, carnet d'erreurs, XP. */
export function recordEval(s: SubjectId, e: EvalInput): EvalOutcome {
  const p = loadProfile(s);
  const before = levelFromXp(p.xp).level;
  const t = today();
  const ch = e.chapter ? p.chapters[e.chapter] : undefined;
  if (ch) {
    ch.attempts++; if (e.result === 'juste') ch.correct++; if (e.result === 'indice') ch.hints++;
    ch.level = ch.level === null ? FIRST_LEVEL[e.result] : Math.round(ch.level + (TARGET[e.result] - ch.level) * 0.35);
    ch.lastSeen = t;
    if (e.phase === 'diagnostic') {
      ch.diagAsked++; if (e.result === 'faux') ch.diagFailed++;
      if (ch.diagAsked >= 2 || ch.diagFailed >= 2) ch.diagDone = true;
    }
  }
  const key = normalize(e.notion);
  if (key) {
    const n = (p.notions[key] ??= { name: e.notion.slice(0, 80), chapter: e.chapter ?? '', asked: 0, correct: 0 });
    n.asked++; if (e.result === 'juste') n.correct++;
  }
  let xp = XP[e.result];
  const errors = loadErrors(s);
  const revised = e.revise ? errors.find((x) => x.id === e.revise) : undefined;
  if (revised) {
    if (e.result === 'juste') {
      revised.stage++;
      if (revised.stage >= ERROR_INTERVALS.length) revised.mastered = true;
      else revised.nextDue = addDays(t, ERROR_INTERVALS[revised.stage]!);
      p.daily.reviews++; xp += 10;
    } else if (e.result === 'faux' || e.result === 'partiel') {
      revised.stage = 0; revised.count++; revised.nextDue = addDays(t, 1);
      if (e.erreur) revised.text = e.erreur.slice(0, 300);
    }
    revised.lastDate = t;
    saveErrors(s, errors);
  } else if ((e.result === 'faux' || (e.result === 'partiel' && e.erreur)) && key) {
    const same = errors.find((x) => !x.mastered && x.chapter === (e.chapter ?? '') && normalize(x.notion) === key);
    if (same) { same.count++; same.stage = 0; same.nextDue = addDays(t, 1); same.lastDate = t; if (e.erreur) same.text = e.erreur.slice(0, 300); }
    else errors.push({ id: `E${Date.now().toString(36)}${errors.length}`, chapter: e.chapter ?? '', notion: e.notion.slice(0, 80), text: (e.erreur || 'erreur non détaillée').slice(0, 300), firstDate: t, lastDate: t, count: 1, stage: 0, nextDue: addDays(t, 1), mastered: false });
    saveErrors(s, errors);
  }
  if (e.result === 'juste') p.daily.correct++;
  p.xp += xp;
  touchDay(p);
  const challengesDone = claimChallenges(p);
  saveProfile(p);
  const after = levelFromXp(p.xp);
  return { xpGain: xp, levelUp: after.level > before ? { level: after.level, title: after.title } : null, challengesDone };
}

export function finishSessionProfile(s: SubjectId, minutes: number): { levelUp: { level: number; title: string } | null; challengesDone: string[] } {
  const p = loadProfile(s);
  const before = levelFromXp(p.xp).level;
  p.sessionsDone++; p.minutesTotal += minutes; p.daily.sessions++; p.xp += 20;
  touchDay(p);
  const challengesDone = claimChallenges(p);
  saveProfile(p);
  const after = levelFromXp(p.xp);
  return { levelUp: after.level > before ? { level: after.level, title: after.title } : null, challengesDone };
}

export const dueErrors = (s: SubjectId) => loadErrors(s).filter((x) => !x.mastered && x.nextDue <= today()).sort((a, b) => a.nextDue.localeCompare(b.nextDue));

export function chapterStatus(c: ChapterState): ChapterView['status'] {
  if (c.level === null) return 'inconnu';
  if (c.level < 40) return 'fragile';
  // « solide » demande des preuves : au moins 3 réponses, pas une seule bonne réponse
  return c.level < 70 || c.attempts < 3 ? 'en cours' : 'solide';
}

// ---------- cartes de révision ----------
export function addCard(s: SubjectId, q: string, r: string, chapter?: string): Card | null {
  const cards = loadCards(s);
  const key = normalize(q);
  if (!key || cards.some((c) => normalize(c.q) === key)) return null;
  const card: Card = { id: `C${Date.now().toString(36)}${cards.length}`, q: q.slice(0, 400), r: r.slice(0, 800), chapter: chapter ?? null, box: 0, due: today(), created: today(), reviews: 0 };
  cards.push(card); saveCards(s, cards); return card;
}
export function answerCard(s: SubjectId, id: string, ok: boolean) {
  const cards = loadCards(s);
  const c = cards.find((x) => x.id === id);
  if (!c) return;
  c.reviews++;
  c.box = ok ? Math.min(c.box + 1, CARD_INTERVALS.length - 1) : 0;
  c.due = addDays(today(), CARD_INTERVALS[c.box]!);
  saveCards(s, cards);
}
export const dueCards = (s: SubjectId) => loadCards(s).filter((c) => c.due <= today());

// ---------- la vue « suivi » ----------
function weekStart(ms: number) { const d = new Date(ms); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return today(d); }

export function progressView(s: SubjectId): ProgressView {
  const p = loadProfile(s);
  const chapters: ChapterView[] = loadChapters(s).map((c) => ({ ...c, state: p.chapters[c.id]!, status: chapterStatus(p.chapters[c.id]!) }));
  const errors = loadErrors(s);
  const hist = summaries(s);
  const weeks = new Map<string, number>();
  for (let i = 7; i >= 0; i--) weeks.set(weekStart(Date.now() - i * 7 * 86400_000), 0);
  for (const h of hist) { const w = weekStart(h.start); if (weeks.has(w)) weeks.set(w, weeks.get(w)! + 1); }
  const lv = levelFromXp(p.xp);
  const challenges: Challenge[] = CHALLENGES.map((c) => ({ id: c.id, label: c.label, goal: c.goal, xp: c.xp, progress: Math.min(p.daily[c.key], c.goal), done: p.daily.claimed.includes(c.id) }));
  return {
    subject: s, teacher: TEACHERS[s], chapters,
    errorsDue: dueErrors(s), errorsOpen: errors.filter((x) => !x.mastered).length, errorsMastered: errors.filter((x) => x.mastered).length,
    perWeek: [...weeks].map(([week, sessions]) => ({ week, sessions })),
    notions: Object.values(p.notions).map((n) => ({ ...n, rate: n.asked ? Math.round((100 * n.correct) / n.asked) : 0 })).sort((a, b) => b.asked - a.asked).slice(0, 40),
    xp: p.xp, level: lv.level, levelTitle: lv.title, xpInLevel: lv.xpInLevel, xpForNext: lv.xpForNext,
    streak: p.lastDay === today() || p.lastDay === addDays(today(), -1) ? p.streak : 0, bestStreak: p.bestStreak,
    sessionsDone: p.sessionsDone, minutesTotal: p.minutesTotal, challenges,
    lastSummary: hist.length ? hist[hist.length - 1]! : null, history: hist.slice(-10).reverse(),
    cardsDue: dueCards(s).length, cardsTotal: loadCards(s).length, unfinished: !!loadUnfinished(s),
  };
}

export function overview() {
  const out: Record<string, { level: number; levelTitle: string; due: number; unfinished: boolean; streak: number }> = {};
  for (const s of SUBJECTS) {
    const v = progressView(s);
    out[s] = { level: v.level, levelTitle: v.levelTitle, due: v.errorsDue.length + v.cardsDue, unfinished: v.unfinished, streak: v.streak };
  }
  return out;
}
