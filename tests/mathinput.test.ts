// La notation simple de l'élève devient du LaTeX lisible.
import test from 'node:test';
import assert from 'node:assert/strict';
import { composeMath, isMathy, toTex } from '../src/lib/mathinput.ts';

test('fractions, puissances, racines', () => {
  assert.equal(toTex('1/x'), '\\frac{1}{x}');
  assert.equal(toTex('x^2-3x+1'), 'x^{2}-3x+1');
  assert.equal(toTex('sqrt(x+1)'), '\\sqrt{x+1}');
  assert.equal(toTex('(x+1)/(x-1)'), '\\frac{x+1}{x-1}');
  assert.equal(toTex('e^(2x)'), 'e^{2x}');
});
test('probabilités : P(N inter I) / P(I) reste lisible', () => {
  assert.equal(toTex('P(N inter I) / P(I)'), '\\frac{P(N \\cap I)}{P(I)}');
  assert.equal(toTex('P_I(N) = 0,12 / (0,12 + 0,06) = 2/3'), 'P_{I}(N) = \\frac{0{,}12}{0{,}12 + 0{,}06} = \\frac{2}{3}');
});
test('symboles', () => {
  assert.match(toTex('x <= 3'), /\\le/);
  assert.match(toTex('lim -> inf'), /\\to .*\\infty/);
  assert.match(toTex('2*pi'), /2\\cdot \\pi/);
});
test('une expression seule passe en formule, une phrase non', () => {
  assert.equal(isMathy('P(N inter I) = 0,4 * 0,3'), true);
  assert.equal(isMathy('Avant de continuer, trace la courbe'), false);
  assert.equal(composeMath('1/x', false), '$1/x$');
  assert.equal(composeMath('Avant de continuer, trace la courbe de x^2', false), 'Avant de continuer, trace la courbe de $x^2$');
  assert.equal(composeMath('je trouve ln(2x) puis 1/x', false), 'je trouve $ln(2x)$ puis $1/x$');
  assert.equal(composeMath('déjà $x$ en formule', false), 'déjà $x$ en formule');
});
