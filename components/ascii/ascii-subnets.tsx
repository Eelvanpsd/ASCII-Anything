'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiSubnetsProps = {
  cellSize?: number;
  /** Name of the chain in the middle. */
  hub?: string;
  /** Names of the chains around it. */
  chains?: string[];
  /** Messages sent per second. */
  rate?: number;
  speed?: number;
  /** Color of the chain in the middle. */
  tint?: string;
  /** Color of messages on their way. */
  accent?: string;
  /** Show the message counter. */
  hud?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const CHAINS = ['DFK', 'BEAM', 'GUNZ', 'DEXALOT', 'COQNET', 'LAMINA1', 'SHRAPNEL', 'PLAYA3ULL'];

type Message = { from: number; to: number; at: number };

/** A network of chains around the Avalanche C-Chain, sending messages straight to each other. The traffic is simulated. */
export default function AsciiSubnets({
  cellSize = 13,
  hub = 'C-CHAIN',
  chains = CHAINS,
  rate = 1.4,
  speed = 1,
  tint = '#e84142',
  accent = '#f0b03f',
  hud = true,
  color,
  className,
  style,
}: AsciiSubnetsProps) {
  const state = useRef({ list: [] as Message[], due: 0, sent: 0, glow: [] as number[] });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, delta, put }) => {
      const s = state.current;
      const dt = Math.min(delta, 0.05) * speed;
      const ratio = cellHeight / cellWidth;
      const cx = cols / 2;
      const cy = (rows + (hud ? 1 : 0)) / 2;
      const longest = Math.max(...chains.map((name) => name.length), 3);
      const rx = Math.max(6, cols / 2 - longest / 2 - 3);
      const ry = Math.max(3, rows / 2 - (hud ? 3.5 : 2.5));
      // Index 0 is the hub. The others sit on an oval around it, drifting slowly.
      const spots = [{ x: cx, y: cy, name: hub }, ...chains.map((name, i) => {
        const angle = (i / chains.length) * Math.PI * 2 - Math.PI / 2 + time * speed * 0.03;
        return { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry, name };
      })];
      while (s.glow.length < spots.length) s.glow.push(0);

      s.due -= dt * rate;
      if (s.due <= 0 && chains.length > 0) {
        s.due = 0.5 + Math.random();
        // Most messages go through the hub, some go straight from one chain to another.
        const from = Math.floor(Math.random() * spots.length);
        let to = Math.random() < 0.6 ? 0 : 1 + Math.floor(Math.random() * chains.length);
        if (to === from) to = from === 0 ? 1 : 0;
        s.list.push({ from, to, at: 0 });
      }

      // Links stop at the edge of a chain's box instead of running through its name.
      const boxed = (col: number, row: number) => spots.some((spot) => Math.abs(row - Math.round(spot.y)) <= 1 && Math.abs(col - Math.round(spot.x)) <= Math.floor(spot.name.length / 2) + 2);
      const line = (a: (typeof spots)[number], b: (typeof spots)[number], draw: (col: number, row: number, k: number) => void) => {
        const steps = Math.max(1, Math.round(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))));
        for (let i = 0; i <= steps; i++) draw(Math.round(a.x + ((b.x - a.x) * i) / steps), Math.round(a.y + ((b.y - a.y) * i) / steps), i / steps);
      };
      for (let i = 1; i < spots.length; i++) line(spots[0], spots[i], (col, row) => (boxed(col, row) ? undefined : put(col, row, '.', 0.4)));

      s.list = s.list.filter((message) => {
        const a = spots[message.from];
        const b = spots[message.to];
        if (!a || !b) return false;
        const length = Math.hypot(b.x - a.x, (b.y - a.y) * ratio);
        message.at += (dt * 22) / Math.max(1, length);
        if (message.at >= 1) {
          s.glow[message.to] = 1;
          s.sent += 1;
          return false;
        }
        const steep = Math.abs((b.y - a.y) * ratio) > Math.abs(b.x - a.x) * 2;
        const flat = Math.abs(b.x - a.x) > Math.abs((b.y - a.y) * ratio) * 2;
        const mark = steep ? '|' : flat ? '-' : (b.x - a.x) * (b.y - a.y) > 0 ? '\\' : '/';
        // A short bright streak with a head.
        for (let k = 0; k < 5; k++) {
          const at = message.at - (k * 1.2) / Math.max(1, length);
          if (at < 0) break;
          put(Math.round(a.x + (b.x - a.x) * at), Math.round(a.y + (b.y - a.y) * at), k === 0 ? '@' : mark, 1 - k * 0.18, accent);
        }
        return true;
      });

      spots.forEach((spot, i) => {
        s.glow[i] = Math.max(0, s.glow[i] - dt * 1.6);
        const lit = s.glow[i];
        const ink = i === 0 ? tint : lit > 0.05 ? accent : undefined;
        const half = Math.floor(spot.name.length / 2) + 2;
        const col = Math.round(spot.x) - half;
        const row = Math.round(spot.y);
        const wide = spot.name.length + 4;
        const alpha = i === 0 ? 1 : 0.6 + lit * 0.4;
        for (let k = 0; k < wide; k++) {
          const edge = k === 0 || k === wide - 1;
          put(col + k, row - 1, edge ? '+' : '-', alpha * 0.8, ink);
          put(col + k, row + 1, edge ? '+' : '-', alpha * 0.8, ink);
          put(col + k, row, edge ? '|' : k >= 2 && k < wide - 2 ? spot.name[k - 2] : ' ', edge ? alpha * 0.8 : 1, k >= 2 && k < wide - 2 ? (i === 0 ? tint : undefined) : ink);
        }
      });

      if (hud) {
        const text = `MESSAGES ${s.sent.toLocaleString('en-US')}`;
        for (let i = 0; i < text.length; i++) put(1 + i, 0, text[i], i < 8 ? 0.45 : 0.95);
        const tail = `${chains.length + 1} CHAINS`;
        for (let i = 0; i < tail.length; i++) put(cols - tail.length - 1 + i, 0, tail[i], 0.45);
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label={`${hub} connected to ${chains.join(', ')}`} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
