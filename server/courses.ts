// Tes vrais cours : tu déposes des PDF, notes (.md, .txt) et annales dans cours/<matière>/. Le serveur en extrait le
// texte, le découpe en passages et retrouve les plus pertinents pour la question du moment (classement BM25).
// Le prof ne voit que ces quelques passages, pas tout le dossier, et doit les citer.
import { mkdir, readdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { extractText, getDocumentProxy } from 'unpdf';
import type { CourseFile, SubjectId } from '../shared/protocol.ts';
import { COURS, normalize } from './memory.ts';

export const MAX_UPLOAD = 30 * 1024 * 1024;
const EXT = new Set(['.pdf', '.md', '.txt']);
const STOP = new Set(('le la les un une des de du et en a au aux ce ces que qui quoi dans par pour sur avec est sont etre il elle on nous vous ils elles se sa son ses leur leurs ne pas plus ou mais donc car si the of and to in is are for on with as by that this it be at an or from').split(' '));

interface Chunk { file: string; page: number | null; text: string; terms: Map<string, number>; len: number }
interface Index { sig: string; chunks: Chunk[]; files: CourseFile[]; df: Map<string, number>; avg: number }
const cache = new Map<SubjectId, Index>();

const tokens = (t: string) => normalize(t).split(' ').filter((w) => w.length > 1 && !STOP.has(w));

function chunkText(text: string, size = 900): string[] {
  const paras = text.replace(/\r/g, '').split(/\n{2,}|(?<=[.!?])\s+(?=[A-ZÉÈÀ])/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const out: string[] = []; let cur = '';
  for (const p of paras) {
    if ((cur + ' ' + p).length > size && cur) { out.push(cur); cur = cur.slice(-120) + ' ' + p; } else cur = cur ? cur + ' ' + p : p;
    while (cur.length > size * 1.6) { out.push(cur.slice(0, size)); cur = cur.slice(size - 120); }
  }
  if (cur.trim()) out.push(cur);
  return out;
}

async function extract(file: string): Promise<{ page: number | null; text: string }[]> {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.pdf') {
    const pdf = await getDocumentProxy(new Uint8Array(await readFile(file)));
    const { text } = await extractText(pdf, { mergePages: false });
    return (text as string[]).map((t, i) => ({ page: i + 1, text: t }));
  }
  return [{ page: null, text: (await readFile(file, 'utf8')).slice(0, 2_000_000) }];
}

const folder = (s: SubjectId) => path.join(COURS, s);

async function build(s: SubjectId): Promise<Index> {
  const d = folder(s);
  await mkdir(d, { recursive: true });
  const names = (await readdir(d)).filter((n) => EXT.has(path.extname(n).toLowerCase())).sort();
  const stats = await Promise.all(names.map((n) => stat(path.join(d, n))));
  const sig = names.map((n, i) => `${n}:${stats[i]!.mtimeMs}:${stats[i]!.size}`).join('|');
  const old = cache.get(s);
  if (old && old.sig === sig) return old;
  const chunks: Chunk[] = []; const files: CourseFile[] = [];
  for (let i = 0; i < names.length; i++) {
    const name = names[i]!; let count = 0;
    try {
      for (const pg of await extract(path.join(d, name))) {
        for (const text of chunkText(pg.text)) {
          const terms = new Map<string, number>(); const tk = tokens(text);
          for (const w of tk) terms.set(w, (terms.get(w) ?? 0) + 1);
          chunks.push({ file: name, page: pg.page, text, terms, len: tk.length || 1 }); count++;
        }
      }
    } catch (e) { console.warn(`Cours illisible : ${name} (${e instanceof Error ? e.message : e})`); }
    files.push({ name, size: stats[i]!.size, chunks: count, kind: path.extname(name).slice(1).toLowerCase() });
  }
  const df = new Map<string, number>();
  for (const c of chunks) for (const w of c.terms.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  const avg = chunks.reduce((a, c) => a + c.len, 0) / (chunks.length || 1);
  const idx = { sig, chunks, files, df, avg }; cache.set(s, idx); return idx;
}

export async function listCourses(s: SubjectId): Promise<CourseFile[]> { return (await build(s)).files; }

/** Les passages de tes cours les plus proches de la question (rien si tu n'as rien déposé). */
export async function searchCourses(s: SubjectId, query: string, k = 3): Promise<{ file: string; page: number | null; text: string }[]> {
  const idx = await build(s);
  if (!idx.chunks.length) return [];
  const q = [...new Set(tokens(query))];
  const N = idx.chunks.length;
  const scored = idx.chunks.map((c) => {
    let score = 0;
    for (const w of q) {
      const f = c.terms.get(w); if (!f) continue;
      const n = idx.df.get(w) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (c.len / idx.avg))));
    }
    return { c, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, k);
  return scored.map(({ c }) => ({ file: c.file, page: c.page, text: c.text.slice(0, 1400) }));
}

export function safeName(raw: string): string | null {
  const base = path.basename(raw).normalize('NFC').replace(/[^\p{L}\p{N}._ ()-]+/gu, '_').replace(/^\.+/, '').slice(0, 120);
  return EXT.has(path.extname(base).toLowerCase()) ? base : null;
}
export async function saveCourse(s: SubjectId, name: string, data: Buffer) {
  await mkdir(folder(s), { recursive: true });
  await writeFile(path.join(folder(s), name), data);
}
export async function deleteCourse(s: SubjectId, name: string) {
  const n = safeName(name); if (!n) return;
  await unlink(path.join(folder(s), n)).catch(() => {});
}
