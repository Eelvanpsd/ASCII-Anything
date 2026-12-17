'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiSwapProps = {
  cellSize?: number;
  /** Token on the horizontal axis. */
  base?: string;
  /** Token on the vertical axis. */
  quote?: string;
  /** Reserves of the two tokens at the start. */
  reserves?: [number, number];
  /** Swaps per second. */
  rate?: number;
  /** Color of the pool position and of the last swap. */
  accent?: string;
  /** Move the pool along the curve with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** The curve of a constant product pool. Every swap slides the pool along it and moves the price. The swaps are simulated. */
export default function AsciiSwap({
  cellSize = 11,
  base = 'AVAX',
  quote = 'USDC',
  reserves = [120000, 4400000],
  rate = 0.8,
  accent = '#f0b03f',
  interactive = true,
  color,
  className,
  style,
}: AsciiSwapProps) {
  // The pool position is kept as a factor on the base reserve: 1 is the starting point.
  const state = useRef({ at: 1, target: 1, from: 1, due: 1, note: '', noteAge: 9 });

  const ref = useAsciiCanvas(
    ({ cols, rows, delta, pointer, put }) => {
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      const left = 9;
      const floor = rows - 4;
      const top = 2;
      const wide = cols - left - 2;
      const tall = floor - top;
      if (wide < 6 || tall < 4) return;
      // The plot covers the base reserve from 0.4 to 2.5 times its starting size.
      const lo = 0.4;
      const hi = 2.5;
      const colOf = (k: number) => left + ((k - lo) / (hi - lo)) * wide;
      const rowOf = (k: number) => floor - ((1 / k - 1 / hi) / (1 / lo - 1 / hi)) * tall;
      const write = (text: string, col: number, row: number, alpha: number, ink?: string) => {
        for (let i = 0; i < text.length; i++) if (col + i >= 0 && col + i < cols) put(col + i, row, text[i], alpha, ink);
      };
      const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}K` : n.toLocaleString('en-US', { maximumFractionDigits: 1 }));

      const hover = interactive && pointer.active && pointer.col >= left && pointer.col <= left + wide;
      if (hover) s.target = lo + ((pointer.col - left) / wide) * (hi - lo);
      else if ((s.due -= dt * rate) <= 0) {
        s.due = 0.7 + Math.random() * 0.8;
        s.from = s.target;
        // Swaps pull the pool back toward the middle more often than away from it.
        const next = Math.max(0.5, Math.min(2.2, s.target * (1 + (Math.random() - 0.5 + (1 - s.target) * 0.25) * 0.5)));
        const amount = Math.abs(next - s.target) * reserves[0];
        s.note = next > s.target ? `SELL ${short(amount)} ${base}` : `BUY ${short(amount)} ${base}`;
        s.noteAge = 0;
        s.target = next;
      }
      s.at += (s.target - s.at) * (1 - Math.exp(-dt * 5));
      s.noteAge += dt;

      for (let row = top; row <= floor; row++) put(left - 1, row, '|', 0.3);
      for (let col = left - 1; col <= left + wide; col++) put(col, floor + 1, col === left - 1 ? '+' : '-', 0.3);

      // Sample the curve finely so steep parts have no holes.
      for (let i = 0; i <= wide * 4; i++) {
        const k = lo + (i / (wide * 4)) * (hi - lo);
        const between = (k - Math.min(s.from, s.at)) * (k - Math.max(s.from, s.at)) <= 0 && s.noteAge < 1.6 && !hover;
        put(Math.round(colOf(k)), Math.round(rowOf(k)), between ? '*' : '.', between ? 1 : 0.75, between ? accent : undefined);
      }

      const col = Math.round(colOf(s.at));
      const row = Math.round(rowOf(s.at));
      for (let x = left; x < col; x += 2) put(x, row, '-', 0.4, accent);
      for (let y = row + 1; y <= floor; y += 1) if ((y - row) % 2) put(col, y, '|', 0.4, accent);
      put(col, row, '@', 1, accent);
      put(col - 1, row, '[', 0.9, accent);
      put(col + 1, row, ']', 0.9, accent);

      const x = reserves[0] * s.at;
      const y = reserves[1] / s.at;
      write(short(y).padStart(left - 2), 0, row, 0.95, accent);
      write(short(x), Math.max(left, Math.min(cols - short(x).length - 1, col - 2)), floor + 2, 0.95, accent);
      write(quote, 0, top - 1, 0.5);
      write(base, cols - base.length - 1, floor + 2, 0.5);
      write(`1 ${base} = ${short(y / x)} ${quote}`, left, 0, 0.95);
      write('x * y = k', cols - 10, 0, 0.45);
      if (s.noteAge < 1.6 && !hover) write(s.note, Math.max(left, Math.min(cols - s.note.length - 1, col + 3)), Math.max(top, row - 1), 1 - s.noteAge / 1.6, accent);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
