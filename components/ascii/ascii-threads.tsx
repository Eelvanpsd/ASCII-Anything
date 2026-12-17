'use client';

import type { CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiThreadsProps = {
  cellSize?: number;
  speed?: number;
  /** Number of threads. */
  count?: number;
  /** Wave height, as a share of the canvas height. */
  amplitude?: number;
  /** Bend the threads away from the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const LEVELS = ['-', '-', '_'];

/** A bundle of thin lines that drift like threads in a current. */
export default function AsciiThreads({
  cellSize = 12,
  speed = 1,
  count = 9,
  amplitude = 0.22,
  interactive = true,
  color,
  className,
  style,
}: AsciiThreadsProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, pointer, put }) => {
      const t = time * speed;
      const aspect = cellHeight / cellWidth;
      const amp = rows * amplitude;
      const follow = interactive && pointer.active;

      const heightAt = (col: number, i: number) => {
        const x = col / cols;
        const envelope = Math.sin(Math.PI * x);
        const spread = (i / Math.max(1, count - 1) - 0.5) * rows * 0.5;
        let y =
          rows / 2 +
          spread * (0.35 + envelope * 0.65) +
          envelope * amp * (Math.sin(x * 4 + t * 0.9 + i * 0.22) + 0.3 * Math.sin(x * 9 - t * 1.4 + i * 0.5));
        if (follow) {
          const near = Math.exp(-(((col - pointer.col) / 14) ** 2) - ((y - pointer.row) / 7) ** 2);
          y += (y < pointer.row ? -1 : 1) * near * 4;
        }
        return y;
      };

      for (let i = 0; i < count; i++) {
        const alpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(i * 1.7 + t * 0.4));
        let y = heightAt(0, i);
        for (let col = 0; col < cols; col++) {
          const next = heightAt(col + 1, i);
          const slope = (next - y) * aspect;
          const row = Math.floor(y);
          const char = slope < -0.7 ? '/' : slope > 0.7 ? '\\' : LEVELS[Math.floor((y - row) * 3)];
          if (row >= 0 && row < rows) put(col, row, char, alpha);
          y = next;
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
