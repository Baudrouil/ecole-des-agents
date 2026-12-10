// Une séance : c'est le serveur qui la mène (phases, temps, carnet d'erreurs), pas le modèle.
// Chaque tour = un appel à Claude sans mémoire : le serveur reconstruit à chaque fois le prompt
// (personnalité du prof, règles, état de la séance, mémoire, extraits de tes cours, derniers échanges).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { NEXT_PHASES, PHASE_LABEL } from '../shared/protocol.ts';
import type { ChatMsg, Phase, Result, ServerMsg, SessionSummary, SubjectId } from '../shared/protocol.ts';
import { TEACHERS } from '../shared/teachers.ts';
import { ask } from './claude.ts';
import { searchCourses } from './courses.ts';
import {
  ROOT, chapterStatus, dueErrors, finishSessionProfile, loadChapters, loadProfile, recordEval, saveSession, summaries,
  type EvalInput, type StoredSession,
} from './memory.ts';
import { PHASES, RULES } from './rules.ts';

const TARGET_MIN = Number(process.env.ECOLE_SEANCE_MIN ?? 30);
const HISTORY = 12;
const readText = (f: string) => { try { return readFileSync(path.join(ROOT, f), 'utf8').trim(); } catch { return ''; } };
const studentName = () => readText('teachers/_eleve.local.md').match(/^PRÉNOM\s*:\s*(.+)$/m)?.[1].trim() || 'l\'élève';
const studentLabel = () => { const n = studentName(); return n[0].toUpperCase() + n.slice(1); };
const fillName = (t: string) => t.replaceAll('{{PRENOM}}', studentName());
const modelFor = (s: SubjectId) => process.env[`ECOLE_MODEL_${s.toUpperCase()}`] ?? process.env.ECOLE_MODEL ?? (s === 'maths' ? 'opus' : 'sonnet');

const isPhase = (x: unknown): x is Phase => typeof x === 'string' && x in NEXT_PHASES;
const RESULTS = ['juste', 'faux', 'partiel', 'indice'];

export interface Control { phase?: unknown; chapter?: unknown; eval?: any; ask?: any }

/** Le texte que l'élève voit : tout sauf la ligne de contrôle (même pendant qu'elle s'écrit). */
export function visible(t: string): string {
  const i = t.indexOf('<etat>');
  let v = i >= 0 ? t.slice(0, i) : t;
  const m = v.match(/<(e(t(a(t)?)?)?)?$/);
  if (m) v = v.slice(0, m.index);
  return v.trimEnd();
}
export function parseControl(t: string): Control | null {
  const m = t.match(/<etat>\s*([\s\S]*?)\s*(?:<\/etat>|$)/);
  if (!m) return null;
  let raw = m[1]!.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const a = raw.indexOf('{'); const b = raw.lastIndexOf('}');
  if (a < 0 || b < a) return null;
  raw = raw.slice(a, b + 1);
  try { const o = JSON.parse(raw); return o && typeof o === 'object' ? o : null; } catch { return null; }
}

export class Session {
  private busy = false;
  private abort: AbortController | null = null;
  private bin: string; st: StoredSession; private emit: (m: ServerMsg) => void;
  constructor(bin: string, st: StoredSession, emit: (m: ServerMsg) => void) { this.bin = bin; this.st = st; this.emit = emit; }

  static create(bin: string, subject: SubjectId, emit: (m: ServerMsg) => void): Session {
    const now = Date.now();
    return new Session(bin, {
      state: { id: `${subject}-${now.toString(36)}`, subject, phase: 'accueil', chapter: null, startedAt: now, targetMin: TARGET_MIN, resumed: false, messages: [], asked: 0, correct: 0, xp: 0 },
      finished: false, summary: null, events: [], pendingAsk: null, chaptersSeen: [], activeMs: 0, lastAt: now,
    }, emit);
  }

  get subject() { return this.st.state.subject; }
  get isBusy() { return this.busy; }
  get finished() { return this.st.finished; }
  stop() { this.abort?.abort(); }

  private elapsedMin() { return this.st.activeMs / 60000; }
  private tick() { const now = Date.now(); this.st.activeMs += Math.min(now - this.st.lastAt, 5 * 60_000); this.st.lastAt = now; }
  private save() { saveSession(this.st); }

  /** Le prof ouvre la séance. */
  open() { return this.turn(null, 'open'); }
  say(text: string) { return this.turn(text, 'normal'); }
  flag() { return this.turn('⚑ Je pense que c\'est faux.', 'flag'); }
  /** L'élève termine : le prof fait son bilan, puis la séance est enregistrée. */
  end() { return this.turn(null, 'bilan'); }

  private async prompt(mode: 'open' | 'normal' | 'flag' | 'bilan', studentText: string | null): Promise<string> {
    const { state } = this.st; const s = state.subject;
    const chapters = loadChapters(s); const profile = loadProfile(s);
    const elapsed = this.elapsedMin();
    const phase = state.phase;

    const chapterLines = chapters.map((c) => {
      const cs = profile.chapters[c.id]!;
      const lvl = cs.level === null ? 'niveau inconnu' : `niveau ${cs.level}/100 (${chapterStatus(cs)})`;
      return `- ${c.id} : ${c.title} — ${lvl}, diagnostic ${cs.diagDone ? 'fait' : `à faire (${cs.diagAsked}/2)`}, poids au bac ${c.weight}/10`;
    }).join('\n');

    const due = dueErrors(s).slice(0, 5);
    const errLines = due.length
      ? due.map((e) => `- ${e.id} | chapitre ${e.chapter} | notion : ${e.notion} | ce qui était faux : ${e.text} | ratée ${e.count} fois`).join('\n')
      : '(aucune erreur à revoir aujourd\'hui)';
    const last = summaries(s).slice(-1)[0];
    const lastLine = last
      ? `Dernière séance (${new Date(last.start).toLocaleDateString('fr-FR')}) : ${last.resume} À faire depuis : ${last.afaire.join(' ; ') || 'rien de précis'}. Prévu pour la suivante : ${last.prochaine}`
      : 'C\'est la toute première séance : tu ne connais pas son niveau réel. Fais le diagnostic.';

    const pending = chapters.filter((c) => !profile.chapters[c.id]!.diagDone).sort((a, b) => b.weight - a.weight).slice(0, 3);
    const advice: string[] = [];
    if (mode === 'bilan') advice.push('L\'élève termine la séance maintenant : écris le BILAN (phase bilan).');
    else if (elapsed >= TARGET_MIN) advice.push(`Temps écoulé (${Math.round(elapsed)} min sur ${TARGET_MIN}) : conclus l'échange en cours puis passe au bilan dès ce message ou le suivant.`);
    else if (elapsed >= TARGET_MIN - 5) advice.push(`Il reste peu de temps (${Math.round(elapsed)} min sur ${TARGET_MIN}) : termine l'exercice en cours, puis fais le bilan.`);
    if (pending.length && profile.sessionsDone < 3 && mode !== 'bilan') advice.push(`Diagnostic encore à faire, par priorité : ${pending.map((c) => c.id).join(', ')}. Consacre-y environ le tiers de la séance, pas plus.`);
    if (due.length && elapsed < TARGET_MIN - 5 && mode !== 'bilan') advice.push('Fais revoir 1 à 3 erreurs du carnet (phase erreurs) dans la première moitié de la séance.');
    const sessionEvents = this.st.events.slice(-25).join('\n') || '(rien encore)';

    const history = state.messages.slice(-HISTORY - (studentText && mode !== 'open' ? 1 : 0));
    const transcript = history.map((m) => `${m.role === 'teacher' ? TEACHERS[s].name : studentLabel()} : ${m.text}`).join('\n\n') || '(la séance n\'a pas commencé)';

    let studentBlock: string;
    if (mode === 'open') studentBlock = '(la séance commence : ouvre-la, phase accueil)';
    else if (mode === 'bilan') studentBlock = '(' + studentLabel() + ' demande à terminer la séance : fais le bilan)';
    else if (mode === 'flag') studentBlock = studentLabel() + ' CONTESTE ta dernière réponse ou ton dernier énoncé : il pense que c\'est faux. Refais le calcul ou le raisonnement entièrement, de zéro, sans te défendre. Si tu t\'es trompé, dis-le franchement et corrige. Si tu avais raison, explique-le autrement. Dans la ligne de contrôle, eval doit être null.';
    else studentBlock = studentText ?? '';

    const focus = state.chapter ? chapters.find((c) => c.id === state.chapter) : undefined;
    const q = [focus?.title, focus?.keypoints.join(' '), studentText ?? '', [...state.messages].reverse().find((m) => m.role === 'teacher')?.text ?? ''].filter(Boolean).join(' ');
    const excerpts = mode === 'bilan' ? [] : await searchCourses(s, q, 3);
    const courseBlock = excerpts.length
      ? excerpts.map((x, i) => `[Extrait ${i + 1} — cours : ${x.file}${x.page ? `, p. ${x.page}` : ''}]\n${x.text}`).join('\n\n')
      : '(il n\'a déposé aucun cours pertinent : appuie-toi sur le programme officiel)';

    return `${fillName(readText(`teachers/${s}.md`))}

${RULES}

${PHASES}

${readText('teachers/_eleve.local.md') || readText('teachers/_eleve.md')}

PROGRAMME ET NIVEAU PAR CHAPITRE (id : titre — état) :
${chapterLines}

LA MÉMOIRE
${lastLine}
Erreurs du carnet à revoir aujourd'hui (id | chapitre | notion | ce qui était faux) :
${errLines}
Niveau global : ${profile.sessionsDone} séances terminées, ${Math.round(profile.minutesTotal)} min au total.

LA SÉANCE EN COURS
Phase actuelle : ${phase} (${PHASE_LABEL[phase]}). Phases autorisées pour ton message : ${NEXT_PHASES[phase].join(', ')}.
Chapitre en cours : ${state.chapter ?? 'aucun'}. Temps passé : ${Math.round(elapsed)} min sur ${TARGET_MIN}.
${advice.length ? 'Consignes du serveur :\n' + advice.map((a) => `- ${a}`).join('\n') : ''}
Ce qui s'est passé jusqu'ici dans la séance :
${sessionEvents}

EXTRAITS DE SES COURS (cite-les quand tu t'en sers) :
${courseBlock}

LES DERNIERS ÉCHANGES :
${transcript}

MESSAGE DE ${studentLabel().toUpperCase()} :
"""
${studentBlock}
"""

Réponds maintenant en tant que ${TEACHERS[s].name}, en respectant tout ce qui précède, et termine par la ligne <etat>.`;
  }

  private async turn(text: string | null, mode: 'open' | 'normal' | 'flag' | 'bilan') {
    if (this.busy || this.st.finished) return;
    this.busy = true; this.abort = new AbortController();
    const { state } = this.st; const s = state.subject;
    const sentAt = Date.now();
    const studentMsg: ChatMsg | null = text && mode !== 'bilan' ? { role: 'student', text, at: sentAt, meta: mode === 'flag' ? { flagged: true } : undefined } : null;
    try {
      this.tick();
      const prompt = await this.prompt(mode, text);
      this.emit({ type: 'thinking' });
      let lastSent = 0;
      const full = await ask({
        bin: this.bin, cwd: ROOT, prompt, model: modelFor(s), signal: this.abort.signal,
        onText: (acc) => { const now = Date.now(); if (now - lastSent > 60) { lastSent = now; this.emit({ type: 'stream', text: visible(acc) }); } },
      });
      if (studentMsg) state.messages.push(studentMsg);
      const ctl = parseControl(full);
      const shown = visible(full) || '…';
      const { msg, outcome } = this.apply(shown, ctl, mode);
      this.save();
      this.emit({ type: 'teacher', msg, phase: state.phase, chapter: state.chapter, asked: state.asked, correct: state.correct, xp: state.xp, levelUp: outcome.levelUp, challengesDone: outcome.challengesDone });
      if (state.phase === 'bilan' || mode === 'bilan') await this.finalize();
    } catch (e) {
      const aborted = this.abort?.signal.aborted;
      this.emit({ type: 'error', message: aborted ? 'Arrêté.' : (e instanceof Error ? e.message : String(e)), restore: mode === 'normal' ? text ?? undefined : undefined });
    } finally { this.busy = false; this.abort = null; }
  }

  /** Applique la ligne de contrôle : phase (si autorisée), évaluation, carnet d'erreurs, XP. */
  private apply(shown: string, ctl: Control | null, mode: string) {
    const { state } = this.st; const s = state.subject;
    const chapters = loadChapters(s);
    const outcome: { xpGain: number; levelUp: { level: number; title: string } | null; challengesDone: string[] } = { xpGain: 0, levelUp: null, challengesDone: [] };
    const cur = state.phase;
    const prevChapter = state.chapter;
    let next: Phase = mode === 'bilan' ? 'bilan' : cur;
    if (ctl && mode !== 'bilan' && isPhase(ctl.phase) && NEXT_PHASES[cur].includes(ctl.phase)) next = ctl.phase;
    if (mode === 'normal' && cur === 'accueil' && next === 'accueil' && state.messages.length > 2) next = 'pratique';
    if (this.elapsedMin() >= TARGET_MIN + 8 && next !== 'bilan' && mode !== 'open') next = 'bilan';
    const chapterId = ctl && typeof ctl.chapter === 'string' && chapters.some((c) => c.id === ctl.chapter) ? ctl.chapter : state.chapter;
    if (chapterId && !this.st.chaptersSeen.includes(chapterId)) this.st.chaptersSeen.push(chapterId);
    state.chapter = chapterId;

    let result: Result | undefined; let notion: string | undefined;
    const ev = ctl?.eval;
    if (ev && typeof ev === 'object' && RESULTS.includes(ev.result) && mode !== 'flag') {
      result = ev.result as Result;
      notion = String(ev.notion ?? this.st.pendingAsk?.notion ?? '').slice(0, 80);
      // l'évaluation concerne la question posée AVANT : son chapitre est celui de cette question, pas celui du message en cours
      const evalChapter = this.st.pendingAsk?.chapter ?? prevChapter;
      const input: EvalInput = {
        chapter: evalChapter, phase: cur, result, notion, erreur: String(ev.erreur ?? ''),
        revise: this.st.pendingAsk?.revise ?? null,
      };
      const o = recordEval(s, input);
      outcome.xpGain = o.xpGain; outcome.levelUp = o.levelUp; outcome.challengesDone = o.challengesDone;
      state.asked++; if (result === 'juste') state.correct++;
      state.xp += o.xpGain;
      const min = Math.round(this.elapsedMin());
      this.st.events.push(`[${min} min] (${cur}, ${evalChapter ?? '?'}) « ${notion || 'question'} » → ${result}${input.erreur ? ` : ${input.erreur}` : ''}`);
    }
    const a = ctl?.ask;
    this.st.pendingAsk = a && typeof a === 'object' && typeof a.notion === 'string'
      ? { notion: a.notion.slice(0, 80), revise: typeof a.revise === 'string' && a.revise ? a.revise : null, chapter: chapterId } : null;

    state.phase = next;
    const msg: ChatMsg = { role: 'teacher', text: shown, at: Date.now(), meta: { phase: next, chapter: chapterId ?? undefined, result, notion, xp: outcome.xpGain || undefined } };
    state.messages.push(msg);
    return { msg, outcome };
  }

  /** Fin de séance : un dernier appel (le « secrétaire ») résume ce qui s'est passé en JSON ; tout est enregistré. */
  private async finalize() {
    const { state } = this.st; const s = state.subject;
    const end = Date.now();
    const minutes = Math.max(1, Math.round(this.elapsedMin()));
    const transcript = state.messages.slice(-40).map((m) => `${m.role === 'teacher' ? TEACHERS[s].name : studentLabel()} : ${m.text.slice(0, 700)}`).join('\n\n');
    let sum: Partial<SessionSummary> = {};
    try {
      const out = await ask({
        bin: this.bin, cwd: ROOT, model: 'sonnet', signal: new AbortController().signal,
        prompt: `Tu es le secrétaire d'un cours particulier (${TEACHERS[s].subject}). Voici la séance de ${studentName()}.\n\nÉVÉNEMENTS (évaluations des réponses) :\n${this.st.events.join('\n') || '(aucun)'}\n\nÉCHANGES :\n${transcript}\n\nRéponds UNIQUEMENT par un objet JSON valide, sans texte autour, de la forme : {"resume":"2 ou 3 phrases sur ce qui a été fait et où il en est","appris":["3 à 4 choses précises qu'il a vraiment apprises ou consolidées"],"afaire":["1 à 3 tâches concrètes à faire avant la prochaine séance"],"prochaine":"par quoi commencera la prochaine séance","faibles":["1 à 4 notions encore fragiles"]}. Sois factuel et honnête : ne dis pas qu'une notion est acquise si les événements montrent des échecs. Écris en ${s === 'anglais' ? 'français (c\'est un compte rendu pour ${studentName()})' : 'français'}.`,
      });
      const a = out.indexOf('{'); const b = out.lastIndexOf('}');
      sum = JSON.parse(out.slice(a, b + 1));
    } catch { /* on se contente d'un bilan minimal */ }
    const arr = (x: unknown) => (Array.isArray(x) ? x.map(String).slice(0, 5) : []);
    const fin = finishSessionProfile(s, minutes);
    state.xp += 20;
    const summary: SessionSummary = {
      id: state.id, subject: s, start: state.startedAt, end, minutes,
      resume: typeof sum.resume === 'string' ? sum.resume : `Séance de ${minutes} min, ${state.asked} questions, ${state.correct} réussies.`,
      appris: arr(sum.appris), afaire: arr(sum.afaire),
      prochaine: typeof sum.prochaine === 'string' ? sum.prochaine : 'Reprendre les erreurs du carnet.',
      faibles: arr(sum.faibles), asked: state.asked, correct: state.correct, xp: state.xp, chapters: this.st.chaptersSeen,
    };
    state.phase = 'fini'; this.st.finished = true; this.st.summary = summary;
    this.save();
    this.emit({ type: 'finished', summary, levelUp: fin.levelUp, challengesDone: fin.challengesDone });
  }
}
