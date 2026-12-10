// Les blocs du tableau : courbes, tableaux de variations, arbres, graphes, piles/files/tris pas à pas, tableaux,
// vocabulaire, cartes de révision, minuteur, et code Python / SQL qu'on peut modifier et exécuter.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { SubjectId } from '../../shared/protocol.ts';
import { TEACHERS } from '../../shared/teachers.ts';
import { compile } from '../lib/expr.ts';
import { speak } from '../lib/voice.ts';
import { Rich, type BoardBlock } from '../lib/richtext.tsx';
import { send } from '../net/link.ts';

const COLORS = ['#38f2ff', '#ff6ad5', '#ffd23d', '#7dff8b', '#ff9f43'];

function parse<T>(body: string): { ok: true; data: T } | { ok: false; error: string } {
  try { return { ok: true, data: JSON.parse(body) as T }; } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'JSON invalide' }; }
}

function Frame({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  return <section className={`block ${wide ? 'wide' : ''}`}><header>{title}</header><div className="block-body">{children}</div></section>;
}
const Broken = ({ kind, error, body }: { kind: string; error: string; body: string }) => (
  <Frame title={kind}><p className="warn">Bloc illisible ({error}).</p><pre className="code">{body}</pre></Frame>
);

// ---------- courbes ----------
function niceStep(range: number, target = 8) {
  const raw = range / target; const p = Math.pow(10, Math.floor(Math.log10(raw))); const n = raw / p;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p;
}
const fmt = (v: number) => (Math.abs(v) < 1e-9 ? '0' : String(Math.round(v * 1000) / 1000).replace('-', '−'));

interface PlotData { fns: { f: string; label?: string }[]; xmin?: number; xmax?: number; ymin?: number; ymax?: number; points?: { x: number; y: number; label?: string }[]; title?: string }
function Plot({ body }: { body: string }) {
  const r = useMemo(() => parse<PlotData>(body), [body]);
  if (!r.ok) return <Broken kind="Courbe" error={r.error} body={body} />;
  const d = r.data; const W = 520, H = 340, L = 38, R = 14, T = 14, B = 26;
  const xmin = d.xmin ?? -5, xmax = d.xmax ?? 5;
  let fns: { fn: (x: number) => number; label: string }[];
  try { fns = (d.fns ?? []).map((f, i) => ({ fn: compile(f.f), label: f.label ?? `f${i + 1}` })); } catch (e) { return <Broken kind="Courbe" error={e instanceof Error ? e.message : 'expression'} body={body} />; }
  const N = 400; const sampled = fns.map(({ fn }) => Array.from({ length: N + 1 }, (_, i) => { const x = xmin + ((xmax - xmin) * i) / N; let y = NaN; try { y = fn(x); } catch { /* NaN */ } return { x, y: Number.isFinite(y) ? y : NaN }; }));
  let ymin = d.ymin, ymax = d.ymax;
  if (ymin === undefined || ymax === undefined) {
    const ys = sampled.flat().map((p) => p.y).filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
    const lo = ys.length ? ys[Math.floor(ys.length * 0.02)]! : -5; const hi = ys.length ? ys[Math.ceil(ys.length * 0.98) - 1]! : 5;
    const pad = (hi - lo || 2) * 0.12; ymin ??= lo - pad; ymax ??= hi + pad;
  }
  for (const p of d.points ?? []) { ymin = Math.min(ymin, p.y - 0.5); ymax = Math.max(ymax, p.y + 0.5); }
  if (ymax === ymin) { ymax = ymin + 2; }
  const sx = (x: number) => L + ((x - xmin) / (xmax - xmin)) * (W - L - R);
  const sy = (y: number) => H - B - ((y - ymin!) / (ymax! - ymin!)) * (H - T - B);
  const xs = niceStep(xmax - xmin), ys = niceStep(ymax - ymin);
  const xt: number[] = []; for (let v = Math.ceil(xmin / xs) * xs; v <= xmax + 1e-9; v += xs) xt.push(v);
  const yt: number[] = []; for (let v = Math.ceil(ymin / ys) * ys; v <= ymax + 1e-9; v += ys) yt.push(v);
  const paths = sampled.map((pts) => {
    let s = ''; let pen = false; let prev = NaN;
    for (const p of pts) {
      const Y = sy(p.y);
      if (!Number.isFinite(p.y) || Y < T - 400 || Y > H + 400 || (Number.isFinite(prev) && Math.abs(Y - prev) > (H - T) * 1.5)) { pen = false; prev = NaN; continue; }
      s += `${pen ? 'L' : 'M'}${sx(p.x).toFixed(1)},${Y.toFixed(1)}`; pen = true; prev = Y;
    }
    return s;
  });
  return (
    <Frame title={d.title ?? 'Courbe'} wide>
      <svg viewBox={`0 0 ${W} ${H}`} className="plot" role="img" aria-label="courbe">
        <defs><clipPath id="clip"><rect x={L} y={T} width={W - L - R} height={H - T - B} /></clipPath></defs>
        {xt.map((v) => <g key={`x${v}`}><line x1={sx(v)} x2={sx(v)} y1={T} y2={H - B} className="grid" /><text x={sx(v)} y={H - B + 14} className="tick" textAnchor="middle">{fmt(v)}</text></g>)}
        {yt.map((v) => <g key={`y${v}`}><line x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} className="grid" /><text x={L - 5} y={sy(v) + 3} className="tick" textAnchor="end">{fmt(v)}</text></g>)}
        {xmin < 0 && xmax > 0 && <line x1={sx(0)} x2={sx(0)} y1={T} y2={H - B} className="axis" />}
        {ymin < 0 && ymax > 0 && <line x1={L} x2={W - R} y1={sy(0)} y2={sy(0)} className="axis" />}
        <g clipPath="url(#clip)">{paths.map((p, i) => <path key={i} d={p} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth={2.2} />)}</g>
        {(d.points ?? []).map((p, i) => <g key={i}><circle cx={sx(p.x)} cy={sy(p.y)} r={4} fill="#ffd23d" />{p.label && <text x={sx(p.x) + 7} y={sy(p.y) - 7} className="tick strong">{p.label}</text>}</g>)}
      </svg>
      <div className="legend">{fns.map((f, i) => <span key={i} style={{ color: COLORS[i % COLORS.length] }}>━ {f.label}(x) = {(d.fns[i]!.f)}</span>)}</div>
    </Frame>
  );
}

// ---------- tableau de variations ----------
interface VarData { x: string[]; rows: { label: string; signs?: string[]; arrows?: ('up' | 'down')[]; values?: string[] }[] }
function Variations({ body }: { body: string }) {
  const r = useMemo(() => parse<VarData>(body), [body]);
  if (!r.ok) return <Broken kind="Tableau de variations" error={r.error} body={body} />;
  const { x, rows } = r.data; const n = x.length; if (n < 2) return <Broken kind="Tableau de variations" error="au moins 2 valeurs de x" body={body} />;
  const W = 520, LW = 86, P = 36; const col = (i: number) => LW + P + (i * (W - LW - 2 * P)) / (n - 1);
  const heights = rows.map((row) => (row.arrows ? 84 : 34)); const H = 34 + heights.reduce((a, b) => a + b, 0);
  let y0 = 34;
  return (
    <Frame title="Tableau de variations" wide>
      <svg viewBox={`0 0 ${W} ${H}`} className="vartab">
        <rect x={1} y={1} width={W - 2} height={H - 2} className="vt-frame" />
        <line x1={LW} x2={LW} y1={0} y2={H} className="vt-line" />
        <text x={LW / 2} y={22} textAnchor="middle" className="vt-label">x</text>
        {x.map((v, i) => <text key={i} x={col(i)} y={22} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} dx={i === 0 ? -P + 4 : i === n - 1 ? P - 4 : 0} className="vt-text">{v}</text>)}
        {rows.map((row, ri) => {
          const top = y0; const h = heights[ri]!; y0 += h;
          const mid = top + h / 2;
          return (
            <g key={ri}>
              <line x1={0} x2={W} y1={top} y2={top} className="vt-line" />
              <text x={LW / 2} y={mid + 4} textAnchor="middle" className="vt-label">{row.label}</text>
              {row.signs?.map((s, i) => {
                const isBoundary = i % 2 === 1; const cx = isBoundary ? col((i + 1) / 2) : (col(i / 2) + col(i / 2 + 1)) / 2;
                if (isBoundary && s === '||') return <g key={i}><line x1={cx - 2} x2={cx - 2} y1={top} y2={top + h} className="vt-line" /><line x1={cx + 2} x2={cx + 2} y1={top} y2={top + h} className="vt-line" /></g>;
                return <text key={i} x={cx} y={mid + 5} textAnchor="middle" className={`vt-text ${!isBoundary ? 'sign' : ''}`}>{s}</text>;
              })}
              {isBoundaryLines(row.signs, n, col, top, h)}
              {row.arrows && row.values && (() => {
                const pos = row.values.map((_, i) => {
                  const after = row.arrows![i]; const before = i > 0 ? row.arrows![i - 1] : undefined;
                  return (after === 'down' || before === 'up') ? top + 18 : top + h - 18;
                });
                return <>
                  {row.arrows.map((a, i) => {
                    const x1 = col(i) + 22, x2 = col(i + 1) - 22; const y1 = pos[i]! + (pos[i]! < mid ? 8 : -8), y2 = pos[i + 1]! + (pos[i + 1]! < mid ? 8 : -8);
                    const ang = Math.atan2(y2 - y1, x2 - x1);
                    return <g key={i}><line x1={x1} y1={y1} x2={x2} y2={y2} className="vt-arrow" /><polygon className="vt-head" points={`${x2},${y2} ${x2 - 8 * Math.cos(ang - 0.45)},${y2 - 8 * Math.sin(ang - 0.45)} ${x2 - 8 * Math.cos(ang + 0.45)},${y2 - 8 * Math.sin(ang + 0.45)}`} /></g>;
                  })}
                  {row.values.map((v, i) => <text key={i} x={col(i)} y={pos[i]! + 4} textAnchor="middle" className="vt-text">{v}</text>)}
                </>;
              })()}
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}
function isBoundaryLines(signs: string[] | undefined, n: number, col: (i: number) => number, top: number, h: number) {
  if (!signs) return null;
  return Array.from({ length: Math.max(0, n - 2) }, (_, k) => k + 1).map((i) => signs[2 * i - 1] === '||' ? null : <line key={i} x1={col(i)} x2={col(i)} y1={top} y2={top + h} className="vt-line faint" />);
}

// ---------- arbres ----------
interface TreeNode { label?: string; edge?: string; children?: TreeNode[] }
function Tree({ body }: { body: string }) {
  const r = useMemo(() => parse<TreeNode & { root?: string }>(body), [body]);
  if (!r.ok) return <Broken kind="Arbre" error={r.error} body={body} />;
  const root: TreeNode = { label: r.data.root ?? r.data.label ?? '', children: r.data.children };
  let leaf = 0; let depth = 0; const pos = new Map<TreeNode, { x: number; y: number }>();
  const walk = (n: TreeNode, d: number): number => {
    depth = Math.max(depth, d);
    const kids = n.children ?? [];
    const x = kids.length ? kids.map((k) => walk(k, d + 1)).reduce((a, b) => a + b, 0) / kids.length : leaf++;
    pos.set(n, { x, y: d }); return x;
  };
  walk(root, 0);
  const W = Math.max(280, leaf * 92), H = (depth + 1) * 78 + 10; const X = (x: number) => 46 + (leaf > 1 ? (x * (W - 92)) / (leaf - 1) : (W - 92) / 2); const Y = (y: number) => 30 + y * 78;
  const edges: ReactNode[] = []; const nodes: ReactNode[] = [];
  const draw = (n: TreeNode, k: string) => {
    const p = pos.get(n)!;
    (n.children ?? []).forEach((c, i) => {
      const q = pos.get(c)!;
      edges.push(<g key={`${k}e${i}`}><line x1={X(p.x)} y1={Y(p.y) + 14} x2={X(q.x)} y2={Y(q.y) - 14} className="tree-edge" />{c.edge && <text x={(X(p.x) + X(q.x)) / 2 + 6} y={(Y(p.y) + Y(q.y)) / 2 + 2} className="tree-edge-label">{c.edge}</text>}</g>);
      draw(c, `${k}.${i}`);
    });
    const w = Math.max(30, String(n.label ?? '').length * 8 + 16);
    nodes.push(<g key={k}><rect x={X(p.x) - w / 2} y={Y(p.y) - 14} width={w} height={28} rx={4} className="tree-node" /><text x={X(p.x)} y={Y(p.y) + 5} textAnchor="middle" className="tree-text">{n.label}</text></g>);
  };
  draw(root, 'n');
  return <Frame title="Arbre" wide><svg viewBox={`0 0 ${W} ${H}`} className="tree">{edges}{nodes}</svg></Frame>;
}

// ---------- graphes ----------
interface GraphData { nodes: string[]; edges: (string | number)[][]; directed?: boolean; highlight?: string[] }
function Graph({ body }: { body: string }) {
  const r = useMemo(() => parse<GraphData>(body), [body]);
  if (!r.ok) return <Broken kind="Graphe" error={r.error} body={body} />;
  const { nodes, edges, directed, highlight = [] } = r.data; const W = 360, H = 300, cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 38;
  const at = (i: number) => ({ x: cx + R * Math.cos((2 * Math.PI * i) / nodes.length - Math.PI / 2), y: cy + R * Math.sin((2 * Math.PI * i) / nodes.length - Math.PI / 2) });
  const idx = new Map(nodes.map((n, i) => [String(n), i]));
  return (
    <Frame title="Graphe">
      <svg viewBox={`0 0 ${W} ${H}`} className="graph">
        <defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#8aa0c8" /></marker></defs>
        {edges.map((e, i) => {
          const a = idx.get(String(e[0])), b = idx.get(String(e[1])); if (a === undefined || b === undefined) return null;
          const p = at(a), q = at(b); const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1; const ux = dx / len, uy = dy / len;
          return <g key={i}><line x1={p.x + ux * 17} y1={p.y + uy * 17} x2={q.x - ux * 17} y2={q.y - uy * 17} className="g-edge" markerEnd={directed ? 'url(#arr)' : undefined} />{e[2] !== undefined && <text x={(p.x + q.x) / 2 + 5} y={(p.y + q.y) / 2 - 5} className="tree-edge-label">{String(e[2])}</text>}</g>;
        })}
        {nodes.map((n, i) => { const p = at(i); return <g key={n}><circle cx={p.x} cy={p.y} r={16} className={`g-node ${highlight.includes(String(n)) ? 'hi' : ''}`} /><text x={p.x} y={p.y + 5} textAnchor="middle" className="tree-text">{n}</text></g>; })}
      </svg>
    </Frame>
  );
}

// ---------- piles, files, listes, tris pas à pas ----------
interface StructData { kind?: string; title?: string; steps?: { items: (string | number)[]; hi?: number[]; note?: string }[]; items?: (string | number)[]; hi?: number[] }
function Structure({ body }: { body: string }) {
  const r = useMemo(() => parse<StructData>(body), [body]);
  if (!r.ok) return <Broken kind="Structure" error={r.error} body={body} />;
  const d = r.data; const kind = d.kind ?? 'tableau'; const steps = d.steps ?? [{ items: d.items ?? [], hi: d.hi }];
  return (
    <Frame title={d.title ?? (kind === 'pile' ? 'Pile' : kind === 'file' ? 'File' : kind === 'liste' ? 'Liste' : 'Tableau')} wide>
      <div className="steps">
        {steps.map((s, si) => (
          <div key={si} className="step">
            {steps.length > 1 && <span className="step-n">{si + 1}</span>}
            {kind === 'pile' ? (
              <div className="stack">{[...s.items].reverse().map((it, i) => <div key={i} className={`cell ${s.hi?.includes(s.items.length - 1 - i) ? 'hi' : ''}`}>{String(it)}{i === 0 && <em>sommet</em>}</div>)}{!s.items.length && <div className="cell empty">vide</div>}</div>
            ) : (
              <div className="cells">
                {kind === 'file' && <span className="io">entrée →</span>}
                {s.items.map((it, i) => <div key={i} className="cellwrap"><div className={`cell ${s.hi?.includes(i) ? 'hi' : ''}`}>{String(it)}</div><small>{kind === 'liste' || kind === 'tableau' ? i : ''}</small>{kind === 'liste' && i < s.items.length - 1 && <span className="link">→</span>}</div>)}
                {kind === 'file' && <span className="io">→ sortie</span>}
                {!s.items.length && <div className="cell empty">vide</div>}
              </div>
            )}
            {s.note && <p className="note">{s.note}</p>}
          </div>
        ))}
      </div>
    </Frame>
  );
}

function TableBlock({ body }: { body: string }) {
  const r = useMemo(() => parse<{ head: string[]; rows: (string | number)[][] }>(body), [body]);
  if (!r.ok) return <Broken kind="Table" error={r.error} body={body} />;
  return <Frame title="Table"><table className="dt"><thead><tr>{r.data.head?.map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>{r.data.rows?.map((row, i) => <tr key={i}>{row.map((c, j) => <td key={j}>{String(c)}</td>)}</tr>)}</tbody></table></Frame>;
}

function Vocab({ body, subject }: { body: string; subject: SubjectId }) {
  const r = useMemo(() => parse<{ items: { en: string; fr?: string; ex?: string }[] }>(body), [body]);
  if (!r.ok) return <Broken kind="Vocabulaire" error={r.error} body={body} />;
  return (
    <Frame title="Vocabulary" wide>
      <div className="vocab">{r.data.items?.map((v, i) => (
        <div key={i} className="vcard"><div><strong>{v.en}</strong>{v.fr && <span> — {v.fr}</span>}</div>{v.ex && <em>{v.ex}</em>}
          <button className="icon" title="Écouter" onClick={() => speak(v.ex ? `${v.en}. ${v.ex}` : v.en, subject === 'anglais' ? 'en-US' : TEACHERS[subject].lang)}>🔊</button></div>
      ))}</div>
    </Frame>
  );
}

function CardBlock({ body, subject, chapter }: { body: string; subject: SubjectId; chapter?: string }) {
  const r = useMemo(() => parse<{ q: string; r: string }>(body), [body]);
  const [kept, setKept] = useState(false); const [open, setOpen] = useState(false);
  if (!r.ok) return <Broken kind="Carte" error={r.error} body={body} />;
  return (
    <Frame title="Carte de révision">
      <div className="flash" onClick={() => setOpen(!open)}><strong><Rich text={r.data.q} /></strong>{open ? <Rich text={r.data.r} /> : <p className="hint">Clique pour voir la réponse</p>}</div>
      <button className="btn small" disabled={kept} onClick={() => { send({ type: 'cardAdd', subject, q: r.data.q, r: r.data.r, chapter }); setKept(true); }}>{kept ? '✓ Gardée' : 'Garder dans mes cartes'}</button>
    </Frame>
  );
}

function Chrono({ body }: { body: string }) {
  const r = useMemo(() => parse<{ minutes: number; label?: string }>(body), [body]);
  const total = r.ok ? Math.max(1, r.data.minutes) * 60 : 60;
  const [left, setLeft] = useState(total); const [run, setRun] = useState(false);
  useEffect(() => { if (!run) return; const t = setInterval(() => setLeft((l) => (l <= 1 ? (setRun(false), 0) : l - 1)), 1000); return () => clearInterval(t); }, [run]);
  if (!r.ok) return <Broken kind="Chrono" error={r.error} body={body} />;
  return (
    <Frame title={r.data.label ?? 'Chronomètre'}>
      <div className={`chrono ${left === 0 ? 'over' : ''}`}>{String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}</div>
      <div className="row"><button className="btn small" onClick={() => setRun(!run)}>{run ? 'Pause' : left === total ? 'Démarrer' : 'Reprendre'}</button><button className="btn small ghost" onClick={() => { setRun(false); setLeft(total); }}>Remettre à zéro</button></div>
    </Frame>
  );
}

function Code({ lang, body }: { lang: 'python' | 'sql'; body: string }) {
  const [code, setCode] = useState(body); const [out, setOut] = useState<{ text: string; ok: boolean } | null>(null); const [busy, setBusy] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { setCode(body); setOut(null); }, [body]);
  useEffect(() => { if (ta.current) { ta.current.style.height = '0px'; ta.current.style.height = `${Math.min(ta.current.scrollHeight, 360)}px`; } }, [code]);
  const run = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang, code }) });
      const j = await res.json(); setOut({ text: j.output ?? j.error ?? 'Erreur', ok: !!j.ok });
    } catch { setOut({ text: 'Impossible d\'exécuter (le serveur ne répond pas).', ok: false }); }
    setBusy(false);
  };
  return (
    <Frame title={lang === 'python' ? 'Python' : 'SQL'} wide>
      <textarea ref={ta} className="codearea" value={code} spellCheck={false} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); void run(); } if (e.key === 'Tab') { e.preventDefault(); const t = e.currentTarget; const s = t.selectionStart; setCode(code.slice(0, s) + '    ' + code.slice(t.selectionEnd)); requestAnimationFrame(() => t.setSelectionRange(s + 4, s + 4)); } }} />
      <div className="row"><button className="btn small" onClick={run} disabled={busy}>{busy ? '…' : '▶ Exécuter'}</button><small className="hint">⌘/Ctrl + Entrée · tu peux modifier le code</small></div>
      {out && <pre className={`output ${out.ok ? '' : 'bad'}`}>{out.text}</pre>}
    </Frame>
  );
}

export function Block({ block, subject, chapter }: { block: BoardBlock; subject: SubjectId; chapter?: string }) {
  switch (block.kind) {
    case 'plot': return <Plot body={block.body} />;
    case 'variations': return <Variations body={block.body} />;
    case 'arbre': return <Tree body={block.body} />;
    case 'graphe': return <Graph body={block.body} />;
    case 'structure': return <Structure body={block.body} />;
    case 'table': return <TableBlock body={block.body} />;
    case 'vocab': return <Vocab body={block.body} subject={subject} />;
    case 'carte': return <CardBlock body={block.body} subject={subject} chapter={chapter} />;
    case 'chrono': return <Chrono body={block.body} />;
    case 'python': return <Code lang="python" body={block.body} />;
    case 'sql': return <Code lang="sql" body={block.body} />;
  }
}
