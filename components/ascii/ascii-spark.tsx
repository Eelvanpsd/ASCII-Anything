'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiSparkProps = {
  cellSize?: number;
  /** Lines in each burst. */
  count?: number;
  /** How far a burst travels, in pixels. */
  radius?: number;
  /** Seconds a burst lasts. */
  duration?: number;
  /** Fire a burst now and then while nobody clicks. */
  idle?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Burst = { x: number; y: number; age: number; turn: number };
const STROKES = ['-', '\\', '|', '/'];

/** Click anywhere and a ring of short strokes flies out from the pointer. */
export default function AsciiSpark({
  cellSize = 12,
  count = 10,
  radius = 90,
  duration = 0.6,
  idle = true,
  color,
  className,
  style,
}: AsciiSparkProps) {
  const state = useRef({ bursts: [] as Burst[], wasDown: false, quiet: 0.4 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, delta, pointer, put }) => {
      const s = state.current;
      const fire = (x: number, y: number) => {
        s.bursts.push({ x, y, age: 0, turn: Math.random() * Math.PI });
        s.quiet = 0;
      };
      if (pointer.down && !s.wasDown) fire(pointer.x, pointer.y);
      s.wasDown = pointer.down;
      s.quiet += delta;
      if (idle && s.quiet > 0.75) fire(width * (0.15 + Math.random() * 0.7), height * (0.2 + Math.random() * 0.6));

      for (const burst of s.bursts) burst.age += delta;
      s.bursts = s.bursts.filter((burst) => burst.age < duration);

      for (const burst of s.bursts) {
        const k = burst.age / duration;
        const eased = 1 - (1 - k) * (1 - k) * (1 - k);
        const head = radius * eased;
        const tail = head - radius * 0.38 * (1 - k);
        put(Math.floor(burst.x / cellWidth), Math.floor(burst.y / cellHeight), '+', 1 - k);

        for (let i = 0; i < count; i++) {
          const angle = burst.turn + (i / count) * Math.PI * 2;
          const stroke = STROKES[((Math.round(angle / (Math.PI / 4)) % 4) + 4) % 4];
          let last = -1;
          for (let d = Math.max(8, tail); d <= head; d += cellWidth * 0.7) {
            const col = Math.floor((burst.x + Math.cos(angle) * d) / cellWidth);
            const row = Math.floor((burst.y + Math.sin(angle) * d) / cellHeight);
            const index = row * cols + col;
            if (index === last || col < 0 || col >= cols || row < 0 || row >= rows) continue;
            last = index;
            put(col, row, stroke, 1 - k * k);
          }
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
