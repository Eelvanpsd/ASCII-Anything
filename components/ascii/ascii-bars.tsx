'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiBarsProps = {
  cellSize?: number;
  /** Character the bars are filled with. */
  char?: string;
  speed?: number;
  /** Bar width in cells. */
  barWidth?: number;
  /** Gap between bars in cells. */
  gap?: number;
  /** Grow the bars both ways from the middle. */
  mirror?: boolean;
  /** Show a falling cap above each bar. */
  peaks?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

function hash(n: number) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

function noise(x: number) {
  const i = Math.floor(x);
  const f = x - i;
  return hash(i) + (hash(i + 1) - hash(i)) * f * f * (3 - 2 * f);
}

/** A spectrum analyzer that dances to a synthetic signal. No audio needed. */
export default function AsciiBars({
  cellSize = 12,
  char = '|',
  speed = 1,
  barWidth = 2,
  gap = 1,
  mirror = false,
  peaks = true,
  color,
  className,
  style,
}: AsciiBarsProps) {
  const caps = useRef<number[]>([]);

  const ref = useAsciiCanvas(
    ({ cols, rows, time, delta, put }) => {
      const t = time * speed;
      const pitch = Math.max(1, barWidth) + Math.max(0, gap);
      const count = Math.floor((cols + gap) / pitch);
      const left = Math.floor((cols - (count * pitch - gap)) / 2);
      const full = mirror ? rows / 2 : rows;

      for (let bar = 0; bar < count; bar++) {
        const x = bar / count;
        const shape = 0.35 + 0.65 * Math.sin(Math.PI * Math.pow(x, 0.7));
        const beat = 0.6 + 0.4 * Math.pow(0.5 + 0.5 * Math.sin(t * 5.2), 4);
        const level = Math.pow(noise(bar * 0.33 + t * 1.6) * 0.6 + noise(bar * 1.7 - t * 4.1) * 0.4, 1.6) * shape * beat * 1.5;
        const size = Math.max(1, Math.min(full, level * full));
        const cap = Math.max(size, (caps.current[bar] ?? 0) - delta * full * 0.45);
        caps.current[bar] = cap;

        for (let w = 0; w < barWidth; w++) {
          const col = left + bar * pitch + w;
          for (let i = 0; i < size; i++) {
            const alpha = 0.35 + 0.65 * (i / full);
            if (mirror) {
              put(col, Math.floor(rows / 2) - 1 - i, char, alpha);
              put(col, Math.floor(rows / 2) + i, char, alpha);
            } else {
              put(col, rows - 1 - i, char, alpha);
            }
          }
          if (peaks && !mirror && cap > size + 0.5) put(col, rows - 1 - Math.floor(cap), '_', 0.9);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
