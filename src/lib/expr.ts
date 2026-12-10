// Un petit évaluateur d'expressions en x (pour tracer les courbes du tableau), sans eval ni dépendance.
// Exemples : x^2-3*x+1, 2x*sin(x), sqrt(x)/ln(x+1), exp(-x^2)
type Node = (x: number) => number;
const FUNCS: Record<string, (v: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, ln: Math.log, log: Math.log10, sqrt: Math.sqrt, abs: Math.abs,
  asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
};
const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E };

type Tok = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };

function lex(src: string): Tok[] {
  const out: Tok[] = []; const s = src.replace(/\s+/g, '').replace(/\*\*/g, '^').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/×|·/g, '*').replace(/−/g, '-');
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (/[0-9.,]/.test(c)) { let j = i; while (j < s.length && /[0-9.,]/.test(s[j]!)) j++; out.push({ t: 'num', v: parseFloat(s.slice(i, j).replace(',', '.')) }); i = j; }
    else if (/[a-zA-Z]/.test(c)) { let j = i; while (j < s.length && /[a-zA-Z]/.test(s[j]!)) j++; out.push({ t: 'id', v: s.slice(i, j).toLowerCase() }); i = j; }
    else if ('+-*/^()'.includes(c)) { out.push({ t: 'op', v: c }); i++; }
    else throw new Error(`Caractère inattendu « ${c} »`);
  }
  return out;
}

export function compile(src: string): Node {
  const toks = lex(src); let p = 0;
  const peek = () => toks[p]; const isOp = (v: string) => { const t = toks[p]; return !!t && t.t === 'op' && t.v === v; };
  function expr(): Node {
    let l = term();
    while (isOp('+') || isOp('-')) { const op = (toks[p++] as { v: string }).v; const a = l; const r = term(); l = op === '+' ? (x) => a(x) + r(x) : (x) => a(x) - r(x); }
    return l;
  }
  function term(): Node {
    let l = unary();
    for (;;) {
      const t = peek();
      if (isOp('*') || isOp('/')) { const op = (toks[p++] as { v: string }).v; const a = l; const r = unary(); l = op === '*' ? (x) => a(x) * r(x) : (x) => a(x) / r(x); }
      else if (t && (t.t === 'num' || t.t === 'id' || (t.t === 'op' && t.v === '('))) { const a = l; const r = unary(); l = (x) => a(x) * r(x); } // multiplication implicite : 2x, 3(x+1)
      else break;
    }
    return l;
  }
  function unary(): Node {
    if (isOp('-')) { p++; const a = unary(); return (x) => -a(x); }
    if (isOp('+')) { p++; return unary(); }
    return power();
  }
  function power(): Node {
    const base = atom();
    if (isOp('^')) { p++; const e = unary(); return (x) => Math.pow(base(x), e(x)); }
    return base;
  }
  function atom(): Node {
    const t = toks[p++];
    if (!t) throw new Error('Expression incomplète');
    if (t.t === 'num') { const v = t.v; return () => v; }
    if (t.t === 'op' && t.v === '(') { const e = expr(); if (!isOp(')')) throw new Error('Parenthèse manquante'); p++; return e; }
    if (t.t === 'id') {
      const f = FUNCS[t.v];
      if (f) { if (!isOp('(')) throw new Error(`${t.v} attend des parenthèses`); p++; const a = expr(); if (!isOp(')')) throw new Error('Parenthèse manquante'); p++; return (x) => f(a(x)); }
      if (t.v === 'x') return (x) => x;
      if (t.v in CONSTS) { const v = CONSTS[t.v]!; return () => v; }
      throw new Error(`Inconnu : ${t.v}`);
    }
    throw new Error(`Symbole inattendu « ${t.v} »`);
  }
  const root = expr();
  if (p < toks.length) throw new Error('Expression mal formée');
  return root;
}
