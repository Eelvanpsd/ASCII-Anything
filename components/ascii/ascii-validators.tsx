'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiValidator = { name: string; stake: number; uptime: number };

export type AsciiValidatorsProps = {
  cellSize?: number;
  /** Validators with their stake and uptime in percent. Defaults to sample nodes. */
  validators?: AsciiValidator[];
  /** Token the stake is counted in. */
  symbol?: string;
  /** Yearly reward rate in percent, used for the running rewards counter. */
  apy?: number;
  speed?: number;
  /** Color of the stake bars. */
  tint?: string;
  /** Color of the rewards and of a validator that just signed. */
  accent?: string;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const SAMPLE: AsciiValidator[] = [
  { name: 'NodeID-7Xhw2mDx', stake: 2840000, uptime: 99.98 },
  { name: 'NodeID-A6onFGyJ', stake: 2310000, uptime: 99.91 },
  { name: 'NodeID-Mft9WqTk', stake: 1975000, uptime: 99.99 },
  { name: 'NodeID-P7oB2McJ', stake: 1620000, uptime: 99.42 },
  { name: 'NodeID-GWPcbFJZ', stake: 1280000, uptime: 99.87 },
  { name: 'NodeID-NFBbbJ4q', stake: 940000, uptime: 98.76 },
  { name: 'NodeID-4B4rc5vd', stake: 610000, uptime: 99.95 },
  { name: 'NodeID-K9zQ2rLe', stake: 385000, uptime: 97.31 },
  { name: 'NodeID-D1LbWvUf', stake: 212000, uptime: 99.64 },
];

/** A staking board: validators ranked by stake, with their share, uptime and a running rewards count. The data is simulated. */
export default function AsciiValidators({
  cellSize = 12,
  validators = SAMPLE,
  symbol = 'AVAX',
  apy = 7.2,
  speed = 1,
  tint = '#e84142',
  accent = '#f0b03f',
  color,
  className,
  style,
}: AsciiValidatorsProps) {
  const state = useRef({ rewards: 0, due: 0, lit: [] as number[] });

  const ref = useAsciiCanvas(
    ({ cols, rows, time, delta, put }) => {
      const s = state.current;
      const dt = Math.min(delta, 0.05) * speed;
      const list = [...validators].sort((a, b) => b.stake - a.stake).slice(0, Math.max(1, rows - 5));
      // Rows spread out when there is room for a gap between them.
      const gap = rows - 6 >= list.length * 2 ? 2 : 1;
      const total = validators.reduce((sum, item) => sum + item.stake, 0) || 1;
      while (s.lit.length < list.length) s.lit.push(0);
      // Rewards build up every second, at the yearly rate.
      s.rewards += (total * (apy / 100) * dt) / 31536000;
      if ((s.due -= dt) <= 0) {
        s.due = 0.25 + Math.random() * 0.5;
        s.lit[Math.floor(Math.random() * list.length)] = 1;
      }
      const write = (text: string, col: number, row: number, alpha: number, ink?: string) => {
        for (let i = 0; i < text.length; i++) if (col + i >= 0 && col + i < cols) put(col + i, row, text[i], alpha, ink);
      };
      const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(0)}K` : String(Math.round(n)));
      const names = Math.max(...list.map((item) => item.name.length));
      const barAt = 4 + names + 2;
      const tail = 26;
      const room = Math.max(4, cols - barAt - tail - 1);
      const most = list[0]?.stake || 1;

      write('VALIDATORS', 1, 0, 0.95);
      const head = `${short(total)} ${symbol} STAKED`;
      write(head, cols - head.length - 1, 0, 0.6);
      write('#', 1, 2, 0.4);
      write('NODE', 4, 2, 0.4);
      write('STAKE', barAt, 2, 0.4);
      write('SHARE', cols - 17, 2, 0.4);
      write('UPTIME', cols - 8, 2, 0.4);
      list.forEach((item, i) => {
        const row = 3 + i * gap;
        s.lit[i] = Math.max(0, s.lit[i] - dt * 1.8);
        const lit = s.lit[i];
        write(String(i + 1).padStart(2), 0, row, 0.45);
        write(item.name, 4, row, 0.75 + lit * 0.25, lit > 0.3 ? accent : undefined);
        const fill = Math.max(1, Math.round((item.stake / most) * room));
        for (let k = 0; k < room; k++) put(barAt + k, row, k < fill ? (k === fill - 1 ? '>' : '=') : '.', k < fill ? 0.6 + lit * 0.4 : 0.15, k < fill ? tint : undefined);
        write(short(item.stake).padStart(7), cols - 26, row, 0.9);
        write(`${((item.stake / total) * 100).toFixed(1)}%`.padStart(6), cols - 18, row, 0.6);
        // Uptime under 99 percent is flagged.
        write(`${item.uptime.toFixed(2)}%`.padStart(7), cols - 9, row, 0.9, item.uptime < 99 ? accent : undefined);
        if (lit > 0.3) put(2, row, '*', lit, accent);
      });
      const foot = `REWARDS +${s.rewards.toFixed(4)} ${symbol}`;
      write(foot, 1, Math.min(rows - 1, 4 + list.length * gap), 0.95, accent);
      const rate = `${apy.toFixed(1)}% APY`;
      write(rate, cols - rate.length - 1, Math.min(rows - 1, 4 + list.length * gap), 0.5 + 0.1 * Math.sin(time * 2));
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label="Validators by stake" className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
