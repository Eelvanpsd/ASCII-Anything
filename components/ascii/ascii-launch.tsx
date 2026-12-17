'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiLaunchProps = {
  cellSize?: number;
  /** Ticker of the token being launched. */
  symbol?: string;
  /** Token the buyers pay with. */
  quote?: string;
  /** Amount of the quote token that fills the curve. */
  goal?: number;
  /** Buys per second. */
  rate?: number;
  /** Color of the sold part of the curve. */
  tint?: string;
  /** Color of the newest buy and of the finish. */
  accent?: string;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** A token launch on a bonding curve: every buy climbs the curve and raises the price, until the goal is reached and the pool goes live. Simulated. */
export default function AsciiLaunch({
  cellSize = 11,
  symbol = 'HOOK',
  quote = 'AVAX',
  goal = 500,
  rate = 1.6,
  tint = '#e84142',
  accent = '#f0b03f',
  color,
  className,
  style,
}: AsciiLaunchProps) {
  const state = useRef({ raised: 0, shown: 0, due: 0.5, buyers: 0, note: '', age: 9, done: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, time, delta, put }) => {
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      const write = (text: string, col: number, row: number, alpha: number, ink?: string) => {
        for (let i = 0; i < text.length; i++) if (col + i >= 0 && col + i < cols) put(col + i, row, text[i], alpha, ink);
      };
      const left = 2;
      const right = cols - 3;
      const top = 3;
      const floor = rows - 5;
      const wide = right - left;
      const tall = floor - top;
      if (wide < 10 || tall < 4) return;

      const full = s.raised >= goal;
      if (full) {
        // Hold the finished curve for a moment, then start a new launch.
        s.done += dt;
        if (s.done > 3.5) Object.assign(s, { raised: 0, shown: 0, buyers: 0, done: 0, age: 9 });
      } else if ((s.due -= dt * rate) <= 0) {
        s.due = 0.4 + Math.random() * 0.9;
        const amount = Math.min(goal - s.raised, Math.random() < 0.12 ? 20 + Math.random() * 40 : 1 + Math.random() * 9);
        s.raised += amount;
        s.buyers += 1;
        s.note = `+${amount.toFixed(1)} ${quote}`;
        s.age = 0;
      }
      s.shown += (s.raised - s.shown) * (1 - Math.exp(-dt * 5));
      s.age += dt;
      const part = Math.min(1, s.shown / goal);
      // The curve: price rises faster the more has been sold.
      const curve = (k: number) => 0.06 + 0.94 * k * k;
      const rowOf = (k: number) => floor - curve(k) * tall;

      for (let col = left; col <= right; col++) put(col, floor + 1, '-', 0.25);
      for (let row = top; row <= floor; row++) put(left - 1, row, '|', 0.25);
      for (let i = 0; i <= wide; i++) {
        const k = i / wide;
        const col = left + i;
        const edge = Math.round(rowOf(k));
        const sold = k <= part;
        // Sold supply is filled in under the curve, the rest is only an outline.
        if (sold) for (let row = edge + 1; row <= floor; row++) put(col, row, (row + col) % 2 ? ':' : '.', 0.3 + 0.3 * k, tint);
        put(col, edge, sold ? '#' : '.', sold ? 1 : 0.4, sold ? tint : undefined);
      }
      const headCol = left + Math.round(part * wide);
      const headRow = Math.round(rowOf(part));
      put(headCol, headRow, '@', 1, accent);
      if (s.age < 1.3 && !full) write(s.note, Math.max(left, Math.min(cols - s.note.length - 1, headCol - s.note.length - 1)), Math.max(top, headRow - 1), 1 - s.age / 1.3, accent);

      const price = (0.00002 * (0.06 + 0.94 * part * part) * 40).toFixed(6);
      write(`$${symbol}`, 1, 0, 0.95, tint);
      write(`${price} ${quote}`, symbol.length + 4, 0, 0.95);
      const head = `${s.buyers} BUYERS`;
      write(head, cols - head.length - 1, 0, 0.5);
      write(full ? 'GOAL REACHED, POOL IS LIVE' : 'BONDING CURVE', 1, 1, full ? 0.6 + 0.4 * Math.abs(Math.sin(time * 4)) : 0.45, full ? accent : undefined);

      // Progress bar along the bottom.
      const bar = cols - 22;
      const done = Math.round(part * bar);
      put(1, rows - 2, '[', 0.6);
      for (let i = 0; i < bar; i++) put(2 + i, rows - 2, i < done ? '=' : '.', i < done ? 0.9 : 0.25, i < done ? (full ? accent : tint) : undefined);
      put(2 + bar, rows - 2, ']', 0.6);
      write(`${s.shown.toFixed(0)} / ${goal} ${quote}`.padStart(17), cols - 18, rows - 2, 0.9);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
