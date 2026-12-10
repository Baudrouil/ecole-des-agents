// Tes vrais cours : dépose tes PDF, notes et annales, le prof s'en sert et les cite.
import { useEffect, useRef, useState } from 'react';
import { TEACHERS } from '../../shared/teachers.ts';
import { send } from '../net/link.ts';
import { useStore } from '../state/store.ts';
import { SubjectTabs } from './Progress.tsx';

export function Courses() {
  const { subject, courses, toast } = useStore();
  const [over, setOver] = useState(false); const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { send({ type: 'courses', subject }); }, [subject]);
  const t = TEACHERS[subject]; const files = courses[subject];
  const upload = async (list: FileList | File[]) => {
    setBusy(true);
    for (const f of Array.from(list)) {
      try {
        const res = await fetch(`/api/cours/${subject}?name=${encodeURIComponent(f.name)}`, { method: 'POST', body: f });
        if (!res.ok) toast((await res.json()).error ?? `Échec : ${f.name}`, 'erreur'); else toast(`${f.name} ajouté`, 'info');
      } catch { toast(`Échec : ${f.name}`, 'erreur'); }
    }
    setBusy(false); send({ type: 'courses', subject });
  };
  const remove = async (name: string) => { if (confirm(`Retirer « ${name} » ?`)) { await fetch(`/api/cours/${subject}?name=${encodeURIComponent(name)}`, { method: 'DELETE' }); send({ type: 'courses', subject }); } };
  return (
    <div className="page" style={{ ['--accent' as string]: t.color }}>
      <SubjectTabs />
      <section className="panel">
        <h3>Mes cours · {t.subject}</h3>
        <p className="muted small">Dépose tes PDF, tes notes (.md, .txt) et tes annales. {t.name} en retrouve les passages utiles à chaque question et les cite (« cours : fichier, p. N »). Tout reste sur ton ordinateur ; seuls les quelques passages utiles sont envoyés à Claude.</p>
        <div className={`drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void upload(e.dataTransfer.files); }} onClick={() => input.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') input.current?.click(); }}>
          <b>{busy ? 'Envoi…' : 'Dépose tes fichiers ici'}</b><small>ou clique pour choisir · PDF, .md, .txt · 30 Mo max</small>
          <input ref={input} type="file" multiple accept=".pdf,.md,.txt" hidden onChange={(e) => { if (e.target.files) void upload(e.target.files); e.target.value = ''; }} />
        </div>
        {files && files.length > 0 ? (
          <ul className="files">{files.map((f) => <li key={f.name}><span>📄 {f.name}</span><small>{(f.size / 1024).toFixed(0)} Ko · {f.chunks} passages</small><button className="linkbtn" onClick={() => remove(f.name)}>Retirer</button></li>)}</ul>
        ) : <p className="muted">Aucun cours déposé : {t.name} s'appuie sur le programme officiel. Sans tes cours, c'est un Claude générique avec un chapeau : dépose-les.</p>}
        {files?.some((f) => f.chunks === 0) && <p className="banner bad">Un fichier n'a pas pu être lu (PDF scanné sans texte ?). Il faut un PDF dont on peut sélectionner le texte.</p>}
      </section>
    </div>
  );
}
