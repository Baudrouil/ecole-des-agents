import { useEffect, useState } from 'react';
import { setSound, soundOn } from './audio.ts';
import { connect } from './net/link.ts';
import { useStore, type View } from './state/store.ts';
import { Cards } from './ui/Cards.tsx';
import { Courses } from './ui/Courses.tsx';
import { Home } from './ui/Home.tsx';
import { Progress } from './ui/Progress.tsx';
import { Session } from './ui/Session.tsx';

const NAV: { id: View; label: string }[] = [{ id: 'classe', label: 'Classe' }, { id: 'suivi', label: 'Suivi' }, { id: 'cartes', label: 'Cartes' }, { id: 'cours', label: 'Mes cours' }];

export function App() {
  const { view, setView, session, handle, setConnected, toasts, dismiss, subject } = useStore();
  const [sound, setSoundState] = useState(soundOn());
  useEffect(() => { connect(handle, setConnected); }, [handle, setConnected]);
  const open = session && session.phase !== 'fini';
  return (
    <div className="app">
      <header className="top">
        <button className="logo" onClick={() => setView('classe')} aria-label="Accueil"><span className="logo-mark" aria-hidden /><span>ÉCOLE DES AGENTS</span></button>
        <nav aria-label="Navigation">
          {open && <button className={view === 'seance' ? 'on live' : 'live'} onClick={() => setView('seance')}>● Séance en cours</button>}
          {NAV.map((n) => <button key={n.id} className={view === n.id ? 'on' : ''} onClick={() => setView(n.id)}>{n.label}</button>)}
        </nav>
        <button className="icon-btn" onClick={() => { setSound(!sound); setSoundState(!sound); }} aria-label="Sons" title="Sons">{sound ? '♪' : '♪̸'}</button>
      </header>
      <main>
        {view === 'classe' && <Home />}
        {view === 'seance' && <Session key={subject} />}
        {view === 'suivi' && <Progress />}
        {view === 'cartes' && <Cards />}
        {view === 'cours' && <Courses />}
      </main>
      <div className="toasts" aria-live="polite">{toasts.map((t) => <button key={t.id} className={`toast ${t.kind}`} onClick={() => dismiss(t.id)}>{t.text}</button>)}</div>
    </div>
  );
}
