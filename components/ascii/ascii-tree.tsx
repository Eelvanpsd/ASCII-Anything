'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, chain, disk, hash, mix, noise, rgb, skin, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiTreeProps = {
  cellSize?: number;
  /** A different number grows a different tree. */
  seed?: number;
  /** Strength of the wind. */
  wind?: number;
  /** Color of the blossom in the light. */
  from?: string;
  /** Color of the blossom in the shade. */
  to?: string;
  /** Color of the trunk and branches. */
  bark?: string;
  /** Let petals fall. */
  petals?: boolean;
  /** Draw a faint cell grid behind the scene. */
  grid?: boolean;
  /** The tree leans away from the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const DEPTH = 5;
const PETALS = "*,'`.";

/** A blossom tree grown from a seed. Branches sway, the canopy is shaded in tiles and petals drift down. */
export default function AsciiTree({
  cellSize = 10,
  seed = 4,
  wind = 1,
  from = '#ffd3e0',
  to = '#e2578c',
  bark = '#9a7560',
  petals = true,
  grid = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiTreeProps) {
  const state = useRef({ cells: new Cells(), lean: 0 });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer, put } = frame;
      const s = state.current;
      const cells = s.cells;
      cells.begin(cols, rows);
      const pale: Rgb = rgb(from);
      const deep: Rgb = rgb(to);
      const wood: Rgb = rgb(bark);
      const grid2 = { cols, rows, cellWidth, cellHeight };
      const ground = Math.floor(rows * 0.93);
      const base = ground * cellHeight;

      const want = interactive && pointer.active ? Math.max(-1, Math.min(1, (width / 2 - pointer.x) / (width * 0.4))) : 0;
      s.lean += (want - s.lean) * (1 - Math.exp(-Math.min(delta, 0.05) * 2.5));

      const crowns: { x: number; y: number; r: number; id: number }[] = [];
      const xs = [0, 0];
      const ys = [0, 0];
      const rs = [0, 0];
      const grow = (x: number, y: number, angle: number, length: number, radius: number, depth: number, id: number) => {
        const bend = (Math.sin(time * 0.9 * wind + depth * 0.8 + id * 1.7) * 0.022 * wind + s.lean * 0.035) * depth;
        const a = angle + bend;
        const x1 = x + Math.cos(a) * length;
        const y1 = y + Math.sin(a) * length;
        xs[0] = x;
        ys[0] = y;
        xs[1] = x1;
        ys[1] = y1;
        rs[0] = radius;
        rs[1] = radius * 0.7;
        chain(grid2, xs, ys, rs, cellWidth * 0.5, (col, row, u, v, edge) => {
          if (edge >= 0) {
            if (depth < 3) cells.ghost(col, row, wood, 0.6 * (1 - edge / (cellWidth * 0.5)), ':');
            return;
          }
          const level = 0.3 + 0.36 * (1 - Math.abs(v)) + (v < 0 ? 0.14 : 0) + 0.12 * noise(col * 0.8, row * 0.8);
          cells.solid(col, row, wood, level, depth < 2 ? (hash(col, row) > 0.5 ? '|' : skin(level)) : skin(level));
        });
        if (depth >= 3) crowns.push({ x: x1, y: y1, r: height * (0.07 + 0.045 * hash(id, seed + 2)) * (depth === DEPTH ? 1 : 0.8), id });
        if (depth >= DEPTH) return;
        const forks = depth < 2 || hash(id, seed + 5) > 0.4 ? 2 : 3;
        for (let c = 0; c < forks; c++) {
          const child = id * 3 + c + 1;
          const spread = (c - (forks - 1) / 2) * (depth === 0 ? 0.85 : 0.68) + (hash(child, seed) - 0.5) * 0.5;
          grow(x1, y1, a + spread, length * (0.68 + hash(child, seed + 1) * 0.14), radius * 0.68, depth + 1, child);
        }
      };
      grow(width / 2, base, -Math.PI / 2 + (hash(seed, 3) - 0.5) * 0.3, height * 0.23, Math.min(cellWidth * 1.7, height * 0.03) + cellWidth * 0.4, 0, 1);

      // The canopy: clumps of blossom, bright toward the upper left.
      for (const crown of crowns) {
        disk(grid2, crown.x, crown.y, crown.r, (col, row, m, dx, dy) => {
          const ragged = m + (noise(col * 0.45 + crown.id, row * 0.45) - 0.5) * 0.7;
          if (ragged > 0.86) return;
          const shade = 0.55 - (dx + dy * 1.2) / crown.r * 0.3 + (noise(col * 0.7, row * 0.7 + time * 0.25 * wind) - 0.5) * 0.5;
          const level = Math.max(0.3, Math.min(1.08, shade + 0.3));
          const tone = mix(deep, pale, Math.max(0, Math.min(1, shade + 0.15)));
          if (hash(col * 3 + crown.id, row) > 0.84) cells.ghost(col, row, tone, 0.85, '*');
          else cells.solid(col, row, tone, level, skin(Math.min(1, level)));
        });
      }

      if (petals) {
        const total = Math.round(cols * 0.6);
        for (let i = 0; i < total; i++) {
          const fall = 10 + hash(i, 2) * 16;
          const y = (hash(i, 1) * base + time * fall) % base;
          const x = (((hash(i, 3) * width + time * (6 + hash(i, 4) * 10) * wind + Math.sin(time * 1.4 + i) * 10 - s.lean * y * 0.4) % width) + width) % width;
          cells.ghost(Math.floor(x / cellWidth), Math.floor(y / cellHeight), mix(deep, pale, hash(i, 5)), 0.45 + 0.5 * hash(i, 6), PETALS[i % PETALS.length]);
        }
      }

      for (let col = 0; col < cols; col++) {
        const fallen = hash(col, seed + 9);
        if (cells.empty(col, ground)) put(col, ground, '_', 0.3);
        if (petals && fallen > 0.45) cells.ghost(col, ground + (fallen > 0.8 ? 1 : 0), mix(deep, pale, fallen), 0.35 + fallen * 0.4, fallen > 0.7 ? '*' : ',');
      }
      for (let row = 0; row < ground; row++) {
        for (let col = 0; col < cols; col++) if (cells.empty(col, row) && hash(col, row) > 0.975) put(col, row, '.', 0.12);
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
