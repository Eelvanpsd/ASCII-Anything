'use client';

import { useRef, type CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiTrailProps = {
  cellSize?: number;
  charset?: string;
  /** Brush radius in cells. */
  radius?: number;
  /** How fast the trail fades. Higher is faster. */
  decay?: number;
  /** Draw a looping path while the pointer is away. */
  idle?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

export default function AsciiTrail({
  cellSize = 12,
  charset = CHARSETS.standard,
  radius = 5,
  decay = 1.2,
  idle = true,
  color,
  className,
  style,
}: AsciiTrailProps) {
  const state = useRef({ cols: 0, rows: 0, heat: new Float32Array(0), x: -1, y: -1 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, delta, pointer, put }) => {
      const s = state.current;
      if (s.cols !== cols || s.rows !== rows) {
        s.cols = cols;
        s.rows = rows;
        s.heat = new Float32Array(cols * rows);
        s.x = -1;
      }
      const heat = s.heat;
      const aspect = cellHeight / cellWidth;

      const fade = Math.exp(-delta * decay);
      for (let i = 0; i < heat.length; i++) heat[i] *= fade;

      let x = -1;
      let y = -1;
      if (pointer.active) {
        x = pointer.col;
        y = pointer.row;
      } else if (idle) {
        x = cols / 2 + Math.cos(time * 0.9) * cols * 0.32;
        y = rows / 2 + Math.sin(time * 1.7) * rows * 0.3;
      }

      if (x >= 0) {
        // Stamp along the segment since the last frame so fast moves leave no gaps.
        const fromX = s.x < 0 ? x : s.x;
        const fromY = s.x < 0 ? y : s.y;
        const steps = Math.max(1, Math.ceil(Math.hypot(x - fromX, y - fromY)));
        const reachY = Math.ceil(radius / aspect);
        for (let i = 1; i <= steps; i++) {
          const px = fromX + ((x - fromX) * i) / steps;
          const py = fromY + ((y - fromY) * i) / steps;
          for (let dr = -reachY; dr <= reachY; dr++) {
            for (let dc = -radius; dc <= radius; dc++) {
              const col = Math.round(px) + dc;
              const row = Math.round(py) + dr;
              if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
              const value = 1 - Math.hypot(dc, dr * aspect) / radius;
              const index = row * cols + col;
              if (value > heat[index]) heat[index] = value;
            }
          }
        }
      }
      s.x = x;
      s.y = y;

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const value = heat[row * cols + col];
          if (value > 0.05) put(col, row, glyph(charset, value), 0.25 + value * 0.75);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
