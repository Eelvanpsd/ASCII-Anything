'use client';

import type { CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiLiquidProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size of the folds. Larger values zoom in. */
  scale?: number;
  /** Number of bright and dark bands across a fold. */
  bands?: number;
  /** The pointer stirs the surface. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** Slow folds of liquid metal. Bands of dense and sparse characters bend around each other. */
export default function AsciiLiquid({
  cellSize = 10,
  charset = CHARSETS.standard,
  speed = 1,
  scale = 1,
  bands = 3,
  interactive = true,
  color,
  className,
  style,
}: AsciiLiquidProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, height, time, pointer, put }) => {
      const t = time * speed * 0.1;
      const unit = 3.2 / (height * scale);
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const px = (col + 0.5) * cellWidth;
          const py = (row + 0.5) * cellHeight;
          let x = px * unit;
          let y = py * unit;
          if (interactive && pointer.active) {
            // Twist the surface around the pointer.
            const dx = px - pointer.x;
            const dy = py - pointer.y;
            const pull = Math.exp(-(dx * dx + dy * dy) / 9000) * 0.9;
            x += -dy * unit * pull;
            y += dx * unit * pull;
          }
          // Each layer of waves bends the next one, which is what makes the folds.
          const a = Math.sin(x * 1.3 + t * 2) + Math.sin(y * 1.7 - t * 1.4);
          const b = Math.sin(x * 0.9 + a * 1.2 - t * 2) + Math.cos(y * 1.1 + a + t);
          const fold = Math.sin(x * 0.8 + b * 1.3) + Math.cos(y * 1.2 + a * 0.9 - t);
          const wave = 0.5 + 0.5 * Math.sin(fold * bands * 0.9 + b);
          // A narrow bright band reads as a highlight on metal.
          const value = Math.pow(wave, 1.6);
          if (value < 0.05) continue;
          put(col, row, glyph(charset, value), 0.22 + value * 0.78);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
