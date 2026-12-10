// L'élève écrit les maths en notation simple (x^2, sqrt(x), a/b, ln(x)) : on la transforme en LaTeX pour l'afficher.

function callToTex(s: string, name: string, wrap: (inner: string) => string): string {
  let out = ''; let i = 0;
  const re = new RegExp(`\\b${name}\\s*\\(`);
  for (;;) {
    const m = re.exec(s.slice(i));
    if (!m) { out += s.slice(i); break; }
    const start = i + m.index; const open = start + m[0].length;
    let depth = 1; let j = open;
    while (j < s.length && depth > 0) { if (s[j] === '(') depth++; else if (s[j] === ')') depth--; j++; }
    if (depth !== 0) { out += s.slice(i); break; }
    out += s.slice(i, start) + wrap(s.slice(open, j - 1)); i = j;
  }
  return out;
}

const unparen = (x: string) => (/^\(.*\)$/.test(x) && !/\)\s*[^)]*\(/.test(x.slice(1, -1)) ? x.slice(1, -1) : x);

export function toTex(src: string): string {
  let s = src;
  s = callToTex(s, 'sqrt', (i) => `\\sqrt{${toTex(i)}}`);
  s = callToTex(s, 'abs', (i) => `\\left|${toTex(i)}\\right|`);
  s = s.replace(/(\d),(\d)/g, '$1{,}$2').replace(/\binter\b/g, '\\cap ').replace(/\bunion\b/g, '\\cup ').replace(/\bappartient\b/g, '\\in ');
  s = s.replace(/<=/g, '\\le ').replace(/>=/g, '\\ge ').replace(/!=/g, '\\ne ').replace(/->/g, '\\to ')
    .replace(/\bpi\b/g, '\\pi ').replace(/\binf(?:ini)?\b/g, '\\infty ').replace(/\*/g, '\\cdot ')
    .replace(/\b(ln|exp|sin|cos|tan)\s*\(/g, '\\$1(')
    .replace(/\^\(([^()]*)\)/g, '^{$1}').replace(/\^(-?[A-Za-z0-9.]+)/g, '^{$1}')
    .replace(/_\(([^()]*)\)/g, '_{$1}').replace(/_([A-Za-z0-9]+)/g, '_{$1}');
  const atom = '[A-Za-z0-9.\\\\]+(?:\\{,\\}[0-9]+)?(?:\\^\\{[^}]*\\})?(?:_\\{[^}]*\\})?';
  const operand = `((?:${atom})?\\([^()]*\\)|${atom})`;
  const frac = new RegExp(`${operand}\\s*\\/\\s*${operand}`);
  for (let k = 0; k < 4 && frac.test(s); k++) s = s.replace(frac, (_m, a: string, b: string) => `\\frac{${unparen(a)}}{${unparen(b)}}`);
  return s.replace(/ {2,}/g, ' ');
}

const KNOWN = /\b(sqrt|ln|exp|sin|cos|tan|abs|pi|inf|infini|inter|union|appartient|et|ou|donc|car|si)\b/gi;
/** Un message qui est une expression (pas une phrase) : aucun mot de 4 lettres ou plus une fois enlevés sqrt, ln, inter… */
export function isMathy(text: string): boolean {
  return !/[A-Za-zÀ-ÿ]{4,}/.test(text.replace(KNOWN, ''));
}
const TOKEN = /(?<![\w$\\])((?:[A-Za-z0-9.,]+(?:\^[-\w.{}()]+)+)|(?:sqrt|ln|exp|sin|cos|tan)\([^()]*\)|(?:[0-9]+|[A-Za-z])\/(?:[0-9]+|[A-Za-z]))(?![\w$])/g;
/** Prépare ce que l'élève a écrit : expression seule → formule ; phrase → seuls les morceaux (x^2, 1/x, ln(x)) passent en formule. */
export function composeMath(raw: string, forceMath: boolean): string {
  const t = raw.trim();
  if (!t || t.includes('$') || t.includes('```')) return t;
  if (forceMath || isMathy(t)) return `$${t}$`;
  return t.replace(TOKEN, (m) => `$${m}$`);
}

/** Boutons d'insertion rapide sous la zone de saisie. */
export const SYMBOLS: { label: string; insert: string }[] = [
  { label: 'x²', insert: '^2' }, { label: '√', insert: 'sqrt()' }, { label: 'a/b', insert: '/' }, { label: 'ln', insert: 'ln()' },
  { label: 'e^', insert: 'exp()' }, { label: 'π', insert: 'pi' }, { label: '∞', insert: 'inf' }, { label: '≤', insert: '<=' }, { label: '≥', insert: '>=' }, { label: '→', insert: '->' },
];
