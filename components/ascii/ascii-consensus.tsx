'use client';

import { useRef, type CSSProperties } from 'react';
import { rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiConsensusProps = {
  cellSize?: number;
  /** Validators that ask their peers every second, as a share of all validators. */
  rate?: number;
  /** Peers a validator asks each time. */
  sample?: number;
  /** Answers out of the sample that must agree before a validator switches. */
  quorum?: number;
  /** Color of the first choice. */
  tint?: string;
  /** Color of the second choice. */
  accent?: string;
  /** Show the round, the split and the state above the validators. */
  hud?: boolean;
  /** Draw a faint cell grid behind the scene. */
  grid?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Node = { choice: number; sure: number; flash: number };

/** Avalanche style consensus: validators keep asking small random groups of peers and switch to the majority, until the whole network agrees. Simulated. */
export default function AsciiConsensus({
  cellSize = 10,
  rate = 0.8,
  sample = 5,
  quorum = 4,
  tint = '#e84142',
  accent = '#5b7cfa',
  hud = true,
  grid = true,
  color,
  className,
  style,
}: AsciiConsensusProps) {
  const state = useRef({ nodes: [] as Node[], across: 0, down: 0, round: 1, due: 0, done: 0, pings: [] as { from: number; to: number; age: number }[] });

  const ref = useAsciiCanvas(
    ({ cols, rows, time, delta, put, tile }) => {
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      const top = hud ? 3 : 1;
      // Each validator is a two by two block with a gap around it.
      const across = Math.max(2, Math.floor((cols - 2) / 4));
      const down = Math.max(2, Math.floor((rows - top - 1) / 3));
      if (across !== s.across || down !== s.down) {
        s.across = across;
        s.down = down;
        s.nodes = Array.from({ length: across * down }, () => ({ choice: Math.random() < 0.5 ? 0 : 1, sure: 0, flash: 0 }));
        s.done = 0;
      }
      const nodes = s.nodes;
      const left = Math.floor((cols - across * 4 + 2) / 2);
      const colOf = (i: number) => left + (i % across) * 4;
      const rowOf = (i: number) => top + Math.floor(i / across) * 3;

      const split = nodes.reduce((sum, node) => sum + node.choice, 0) / nodes.length;
      const agreed = split === 0 || split === 1;
      if (agreed) {
        // Hold the result for a moment, then start a new round from a fresh split.
        s.done += dt;
        if (s.done > 2.4) {
          s.done = 0;
          s.round += 1;
          const lean = 0.35 + Math.random() * 0.3;
          for (const node of nodes) Object.assign(node, { choice: Math.random() < lean ? 0 : 1, sure: 0, flash: 0 });
        }
      } else {
        s.due += dt * rate * nodes.length;
        while (s.due >= 1) {
          s.due -= 1;
          const at = Math.floor(Math.random() * nodes.length);
          let votes = 0;
          for (let k = 0; k < sample; k++) {
            const peer = Math.floor(Math.random() * nodes.length);
            votes += nodes[peer].choice;
            if (k === 0 && s.pings.length < 40) s.pings.push({ from: at, to: peer, age: 0 });
          }
          const node = nodes[at];
          const want = votes >= quorum ? 1 : sample - votes >= quorum ? 0 : -1;
          if (want < 0) node.sure = 0;
          else if (want === node.choice) node.sure = Math.min(4, node.sure + 1);
          else {
            node.choice = want;
            node.sure = 1;
            node.flash = 1;
          }
        }
      }

      // A query flies from the validator that asks to one of the peers it asked.
      s.pings = s.pings.filter((ping) => (ping.age += dt * 3) < 1);
      for (const ping of s.pings) {
        const col = Math.round(colOf(ping.from) + 0.5 + (colOf(ping.to) - colOf(ping.from)) * ping.age);
        const row = Math.round(rowOf(ping.from) + 0.5 + (rowOf(ping.to) - rowOf(ping.from)) * ping.age);
        put(col, row, '*', 0.7 * (1 - ping.age));
      }

      const shades = [rgb(tint), rgb(accent)];
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        node.flash = Math.max(0, node.flash - dt * 2.5);
        // A validator grows brighter the more often in a row its peers agreed with it.
        const level = (agreed ? 0.95 + 0.2 * Math.sin(time * 6 - i * 0.2) : 0.42 + node.sure * 0.12) + node.flash * 0.6;
        const mark = agreed ? '#' : ':+=%#'[node.sure];
        for (let k = 0; k < 4; k++) tile(colOf(i) + (k % 2), rowOf(i) + (k >> 1), shades[node.choice], level, mark);
      }

      if (hud) {
        const write = (text: string, col: number, alpha: number, ink?: string) => {
          for (let i = 0; i < text.length; i++) if (col + i >= 0 && col + i < cols) put(col + i, 0, text[i], alpha, ink);
          return col + text.length + 2;
        };
        const share = Math.round((1 - split) * 100);
        let at = write('ROUND', 1, 0.45);
        at = write(String(s.round), at - 1, 0.95) + 1;
        at = write(`${share}%`, at, 0.95, tint);
        at = write(`${100 - share}%`, at - 1, 0.95, accent) + 1;
        write(agreed ? 'FINALIZED' : 'SAMPLING', at, agreed ? 1 : 0.5, agreed ? (split ? accent : tint) : undefined);
        const tail = `${nodes.length} VALIDATORS`;
        if (cols > at + tail.length + 12) write(tail, cols - tail.length - 1, 0.45);
      }
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
