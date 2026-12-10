// L'écran de séance : la salle (le prof entre et prend place), le tableau, la discussion, et le bilan de fin.
import { useEffect, useMemo, useRef, useState } from 'react';
import { PHASE_LABEL } from '../../shared/protocol.ts';
import type { ChatMsg, Phase, SubjectId } from '../../shared/protocol.ts';
import { TEACHERS } from '../../shared/teachers.ts';
import { chime } from '../audio.ts';
import { SYMBOLS, composeMath } from '../lib/mathinput.ts';
import { Rich, splitBoard } from '../lib/richtext.tsx';
import { canListen, listen } from '../lib/voice.ts';
import { useStore } from '../state/store.ts';
import { Block } from './Blocks.tsx';
import { Scene } from './Scene.tsx';

const STEPS: Phase[] = ['accueil', 'diagnostic', 'explication', 'pratique', 'erreurs', 'bilan'];

function Stepper({ phase }: { phase: Phase }) {
  const idx = STEPS.indexOf(phase);
  return (
    <ol className="stepper" aria-label="Phase de la séance">
      {STEPS.map((p, i) => <li key={p} className={p === phase ? 'on' : phase === 'fini' || i < idx ? 'done' : ''}>{PHASE_LABEL[p]}</li>)}
    </ol>
  );
}

function Timer({ start, target }: { start: number; target: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const sec = Math.max(0, Math.floor((now - start) / 1000)); const over = sec > target * 60;
  return <span className={`timer ${over ? 'over' : ''}`} title={`Objectif : ${target} min`}>{String(Math.floor(sec / 60)).padStart(2, '0')}:{String(sec % 60).padStart(2, '0')} / {target}:00</span>;
}

function Bubble({ m, subject, index, onBoard, last, onFlag }: { m: ChatMsg; subject: SubjectId; index: number; onBoard: (i: number) => void; last: boolean; onFlag: () => void }) {
  const t = TEACHERS[subject];
  if (m.role === 'student') return <div className={`bubble student ${m.meta?.flagged ? 'flag' : ''}`}><Rich text={m.text} simple /></div>;
  const { prose, blocks } = splitBoard(m.text);
  return (
    <div className="bubble teacher" style={{ ['--accent' as string]: t.color }}>
      <div className="who">{t.name}{m.meta?.result && <span className={`res ${m.meta.result}`}>{m.meta.result === 'juste' ? '✓ juste' : m.meta.result === 'faux' ? '✗ faux' : m.meta.result === 'partiel' ? '≈ partiel' : '○ avec indice'}</span>}</div>
      <Rich text={prose} />
      {blocks.length > 0 && <button className="chip" onClick={() => onBoard(index)}>📋 {blocks.length} bloc{blocks.length > 1 ? 's' : ''} au tableau</button>}
      {last && <button className="flagbtn" onClick={onFlag} title="Demander au prof de refaire son raisonnement">⚑ Je pense que c'est faux</button>}
    </div>
  );
}

function Board({ subject }: { subject: SubjectId }) {
  const { session, streaming, boardIndex, setBoardIndex } = useStore();
  const msgs = session?.messages ?? [];
  const withBlocks = msgs.map((m, i) => ({ m, i })).filter(({ m }) => m.role === 'teacher' && splitBoard(m.text).blocks.length > 0);
  const live = streaming ? splitBoard(streaming) : null;
  const cur = boardIndex !== null ? withBlocks.findIndex((x) => x.i === boardIndex) : withBlocks.length - 1;
  const entry = cur >= 0 ? withBlocks[cur] : undefined;
  const blocks = live && live.blocks.length && boardIndex === null ? live.blocks : entry ? splitBoard(entry.m.text).blocks : [];
  const chapter = entry?.m.meta?.chapter ?? session?.chapter ?? undefined;
  return (
    <section className="board" aria-label="Tableau">
      <header>
        <span>Tableau</span>
        {withBlocks.length > 1 && (
          <span className="boardnav">
            <button disabled={cur <= 0} onClick={() => setBoardIndex(withBlocks[cur - 1]!.i)} aria-label="Précédent">‹</button>
            <small>{cur + 1} / {withBlocks.length}</small>
            <button disabled={cur >= withBlocks.length - 1} onClick={() => setBoardIndex(cur + 1 >= withBlocks.length - 1 ? null : withBlocks[cur + 1]!.i)} aria-label="Suivant">›</button>
          </span>
        )}
      </header>
      <div className="board-body">
        {blocks.length ? blocks.map((b) => <Block key={`${entry?.i ?? 'live'}-${b.key}`} block={b} subject={subject} chapter={chapter} />) : (
          <div className="board-empty"><p>Le tableau est vide.</p><small>Quand {TEACHERS[subject].name} aura besoin de te montrer une courbe, du code, un schéma ou du vocabulaire, ça s'écrit ici.</small></div>
        )}
        {live?.writing && <p className="writing">✎ {TEACHERS[subject].name} écrit au tableau…</p>}
      </div>
    </section>
  );
}

function Composer({ subject, disabled }: { subject: SubjectId; disabled: boolean }) {
  const { draft, setDraft, say, stop, thinking, streaming } = useStore();
  const [math, setMath] = useState(false);
  const [rec, setRec] = useState(false); const stopRec = useRef<() => void>(() => {});
  const ta = useRef<HTMLTextAreaElement>(null);
  const t = TEACHERS[subject]; const busy = thinking || !!streaming;
  useEffect(() => { const el = ta.current; if (el) { el.style.height = '0px'; el.style.height = `${Math.min(el.scrollHeight, 180)}px`; } }, [draft]);
  const submit = () => {
    const raw = draft.trim(); if (!raw || busy || disabled) return;
    chime('send');
    say(composeMath(raw, math));
  };
  const insert = (s: string) => {
    const el = ta.current; const a = el?.selectionStart ?? draft.length; const b = el?.selectionEnd ?? draft.length;
    setDraft(draft.slice(0, a) + s + draft.slice(b));
    requestAnimationFrame(() => { el?.focus(); const pos = a + (s.endsWith('()') ? s.length - 1 : s.length); el?.setSelectionRange(pos, pos); });
  };
  const mic = () => {
    if (rec) { stopRec.current(); return; }
    const base = draft ? draft + ' ' : ''; setRec(true);
    stopRec.current = listen(t.lang, (txt) => setDraft(base + txt), () => setRec(false));
  };
  const preview = composeMath(draft, math);
  return (
    <div className="composer">
      {draft.trim() && preview.includes('$') && <div className="preview"><small>Aperçu</small><Rich text={preview} simple /></div>}
      <div className="symbols">
        <button className={`mode ${math ? 'on' : ''}`} onClick={() => setMath(!math)} title="Forcer l'affichage de tout le message en formule (sinon c'est automatique : x^2, 1/x, ln(x)…)">Σ tout en formule</button>
        {SYMBOLS.map((s) => <button key={s.label} onClick={() => insert(s.insert)}>{s.label}</button>)}
      </div>
      <div className="inputrow">
        <textarea ref={ta} value={draft} rows={1} placeholder={subject === 'anglais' ? 'Answer in English… (Enter to send)' : subject === 'maths' ? 'Ta réponse (ex : 1/x, sqrt(2), x^2-3x)…' : 'Ta réponse, ou ton code entre ``` ```…'}
          onChange={(e) => setDraft(e.target.value)} disabled={disabled}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} />
        {canListen && <button className={`btn icon ${rec ? 'rec' : ''}`} onClick={mic} title="Dicter (micro)" aria-label="Dicter">{rec ? '■' : '🎤'}</button>}
        {busy ? <button className="btn ghost" onClick={stop}>Stop</button> : <button className="btn primary" onClick={submit} disabled={!draft.trim() || disabled}>Envoyer</button>}
      </div>
    </div>
  );
}

function Finished({ subject }: { subject: SubjectId }) {
  const { finished: f, leave, setView, setSubject } = useStore();
  if (!f) return null; const t = TEACHERS[subject];
  const list = (title: string, items: string[]) => items.length > 0 && <div><h4>{title}</h4><ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div>;
  return (
    <div className="finished" style={{ ['--accent' as string]: t.color }}>
      <h3>Séance terminée · {t.subject}</h3>
      <div className="stats"><span><b>{f.minutes}</b> min</span><span><b>{f.correct}/{f.asked}</b> réussies</span><span><b>+{f.xp}</b> XP</span></div>
      <p>{f.resume}</p>
      {list('Ce que tu as appris', f.appris)}{list('À faire avant la prochaine séance', f.afaire)}{list('Encore fragile', f.faibles)}
      <p className="next"><b>Prochaine séance :</b> {f.prochaine}</p>
      <div className="row"><button className="btn primary" onClick={() => { setSubject(subject); leave(); setView('suivi'); }}>Voir mon suivi</button><button className="btn" onClick={() => { setSubject(subject); leave(); setView('cartes'); }}>Réviser mes cartes</button><button className="btn ghost" onClick={leave}>Retour à la classe</button></div>
    </div>
  );
}

export function Session() {
  const { session, streaming, thinking, finished, flag, end, setBoardIndex, voiceOn, toggleVoice, leave } = useStore();
  const logRef = useRef<HTMLDivElement>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const subject = session?.subject ?? 'maths'; const t = TEACHERS[subject];
  const msgs = session?.messages ?? [];
  useEffect(() => { const el = logRef.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); }, [msgs.length, streaming, thinking, finished]);
  const lastTeacher = useMemo(() => { for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i]!.role === 'teacher') return i; return -1; }, [msgs]);
  if (!session) return <div className="center"><Scene mode="class" subject={subject} thinking /><p>{t.name} arrive…</p></div>;
  const demo = session.id === 'demo'; const over = session.phase === 'fini'; const busy = thinking || !!streaming;
  const live = streaming ? splitBoard(streaming).prose : '';
  return (
    <div className="session" style={{ ['--accent' as string]: t.color }}>
      <div className="s-left">
        <div className="s-bar">
          <div className="teacher-chip"><span className="dot" />{t.name}<small>{t.subject}</small></div>
          <Timer start={session.startedAt} target={session.targetMin} />
          <span className="score">{session.correct}/{session.asked} ✓ · {session.xp} XP</span>
          <button className={`btn small ghost ${voiceOn ? 'on' : ''}`} onClick={toggleVoice} title="Le prof lit ses réponses à voix haute">{voiceOn ? '🔊 Voix' : '🔇 Voix'}</button>
        </div>
        <Stepper phase={session.phase} />
        <Scene mode="class" subject={subject} talking={!!streaming} thinking={thinking && !streaming} />
        <Board subject={subject} />
      </div>
      <div className="s-right">
        <div className="log" ref={logRef} aria-live="polite">
          {session.resumed && <p className="resumed">Séance reprise là où tu l'avais laissée.</p>}
          {msgs.map((m, i) => <Bubble key={m.at + '-' + i} m={m} subject={subject} index={i} onBoard={(idx) => setBoardIndex(idx)} last={!over && i === lastTeacher && !busy && i === msgs.length - 1} onFlag={flag} />)}
          {streaming && <div className="bubble teacher live" style={{ ['--accent' as string]: t.color }}><div className="who">{t.name}</div><Rich text={live || '…'} /></div>}
          {thinking && !streaming && <div className="bubble teacher live"><div className="who">{t.name}</div><span className="dots"><i /><i /><i /></span></div>}
          {over && finished && <Finished subject={subject} />}
          {over && !finished && <p className="resumed">Séance terminée.</p>}
        </div>
        {over ? <div className="composer"><div className="row"><button className="btn primary" onClick={leave}>Retour à la classe</button></div></div> : (
          <>
            <Composer subject={subject} disabled={demo} />
            <div className="endrow">
              {confirmEnd
                ? <span>Le prof fait son bilan et tout est enregistré. <button className="linkbtn strong" onClick={() => { setConfirmEnd(false); end(); }}>Oui, terminer</button><button className="linkbtn" onClick={() => setConfirmEnd(false)}>Non</button></span>
                : <button className="linkbtn" onClick={() => setConfirmEnd(true)} disabled={busy || msgs.length < 2}>Terminer la séance</button>}
              <button className="linkbtn" onClick={leave}>Pause (je reviens plus tard)</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
