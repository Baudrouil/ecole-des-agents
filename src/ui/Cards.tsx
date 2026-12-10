// Les cartes de révision (répétition espacée, boîtes de Leitner).
import { useEffect, useState } from 'react';
import { TEACHERS } from '../../shared/teachers.ts';
import { chime } from '../audio.ts';
import { Rich } from '../lib/richtext.tsx';
import { send } from '../net/link.ts';
import { useStore } from '../state/store.ts';
import { SubjectTabs } from './Progress.tsx';

export function Cards() {
  const { subject, cards, start } = useStore();
  const [shown, setShown] = useState(false); const [skipped, setSkipped] = useState<string[]>([]);
  useEffect(() => { send({ type: 'cards', subject }); setShown(false); setSkipped([]); }, [subject]);
  const t = TEACHERS[subject];
  const due = cards && cards.subject === subject ? cards.due.filter((c) => !skipped.includes(c.id)) : [];
  const card = due[0];
  const answer = (ok: boolean) => {
    if (!card) return;
    chime(ok ? 'ok' : 'send'); send({ type: 'cardAnswer', subject, id: card.id, ok });
    if (!ok) setSkipped((s) => [...s, card.id]); // une carte ratée revient plus tard, pas tout de suite
    setShown(false);
  };
  return (
    <div className="page" style={{ ['--accent' as string]: t.color }}>
      <SubjectTabs />
      <section className="panel">
        <h3>Cartes de révision · {t.subject}</h3>
        <p className="muted small">Les cartes viennent des profs (« Garder dans mes cartes » au tableau). Une carte réussie revient de plus en plus tard : 1, 3, 7, 14, 30 jours.</p>
        {!cards || cards.subject !== subject ? <p className="muted">Chargement…</p> : card ? (
          <div className="review">
            <small>{due.length} carte{due.length > 1 ? 's' : ''} à revoir · {cards.total} au total</small>
            <div className={`flash big ${shown ? 'open' : ''}`} onClick={() => setShown(true)}>
              <div className="q"><Rich text={card.q} /></div>
              {shown ? <div className="a"><Rich text={card.r} /></div> : <p className="hint">Essaie de répondre dans ta tête, puis clique pour voir la réponse.</p>}
            </div>
            {shown ? <div className="row"><button className="btn primary" onClick={() => answer(true)}>Je savais</button><button className="btn" onClick={() => answer(false)}>Raté</button></div> : <div className="row"><button className="btn" onClick={() => setShown(true)}>Voir la réponse</button></div>}
          </div>
        ) : (
          <div className="empty"><p><b>{cards.total ? 'Tout est révisé pour aujourd\'hui.' : 'Aucune carte pour l\'instant.'}</b></p>
            <p className="muted">{cards.total ? `${cards.total} carte(s) en mémoire, elles reviendront au bon moment.` : `${t.name} t'en proposera pendant les séances, surtout au bilan.`}</p>
            <button className="btn primary" onClick={() => start(subject)}>Séance avec {t.name}</button></div>
        )}
      </section>
    </div>
  );
}
