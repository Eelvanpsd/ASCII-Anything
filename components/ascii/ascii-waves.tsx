'use client';

import type { CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiWavesProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Wave frequency. Higher values give tighter waves. */
  scale?: number;
  /** Swell the field around the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

export default function AsciiWaves({
  cellSize = 12,
  charset = CHARSETS.standard,
  speed = 1,
  scale = 1,
  interactive = true,
  color,
  className,
  style,
}: AsciiWavesProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, pointer, put }) => {
      const t = time * speed;
      const aspect = cellHeight / cellWidth;
      const cx = (cols * scale) / 2;
      const cy = (rows * aspect * scale) / 2;

      for (let row = 0; row < rows; row++) {
        const y = row * aspect * scale;
        for (let col = 0; col < cols; col++) {
          const x = col * scale;
          let value =
            Math.sin(x * 0.11 + t) +
            Math.sin(y * 0.13 - t * 0.8) +
            Math.sin((x + y) * 0.07 + t * 0.6) +
            Math.sin(Math.hypot(x - cx, y - cy) * 0.12 - t * 1.2);
          value = (value / 4) * 0.9 + 0.42;

          if (interactive && pointer.active) {
            const distance = Math.hypot(col - pointer.col, (row - pointer.row) * aspect);
            value += Math.max(0, 1 - distance / 12) * 0.4;
          }

          const v = value < 0 ? 0 : value > 1 ? 1 : value;
          put(col, row, glyph(charset, v), 0.3 + v * 0.7);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
