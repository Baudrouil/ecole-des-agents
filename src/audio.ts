// De petits sons de jeu rétro, créés en code (aucun fichier). Coupés avec le bouton « Sons ».
let ctx: AudioContext | null = null;
export const soundOn = () => localStorage.getItem('ecole.sound') !== '0';
export const setSound = (on: boolean) => localStorage.setItem('ecole.sound', on ? '1' : '0');

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'square', vol = 0.05) {
  if (!soundOn()) return;
  ctx ??= new AudioContext();
  const t0 = ctx.currentTime + start; const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
export function chime(kind: 'ok' | 'level' | 'defi' | 'send') {
  try {
    if (kind === 'send') tone(520, 0, 0.06);
    else if (kind === 'ok') { tone(660, 0, 0.08); tone(880, 0.08, 0.12); }
    else if (kind === 'defi') { tone(523, 0, 0.09); tone(659, 0.09, 0.09); tone(784, 0.18, 0.16); }
    else { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.16)); }
  } catch { /* pas de son */ }
}
