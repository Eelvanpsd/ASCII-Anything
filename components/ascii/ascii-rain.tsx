'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiRainProps = {
  cellSize?: number;
  /** Characters the columns are made of. */
  charset?: string;
  speed?: number;
  /** Share of columns that carry a drop, from 0 to 1. */
  density?: number;
  /** Length of each drop in rows. */
  trail?: number;
  color?: string;
  /** Color of the leading character. */
  headColor?: string;
  className?: string;
  style?: CSSProperties;
};

function hash(n: number) {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

export default function AsciiRain({
  cellSize = 14,
  charset = '01<>[]{}/\\|=+-*#',
  speed = 1,
  density = 0.8,
  trail = 14,
  color,
  headColor,
  className,
  style,
}: AsciiRainProps) {
  const drops = useRef({ cols: 0, y: [] as number[], velocity: [] as number[] });

  const ref = useAsciiCanvas(
    ({ cols, rows, time, delta, put }) => {
      const state = drops.current;
      if (state.cols !== cols) {
        state.cols = cols;
        state.y = Array.from({ length: cols }, () => Math.random() * rows * 2 - rows);
        state.velocity = Array.from({ length: cols }, () => 0.5 + Math.random());
      }

      for (let col = 0; col < cols; col++) {
        state.y[col] += state.velocity[col] * speed * delta * 16;
        if (state.y[col] - trail > rows) {
          state.y[col] = -Math.random() * rows * (1.1 - density) * 3;
          state.velocity[col] = 0.5 + Math.random();
        }

        const head = Math.floor(state.y[col]);
        for (let k = 0; k < trail; k++) {
          const row = head - k;
          if (row < 0 || row >= rows) continue;
          const seed = col * 31.7 + row * 17.3 + Math.floor(time * 3 + col * 0.37);
          const char = charset[Math.floor(hash(seed) * charset.length)];
          const fade = 1 - k / trail;
          put(col, row, char, fade * fade, k === 0 ? headColor : undefined);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
