// Affichage du texte des profs et de l'élève : mini-Markdown (gras, italique, listes, titres, code) + formules KaTeX.
// Les blocs « tableau » (```plot, ```python, …) sont extraits du texte pour être montrés au tableau.
import katex from 'katex';
import 'katex/dist/katex.min.css';
import type { ReactNode } from 'react';
import { toTex } from './mathinput.ts';

export const BOARD_KINDS = ['plot', 'variations', 'arbre', 'graphe', 'structure', 'table', 'vocab', 'carte', 'chrono', 'python', 'sql'] as const;
export type BoardKind = (typeof BOARD_KINDS)[number];
export interface BoardBlock { kind: BoardKind; body: string; key: string }

const FENCE = new RegExp('```(' + BOARD_KINDS.join('|') + ')[ \\t]*\\n([\\s\\S]*?)```', 'g');

/** Sépare le texte parlé des blocs du tableau. `writing` : un bloc est encore en train de s'écrire. */
export function splitBoard(text: string): { prose: string; blocks: BoardBlock[]; writing: boolean } {
  const blocks: BoardBlock[] = [];
  let prose = text.replace(FENCE, (_m, kind: BoardKind, body: string) => { blocks.push({ kind, body: body.trim(), key: `${blocks.length}-${kind}` }); return ''; });
  let writing = false;
  const open = prose.search(new RegExp('```(' + BOARD_KINDS.join('|') + ')[ \\t]*\\n?[\\s\\S]*$'));
  if (open >= 0) { prose = prose.slice(0, open); writing = true; }
  return { prose: prose.replace(/\n{3,}/g, '\n\n').trim(), blocks, writing };
}

export function tex(src: string, display: boolean, simple = false): ReactNode {
  try {
    const html = katex.renderToString(simple ? toTex(src) : src, { displayMode: display, throwOnError: false, strict: 'ignore', trust: false, output: 'html' });
    return <span className={display ? 'math-display' : 'math'} dangerouslySetInnerHTML={{ __html: html }} />;
  } catch { return <code>{src}</code>; }
}

const INLINE = /(\$[^$\n]+?\$|`[^`\n]+`|\*\*[^*\n]+?\*\*|(?<![*\w])\*[^*\s][^*\n]*?\*(?![*\w]))/g;
function inline(text: string, simple: boolean, keyBase: string): ReactNode[] {
  const out: ReactNode[] = []; let last = 0; let n = 0;
  for (const m of text.matchAll(INLINE)) {
    const i = m.index!; const tok = m[0];
    if (i > last) out.push(text.slice(last, i));
    const k = `${keyBase}-${n++}`;
    if (tok.startsWith('$')) out.push(<span key={k}>{tex(tok.slice(1, -1), false, simple)}</span>);
    else if (tok.startsWith('`')) out.push(<code key={k}>{tok.slice(1, -1)}</code>);
    else if (tok.startsWith('**')) out.push(<strong key={k}>{inline(tok.slice(2, -2), simple, k)}</strong>);
    else out.push(<em key={k}>{inline(tok.slice(1, -1), simple, k)}</em>);
    last = i + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** `simple` : les formules sont en notation simple (x^2, sqrt(x)) et converties en LaTeX (messages de l'élève). */
export function Rich({ text, simple = false }: { text: string; simple?: boolean }) {
  const nodes: ReactNode[] = [];
  // 1) formules affichées $$…$$ et code ```…```
  const parts = text.split(/(\$\$[\s\S]+?\$\$|```[\s\S]*?```)/g);
  parts.forEach((part, pi) => {
    if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) { nodes.push(<div key={`d${pi}`}>{tex(part.slice(2, -2), true, simple)}</div>); return; }
    if (part.startsWith('```')) {
      const code = part.replace(/^```[^\n]*\n?/, '').replace(/```$/, '');
      nodes.push(<pre key={`c${pi}`} className="code">{code.trimEnd()}</pre>); return;
    }
    // 2) lignes : titres, listes, paragraphes
    let list: { ordered: boolean; items: string[] } | null = null;
    const flush = (k: string) => {
      if (!list) return;
      const L = list; list = null;
      const items = L.items.map((it, i) => <li key={i}>{inline(it, simple, `${k}-${i}`)}</li>);
      nodes.push(L.ordered ? <ol key={k}>{items}</ol> : <ul key={k}>{items}</ul>);
    };
    part.split('\n').forEach((line, li) => {
      const k = `${pi}-${li}`; const t = line.trim();
      const ul = /^[-•*]\s+(.*)/.exec(t); const ol = /^\d+[.)]\s+(.*)/.exec(t);
      if (ul || ol) { const ordered = !!ol; if (!list || list.ordered !== ordered) { flush(`l${k}`); list = { ordered, items: [] }; } list.items.push((ul ?? ol)![1]!); return; }
      flush(`l${k}`);
      if (!t) return;
      const h = /^#{1,4}\s+(.*)/.exec(t);
      if (h) nodes.push(<h4 key={k}>{inline(h[1]!, simple, k)}</h4>);
      else nodes.push(<p key={k}>{inline(t, simple, k)}</p>);
    });
    flush(`l${pi}-end`);
  });
  return <div className="rich">{nodes}</div>;
}

/** Texte à lire à voix haute : sans blocs, avec les formules dites en mots. */
export function speakable(text: string, lang: string): string {
  const fr = lang.startsWith('fr');
  const { prose } = splitBoard(text);
  return prose
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$?([^$]+)\$\$?/g, (_m, f: string) => ' ' + f
      .replace(/\\dfrac|\\frac/g, '').replace(/\}\{/g, fr ? ' sur ' : ' over ').replace(/\\sqrt/g, fr ? ' racine de ' : ' square root of ')
      .replace(/\^2/g, fr ? ' au carré' : ' squared').replace(/\^\{?([^}\s]+)\}?/g, fr ? ' puissance $1' : ' to the $1')
      .replace(/\\ln/g, ' ln ').replace(/\\le(q)?/g, fr ? ' inférieur ou égal à ' : ' less or equal to ').replace(/\\ge(q)?/g, fr ? ' supérieur ou égal à ' : ' greater or equal to ')
      .replace(/\\infty/g, fr ? ' l\'infini ' : ' infinity ').replace(/\\pi/g, ' pi ').replace(/\\cdot|\\times/g, fr ? ' fois ' : ' times ')
      .replace(/[{}\\]/g, ' ').replace(/=/g, fr ? ' égale ' : ' equals ') + ' ')
    .replace(/[*_#`>]/g, '').replace(/\(cours\s*:[^)]*\)/gi, '').replace(/\s+/g, ' ').trim();
}
