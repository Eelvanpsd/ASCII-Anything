'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiTickerItem = { symbol: string; price: number; change: number };

export type AsciiTickerProps = {
  cellSize?: number;
  /** Symbols, prices and percent changes. The defaults are sample numbers, not market data. */
  items?: AsciiTickerItem[];
  /** Let the prices wander on their own. Turn it off when you feed real data. */
  simulate?: boolean;
  /** Scroll speed. */
  speed?: number;
  /** Rows between two tapes. */
  spacing?: number;
  /** Color of rising prices. */
  up?: string;
  /** Color of falling prices. */
  down?: string;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const SAMPLE: AsciiTickerItem[] = [
  { symbol: 'AVAX', price: 36.74, change: 2.05 },
  { symbol: 'sAVAX', price: 43.12, change: 2.11 },
  { symbol: 'BTC.b', price: 64210.5, change: 1.82 },
  { symbol: 'JOE', price: 0.4218, change: 3.41 },
  { symbol: 'PNG', price: 0.2864, change: -1.47 },
  { symbol: 'QI', price: 0.0152, change: 0.93 },
  { symbol: 'GMX', price: 28.46, change: -0.64 },
  { symbol: 'COQ', price: 0.00000152, change: 6.3 },
  { symbol: 'KET', price: 0.0431, change: 4.12 },
  { symbol: 'ARENA', price: 0.0219, change: -2.3 },
  { symbol: 'WETH.e', price: 3124.18, change: -0.58 },
  { symbol: 'LINK.e', price: 14.86, change: 0.71 },
  { symbol: 'AAVE.e', price: 96.4, change: 1.14 },
  { symbol: 'USDC', price: 1, change: 0.01 },
];

function money(value: number) {
  const digits = value >= 100 ? 2 : value >= 1 ? 3 : value >= 0.001 ? 4 : 8;
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Price tapes scrolling across the grid, green for up and red for down. */
export default function AsciiTicker({
  cellSize = 13,
  items = SAMPLE,
  simulate = true,
  speed = 1,
  spacing = 2,
  up = '#3fb950',
  down = '#f85149',
  color,
  className,
  style,
}: AsciiTickerProps) {
  const state = useRef({ source: items, live: items.map((item) => ({ ...item })), clock: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, time, delta, put }) => {
      const s = state.current;
      if (s.source !== items) {
        s.source = items;
        s.live = items.map((item) => ({ ...item }));
      }
      if (simulate) {
        s.clock += delta;
        if (s.clock > 0.4) {
          s.clock = 0;
          for (const item of s.live) {
            const move = (Math.random() - 0.5) * 0.3;
            item.price *= 1 + move / 100;
            item.change += move;
          }
        }
      }
      if (s.live.length === 0) return;

      // One tape as a list of characters, each with its own color.
      const chars: string[] = [];
      const tints: (string | undefined)[] = [];
      const add = (value: string, tint?: string) => {
        for (const char of value) {
          chars.push(char);
          tints.push(tint);
        }
      };
      for (const item of s.live) {
        const tint = item.change >= 0 ? up : down;
        add(`${item.symbol} `);
        add(`${money(item.price)} `);
        add(`${item.change >= 0 ? '+' : ''}${item.change.toFixed(2)}%`, tint);
        add('   /   ');
      }

      const pitch = Math.max(1, Math.round(spacing));
      const middle = Math.floor(rows / 2);
      for (let row = middle % pitch; row < rows; row += pitch) {
        const lane = Math.round((row - middle) / pitch);
        const direction = lane % 2 === 0 ? 1 : -1;
        const pace = (5 + (Math.abs(lane) % 3) * 2) * speed;
        const shift = Math.floor(time * pace) * direction + lane * 11;
        const alpha = Math.max(0.22, 1 - Math.abs(lane) * 0.22);
        for (let col = 0; col < cols; col++) {
          const index = (((col + shift) % chars.length) + chars.length) % chars.length;
          put(col, row, chars[index], tints[index] ? alpha : alpha * 0.85, tints[index]);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
