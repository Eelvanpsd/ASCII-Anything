'use client';

import type { CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiMetaballsProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Number of blobs. */
  count?: number;
  /** Blob radius, as a share of the canvas height. */
  size?: number;
  /** Add a blob that follows the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** Soft blobs that merge and split like a lava lamp. */
export default function AsciiMetaballs({
  cellSize = 11,
  charset = CHARSETS.standard,
  speed = 1,
  count = 6,
  size = 0.16,
  interactive = true,
  color,
  className,
  style,
}: AsciiMetaballsProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, pointer, put }) => {
      const t = time * speed;
      const radius = height * size;
      const balls: number[] = [];
      for (let i = 0; i < count; i++) {
        balls.push(
          width * (0.5 + 0.4 * Math.sin(t * (0.31 + i * 0.07) + i * 2.4)),
          height * (0.5 + 0.36 * Math.cos(t * (0.43 + i * 0.05) + i * 1.3)),
          radius * (0.7 + 0.5 * ((i * 0.618) % 1)),
        );
      }
      if (interactive && pointer.active) balls.push(pointer.x, pointer.y, radius);

      for (let row = 0; row < rows; row++) {
        const y = (row + 0.5) * cellHeight;
        for (let col = 0; col < cols; col++) {
          const x = (col + 0.5) * cellWidth;
          let sum = 0;
          for (let i = 0; i < balls.length; i += 3) {
            const dx = x - balls[i];
            const dy = y - balls[i + 1];
            sum += (balls[i + 2] * balls[i + 2]) / (dx * dx + dy * dy + 1);
          }
          if (sum < 0.75) continue;
          const value = Math.min(0.99, (sum - 0.75) / 1.6 + 0.12);
          put(col, row, glyph(charset, value), 0.35 + value * 0.65);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
