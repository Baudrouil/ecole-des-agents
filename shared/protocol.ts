// Tout ce que le serveur et le navigateur se disent, et les types de la mémoire des profs.

export type SubjectId = 'maths' | 'nsi' | 'anglais';
export const SUBJECTS: SubjectId[] = ['maths', 'nsi', 'anglais'];
export const isSubject = (s: unknown): s is SubjectId => typeof s === 'string' && (SUBJECTS as string[]).includes(s);

export interface TeacherInfo {
  id: SubjectId; name: string; subject: string; title: string; tagline: string;
  color: string; accent: string; lang: string; // lang : langue de la voix (fr-FR, en-US)
}

export interface Chapter { id: string; title: string; weight: number; keypoints: string[] }

export type Phase = 'accueil' | 'diagnostic' | 'explication' | 'pratique' | 'erreurs' | 'bilan' | 'fini';
export const PHASE_LABEL: Record<Phase, string> = {
  accueil: 'Accueil', diagnostic: 'Diagnostic', explication: 'Explication', pratique: 'Pratique', erreurs: 'Retour sur erreurs', bilan: 'Bilan', fini: 'Terminé',
};
/** Ce que le prof a le droit de faire ensuite : c'est le serveur qui mène la séance. */
export const NEXT_PHASES: Record<Phase, Phase[]> = {
  accueil: ['accueil', 'diagnostic', 'explication', 'pratique', 'erreurs'],
  diagnostic: ['diagnostic', 'explication', 'pratique', 'erreurs', 'bilan'],
  explication: ['explication', 'pratique', 'diagnostic', 'bilan'],
  pratique: ['pratique', 'explication', 'erreurs', 'diagnostic', 'bilan'],
  erreurs: ['erreurs', 'pratique', 'explication', 'diagnostic', 'bilan'],
  bilan: ['bilan', 'fini'],
  fini: ['fini'],
};

export type Result = 'juste' | 'faux' | 'partiel' | 'indice';

export interface ChapterState {
  level: number | null;      // 0 à 100, null tant qu'on ne sait rien
  attempts: number; correct: number; hints: number;
  diagAsked: number; diagFailed: number; diagDone: boolean;
  lastSeen: string | null;   // jour AAAA-MM-JJ
}
export interface NotionStat { name: string; chapter: string; asked: number; correct: number }
export interface Daily { date: string; sessions: number; correct: number; reviews: number; claimed: string[] }
export interface Profile {
  subject: SubjectId;
  chapters: Record<string, ChapterState>;
  notions: Record<string, NotionStat>;
  xp: number; streak: number; bestStreak: number; lastDay: string | null;
  sessionsDone: number; minutesTotal: number;
  daily: Daily;
}
export interface ErrorEntry {
  id: string; chapter: string; notion: string; text: string;
  firstDate: string; lastDate: string; count: number;
  stage: number;       // position dans les intervalles de rappel
  nextDue: string;     // jour AAAA-MM-JJ
  mastered: boolean;
}
export interface Card { id: string; q: string; r: string; chapter: string | null; box: number; due: string; created: string; reviews: number }

export interface ChatMsg {
  role: 'teacher' | 'student'; text: string; at: number;
  meta?: { phase?: Phase; chapter?: string; result?: Result; notion?: string; xp?: number; flagged?: boolean };
}
export interface SessionSummary {
  id: string; subject: SubjectId; start: number; end: number; minutes: number;
  resume: string; appris: string[]; afaire: string[]; prochaine: string; faibles: string[];
  asked: number; correct: number; xp: number; chapters: string[];
}
export interface SessionState {
  id: string; subject: SubjectId; phase: Phase; chapter: string | null; startedAt: number; targetMin: number; resumed: boolean;
  messages: ChatMsg[]; asked: number; correct: number; xp: number;
}

export interface ChapterView extends Chapter { state: ChapterState; status: 'inconnu' | 'fragile' | 'en cours' | 'solide' }
export interface Challenge { id: string; label: string; done: boolean; progress: number; goal: number; xp: number }
export interface ProgressView {
  subject: SubjectId; teacher: TeacherInfo;
  chapters: ChapterView[];
  errorsDue: ErrorEntry[]; errorsOpen: number; errorsMastered: number;
  perWeek: { week: string; sessions: number }[];
  notions: { name: string; chapter: string; asked: number; correct: number; rate: number }[];
  xp: number; level: number; levelTitle: string; xpInLevel: number; xpForNext: number;
  streak: number; bestStreak: number; sessionsDone: number; minutesTotal: number;
  challenges: Challenge[];
  lastSummary: SessionSummary | null;
  history: SessionSummary[];
  cardsDue: number; cardsTotal: number;
  unfinished: boolean;
}
export interface CourseFile { name: string; size: number; chunks: number; kind: string }

export type ServerMsg =
  | { type: 'hello'; claude: string | null; build: string; teachers: TeacherInfo[]; overview: Record<string, { level: number; levelTitle: string; due: number; unfinished: boolean; streak: number }> }
  | { type: 'session'; session: SessionState }
  | { type: 'thinking' }
  | { type: 'stream'; text: string }
  | { type: 'teacher'; msg: ChatMsg; phase: Phase; chapter: string | null; asked: number; correct: number; xp: number; levelUp?: { level: number; title: string } | null; challengesDone?: string[] }
  | { type: 'finished'; summary: SessionSummary; levelUp?: { level: number; title: string } | null; challengesDone?: string[] }
  | { type: 'progress'; progress: ProgressView }
  | { type: 'cards'; subject: SubjectId; due: Card[]; total: number }
  | { type: 'courses'; subject: SubjectId; files: CourseFile[] }
  | { type: 'error'; message: string; restore?: string };

export type ClientMsg =
  | { type: 'start'; subject: SubjectId; fresh?: boolean }
  | { type: 'say'; text: string }
  | { type: 'flag' }
  | { type: 'end' }
  | { type: 'stop' }
  | { type: 'progress'; subject: SubjectId }
  | { type: 'cards'; subject: SubjectId }
  | { type: 'cardAdd'; subject: SubjectId; q: string; r: string; chapter?: string }
  | { type: 'cardAnswer'; subject: SubjectId; id: string; ok: boolean }
  | { type: 'courses'; subject: SubjectId };

/** Niveaux du joueur : le XP vient des bonnes réponses, des séances terminées et des rappels réussis. */
export const LEVEL_TITLES = ['Recrue', 'Initié', 'Opérateur', 'Technicien', 'Analyste', 'Ingénieur', 'Architecte', 'Maître', 'Légende'];
export function levelFromXp(xp: number) {
  let level = 1; let need = 60; let rest = xp;
  while (rest >= need) { rest -= need; level++; need = Math.round(need * 1.35); }
  return { level, title: LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)]!, xpInLevel: rest, xpForNext: need };
}

/** Intervalles de rappel des erreurs, en jours (répétition espacée). */
export const ERROR_INTERVALS = [1, 3, 7, 14, 30];
/** Intervalles des cartes de révision, en jours, selon la boîte (système de Leitner). */
export const CARD_INTERVALS = [0, 1, 3, 7, 14, 30];

export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return today(new Date(y, m - 1, d + n));
}
