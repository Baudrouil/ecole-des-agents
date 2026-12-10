import { useState } from 'react';
import type { SubjectId } from '../../shared/protocol.ts';
import { TEACHERS } from '../../shared/teachers.ts';
import { useStore } from '../state/store.ts';
import { Scene } from './Scene.tsx';

export function Home() {
  const { overview, start, session, claude, connected, loadDemo } = useStore();
  const [hover, setHover] = useState<SubjectId | null>(null);
  const open = session && session.phase !== 'fini' ? session.subject : null;
  return (
    <div className="home">
      <div className="hero">
        <h1>Ton prof particulier t'attend.</h1>
        <p>Choisis la matière : le prof arrive, fait le point, te pose des questions et se souvient de ce que tu as raté.</p>
      </div>
      <Scene mode="lineup" hovered={hover} className="hero-scene" />
      {connected && !claude && <p className="banner bad">Claude Code est introuvable sur cet ordinateur. Installe-le et connecte-toi, puis relance l'école : sans lui, les profs ne peuvent pas répondre.</p>}
      {!connected && <p className="banner">Connexion au serveur de l'école…</p>}
      <p className="demo"><button className="linkbtn" onClick={loadDemo}>Voir un exemple de tableau (gratuit, sans prof)</button></p>
      <div className="teachers">
        {(['maths', 'nsi', 'anglais'] as SubjectId[]).map((id) => {
          const t = TEACHERS[id]; const o = overview[id];
          const resume = open === id || !!o?.unfinished;
          return (
            <article key={id} className="tcard" style={{ ['--accent' as string]: t.color }} onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(id)} onBlur={() => setHover(null)}>
              <header><span className="subj">{t.subject}</span><span className="lvl">Niv. {o?.level ?? 1} · {o?.levelTitle ?? 'Recrue'}</span></header>
              <h2>{t.name}</h2>
              <p className="sub">{t.title}</p>
              <p>{t.tagline}</p>
              <div className="meta">
                {!!o?.due && <span className="badge">{o.due} à revoir</span>}
                {!!o?.streak && <span className="badge fire">🔥 {o.streak} j</span>}
              </div>
              <button className="btn primary" disabled={!connected || !claude} onClick={() => start(id)}>{resume ? 'Reprendre la séance' : `Commencer avec ${t.name}`}</button>
              {resume && <button className="linkbtn" onClick={() => { if (confirm('Abandonner la séance en cours et en recommencer une ?')) start(id, true); }}>Nouvelle séance</button>}
            </article>
          );
        })}
      </div>
    </div>
  );
}
