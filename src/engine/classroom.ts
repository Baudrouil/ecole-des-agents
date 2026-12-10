// La salle de classe, dessinée entièrement en code (320 × 180), sans aucune image externe.
// Style « carré et futuriste » : murs bleu nuit, néons, tableau. Chaque prof a son sprite, sa couleur, ses accessoires.
import type { SubjectId } from '../../shared/protocol.ts';
import { TEACHERS } from '../../shared/teachers.ts';

export const W = 320; export const H = 180;
const FLOOR = 120; const FEET = 134;

export interface SceneState {
  mode: 'lineup' | 'class';
  subject: SubjectId | null;       // le prof qui fait cours (mode class)
  hovered: SubjectId | null;       // le prof mis en avant (mode lineup)
  arrivedAt: number;               // instant où le prof entre par la porte
  talking: boolean; thinking: boolean;
  level?: number;
}

const rect = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
const ease = (p: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);

function rng(seed: number) { let s = seed; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
const STARS = (() => { const r = rng(7); return Array.from({ length: 22 }, () => ({ x: 4 + r() * 312, y: 4 + r() * 22, p: r() * 6 })); })();

function room(c: CanvasRenderingContext2D, t: number, accent: string) {
  rect(c, 0, 0, W, FLOOR, '#0d1526');
  for (let y = 0; y < FLOOR; y += 20) rect(c, 0, y, W, 1, '#121c33');
  for (const s of STARS) if (Math.sin(t / 700 + s.p) > -0.4) rect(c, s.x, s.y, 1, 1, '#4a5d8c');
  rect(c, 0, FLOOR - 6, W, 2, accent + '55'); rect(c, 0, FLOOR - 4, W, 4, '#1a2742');
  rect(c, 0, FLOOR, W, H - FLOOR, '#111b31');
  for (let y = FLOOR + 4; y < H; y += 14) rect(c, 0, y, W, 1, '#16223c');
  for (let x = 0; x < W; x += 28) rect(c, x, FLOOR, 1, H - FLOOR, '#16223c');
  // porte
  rect(c, 6, 40, 32, 80, '#223250'); rect(c, 9, 43, 26, 77, '#0a1020'); rect(c, 12, 46, 20, 74, '#141f38');
  rect(c, 29, 84, 2, 5, accent); rect(c, 14, 36, 24, 2, accent);
  // horloge
  rect(c, 14, 14, 16, 16, '#223250'); rect(c, 16, 16, 12, 12, '#0a1020');
  const a = t / 5000; rect(c, 22 + Math.cos(a) * 3, 22 + Math.sin(a) * 3, 1, 1, accent); rect(c, 22, 20, 1, 3, '#8aa0c8'); rect(c, 22, 22, 3, 1, '#8aa0c8');
  // étagère
  rect(c, 276, 28, 38, 90, '#1a2742'); rect(c, 278, 30, 34, 86, '#0a1020');
  const cols = ['#4aa8ff', '#3ddc97', '#ff9f43', '#ff6ad5', '#ffd23d', '#9aa4ff'];
  for (let r = 0; r < 4; r++) { rect(c, 278, 56 + r * 21, 34, 2, '#2a3a5e'); let x = 280; let i = r * 2; while (x < 308) { const w = 3 + ((i * 7) % 3); rect(c, x, 36 + r * 21 + (i % 3), w, 19 - (i % 3), cols[i % cols.length]!); x += w + 1; i++; } }
}

function boardText(c: CanvasRenderingContext2D, text: string, x: number, y: number, col: string) { c.fillStyle = col; c.font = '8px "Pixelify Sans", monospace'; c.textBaseline = 'alphabetic'; c.fillText(text, x, y); }

function board(c: CanvasRenderingContext2D, t: number, s: SceneState, accent: string) {
  rect(c, 90, 14, 172, 80, '#22304f'); rect(c, 93, 17, 166, 74, accent + '88'); rect(c, 94, 18, 164, 72, '#06201f');
  rect(c, 96, 92, 160, 3, '#2a3a5e');
  const x0 = 102; let reveal = s.talking ? 99 : 99; void reveal;
  const writing = (t / 90) % 40;
  if (s.mode === 'lineup') {
    boardText(c, 'ÉCOLE DES AGENTS', 118, 44, accent);
    boardText(c, 'Choisis ta matière :', 114, 62, '#9fe8d8'); boardText(c, 'le prof arrive.', 114, 74, '#9fe8d8');
    return;
  }
  const sub = s.subject;
  if (sub === 'maths') {
    boardText(c, "f(x) = x² − 3x + 1", x0, 32, '#d8f4ee'); boardText(c, "f'(x) = 2x − 3", x0, 44, '#d8f4ee');
    rect(c, 150, 52, 1, 34, '#4a8f86'); rect(c, 112, 78, 100, 1, '#4a8f86');
    for (let i = 0; i <= 40; i++) { const x = 118 + i * 2; const u = (i - 20) / 10; const y = 82 - (u * u * 6 - 2); rect(c, x, Math.max(52, y), 2, 2, accent); }
    boardText(c, '∫  Σ  π', 220, 84, '#8fd9cb');
  } else if (sub === 'nsi') {
    boardText(c, 'def fusion(a, b):', x0, 30, '#ffd23d'); boardText(c, '    while a and b:', x0, 41, '#d8f4ee');
    boardText(c, '        if a[0] < b[0]:', x0, 52, '#d8f4ee'); boardText(c, '            r.append(a.pop(0))', x0, 63, '#9bf2c9');
    boardText(c, '    return r + a + b', x0, 74, '#d8f4ee'); if (Math.floor(t / 500) % 2) rect(c, 168, 67, 4, 8, accent);
  } else if (sub === 'anglais') {
    boardText(c, 'Hello!', x0 + 24, 32, '#ffd0a0'); boardText(c, 'pitch · deploy · scale', x0, 46, '#d8f4ee');
    boardText(c, '“Tell me about yourself.”', x0, 62, '#9fe8d8'); boardText(c, 'Past simple vs perfect', x0, 76, '#d8f4ee');
  }
  if (s.talking) rect(c, x0 + writing * 4, 84, 2, 2, '#ffffff66');
}

function hair(c: CanvasRenderingContext2D, sub: SubjectId, x: number, y: number, t: number) {
  if (sub === 'maths') { rect(c, x - 5, y - 30, 10, 5, '#5a3a22'); rect(c, x - 3, y - 33, 6, 3, '#5a3a22'); rect(c, x - 5, y - 26, 1, 4, '#5a3a22'); rect(c, x + 4, y - 26, 1, 4, '#5a3a22'); }
  if (sub === 'nsi') { rect(c, x - 5, y - 30, 10, 4, '#15171f'); rect(c, x - 5, y - 26, 1, 2, '#15171f'); rect(c, x + 4, y - 26, 1, 2, '#15171f'); }
  if (sub === 'anglais') { const sw = Math.round(Math.sin(t / 380)); rect(c, x - 5, y - 30, 10, 5, '#f2c14e'); rect(c, x - 5, y - 26, 2, 5, '#f2c14e'); rect(c, x + 4 + sw, y - 27, 3, 9, '#f2c14e'); rect(c, x + 4, y - 27, 1, 4, '#f2c14e'); }
}

function teacher(c: CanvasRenderingContext2D, sub: SubjectId, x: number, y: number, t: number, o: { walking: boolean; talking: boolean; armUp: boolean; flip?: boolean }) {
  const col = TEACHERS[sub].color; const skin = sub === 'nsi' ? '#e0ac86' : '#f0c9a6';
  const bob = o.walking ? Math.round(Math.sin(t / 110)) : Math.round(Math.sin(t / 700) * 0.6);
  const step = o.walking ? Math.sin(t / 110) > 0 : false; const yy = y + bob;
  rect(c, x - 7, y - 1, 14, 2, '#00000055');
  const legCol = sub === 'maths' ? '#1d2a4f' : sub === 'nsi' ? '#233456' : '#2b2f3a';
  rect(c, x - 4, yy - 9, 3, 9 - (step ? 2 : 0), legCol); rect(c, x + 1, yy - 9, 3, 9 - (step ? 0 : 2), legCol);
  rect(c, x - 5, yy - 1 - (step ? 2 : 0), 4, 1, '#0a0e18'); rect(c, x + 1, yy - 1 - (step ? 0 : 2), 4, 1, '#0a0e18');
  const body = sub === 'maths' ? '#2f6fd6' : sub === 'nsi' ? '#39414f' : '#ff9f43';
  const dark = sub === 'maths' ? '#255aac' : sub === 'nsi' ? '#2d3441' : '#d9822a';
  rect(c, x - 5, yy - 19, 10, 11, body); rect(c, x - 8, yy - 18, 3, 9, dark);
  if (o.armUp) { rect(c, x + 5, yy - 24, 3, 7, dark); rect(c, x + 5, yy - 26, 3, 2, skin); } else { rect(c, x + 5, yy - 18, 3, 9, dark); rect(c, x + 5, yy - 9, 3, 2, skin); }
  rect(c, x - 8, yy - 9, 3, 2, skin);
  if (sub === 'maths') { rect(c, x - 1, yy - 19, 2, 5, '#ffffff'); rect(c, x - 5, yy - 10, 10, 2, '#1d2a4f'); if (o.armUp) rect(c, x + 8, yy - 36, 1, 12, '#c9a46a'); }
  if (sub === 'nsi') { rect(c, x - 5, yy - 19, 10, 2, '#2d3441'); rect(c, x - 2, yy - 17, 1, 4, '#3ddc97'); rect(c, x + 1, yy - 17, 1, 4, '#3ddc97'); }
  if (sub === 'anglais') { rect(c, x - 1, yy - 19, 2, 11, '#ffd0a0'); rect(c, x - 11, yy - 12, 4, 4, '#f6f6f6'); rect(c, x - 11, yy - 12, 4, 1, '#d8d8d8'); if (Math.floor(t / 400) % 2) rect(c, x - 10, yy - 15, 1, 2, '#ffffff88'); else rect(c, x - 8, yy - 16, 1, 2, '#ffffff88'); }
  rect(c, x - 4, yy - 27, 8, 8, skin); hair(c, sub, x, yy, t);
  rect(c, x - 2, yy - 24, 1, 2, '#1a1a24'); rect(c, x + 1, yy - 24, 1, 2, '#1a1a24');
  if (sub === 'maths') { rect(c, x - 3, yy - 25, 3, 1, '#1a1a24'); rect(c, x, yy - 25, 3, 1, '#1a1a24'); }
  if (sub === 'nsi') { rect(c, x - 5, yy - 27, 1, 5, col); rect(c, x + 4, yy - 27, 1, 5, col); rect(c, x - 4, yy - 31, 8, 1, col); rect(c, x - 3, yy - 21, 6, 1, '#b98a68'); }
  const open = o.talking && Math.floor(t / 150) % 2 === 0;
  rect(c, x - 1, yy - 21, 2, open ? 2 : 1, '#8a3a3a');
}

function bubble(c: CanvasRenderingContext2D, x: number, y: number, t: number) {
  rect(c, x, y, 22, 11, '#ffffff'); rect(c, x + 3, y + 11, 3, 2, '#ffffff');
  for (let i = 0; i < 3; i++) rect(c, x + 5 + i * 6, y + 4 - (Math.floor(t / 250) % 3 === i ? 1 : 0), 3, 3, '#223250');
}

function foreground(c: CanvasRenderingContext2D, t: number, accent: string) {
  rect(c, 110, 150, 100, 6, '#2a3a5e'); rect(c, 110, 156, 100, 1, '#1a2742'); rect(c, 114, 157, 4, 18, '#1a2742'); rect(c, 202, 157, 4, 18, '#1a2742');
  rect(c, 146, 142, 28, 9, '#0a1020'); rect(c, 148, 144, 24, 5, accent + 'cc'); for (let i = 0; i < 3; i++) rect(c, 150, 145 + i, 6 + ((i * 5 + Math.floor(t / 400)) % 12), 1, '#06201f');
  rect(c, 152, 126, 16, 14, '#0e1424'); rect(c, 154, 120, 12, 11, '#3a2a22'); rect(c, 154, 120, 12, 4, '#1a1410');
}

export function draw(c: CanvasRenderingContext2D, t: number, s: SceneState) {
  c.imageSmoothingEnabled = false;
  const accent = s.subject ? TEACHERS[s.subject].color : s.hovered ? TEACHERS[s.hovered].color : '#38f2ff';
  c.clearRect(0, 0, W, H);
  room(c, t, accent);
  board(c, t, s, accent);
  if (s.mode === 'lineup') {
    const order: SubjectId[] = ['maths', 'nsi', 'anglais']; const xs = [128, 176, 224];
    order.forEach((sub, i) => {
      const hot = s.hovered === sub; const y = FEET + (hot ? 8 : 0) - 4;
      if (hot) { rect(c, xs[i]! - 14, y - 2, 28, 3, TEACHERS[sub].color + '66'); }
      teacher(c, sub, xs[i]!, y, t + i * 300, { walking: false, talking: hot, armUp: hot && Math.floor(t / 600) % 2 === 0 });
    });
    if (s.hovered) { const i = order.indexOf(s.hovered); boardText(c, TEACHERS[s.hovered].name, xs[i]! - 22, FEET - 40, TEACHERS[s.hovered].color); }
  } else if (s.subject) {
    const p = (t - s.arrivedAt) / 2000; const arriving = p < 1;
    const doorOpen = Math.min(1, Math.max(0, (t - s.arrivedAt) / 300)) * (arriving ? 1 : Math.max(0, 1 - (p - 1) * 3));
    if (arriving) rect(c, 12, 46, Math.round(20 * doorOpen), 74, '#f2e6a0');
    const x = 24 + (74 - 24) * ease(p); const y = FEET;
    teacher(c, s.subject, x, y, t, { walking: arriving, talking: s.talking && !arriving, armUp: !arriving && (s.talking || s.thinking) && Math.floor(t / 700) % 2 === 0 });
    if (s.thinking && !arriving) bubble(c, x + 6, y - 46, t);
  }
  foreground(c, t, accent);
}
