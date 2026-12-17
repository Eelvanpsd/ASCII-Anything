'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiDotGridProps = {
  cellSize?: number;
  /** Characters from a resting dot to a fully lit one. */
  charset?: string;
  /** Reach of the pointer in pixels. */
  radius?: number;
  /** Color of the dots closest to the pointer. */
  accent?: string;
  /** Sweep a soft light across the grid while the pointer is away. */
  idle?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Wave = { x: number; y: number; age: number };

/** An even dot grid that swells near the pointer and sends a shockwave on click. */
export default function AsciiDotGrid({
  cellSize = 12,
  charset = '·•●',
  radius = 130,
  accent = '#f0b03f',
  idle = true,
  color,
  className,
  style,
}: AsciiDotGridProps) {
  const state = useRef({ waves: [] as Wave[], wasDown: false });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer, put }) => {
      const s = state.current;
      if (pointer.down && !s.wasDown) s.waves.push({ x: pointer.x, y: pointer.y, age: 0 });
      s.wasDown = pointer.down;
      for (const wave of s.waves) wave.age += delta;
      s.waves = s.waves.filter((wave) => wave.age < 1.6);

      const lit = pointer.active || idle;
      const fx = pointer.active ? pointer.x : width * (0.5 + 0.38 * Math.sin(time * 0.7));
      const fy = pointer.active ? pointer.y : height * (0.5 + 0.3 * Math.sin(time * 1.1 + 1));
      // Dots sit on every second column so the grid reads as square.
      const stride = Math.max(1, Math.round(cellHeight / cellWidth));

      for (let row = 0; row < rows; row++) {
        const y = (row + 0.5) * cellHeight;
        for (let col = (row % 2) * 0; col < cols; col += stride) {
          const x = (col + 0.5) * cellWidth;
          let value = lit ? Math.exp(-((x - fx) ** 2 + (y - fy) ** 2) / (radius * radius)) : 0;
          for (const wave of s.waves) {
            const edge = Math.hypot(x - wave.x, y - wave.y) - wave.age * 520;
            value += Math.exp(-(edge * edge) / 900) * (1 - wave.age / 1.6);
          }
          value = Math.min(1, value);
          const index = Math.min(charset.length - 1, Math.floor(value * charset.length));
          put(col, row, charset[index], 0.2 + value * 0.8, value > 0.66 ? accent : undefined);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
