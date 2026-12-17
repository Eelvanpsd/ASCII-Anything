'use client';

import type { CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiHorizonProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Height of the horizon, from 0 at the top to 1 at the bottom. */
  horizon?: number;
  /** Number of grid lines across the floor. */
  lanes?: number;
  /** Draw the striped sun above the horizon. */
  sun?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** A retro perspective grid rolling toward the viewer under a striped sun. */
export default function AsciiHorizon({
  cellSize = 12,
  charset = CHARSETS.standard,
  speed = 1,
  horizon = 0.52,
  lanes = 14,
  sun = true,
  color,
  className,
  style,
}: AsciiHorizonProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, put }) => {
      const t = time * speed;
      const line = Math.floor(rows * horizon);
      const floor = rows - line;
      const radius = Math.min(width * 0.24, line * cellHeight * 0.82);
      const sunY = line * cellHeight;

      for (let row = 0; row < line; row++) {
        const dy = sunY - (row + 0.5) * cellHeight;
        for (let col = 0; col < cols; col++) {
          const dx = (col + 0.5) * cellWidth - width / 2;
          if (sun && dx * dx + dy * dy < radius * radius) {
            const up = dy / radius;
            // Stripes get thicker toward the horizon.
            if (up < 0.55 && (line - row) % 3 === 2) continue;
            put(col, row, glyph(charset, 0.45 + up * 0.54), 0.55 + up * 0.45);
          } else {
            const star = hash(col, row);
            if (star > 0.985) put(col, row, star > 0.995 ? '+' : '.', 0.25 + 0.3 * Math.sin(t * 2 + star * 500) + 0.2);
          }
        }
      }

      for (let col = 0; col < cols; col++) put(col, line, '_', 0.9);

      for (let i = 1; i < floor; i++) {
        const row = line + i;
        const near = i / floor;
        const depth = 1 / near + t * 1.5;
        const before = 1 / ((i - 1 || 0.5) / floor) + t * 1.5;
        const cross = Math.floor(depth * 1.2) !== Math.floor(before * 1.2);
        for (let col = 0; col < cols; col++) {
          const x = (((col + 0.5) * cellWidth - width / 2) / (near * height)) * (lanes / 6);
          const next = (((col + 1.5) * cellWidth - width / 2) / (near * height)) * (lanes / 6);
          const alpha = 0.2 + near * 0.8;
          if (next - x > 0.3) {
            // Lines packed tighter than the grid can show: fade to a haze.
            if ((col + row) % 2 === 0) put(col, row, '.', alpha * 0.7);
          } else if (Math.floor(x + 0.5) !== Math.floor(next + 0.5)) {
            put(col, row, Math.abs(x) < 0.7 ? '|' : x > 0 ? '\\' : '/', alpha);
          } else if (cross && next - x < 0.2) {
            put(col, row, '-', alpha * 0.8);
          }
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
