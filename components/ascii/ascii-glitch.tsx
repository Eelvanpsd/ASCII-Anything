'use client';

import type { CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiGlitchProps = {
  cellSize?: number;
  /** Characters the wall of text is made of. */
  charset?: string;
  speed?: number;
  /** How often rows tear sideways. 0 to 1. */
  tear?: number;
  /** Color of the few highlighted characters. */
  accent?: string;
  /** Light up the characters around the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function noise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const top = hash(xi, yi) + (hash(xi + 1, yi) - hash(xi, yi)) * u;
  const bottom = hash(xi, yi + 1) + (hash(xi + 1, yi + 1) - hash(xi, yi + 1)) * u;
  return top + (bottom - top) * v;
}

/** A faulty terminal: a wall of letters that reshuffles, tears and flickers. */
export default function AsciiGlitch({
  cellSize = 12,
  charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$&*()-_+=/[]{};:<>,.',
  speed = 1,
  tear = 0.4,
  accent = '#f0b03f',
  interactive = true,
  color,
  className,
  style,
}: AsciiGlitchProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellHeight, cellWidth, time, pointer, put }) => {
      const t = time * speed;
      const aspect = cellHeight / cellWidth;
      const beat = Math.floor(t * 5);
      const scan = (t * 9) % (rows + 24) - 12;
      const follow = interactive && pointer.active;

      for (let row = 0; row < rows; row++) {
        const band = Math.floor(row / 2);
        const torn = hash(band, beat) > 1 - tear * 0.12;
        const shift = torn ? Math.floor((hash(beat, band) - 0.5) * 16) : 0;
        const sweep = Math.exp(-((row - scan) ** 2) / 14) * 0.45;

        for (let col = 0; col < cols; col++) {
          const source = col + shift;
          const seed = hash(source, row);
          const tick = Math.floor(t * (0.6 + seed * 5) + seed * 20);
          const pick = hash(source + tick * 7.3, row + tick * 1.7);
          let light = noise(source * 0.07, row * 0.07 * aspect + t * 0.25);
          light = light * light * 1.3 + sweep;
          if (follow) light += Math.exp(-(((col - pointer.col) / 9) ** 2) - ((row - pointer.row) / 4.5) ** 2) * 0.8;
          if (torn) light += 0.25;
          if (light < 0.06) continue;
          put(col, row, charset[Math.floor(pick * charset.length)], Math.min(1, 0.08 + light), pick > 0.975 ? accent : undefined);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
