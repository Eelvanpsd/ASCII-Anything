'use client';

import type { CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiHelixProps = {
  cellSize?: number;
  speed?: number;
  /** Strand height, as a share of the canvas height. */
  amplitude?: number;
  /** Cells per full turn. */
  turn?: number;
  /** Draw the rungs between the two strands. */
  rungs?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const DEPTH = 'o*#%@';

/** A turning double helix. Near strands are dense, far strands are faint. */
export default function AsciiHelix({
  cellSize = 12,
  speed = 1,
  amplitude = 0.3,
  turn = 56,
  rungs = true,
  color,
  className,
  style,
}: AsciiHelixProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, time, put }) => {
      const mid = (rows - 1) / 2;
      const amp = rows * amplitude;

      for (let col = 0; col < cols; col++) {
        const phase = (col / turn) * Math.PI * 2 - time * speed * 1.6;
        const offset = Math.sin(phase) * amp;
        const depth = Math.cos(phase);
        const top = Math.round(mid + offset);
        const bottom = Math.round(mid - offset);

        if (rungs && col % 4 === 0) {
          const from = Math.min(top, bottom) + 1;
          const to = Math.max(top, bottom) - 1;
          for (let row = from; row <= to; row++) put(col, row, '|', 0.22);
        }

        const near = depth * 0.5 + 0.5;
        const front = DEPTH[Math.min(4, Math.floor(near * 5))];
        const back = DEPTH[Math.min(4, Math.floor((1 - near) * 5))];
        put(col, top, front, 0.5 + near * 0.5);
        put(col, bottom, back, 1 - near * 0.5);
        // The near strand is two rows thick.
        if (near > 0.5) put(col, top + (offset > 0 ? 1 : -1), front, 0.3 + near * 0.6);
        else put(col, bottom + (offset > 0 ? -1 : 1), back, 0.9 - near * 0.6);
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
