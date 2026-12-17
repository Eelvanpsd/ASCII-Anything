'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiHolding = { symbol: string; value: number; color?: string };

export type AsciiPortfolioProps = {
  cellSize?: number;
  /** Holdings with their value. Defaults to a sample wallet. */
  holdings?: AsciiHolding[];
  /** Text in the middle of the ring. */
  label?: string;
  /** Let the values wander on their own. Turn it off when you feed real data. */
  simulate?: boolean;
  speed?: number;
  /** Highlight the slice under the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const SAMPLE: AsciiHolding[] = [
  { symbol: 'AVAX', value: 18420, color: '#e84142' },
  { symbol: 'sAVAX', value: 9260, color: '#00c8e0' },
  { symbol: 'BTC.b', value: 7480, color: '#f7931a' },
  { symbol: 'USDC', value: 5210, color: '#5b7cfa' },
  { symbol: 'JOE', value: 2140, color: '#f2716a' },
  { symbol: 'GMX', value: 1380, color: '#9b8cff' },
  { symbol: 'COQ', value: 620, color: '#f0b03f' },
];
const MARKS = '#%=+*:~';

/** A wallet as a ring chart: one slice per holding, with the total in the middle and the breakdown beside it. Sample data unless you pass holdings. */
export default function AsciiPortfolio({
  cellSize = 11,
  holdings = SAMPLE,
  label = 'TOTAL',
  simulate = true,
  speed = 1,
  interactive = true,
  color,
  className,
  style,
}: AsciiPortfolioProps) {
  const state = useRef({ grow: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, delta, pointer, put }) => {
      const s = state.current;
      s.grow = Math.min(1, s.grow + Math.min(delta, 0.05) * 0.9);
      const t = time * speed;
      const values = holdings.map((item, i) => item.value * (simulate ? 1 + 0.035 * Math.sin(t * (0.3 + i * 0.07) + i * 1.9) : 1));
      const total = values.reduce((sum, value) => sum + value, 0) || 1;
      const ratio = cellHeight / cellWidth;
      const list = cols >= 54;
      const side = list ? 26 : 0;
      const radius = Math.max(4, Math.min((cols - side - 4) / 2, (rows - 2) * ratio / 2));
      const cx = list ? (cols - side) / 2 : cols / 2;
      const cy = rows / 2;
      const write = (text: string, col: number, row: number, alpha: number, ink?: string) => {
        for (let i = 0; i < text.length; i++) if (col + i >= 0 && col + i < cols) put(col + i, row, text[i], alpha, ink);
      };
      // Where each slice ends, as a share of the full turn.
      const ends: number[] = [];
      values.reduce((sum, value) => (ends.push((sum + value) / total), sum + value), 0);
      const sliceAt = (k: number) => Math.max(0, ends.findIndex((end) => k <= end));

      let hover = -1;
      if (interactive && pointer.active) {
        const dx = pointer.col + 0.5 - cx;
        const dy = (pointer.row + 0.5 - cy) * ratio;
        const far = Math.hypot(dx, dy) / radius;
        if (far <= 1.05 && far >= 0.5) hover = sliceAt((Math.atan2(dx, -dy) / (Math.PI * 2) + 1) % 1);
        else if (list && pointer.col >= cols - side && pointer.row >= 2 && pointer.row < 2 + holdings.length) hover = pointer.row - 2;
      }

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols - side; col++) {
          const dx = col + 0.5 - cx;
          const dy = (row + 0.5 - cy) * ratio;
          const far = Math.hypot(dx, dy) / radius;
          if (far > 1 || far < 0.58) continue;
          // Slices start at the top and go clockwise. The ring draws itself in on the first second.
          const k = (Math.atan2(dx, -dy) / (Math.PI * 2) + 1) % 1;
          if (k > s.grow) continue;
          const i = sliceAt(k);
          const start = i === 0 ? 0 : ends[i - 1];
          if ((k - start) * radius * 6.28 < 0.6 && i > 0) continue;
          const lit = hover < 0 || hover === i;
          put(col, row, MARKS[i % MARKS.length], (lit ? 0.75 + 0.25 * far : 0.25) * (hover === i ? 1.2 : 1), holdings[i].color);
        }
      }

      const money = (value: number) => `$${Math.round(value).toLocaleString('en-US')}`;
      const middle = hover >= 0 ? holdings[hover].symbol : label;
      const amount = money(hover >= 0 ? values[hover] : total);
      write(middle, Math.round(cx - middle.length / 2), Math.round(cy) - 1, 0.5, hover >= 0 ? holdings[hover].color : undefined);
      write(amount, Math.round(cx - amount.length / 2), Math.round(cy), 1);
      if (hover >= 0) {
        const share = `${((values[hover] / total) * 100).toFixed(1)}%`;
        write(share, Math.round(cx - share.length / 2), Math.round(cy) + 1, 0.6);
      }

      if (list) {
        const col = cols - side;
        write('ASSET', col + 2, 0, 0.4);
        write('VALUE', col + 13, 0, 0.4);
        write('SHARE', col + 20, 0, 0.4);
        holdings.forEach((item, i) => {
          const row = 2 + i;
          if (row >= rows) return;
          const alpha = hover < 0 || hover === i ? 1 : 0.35;
          put(col, row, MARKS[i % MARKS.length], alpha, item.color);
          write(item.symbol, col + 2, row, alpha * 0.95);
          write(money(values[i]).padStart(9), col + 9, row, alpha * 0.8);
          write(`${((values[i] / total) * 100).toFixed(1)}%`.padStart(6), col + 19, row, alpha * 0.55);
        });
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label={`Portfolio of ${holdings.map((item) => item.symbol).join(', ')}`} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
