// La voix : synthèse vocale gratuite du navigateur (le prof parle) et dictée (tu parles), sans service payant.
// La dictée utilise la reconnaissance vocale du navigateur : selon le navigateur, l'audio peut passer par ses serveurs.
const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

export const canSpeak = !!synth;
export function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const voices = synth?.getVoices() ?? [];
  const same = voices.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(lang.toLowerCase().slice(0, 2)));
  const exact = same.filter((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase());
  const pool = exact.length ? exact : same;
  return pool.find((v) => /premium|enhanced|natural|siri/i.test(v.name)) ?? pool.find((v) => v.localService) ?? pool[0];
}
export function speak(text: string, lang: string, rate = 1) {
  if (!synth || !text) return;
  synth.cancel();
  const chunks = text.match(/[^.!?…]+[.!?…]*/g) ?? [text];
  for (const c of chunks) {
    const u = new SpeechSynthesisUtterance(c.trim());
    u.lang = lang; u.rate = rate; const v = pickVoice(lang); if (v) u.voice = v;
    synth.speak(u);
  }
}
export const stopSpeaking = () => synth?.cancel();
if (synth) synth.onvoiceschanged = () => {}; // charge la liste des voix

type Rec = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: any) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
const Ctor: (new () => Rec) | undefined = typeof window !== 'undefined' ? ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition) : undefined;
export const canListen = !!Ctor;

/** Lance la dictée ; `onText` reçoit le texte reconnu ; rend une fonction pour arrêter. */
export function listen(lang: string, onText: (text: string, final: boolean) => void, onEnd: () => void): () => void {
  if (!Ctor) { onEnd(); return () => {}; }
  const r = new Ctor();
  r.lang = lang; r.interimResults = true; r.continuous = false;
  r.onresult = (e: any) => {
    let t = ''; let final = false;
    for (let i = 0; i < e.results.length; i++) { t += e.results[i][0].transcript; if (e.results[i].isFinal) final = true; }
    onText(t, final);
  };
  r.onend = onEnd; r.onerror = onEnd;
  r.start();
  return () => r.stop();
}
