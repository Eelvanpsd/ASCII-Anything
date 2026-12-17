'use client';

import type { CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiTunnelProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Number of wall panels around the tunnel. */
  segments?: number;
  /** How much the walls spiral. */
  twist?: number;
  /** Steer the far end with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const STROKES = ['-', '\\', '|', '/'];

/** An endless wireframe tunnel flying toward the viewer. */
export default function AsciiTunnel({
  cellSize = 12,
  charset = CHARSETS.standard,
  speed = 1,
  segments = 12,
  twist = 1,
  interactive = true,
  color,
  className,
  style,
}: AsciiTunnelProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, pointer, put }) => {
      const t = time * speed;
      const follow = interactive && pointer.active;
      const cx = width / 2 + (follow ? (pointer.x - width / 2) * 0.5 : Math.sin(t * 0.4) * width * 0.06);
      const cy = height / 2 + (follow ? (pointer.y - height / 2) * 0.5 : Math.cos(t * 0.3) * height * 0.08);
      const unit = 1 / Math.min(width, height);

      for (let row = 0; row < rows; row++) {
        const dy = ((row + 0.5) * cellHeight - cy) * unit;
        for (let col = 0; col < cols; col++) {
          const dx = ((col + 0.5) * cellWidth - cx) * unit;
          const r = Math.hypot(dx, dy);
          if (r < 0.012) continue;
          const angle = Math.atan2(dy, dx);
          const depth = 0.8 / r + t * 1.6;
          const around = (angle / (Math.PI * 2) + depth * twist * 0.012) * segments;
          const ring = depth - Math.floor(depth);
          const spoke = around - Math.floor(around);
          const near = Math.min(1, r * 2.6);

          // Keep every ring about one cell thick, however close it is.
          if (ring < Math.min(0.5, (cellHeight * unit * 1.1) / (r * r))) {
            put(col, row, glyph(charset, 0.3 + near * 0.6), 0.12 + near * 0.88);
          } else if (spoke < 0.07) {
            put(col, row, STROKES[((Math.round(angle / (Math.PI / 4)) % 4) + 4) % 4], near * 0.55);
          }
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
