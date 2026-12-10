import { useEffect, useRef } from 'react';
import type { SubjectId } from '../../shared/protocol.ts';
import { H, W, draw } from '../engine/classroom.ts';

interface Props { mode: 'lineup' | 'class'; subject?: SubjectId | null; hovered?: SubjectId | null; talking?: boolean; thinking?: boolean; className?: string }

export function Scene({ mode, subject = null, hovered = null, talking = false, thinking = false, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const props = useRef({ mode, subject, hovered, talking, thinking });
  props.current = { mode, subject, hovered, talking, thinking };
  const arrived = useRef(performance.now());
  useEffect(() => { arrived.current = performance.now(); }, [subject, mode]);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    let raf = 0; let alive = true;
    const loop = (t: number) => {
      if (!alive) return;
      const p = props.current;
      draw(ctx, t, { mode: p.mode, subject: p.subject, hovered: p.hovered, arrivedAt: arrived.current, talking: p.talking, thinking: p.thinking });
      raf = requestAnimationFrame(loop);
    };
    void document.fonts?.load('8px "Pixelify Sans"').then(() => undefined);
    raf = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, []);
  return <canvas ref={ref} width={W} height={H} className={`scene ${className ?? ''}`} aria-label="La salle de classe" />;
}
