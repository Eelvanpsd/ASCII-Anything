'use client';

import { useRef, type CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiSmokeProps = {
  cellSize?: number;
  charset?: string;
  /** How fast the smoke rises. */
  rise?: number;
  /** How fast the smoke thins out. */
  fade?: number;
  /** Size of the puff under the pointer, in cells. */
  radius?: number;
  /** Keep a source burning while the pointer is away. */
  idle?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** The pointer leaves smoke that rises, curls and thins out. */
export default function AsciiSmoke({
  cellSize = 11,
  charset = CHARSETS.standard,
  rise = 1,
  fade = 0.7,
  radius = 3,
  idle = true,
  color,
  className,
  style,
}: AsciiSmokeProps) {
  const state = useRef({ cols: 0, rows: 0, d: new Float32Array(0), vx: new Float32Array(0), next: new Float32Array(0), nvx: new Float32Array(0), lastCol: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, delta, pointer, put }) => {
      const s = state.current;
      if (s.cols !== cols || s.rows !== rows) {
        s.cols = cols;
        s.rows = rows;
        s.d = new Float32Array(cols * rows);
        s.vx = new Float32Array(cols * rows);
        s.next = new Float32Array(cols * rows);
        s.nvx = new Float32Array(cols * rows);
      }
      const aspect = cellHeight / cellWidth;

      const puff = (pc: number, pr: number, push: number, amount: number) => {
        const reachRows = Math.ceil(radius / aspect) + 1;
        for (let row = Math.max(0, Math.floor(pr - reachRows)); row <= Math.min(rows - 1, pr + reachRows); row++) {
          for (let col = Math.max(0, Math.floor(pc - radius - 1)); col <= Math.min(cols - 1, pc + radius + 1); col++) {
            const k = Math.exp(-(((col - pc) / radius) ** 2) - (((row - pr) * aspect) / radius) ** 2);
            const i = row * cols + col;
            s.d[i] = Math.min(1.4, s.d[i] + k * amount);
            s.vx[i] += k * push;
          }
        }
      };

      if (pointer.active) {
        puff(pointer.col, pointer.row, (pointer.col - s.lastCol) * 2.5, delta * 9);
        s.lastCol = pointer.col;
      } else if (idle) {
        puff(cols * (0.5 + 0.3 * Math.sin(time * 0.6)), rows - 2, Math.cos(time * 0.6) * 3, delta * 7);
      }

      // Pull every cell's smoke from where it came from: below, and upwind.
      const lift = rise * 9 * delta;
      const keep = Math.exp(-delta * fade);
      const calm = Math.exp(-delta * 1.2);
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const i = row * cols + col;
          const curl = Math.sin(row * 0.35 + time * 1.3 + col * 0.08) * 2.2 * rise;
          let sx = col - (s.vx[i] + curl) * delta;
          const sy = row + lift * (0.6 + 0.4 * Math.sin(col * 0.5 + time));
          sx = sx < 0 ? 0 : sx > cols - 1.001 ? cols - 1.001 : sx;
          if (sy > rows - 1.001) {
            s.next[i] = 0;
            s.nvx[i] = 0;
            continue;
          }
          const x0 = Math.floor(sx);
          const y0 = Math.floor(sy);
          const fx = sx - x0;
          const fy = sy - y0;
          const a = y0 * cols + x0;
          const b = a + cols;
          s.next[i] = ((s.d[a] * (1 - fx) + s.d[a + 1] * fx) * (1 - fy) + (s.d[b] * (1 - fx) + s.d[b + 1] * fx) * fy) * keep;
          s.nvx[i] = ((s.vx[a] * (1 - fx) + s.vx[a + 1] * fx) * (1 - fy) + (s.vx[b] * (1 - fx) + s.vx[b + 1] * fx) * fy) * calm;
        }
      }
      [s.d, s.next] = [s.next, s.d];
      [s.vx, s.nvx] = [s.nvx, s.vx];

      for (let i = 0; i < s.d.length; i++) {
        const value = s.d[i];
        if (value < 0.05) continue;
        put(i % cols, Math.floor(i / cols), glyph(charset, Math.min(0.99, value)), 0.2 + Math.min(1, value) * 0.8);
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
