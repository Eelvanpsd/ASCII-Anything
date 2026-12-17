'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiLightningProps = {
  cellSize?: number;
  /** Strikes per second. */
  frequency?: number;
  /** Seconds a bolt stays visible. */
  life?: number;
  /** How often a bolt forks. 0 to 1. */
  branching?: number;
  /** Strike where the pointer is pressed. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Cell = { col: number; row: number; char: string; power: number };
type Bolt = { cells: Cell[]; age: number };

function strike(cols: number, rows: number, start: number, branching: number) {
  const cells: Cell[] = [];
  const walk = (col: number, row: number, end: number, drift: number, power: number) => {
    while (row < end && col >= 0 && col < cols) {
      const step = Math.max(-1, Math.min(1, Math.round((Math.random() - 0.5) * 2.6 + drift)));
      cells.push({ col, row, char: step > 0 ? '\\' : step < 0 ? '/' : '|', power });
      if (power > 0.3 && Math.random() < branching * 0.2) {
        walk(col, row + 1, row + 3 + Math.random() * rows * 0.35, (Math.random() < 0.5 ? -1 : 1) * 0.7, power * 0.55);
      }
      col += step;
      row += 1;
    }
  };
  walk(Math.round(start), 0, rows, 0, 1);
  return cells;
}

/** Forked lightning bolts that flash and fade down the grid. */
export default function AsciiLightning({
  cellSize = 12,
  frequency = 1.2,
  life = 0.7,
  branching = 0.5,
  interactive = true,
  color,
  className,
  style,
}: AsciiLightningProps) {
  const state = useRef({ bolts: [] as Bolt[], wait: 0.2, wasDown: false });

  const ref = useAsciiCanvas(
    ({ cols, rows, delta, pointer, put }) => {
      const s = state.current;
      s.wait -= delta;
      if (s.wait <= 0 && frequency > 0) {
        s.bolts.push({ cells: strike(cols, rows, cols * (0.15 + Math.random() * 0.7), branching), age: 0 });
        s.wait = (0.4 + Math.random() * 1.2) / frequency;
      }
      if (interactive && pointer.down && !s.wasDown) {
        s.bolts.push({ cells: strike(cols, rows, pointer.col, branching), age: 0 });
      }
      s.wasDown = pointer.down;

      for (const bolt of s.bolts) bolt.age += delta;
      s.bolts = s.bolts.filter((bolt) => bolt.age < life);

      for (const bolt of s.bolts) {
        const fade = 1 - bolt.age / life;
        const flicker = bolt.age < 0.18 ? 0.55 + Math.random() * 0.45 : 1;
        for (const cell of bolt.cells) {
          put(cell.col, cell.row, cell.char, fade * fade * flicker * cell.power);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
