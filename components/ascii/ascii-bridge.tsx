'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiBridgeLane = { from: string; to: string; chain: string };

export type AsciiBridgeProps = {
  cellSize?: number;
  /** One lane per asset: its name on the source chain, its name after bridging, and the source chain. */
  lanes?: AsciiBridgeLane[];
  /** Name of the chain the assets arrive on. */
  target?: string;
  /** Transfers per second. */
  rate?: number;
  speed?: number;
  /** Color of the arriving side. */
  tint?: string;
  /** Color of transfers on their way. */
  accent?: string;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const LANES: AsciiBridgeLane[] = [
  { from: 'BTC', to: 'BTC.b', chain: 'BITCOIN' },
  { from: 'ETH', to: 'WETH.e', chain: 'ETHEREUM' },
  { from: 'USDC', to: 'USDC', chain: 'ETHEREUM' },
  { from: 'LINK', to: 'LINK.e', chain: 'ETHEREUM' },
  { from: 'AAVE', to: 'AAVE.e', chain: 'ETHEREUM' },
];

type Transfer = { lane: number; at: number; size: number };

/** Assets crossing a bridge to Avalanche: locked on the left, minted on the right. The transfers are simulated. */
export default function AsciiBridge({
  cellSize = 13,
  lanes = LANES,
  target = 'AVALANCHE',
  rate = 1.5,
  speed = 1,
  tint = '#e84142',
  accent = '#f0b03f',
  color,
  className,
  style,
}: AsciiBridgeProps) {
  const state = useRef({ list: [] as Transfer[], due: 0, totals: [] as number[], flash: [] as number[] });

  const ref = useAsciiCanvas(
    ({ cols, rows, delta, put }) => {
      const s = state.current;
      const dt = Math.min(delta, 0.05) * speed;
      while (s.totals.length < lanes.length) {
        s.totals.push(0);
        s.flash.push(0);
      }
      const write = (text: string, col: number, row: number, alpha: number, ink?: string) => {
        for (let i = 0; i < text.length; i++) if (col + i >= 0 && col + i < cols) put(col + i, row, text[i], alpha, ink);
      };
      const side = Math.max(...lanes.map((lane) => Math.max(lane.from.length, lane.to.length, lane.chain.length)), target.length) + 4;
      const start = side + 1;
      const end = cols - side - 2;
      const span = end - start;
      if (span < 6 || lanes.length === 0) return;
      const gap = Math.max(2, Math.min(5, Math.floor((rows - 3) / lanes.length)));
      const top = Math.max(2, Math.floor((rows - lanes.length * gap) / 2) + 1);

      s.due -= dt * rate;
      if (s.due <= 0) {
        s.due = 0.4 + Math.random() * 0.9;
        s.list.push({ lane: Math.floor(Math.random() * lanes.length), at: 0, size: 1 + Math.floor(Math.random() * 4) });
      }

      write('LOCK', 1, 0, 0.45);
      write('MINT', cols - 5, 0, 0.45);
      const title = `BRIDGE TO ${target}`;
      write(title, Math.round(cols / 2 - title.length / 2), 0, 0.95, tint);

      lanes.forEach((lane, i) => {
        const row = top + i * gap;
        s.flash[i] = Math.max(0, s.flash[i] - dt * 2);
        write(`[${lane.from.padEnd(side - 4)}]`, 1, row, 0.9);
        if (gap > 2) write(lane.chain, 2, row + 1, 0.35);
        write(`[${lane.to.padEnd(side - 4)}]`, end + 2, row, 0.75 + s.flash[i] * 0.25, tint);
        if (gap > 2) write(String(s.totals[i]).padStart(side - 3), end + 2, row + 1, 0.45 + s.flash[i] * 0.5);
        // The deck of the bridge.
        for (let col = start; col <= end; col++) put(col, row, (col - start) % 4 === 0 ? '+' : '-', 0.22);
      });

      s.list = s.list.filter((transfer) => {
        transfer.at += (dt * 16) / span;
        if (transfer.at >= 1) {
          s.totals[transfer.lane] += transfer.size;
          s.flash[transfer.lane] = 1;
          return false;
        }
        const row = top + transfer.lane * gap;
        const head = start + transfer.at * span;
        for (let k = 0; k < transfer.size + 2; k++) {
          const col = Math.round(head - k);
          if (col >= start && col <= end) put(col, row, k === 0 ? '>' : k <= transfer.size ? '#' : '=', 1 - k * 0.12, accent);
        }
        return true;
      });
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label={`Bridge to ${target}`} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
