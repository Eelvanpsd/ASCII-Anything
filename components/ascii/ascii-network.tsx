'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, hash, mix, rgb, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiNetworkProps = {
  cellSize?: number;
  /** Number of nodes. */
  nodes?: number;
  /** Transactions broadcast per second. */
  rate?: number;
  /** How fast messages travel. */
  speed?: number;
  /** Seconds between two blocks. 0 turns blocks off. */
  blockEvery?: number;
  /** Color of the peers and their links. */
  tint?: string;
  /** Color of validators and of blocks spreading through the network. */
  accent?: string;
  /** Show the status line with peers, block height and sync. */
  hud?: boolean;
  /** Draw a faint cell grid behind the network. */
  grid?: boolean;
  /** Broadcast a transaction from the node under the pointer and show its details. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Step = [col: number, row: number, char: string];
type Link = { a: number; b: number; path: Step[] };
type Layout = { key: string; col: number[]; row: number[]; links: Link[]; of: number[][] };
type Packet = { link: number; forward: boolean; at: number; wave: number };
type Wave = { seen: Uint8Array; count: number; block: boolean };

const WHITE: Rgb = [237, 237, 237];

function build(count: number, cols: number, rows: number, cellWidth: number, cellHeight: number, top: number): Layout {
  // Nodes sit on a loose grid so the network fills the box without clumping.
  const across = Math.max(1, Math.round(Math.sqrt((count * cols * cellWidth) / Math.max(1, (rows - top) * cellHeight))));
  const down = Math.ceil(count / across);
  const col: number[] = [];
  const row: number[] = [];
  for (let i = 0; i < count; i++) {
    const gx = i % across;
    const gy = Math.floor(i / across);
    const inRow = gy === down - 1 ? count - gy * across : across;
    const shift = gy % 2 ? 0.25 : -0.25;
    col.push(Math.round(Math.max(3, Math.min(cols - 4, ((gx + 0.5 + shift + (hash(i, 1) - 0.5) * 0.5) * cols) / inRow))));
    row.push(Math.round(Math.max(top + 2, Math.min(rows - 3, top + ((gy + 0.5 + (hash(i, 2) - 0.5) * 0.55) * (rows - top)) / down))));
  }

  const far = (a: number, b: number) => Math.hypot((col[a] - col[b]) * cellWidth, (row[a] - row[b]) * cellHeight);
  const pairs = new Set<string>();
  const join = (a: number, b: number) => pairs.add(a < b ? `${a}-${b}` : `${b}-${a}`);
  for (let i = 0; i < count; i++) {
    const order = col.map((_, j) => j).filter((j) => j !== i).sort((a, b) => far(i, a) - far(i, b));
    order.slice(0, 2).forEach((j) => join(i, j));
    if (hash(i, 3) > 0.55 && order[2] !== undefined) join(i, order[2]);
  }
  // Bridge separate islands so a message can always reach every node.
  for (let guard = 0; guard < count; guard++) {
    const reached = new Set([0]);
    const queue = [0];
    while (queue.length) {
      const at = queue.pop() as number;
      for (const pair of pairs) {
        const [a, b] = pair.split('-').map(Number);
        const next = a === at ? b : b === at ? a : -1;
        if (next >= 0 && !reached.has(next)) {
          reached.add(next);
          queue.push(next);
        }
      }
    }
    if (reached.size >= count) break;
    let best = [0, 0];
    let bestFar = Infinity;
    for (const a of reached) {
      for (let b = 0; b < count; b++) {
        if (!reached.has(b) && far(a, b) < bestFar) {
          bestFar = far(a, b);
          best = [a, b];
        }
      }
    }
    join(best[0], best[1]);
  }

  const of: number[][] = col.map(() => []);
  const links: Link[] = [...pairs].map((pair, index) => {
    const [a, b] = pair.split('-').map(Number);
    of[a].push(index);
    of[b].push(index);
    const path: Step[] = [];
    const dx = col[b] - col[a];
    const dy = row[b] - row[a];
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    // The character follows the slope of the line on screen.
    const px = dx * cellWidth;
    const py = dy * cellHeight;
    const char = Math.abs(px) > Math.abs(py) * 2.2 ? '-' : Math.abs(py) > Math.abs(px) * 2.2 ? '|' : px * py > 0 ? '\\' : '/';
    for (let k = 0; k <= steps; k++) path.push([Math.round(col[a] + (dx * k) / steps), Math.round(row[a] + (dy * k) / steps), char]);
    return { a, b, path };
  });
  return { key: '', col, row, links, of };
}

/** A peer to peer network. Transactions and blocks spread from node to node until every peer has them. The data is simulated. */
export default function AsciiNetwork({
  cellSize = 10,
  nodes = 22,
  rate = 1.2,
  speed = 1,
  blockEvery = 6,
  tint = '#5b7cfa',
  accent = '#f0b03f',
  hud = true,
  grid = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiNetworkProps) {
  const state = useRef({
    layout: null as Layout | null,
    cells: new Cells(),
    packets: [] as Packet[],
    waves: new Map<number, Wave>(),
    heat: new Float32Array(0),
    gold: new Float32Array(0),
    nextWave: 1,
    txDue: 0.5,
    blockDue: 2,
    height: 18204331,
    sync: 1,
    sent: 0,
    pulse: 0,
    near: -1,
  });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, time, delta, pointer } = frame;
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      const count = Math.max(2, Math.round(nodes));
      const top = hud ? 2 : 0;
      const key = `${count}|${cols}|${rows}|${top}`;
      if (s.layout?.key !== key) {
        s.layout = build(count, cols, rows, cellWidth, cellHeight, top);
        s.layout.key = key;
        s.packets = [];
        s.waves.clear();
        s.heat = new Float32Array(count);
        s.gold = new Float32Array(count);
        s.near = -1;
      }
      const net = s.layout;
      const peer = rgb(tint);
      const gold = rgb(accent);
      const validator = (i: number) => i % 5 === 2;

      const broadcast = (origin: number, block: boolean) => {
        const id = s.nextWave++;
        const seen = new Uint8Array(count);
        seen[origin] = 1;
        s.waves.set(id, { seen, count: 1, block });
        (block ? s.gold : s.heat)[origin] = 1;
        for (const link of net.of[origin]) s.packets.push({ link, forward: net.links[link].a === origin, at: 0, wave: id });
        if (block) s.sync = 1 / count;
        else s.sent++;
      };

      if ((s.txDue -= dt * rate) <= 0) {
        s.txDue = 0.6 + Math.random() * 0.8;
        broadcast(Math.floor(Math.random() * count), false);
      }
      if (blockEvery > 0 && (s.blockDue -= dt) <= 0) {
        s.blockDue = blockEvery;
        const validators = net.col.map((_, i) => i).filter(validator);
        broadcast(validators[Math.floor(Math.random() * validators.length)] ?? 0, true);
      }
      if (interactive && pointer.active) {
        let near = -1;
        let nearFar = 4.5;
        for (let i = 0; i < count; i++) {
          const distance = Math.hypot(net.col[i] - pointer.col, (net.row[i] - pointer.row) * (cellHeight / cellWidth));
          if (distance < nearFar) {
            nearFar = distance;
            near = i;
          }
        }
        if (near >= 0 && near !== s.near) broadcast(near, false);
        s.near = near;
      } else s.near = -1;

      const cells = s.cells;
      cells.begin(cols, rows);
      for (const link of net.links) for (const [col, row, char] of link.path) cells.ghost(col, row, peer, 0.5, char);

      // Packets born during this pass are kept aside, then added once it is over.
      const born: Packet[] = [];
      s.packets = s.packets.filter((packet) => {
        const wave = s.waves.get(packet.wave);
        if (!wave) return false;
        const link = net.links[packet.link];
        packet.at += (wave.block ? 34 : 26) * speed * dt;
        const length = link.path.length;
        const head = Math.floor(packet.at);
        const tone = wave.block ? gold : WHITE;
        for (let k = 0; k < (wave.block ? 5 : 3); k++) {
          const index = head - k;
          if (index < 0 || index >= length) continue;
          const [col, row, char] = link.path[packet.forward ? index : length - 1 - index];
          if (k === 0 && wave.block) cells.solid(col, row, gold, 1.1, '#');
          else cells.ghost(col, row, tone, 1 - k / (wave.block ? 5 : 3), k === 0 ? '*' : char);
        }
        if (head < length) return true;

        const target = packet.forward ? link.b : link.a;
        if (!wave.seen[target]) {
          // A node that hears something new tells all its other peers.
          wave.seen[target] = 1;
          wave.count++;
          (wave.block ? s.gold : s.heat)[target] = 1;
          for (const next of net.of[target]) {
            if (next !== packet.link) born.push({ link: next, forward: net.links[next].a === target, at: 0, wave: packet.wave });
          }
          if (wave.block) s.sync = wave.count / count;
          if (wave.count >= count) {
            if (wave.block) {
              s.height++;
              s.pulse = 1;
            }
            s.waves.delete(packet.wave);
          }
        }
        return false;
      });
      s.packets.push(...born);
      s.pulse = Math.max(0, s.pulse - dt * 1.4);

      for (let i = 0; i < count; i++) {
        s.heat[i] = Math.max(0, s.heat[i] - dt * 1.8);
        s.gold[i] = Math.max(0, s.gold[i] - dt * 0.9);
        const big = validator(i);
        const base = big ? mix(gold, [40, 40, 46], 0.45) : mix(peer, [30, 32, 40], 0.4);
        const tone = mix(mix(base, WHITE, s.heat[i] * 0.8), gold, Math.max(s.gold[i], s.pulse * 0.6));
        const level = 1 + s.heat[i] * 0.25 + s.gold[i] * 0.2 + (i === s.near ? 0.3 : 0);
        const col = net.col[i];
        const row = net.row[i];
        // Validators are full blocks, peers are small crosses.
        for (let y = -1; y <= 1; y++) {
          for (let x = -1; x <= 1; x++) {
            if (!big && x !== 0 && y !== 0) continue;
            cells.solid(col + x, row + y, tone, level - (x || y ? 0.18 : 0), x || y ? ' ' : big ? '#' : 'o');
          }
        }
        if (i === s.near) {
          const id = `0x${Math.floor(hash(i, 9) * 65535).toString(16).toUpperCase().padStart(4, '0')}`;
          const label = ` ${big ? 'validator' : 'peer'} ${id}  ${net.of[i].length} links  ${20 + Math.floor(hash(i, 5) * 80)} ms `;
          const start = Math.max(0, Math.min(cols - label.length, col + 3));
          const line = row - 2 >= top ? row - 2 : row + 2;
          for (let k = 0; k < label.length; k++) cells.solid(start + k, line, [26, 28, 34], 1, label[k]);
        }
      }

      if (hud) {
        const parts: [string, Rgb, number][] = [
          ['PEERS ', WHITE, 0.45],
          [String(count), WHITE, 0.95],
          ['   BLOCK ', WHITE, 0.45],
          [s.height.toLocaleString('en-US'), s.pulse > 0.05 ? gold : WHITE, 0.95],
          ['   SYNC ', WHITE, 0.45],
          [`${Math.round(s.sync * 100)}%`.padStart(4), s.sync < 1 ? gold : WHITE, 0.95],
          ['   TX ', WHITE, 0.45],
          [String(s.sent), WHITE, 0.95],
        ];
        let at = 1;
        for (const [text, tone, alpha] of parts) {
          if (at + text.length > cols - 1) break;
          for (const char of text) cells.ghost(at++, 0, tone, alpha, char);
        }
      }

      for (let row = top; row < rows; row++) {
        for (let col = 0; col < cols; col++) if (cells.empty(col, row) && hash(col, row) > 0.978) frame.put(col, row, '.', 0.1 + 0.04 * Math.sin(time + col));
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
