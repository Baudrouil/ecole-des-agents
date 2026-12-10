// Le suivi : niveau par chapitre, carnet d'erreurs, rythme de travail, notions, historique, défis du jour.
import { useEffect } from 'react';
import type { ChapterView, SubjectId } from '../../shared/protocol.ts';
import { TEACHERS } from '../../shared/teachers.ts';
import { send } from '../net/link.ts';
import { useStore } from '../state/store.ts';

export function SubjectTabs() {
  const { subject, setSubject } = useStore();
  return (
    <div className="tabs" role="tablist">
      {(['maths', 'nsi', 'anglais'] as SubjectId[]).map((s) => <button key={s} role="tab" aria-selected={subject === s} className={subject === s ? 'on' : ''} style={{ ['--accent' as string]: TEACHERS[s].color }} onClick={() => setSubject(s)}>{TEACHERS[s].subject}</button>)}
    </div>
  );
}

const STATUS_COLOR: Record<ChapterView['status'], string> = { inconnu: '#5a6a8c', fragile: '#ff6a6a', 'en cours': '#ffd23d', solide: '#3ddc97' };

export function Progress() {
  const { subject, progress, start } = useStore();
  const p = progress[subject]; const t = TEACHERS[subject];
  useEffect(() => { send({ type: 'progress', subject }); }, [subject]);
  if (!p) return <div className="page"><SubjectTabs /><p className="muted">Chargement du suivi…</p></div>;
  const maxWeek = Math.max(1, ...p.perWeek.map((w) => w.sessions));
  const known = p.chapters.filter((c) => c.state.level !== null);
  const avg = known.length ? Math.round(known.reduce((a, c) => a + (c.state.level ?? 0), 0) / known.length) : null;
  return (
    <div className="page" style={{ ['--accent' as string]: t.color }}>
      <SubjectTabs />
      <section className="panel hero-stats">
        <div className="lv"><span className="big">Niv. {p.level}</span><span>{p.levelTitle}</span>
          <div className="bar"><i style={{ width: `${(100 * p.xpInLevel) / p.xpForNext}%` }} /></div><small>{p.xpInLevel} / {p.xpForNext} XP vers le niveau {p.level + 1}</small></div>
        <div className="kpis">
          <div><b>{p.streak}</b><small>jours d'affilée 🔥<br />record {p.bestStreak}</small></div>
          <div><b>{p.sessionsDone}</b><small>séances<br />{Math.round(p.minutesTotal)} min</small></div>
          <div><b>{avg ?? '–'}</b><small>niveau moyen<br />{known.length}/{p.chapters.length} chapitres vus</small></div>
          <div><b>{p.errorsDue.length}</b><small>erreurs à revoir<br />{p.errorsOpen} au carnet</small></div>
        </div>
        <button className="btn primary" onClick={() => start(subject)}>{p.unfinished ? 'Reprendre la séance' : `Séance avec ${t.name}`}</button>
      </section>

      <section className="panel">
        <h3>Défis du jour</h3>
        <div className="challenges">{p.challenges.map((c) => (
          <div key={c.id} className={`challenge ${c.done ? 'done' : ''}`}><span>{c.done ? '✓' : '○'} {c.label}</span><div className="bar"><i style={{ width: `${(100 * c.progress) / c.goal}%` }} /></div><small>{c.progress}/{c.goal} · +{c.xp} XP</small></div>
        ))}</div>
      </section>

      <section className="panel">
        <h3>Niveau par chapitre</h3>
        <p className="muted small">Estimé à partir de tes vraies réponses (le prof ne donne aucun point gratuit). Gris : pas encore testé.</p>
        <ul className="chapters">{p.chapters.map((c) => (
          <li key={c.id}>
            <span className="cname">{c.title}</span>
            <div className="bar lvl"><i style={{ width: `${c.state.level ?? 0}%`, background: STATUS_COLOR[c.status] }} /></div>
            <span className="cstat" style={{ color: STATUS_COLOR[c.status] }}>{c.state.level === null ? 'non testé' : `${c.state.level} · ${c.status}`}</span>
            <small>{c.state.attempts ? `${c.state.correct}/${c.state.attempts} réussies` : ''}{c.state.diagDone ? ' · diagnostic fait' : ''}</small>
          </li>
        ))}</ul>
      </section>

      <div className="two">
        <section className="panel">
          <h3>Carnet d'erreurs à revoir</h3>
          {p.errorsDue.length ? <ul className="errors">{p.errorsDue.map((e) => <li key={e.id}><b>{e.notion}</b><span>{e.text}</span><small>ratée {e.count} fois · {p.chapters.find((c) => c.id === e.chapter)?.title ?? e.chapter}</small></li>)}</ul>
            : <p className="muted">Rien à revoir aujourd'hui. {p.errorsOpen ? `${p.errorsOpen} erreur(s) au carnet, rappelées plus tard.` : 'Le carnet est vide.'}</p>}
          <small className="muted">{p.errorsMastered} erreur(s) maîtrisées. Rappels à 1, 3, 7, 14 puis 30 jours.</small>
        </section>
        <section className="panel">
          <h3>Séances par semaine</h3>
          <div className="weeks">{p.perWeek.map((w) => <div key={w.week} title={`Semaine du ${w.week}`}><i style={{ height: `${(100 * w.sessions) / maxWeek}%` }} /><small>{w.sessions}</small></div>)}</div>
        </section>
      </div>

      <section className="panel">
        <h3>Taux de réussite par notion</h3>
        {p.notions.length ? <table className="dt"><thead><tr><th>Notion</th><th>Questions</th><th>Réussite</th></tr></thead><tbody>{p.notions.map((n) => <tr key={n.name + n.chapter}><td>{n.name}</td><td>{n.asked}</td><td><div className="bar tiny"><i style={{ width: `${n.rate}%`, background: n.rate < 50 ? '#ff6a6a' : n.rate < 75 ? '#ffd23d' : '#3ddc97' }} /></div> {n.rate} %</td></tr>)}</tbody></table> : <p className="muted">Les notions apparaîtront après ta première séance.</p>}
      </section>

      <section className="panel">
        <h3>Historique</h3>
        {p.history.length ? p.history.map((h) => (
          <details key={h.id} className="hist"><summary>{new Date(h.start).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} · {h.minutes} min · {h.correct}/{h.asked} réussies</summary>
            <p>{h.resume}</p>{h.appris.length > 0 && <ul>{h.appris.map((a, i) => <li key={i}>{a}</li>)}</ul>}<p className="muted small"><b>Ensuite :</b> {h.prochaine}</p></details>
        )) : <p className="muted">Aucune séance terminée pour l'instant.</p>}
      </section>
    </div>
  );
}
