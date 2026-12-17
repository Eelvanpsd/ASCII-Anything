'use client';

import { useRef, type CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiFireProps = {
  cellSize?: number;
  charset?: string;
  /** Heat of the bottom row, from 0 to 1. */
  intensity?: number;
  /** Flame height as a share of the canvas, from 0.1 to 1. */
  height?: number;
  /** Add heat under the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const STEP = 1 / 24;

export default function AsciiFire({
  cellSize = 12,
  charset = CHARSETS.standard,
  intensity = 1,
  height = 0.7,
  interactive = true,
  color,
  className,
  style,
}: AsciiFireProps) {
  const sim = useRef({ cols: 0, rows: 0, heat: new Float32Array(0), clock: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, delta, pointer, put }) => {
      const state = sim.current;
      if (state.cols !== cols || state.rows !== rows) {
        state.cols = cols;
        state.rows = rows;
        state.heat = new Float32Array(cols * rows);
      }
      const heat = state.heat;
      const decay = 2 / (rows * Math.max(0.1, height));

      state.clock = Math.min(state.clock + delta, STEP * 3);
      while (state.clock >= STEP) {
        state.clock -= STEP;
        const floor = (rows - 1) * cols;
        for (let col = 0; col < cols; col++) {
          heat[floor + col] = intensity * (0.55 + Math.random() * 0.45);
        }
        if (interactive && pointer.active) {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              const col = pointer.col + dc;
              const row = pointer.row + dr;
              if (col >= 0 && col < cols && row >= 0 && row < rows) heat[row * cols + col] = 1;
            }
          }
        }
        for (let row = 0; row < rows - 1; row++) {
          for (let col = 0; col < cols; col++) {
            const drift = col + Math.floor(Math.random() * 3) - 1;
            const source = (row + 1) * cols + (drift < 0 ? 0 : drift >= cols ? cols - 1 : drift);
            const next = heat[source] - Math.random() * decay;
            heat[row * cols + col] = next > 0 ? next : 0;
          }
        }
      }

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const value = heat[row * cols + col];
          if (value > 0.04) put(col, row, glyph(charset, value), 0.25 + value * 0.75);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
