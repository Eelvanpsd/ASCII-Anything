'use client';

import { useRef, type CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiRippleProps = {
  cellSize?: number;
  charset?: string;
  /** Character shown in resting cells. */
  base?: string;
  speed?: number;
  /** Seconds a ripple lives. */
  life?: number;
  /** Emit a ripple now and then while the pointer is away. */
  idle?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Ripple = { col: number; row: number; age: number; strength: number };

export default function AsciiRipple({
  cellSize = 12,
  charset = CHARSETS.standard,
  base = '·',
  speed = 1,
  life = 2.4,
  idle = true,
  color,
  className,
  style,
}: AsciiRippleProps) {
  const state = useRef({ ripples: [] as Ripple[], lastCol: -1, lastRow: -1, wasDown: false, quiet: 1 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, delta, pointer, put }) => {
      const s = state.current;
      const aspect = cellHeight / cellWidth;
      const emit = (col: number, row: number, strength: number) => {
        s.ripples.push({ col, row, age: 0, strength });
        if (s.ripples.length > 12) s.ripples.shift();
        s.quiet = 0;
      };

      if (pointer.active) {
        if (pointer.down && !s.wasDown) {
          emit(pointer.col, pointer.row, 1);
        } else if (Math.hypot(pointer.col - s.lastCol, (pointer.row - s.lastRow) * aspect) > 5) {
          emit(pointer.col, pointer.row, 0.5);
          s.lastCol = pointer.col;
          s.lastRow = pointer.row;
        }
      }
      s.wasDown = pointer.down;

      s.quiet += delta;
      if (idle && s.quiet > 1.4) emit(Math.random() * cols, Math.random() * rows, 0.8);

      for (const ripple of s.ripples) ripple.age += delta;
      s.ripples = s.ripples.filter((ripple) => ripple.age < life);

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          let value = 0;
          for (const ripple of s.ripples) {
            const distance = Math.hypot(col - ripple.col, (row - ripple.row) * aspect);
            const edge = distance - ripple.age * speed * 16;
            value += Math.exp(-(edge * edge) / 5) * ripple.strength * (1 - ripple.age / life);
          }
          if (value < 0.08) put(col, row, base, 0.22);
          else put(col, row, glyph(charset, Math.max(0.2, Math.min(1, value))), 0.4 + Math.min(1, value) * 0.6);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
