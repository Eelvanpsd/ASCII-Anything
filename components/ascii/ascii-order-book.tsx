'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiOrderBookProps = {
  cellSize?: number;
  /** Mid price the simulated book starts from. */
  price?: number;
  /** Price gap between two levels. */
  step?: number;
  /** How fast the book changes. */
  speed?: number;
  /** Character the depth bars are drawn with. */
  bar?: string;
  /** Color of the bids. */
  up?: string;
  /** Color of the asks. */
  down?: string;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** A live order book: asks above, bids below, with cumulative depth bars. Simulated data. */
export default function AsciiOrderBook({
  cellSize = 12,
  price = 36.74,
  step = 0.01,
  speed = 1,
  bar = '#',
  up = '#3fb950',
  down = '#f85149',
  color,
  className,
  style,
}: AsciiOrderBookProps) {
  const state = useRef({ mid: price, base: price, asks: [] as number[], bids: [] as number[], flash: new Map<string, number>(), clock: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, delta, put }) => {
      const s = state.current;
      if (s.base !== price) {
        s.base = price;
        s.mid = price;
      }
      const levels = Math.max(1, Math.floor((rows - 1) / 2));
      const size = () => 0.2 + Math.random() ** 2 * 9;
      while (s.asks.length < levels) s.asks.push(size());
      while (s.bids.length < levels) s.bids.push(size());

      s.clock += delta * speed;
      if (s.clock > 0.14) {
        s.clock = 0;
        s.mid += (Math.random() - 0.5) * step * 0.8;
        for (let i = 0; i < 3; i++) {
          const side = Math.random() < 0.5 ? 'a' : 'b';
          const level = Math.floor(Math.random() ** 1.6 * levels);
          (side === 'a' ? s.asks : s.bids)[level] = size();
          s.flash.set(side + level, 1);
        }
      }
      for (const [key, value] of s.flash) {
        if (value - delta * 3 <= 0) s.flash.delete(key);
        else s.flash.set(key, value - delta * 3);
      }

      const text = (col: number, row: number, value: string, alpha: number, tint?: string) => {
        for (let i = 0; i < value.length; i++) if (col + i < cols) put(col + i, row, value[i], alpha, tint);
      };
      const total = (list: number[]) => list.slice(0, levels).reduce((sum, value) => sum + value, 0);
      const deepest = Math.max(total(s.asks), total(s.bids));
      const barStart = 23;
      const room = Math.max(0, cols - barStart - 1);
      const best = Math.round(s.mid / step) * step;

      const side = (list: number[], key: string, tint: string, rowOf: (level: number) => number, sign: number) => {
        let sum = 0;
        for (let level = 0; level < levels; level++) {
          sum += list[level];
          const row = rowOf(level);
          const lit = s.flash.get(key + level) ?? 0;
          text(1, row, (best + sign * step * (level + 1)).toFixed(2).padStart(10), 0.9, tint);
          text(12, row, list[level].toFixed(3).padStart(8), 0.5 + lit * 0.5);
          const length = Math.round((sum / deepest) * room);
          for (let i = 0; i < length; i++) put(barStart + i, row, bar, 0.28 + lit * 0.4, tint);
        }
      };

      const middle = levels;
      side(s.asks, 'a', down, (level) => middle - 1 - level, 1);
      side(s.bids, 'b', up, (level) => middle + 1 + level, -1);
      text(1, middle, s.mid.toFixed(2).padStart(10), 1);
      text(12, middle, `  spread ${step.toFixed(2)}`, 0.45);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
