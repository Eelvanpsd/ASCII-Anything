'use client';

import type { CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiMagnetProps = {
  cellSize?: number;
  /** Gap between needles, in rows. */
  spacing?: number;
  /** How far the pull stays strong, in pixels. */
  reach?: number;
  /** Move the target on its own while the pointer is away. */
  idle?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const STROKES = ['-', '\\', '|', '/'];

/** A field of compass needles. Every stroke turns to face the pointer. */
export default function AsciiMagnet({
  cellSize = 13,
  spacing = 2,
  reach = 260,
  idle = true,
  color,
  className,
  style,
}: AsciiMagnetProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, pointer, put }) => {
      const active = pointer.active || idle;
      const tx = pointer.active ? pointer.x : width * (0.5 + 0.36 * Math.sin(time * 0.6));
      const ty = pointer.active ? pointer.y : height * (0.5 + 0.34 * Math.sin(time * 0.9 + 0.8));
      const stepRow = Math.max(1, Math.round(spacing));
      const stepCol = Math.max(1, Math.round((stepRow * cellHeight) / cellWidth));

      for (let row = Math.floor((rows % stepRow) / 2); row < rows; row += stepRow) {
        const y = (row + 0.5) * cellHeight;
        for (let col = Math.floor((cols % stepCol) / 2); col < cols; col += stepCol) {
          const x = (col + 0.5) * cellWidth;
          const dx = tx - x;
          const dy = ty - y;
          const distance = Math.hypot(dx, dy);
          if (!active) {
            put(col, row, '-', 0.25);
          } else if (distance < cellHeight * 0.7) {
            put(col, row, 'o', 1);
          } else {
            const sector = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 4) + 4) % 4;
            put(col, row, STROKES[sector], 0.22 + 0.78 * Math.exp(-distance / reach));
          }
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
