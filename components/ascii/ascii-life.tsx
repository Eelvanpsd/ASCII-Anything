'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiLifeProps = {
  cellSize?: number;
  /** Characters from a newborn cell to an old one. */
  charset?: string;
  /** Generations per second. */
  speed?: number;
  /** Share of cells alive after a reseed. */
  density?: number;
  /** Paint living cells with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** Conway's Game of Life. Cells age into denser characters and the board reseeds when it stalls. */
export default function AsciiLife({
  cellSize = 12,
  charset = '.+ox#@',
  speed = 9,
  density = 0.28,
  interactive = true,
  color,
  className,
  style,
}: AsciiLifeProps) {
  const state = useRef({ cols: 0, rows: 0, age: new Uint8Array(0), next: new Uint8Array(0), clock: 0, generation: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, delta, pointer, put }) => {
      const s = state.current;
      const seed = () => {
        for (let i = 0; i < s.age.length; i++) s.age[i] = Math.random() < density ? 1 : 0;
        s.generation = 0;
      };
      if (s.cols !== cols || s.rows !== rows) {
        s.cols = cols;
        s.rows = rows;
        s.age = new Uint8Array(cols * rows);
        s.next = new Uint8Array(cols * rows);
        seed();
      }

      if (interactive && pointer.active) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const col = pointer.col + dx;
            const row = pointer.row + dy;
            if (col >= 0 && col < cols && row >= 0 && row < rows && Math.random() < 0.6 && !s.age[row * cols + col]) {
              s.age[row * cols + col] = 1;
            }
          }
        }
      }

      s.clock += delta * speed;
      while (s.clock >= 1) {
        s.clock -= 1;
        let alive = 0;
        for (let row = 0; row < rows; row++) {
          const up = ((row + rows - 1) % rows) * cols;
          const mid = row * cols;
          const down = ((row + 1) % rows) * cols;
          for (let col = 0; col < cols; col++) {
            const left = (col + cols - 1) % cols;
            const right = (col + 1) % cols;
            const a = s.age;
            const around =
              (a[up + left] ? 1 : 0) + (a[up + col] ? 1 : 0) + (a[up + right] ? 1 : 0) +
              (a[mid + left] ? 1 : 0) + (a[mid + right] ? 1 : 0) +
              (a[down + left] ? 1 : 0) + (a[down + col] ? 1 : 0) + (a[down + right] ? 1 : 0);
            const age = a[mid + col];
            const lives = age ? around === 2 || around === 3 : around === 3;
            s.next[mid + col] = lives ? Math.min(250, age + 1) : 0;
            if (lives) alive++;
          }
        }
        [s.age, s.next] = [s.next, s.age];
        s.generation++;
        if (alive < cols * rows * 0.025 || s.generation > 700) seed();
      }

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const age = s.age[row * cols + col];
          if (!age) continue;
          const value = Math.min(0.99, (age - 1) / 12);
          put(col, row, glyph(charset, value), 0.45 + value * 0.55);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
