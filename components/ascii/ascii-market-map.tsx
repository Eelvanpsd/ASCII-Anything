'use client';

import type { CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas, type AsciiRgb } from './use-ascii-canvas';

export type AsciiMarketMapCoin = {
  symbol: string;
  /** Size of the block, such as market cap. */
  cap: number;
  /** Percent change. Leave it out to let the component simulate one. */
  change?: number;
};

export type AsciiMarketMapProps = {
  cellSize?: number;
  coins?: AsciiMarketMapCoin[];
  /** Percent change at which a block reaches full color. */
  scale?: number;
  speed?: number;
  /** Color of rising coins. */
  up?: string;
  /** Color of falling coins. */
  down?: string;
  /** Highlight the block under the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Box = { index: number; value: number; x: number; y: number; w: number; h: number };

const COINS: AsciiMarketMapCoin[] = [
  { symbol: 'AVAX', cap: 1500 },
  { symbol: 'USDC', cap: 520 },
  { symbol: 'USDT', cap: 430 },
  { symbol: 'BTC.b', cap: 360 },
  { symbol: 'sAVAX', cap: 300 },
  { symbol: 'WETH.e', cap: 150 },
  { symbol: 'JOE', cap: 120 },
  { symbol: 'AAVE.e', cap: 90 },
  { symbol: 'GMX', cap: 80 },
  { symbol: 'LINK.e', cap: 70 },
  { symbol: 'QI', cap: 55 },
  { symbol: 'COQ', cap: 50 },
  { symbol: 'PNG', cap: 40 },
  { symbol: 'KET', cap: 30 },
  { symbol: 'ARENA', cap: 26 },
  { symbol: 'GUN', cap: 22 },
];
const FLAT: AsciiRgb = [44, 46, 54];

function rgbOf(hex: string): AsciiRgb {
  const value = hex.replace('#', '');
  const n = parseInt(value.length === 3 ? value.replace(/./g, '$&$&') : value, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Split a list in two halves of about equal weight and cut the box along its longer side, again and again. */
function divide(list: { index: number; value: number }[], x: number, y: number, w: number, h: number, ratio: number, out: Box[]) {
  if (!list.length || w < 1 || h < 1) return;
  if (list.length === 1) {
    out.push({ ...list[0], x, y, w, h });
    return;
  }
  const total = list.reduce((sum, item) => sum + item.value, 0);
  let cut = 1;
  let first = list[0].value;
  while (cut < list.length - 1 && first + list[cut].value / 2 < total / 2) first += list[cut++].value;
  if (w * ratio >= h) {
    const part = Math.max(1, Math.min(w - 1, Math.round((w * first) / total)));
    divide(list.slice(0, cut), x, y, part, h, ratio, out);
    divide(list.slice(cut), x + part, y, w - part, h, ratio, out);
  } else {
    const part = Math.max(1, Math.min(h - 1, Math.round((h * first) / total)));
    divide(list.slice(0, cut), x, y, w, part, ratio, out);
    divide(list.slice(cut), x, y + part, w, h - part, ratio, out);
  }
}

/** A market heat map: one block per coin, sized by market cap and colored by how much it moved. Changes are simulated unless you pass them. */
export default function AsciiMarketMap({
  cellSize = 11,
  coins = COINS,
  scale = 6,
  speed = 1,
  up = '#3fb950',
  down = '#f85149',
  interactive = true,
  color,
  className,
  style,
}: AsciiMarketMapProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, pointer, tile }) => {
      const list = coins.map((coin, index) => ({ index, value: Math.max(0.001, coin.cap) })).sort((a, b) => b.value - a.value);
      const boxes: Box[] = [];
      divide(list, 0, 0, cols, rows, cellWidth / cellHeight, boxes);
      const green = rgbOf(up);
      const red = rgbOf(down);
      const t = time * speed;

      for (const box of boxes) {
        const coin = coins[box.index];
        // Without real data every coin follows its own slow wave.
        const change = coin.change ?? scale * 0.9 * (Math.sin(t * 0.13 + box.index * 2.4) * 0.7 + Math.sin(t * 0.41 + box.index * 5.1) * 0.3);
        const heat = Math.min(1, Math.abs(change) / scale);
        const side = change >= 0 ? green : red;
        const tone: AsciiRgb = [FLAT[0] + (side[0] - FLAT[0]) * heat, FLAT[1] + (side[1] - FLAT[1]) * heat, FLAT[2] + (side[2] - FLAT[2]) * heat];
        const w = box.w - 1;
        const h = box.h - 1;
        const over = interactive && pointer.active && pointer.col >= box.x && pointer.col < box.x + w && pointer.row >= box.y && pointer.row < box.y + h;
        const lines = [coin.symbol, `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`];
        const first = Math.max(0, Math.floor((h - 2) / 2));
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const text = h >= 2 ? lines[y - first] : y === 0 ? lines[0] : undefined;
            const start = text ? Math.floor((w - text.length) / 2) : 0;
            const char = text && text.length <= w ? (text[x - start] ?? ' ') : ' ';
            const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
            tile(box.x + x, box.y + y, tone, (edge ? 0.62 : 0.8) + (over ? 0.25 : 0), char, '#ffffff');
          }
        }
      }
    },
    { cellSize, tiles: true },
  );

  return <canvas ref={ref} role="img" aria-label={`Market map of ${coins.map((coin) => coin.symbol).join(', ')}`} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
