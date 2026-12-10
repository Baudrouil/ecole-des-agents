import { create } from 'zustand';
import type { Card, ChatMsg, CourseFile, ProgressView, ServerMsg, SessionState, SessionSummary, SubjectId, TeacherInfo } from '../../shared/protocol.ts';
import { TEACHERS } from '../../shared/teachers.ts';
import { send } from '../net/link.ts';
import { speak, stopSpeaking } from '../lib/voice.ts';
import { speakable } from '../lib/richtext.tsx';
import { chime } from '../audio.ts';
import { DEMO } from '../demo.ts';

export type View = 'classe' | 'seance' | 'suivi' | 'cartes' | 'cours';
export interface Toast { id: number; text: string; kind: 'xp' | 'level' | 'defi' | 'erreur' | 'info' }
type Overview = Record<string, { level: number; levelTitle: string; due: number; unfinished: boolean; streak: number }>;

interface Store {
  connected: boolean; claude: string | null; teachers: TeacherInfo[]; overview: Overview;
  view: View; subject: SubjectId;
  session: SessionState | null; streaming: string | null; thinking: boolean;
  finished: SessionSummary | null; draft: string;
  progress: Partial<Record<SubjectId, ProgressView>>;
  cards: { subject: SubjectId; due: Card[]; total: number } | null;
  courses: Partial<Record<SubjectId, CourseFile[]>>;
  toasts: Toast[]; voiceOn: boolean; boardIndex: number | null;
  setView: (v: View) => void; setSubject: (s: SubjectId) => void; setDraft: (t: string) => void;
  start: (s: SubjectId, fresh?: boolean) => void; say: (t: string) => void; flag: () => void; end: () => void; stop: () => void;
  leave: () => void; loadDemo: () => void; toggleVoice: () => void; toast: (text: string, kind?: Toast['kind']) => void; dismiss: (id: number) => void;
  setBoardIndex: (i: number | null) => void;
  handle: (m: ServerMsg) => void; setConnected: (b: boolean) => void;
}

let toastId = 1;
const savedVoice = typeof localStorage !== 'undefined' && localStorage.getItem('ecole.voice') === '1';

export const useStore = create<Store>((set, get) => ({
  connected: false, claude: null, teachers: Object.values(TEACHERS), overview: {},
  view: 'classe', subject: 'maths',
  session: null, streaming: null, thinking: false, finished: null, draft: '',
  progress: {}, cards: null, courses: {}, toasts: [], voiceOn: savedVoice, boardIndex: null,
  setView: (view) => { set({ view }); const s = get().subject; if (view === 'suivi') send({ type: 'progress', subject: s }); if (view === 'cartes') send({ type: 'cards', subject: s }); if (view === 'cours') send({ type: 'courses', subject: s }); },
  setSubject: (subject) => { set({ subject }); const v = get().view; if (v === 'suivi') send({ type: 'progress', subject }); if (v === 'cartes') send({ type: 'cards', subject }); if (v === 'cours') send({ type: 'courses', subject }); },
  setDraft: (draft) => set({ draft }),
  start: (subject, fresh) => {
    stopSpeaking();
    set({ subject, view: 'seance', finished: null, streaming: null, thinking: true, boardIndex: null, session: fresh ? null : get().session?.subject === subject ? get().session : null });
    send({ type: 'start', subject, fresh });
  },
  say: (text) => {
    const s = get().session; if (!s) return;
    stopSpeaking();
    const msg: ChatMsg = { role: 'student', text, at: Date.now() };
    set({ session: { ...s, messages: [...s.messages, msg] }, thinking: true, streaming: null, draft: '' });
    send({ type: 'say', text });
  },
  flag: () => {
    const s = get().session; if (!s) return;
    set({ session: { ...s, messages: [...s.messages, { role: 'student', text: '⚑ Je pense que c\'est faux.', at: Date.now(), meta: { flagged: true } }] }, thinking: true, streaming: null });
    send({ type: 'flag' });
  },
  end: () => { stopSpeaking(); set({ thinking: true, streaming: null }); send({ type: 'end' }); },
  stop: () => send({ type: 'stop' }),
  leave: () => { stopSpeaking(); const s = get().session; set({ view: 'classe', session: get().finished || s?.phase === 'fini' ? null : s, finished: null }); },
  loadDemo: () => set({ session: DEMO, view: 'seance', subject: 'maths', finished: null, thinking: false, streaming: null, boardIndex: null }),
  toggleVoice: () => { const v = !get().voiceOn; localStorage.setItem('ecole.voice', v ? '1' : '0'); if (!v) stopSpeaking(); set({ voiceOn: v }); },
  toast: (text, kind = 'info') => { const id = toastId++; set((st) => ({ toasts: [...st.toasts, { id, text, kind }].slice(-4) })); setTimeout(() => get().dismiss(id), 4500); },
  dismiss: (id) => set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })),
  setBoardIndex: (boardIndex) => set({ boardIndex }),
  setConnected: (connected) => set({ connected }),
  handle: (m) => {
    const st = get();
    switch (m.type) {
      case 'hello': set({ claude: m.claude, teachers: m.teachers, overview: m.overview }); break;
      case 'session':
        set({ session: m.session, finished: null, thinking: m.session.messages.length === 0 || m.session.messages[m.session.messages.length - 1]!.role === 'student',
          view: st.view === 'classe' && !m.session.resumed ? 'seance' : st.view, subject: m.session.subject, boardIndex: null });
        break;
      case 'thinking': set({ thinking: true }); break;
      case 'stream': set({ streaming: m.text, thinking: false }); break;
      case 'teacher': {
        const s = st.session; if (!s) break;
        set({ session: { ...s, phase: m.phase, chapter: m.chapter, asked: m.asked, correct: m.correct, xp: m.xp, messages: [...s.messages, m.msg] }, streaming: null, thinking: false, boardIndex: null });
        if (m.msg.meta?.result === 'juste') st.toast(`+${m.msg.meta.xp ?? 0} XP`, 'xp');
        if (m.levelUp) { st.toast(`Niveau ${m.levelUp.level} : ${m.levelUp.title} !`, 'level'); chime('level'); }
        for (const d of m.challengesDone ?? []) { st.toast(`Défi réussi : ${d}`, 'defi'); chime('defi'); }
        if (st.voiceOn) speak(speakable(m.msg.text, TEACHERS[s.subject].lang), TEACHERS[s.subject].lang);
        break;
      }
      case 'finished': {
        const s = st.session;
        set({ finished: m.summary, thinking: false, streaming: null, session: s ? { ...s, phase: 'fini' } : s });
        if (m.levelUp) { st.toast(`Niveau ${m.levelUp.level} : ${m.levelUp.title} !`, 'level'); chime('level'); }
        for (const d of m.challengesDone ?? []) { st.toast(`Défi réussi : ${d}`, 'defi'); chime('defi'); }
        break;
      }
      case 'progress': set({ progress: { ...st.progress, [m.progress.subject]: m.progress } }); break;
      case 'cards': set({ cards: { subject: m.subject, due: m.due, total: m.total } }); break;
      case 'courses': set({ courses: { ...st.courses, [m.subject]: m.files } }); break;
      case 'error': {
        set({ thinking: false, streaming: null, draft: m.restore ?? st.draft });
        if (m.restore && st.session) set({ session: { ...st.session, messages: st.session.messages.slice(0, -1) } });
        st.toast(m.message, 'erreur'); break;
      }
    }
  },
}));
