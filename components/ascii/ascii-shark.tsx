'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, chain, leaf, mix, noise, rgb, skin, turn } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiSharkProps = {
  cellSize?: number;
  /** Number of fish in the school. */
  count?: number;
  speed?: number;
  /** Size of the shark. */
  size?: number;
  /** Color of the shark. */
  shark?: string;
  /** Color of the fish. */
  fish?: string;
  /** Color of the water. */
  water?: string;
  /** The shark hunts the pointer instead of the school. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const JOINTS = 13;

type Prey = { x: number; y: number; vx: number; vy: number; seed: number };

function profile(t: number) {
  return t < 0.22 ? 0.35 + 0.65 * Math.sin((t / 0.22) * Math.PI * 0.5) : Math.max(0.1, 1 - Math.pow((t - 0.22) / 0.78, 1.15) * 0.92);
}

/** A shark seen from above closes in on a school of fish. The school splits, flows around it and joins again. */
export default function AsciiShark({
  cellSize = 8,
  count = 80,
  speed = 1,
  size = 1,
  shark = '#4b5a68',
  fish = '#e9e4d4',
  water = '#1c7c93',
  interactive = true,
  color,
  className,
  style,
}: AsciiSharkProps) {
  const state = useRef({
    cells: new Cells(),
    prey: [] as Prey[],
    x: new Float32Array(JOINTS),
    y: new Float32Array(JOINTS),
    r: new Float32Array(JOINTS),
    sx: new Float32Array(JOINTS),
    sy: new Float32Array(JOINTS),
    angle: 0,
    phase: 0,
    rush: 0,
    ready: false,
  });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer } = frame;
      const s = state.current;
      const dt = Math.min(delta, 0.05) * speed;
      const grid2 = { cols, rows, cellWidth, cellHeight };
      const unit = Math.min(width, height) * 0.062 * size;
      const link = unit * 0.82;

      if (!s.ready) {
        s.ready = true;
        s.angle = Math.PI * 0.75;
        for (let k = 0; k < JOINTS; k++) {
          s.x[k] = width * 0.85 + k * link * 0.7;
          s.y[k] = height * 0.2 - k * link * 0.7;
        }
      }
      while (s.prey.length < count) {
        const a = Math.random() * 6.28;
        s.prey.push({ x: width * 0.4 + Math.cos(a) * Math.random() * 90, y: height * 0.55 + Math.sin(a) * Math.random() * 60, vx: Math.cos(a) * 20, vy: Math.sin(a) * 20, seed: Math.random() });
      }
      s.prey.length = count;

      // The shark aims a little ahead of the middle of the nearest fish.
      const hx = s.x[0];
      const hy = s.y[0];
      let tx = width * 0.5;
      let ty = height * 0.5;
      let near = Infinity;
      if (interactive && pointer.active) {
        tx = pointer.x;
        ty = pointer.y;
        near = Math.hypot(tx - hx, ty - hy);
      } else if (count > 0) {
        let sumX = 0;
        let sumY = 0;
        let weight = 0;
        for (const p of s.prey) {
          const d = Math.hypot(p.x - hx, p.y - hy);
          near = Math.min(near, d);
          const w = 1 / (1 + (d / 120) * (d / 120));
          sumX += (p.x + p.vx * 0.4) * w;
          sumY += (p.y + p.vy * 0.4) * w;
          weight += w;
        }
        tx = sumX / weight;
        ty = sumY / weight;
      }
      const margin = unit * 2;
      tx = Math.min(width - margin, Math.max(margin, tx));
      ty = Math.min(height - margin, Math.max(margin, ty));
      s.rush += ((near < unit * 9 ? 1 : 0) - s.rush) * Math.min(1, dt * 2);
      s.angle += Math.max(-1.5, Math.min(1.5, turn(s.angle, Math.atan2(ty - hy, tx - hx)) * 2.2)) * dt;
      const pace = unit * (2.6 + s.rush * 3.4);
      s.phase += dt * (3 + s.rush * 5);
      const heading = s.angle + Math.sin(s.phase) * (0.16 + s.rush * 0.1);
      s.x[0] += Math.cos(heading) * pace * dt;
      s.y[0] += Math.sin(heading) * pace * dt;
      s.r[0] = unit * profile(0);
      for (let k = 1; k < JOINTS; k++) {
        const dx = s.x[k] - s.x[k - 1];
        const dy = s.y[k] - s.y[k - 1];
        const d = Math.hypot(dx, dy) || 1;
        s.x[k] = s.x[k - 1] + (dx / d) * link;
        s.y[k] = s.y[k - 1] + (dy / d) * link;
        s.r[k] = unit * profile(k / (JOINTS - 1));
      }

      // The school: stay close, keep a gap, swim the same way, and get out of the way of the shark.
      const fear = unit * 7;
      const cruise = unit * 2.4;
      for (let i = 0; i < s.prey.length; i++) {
        const p = s.prey[i];
        let cx = 0;
        let cy = 0;
        let ax = 0;
        let ay = 0;
        let px = 0;
        let py = 0;
        let seen = 0;
        for (let j = 0; j < s.prey.length; j++) {
          if (j === i) continue;
          const q = s.prey[j];
          const dx = q.x - p.x;
          const dy = q.y - p.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > 3600) continue;
          seen++;
          cx += dx;
          cy += dy;
          ax += q.vx;
          ay += q.vy;
          if (d2 < 200) {
            px -= dx / (d2 + 4);
            py -= dy / (d2 + 4);
          }
        }
        let fx = px * 520;
        let fy = py * 520;
        if (seen) {
          fx += (cx / seen) * 0.9 + (ax / seen - p.vx) * 1.4;
          fy += (cy / seen) * 0.9 + (ay / seen - p.vy) * 1.4;
        }
        const dx = p.x - hx;
        const dy = p.y - hy;
        const d = Math.hypot(dx, dy) || 1;
        if (d < fear) {
          const push = (1 - d / fear) * 900;
          // Fish break to the side of the shark's path, not straight ahead of it.
          const side = Math.cos(s.angle) * dy - Math.sin(s.angle) * dx > 0 ? 1 : -1;
          fx += (dx / d) * push - Math.sin(s.angle) * side * push * 0.7;
          fy += (dy / d) * push + Math.cos(s.angle) * side * push * 0.7;
        }
        fx += (width * 0.5 - p.x) * 0.12 + Math.cos(time * 0.3 + p.seed * 6) * 12;
        fy += (height * 0.5 - p.y) * 0.16 + Math.sin(time * 0.37 + p.seed * 6) * 12;
        const edge = unit * 1.5;
        if (p.x < edge) fx += (edge - p.x) * 30;
        if (p.x > width - edge) fx -= (p.x - width + edge) * 30;
        if (p.y < edge) fy += (edge - p.y) * 30;
        if (p.y > height - edge) fy -= (p.y - height + edge) * 30;
        p.vx += fx * dt;
        p.vy += fy * dt;
        const v = Math.hypot(p.vx, p.vy) || 1;
        const limit = d < fear ? cruise * 2.6 : cruise * (0.8 + p.seed * 0.5);
        const want = v + (Math.min(Math.max(v, cruise * 0.6), limit) - v) * Math.min(1, dt * 4);
        p.vx *= want / v;
        p.vy *= want / v;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        // A caught fish joins the school again from the far edge.
        if (d < unit * 0.8) {
          p.x = hx < width / 2 ? width + 10 : -10;
          p.y = height * (0.2 + Math.random() * 0.6);
        }
      }

      const cells = s.cells;
      cells.begin(cols, rows);
      const sea = rgb(water);
      const dark = mix(sea, [2, 18, 30], 0.6);
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const n = noise(col * 0.17 + time * 0.22, row * 0.3 - time * 0.16);
          const ridge = 1 - Math.abs(2 * n - 1);
          const level = 0.62 + ridge * ridge * ridge * 0.42;
          cells.solid(col, row, sea, level, ridge > 0.9 ? '~' : ridge > 0.78 ? '-' : ' ');
        }
      }

      // Shadow on the seabed, then the shark above it.
      const drop = unit * 0.9;
      for (let k = 0; k < JOINTS; k++) {
        s.sx[k] = s.x[k] + drop * 0.7;
        s.sy[k] = s.y[k] + drop;
      }
      chain(grid2, s.sx, s.sy, s.r, 0, (col, row) => cells.solid(col, row, dark, 0.78, ' '));

      const tone = rgb(shark);
      const fin = mix(tone, [10, 14, 20], 0.35);
      const dir = (k: number) => Math.atan2(s.y[Math.max(0, k - 1)] - s.y[k], s.x[Math.max(0, k - 1)] - s.x[k]);
      const tail = JOINTS - 1;
      const sweep = dir(tail) + Math.PI + Math.sin(s.phase - 2.4) * 0.5;
      leaf(grid2, s.x[tail], s.y[tail], sweep, unit * 2.1, unit * 0.34, (col, row, t) => cells.solid(col, row, fin, 0.75 - t * 0.2, '/'));
      for (const side of [-1, 1]) {
        const a = dir(3) + Math.PI + side * 0.95;
        leaf(grid2, s.x[3] + Math.cos(a) * s.r[3] * 0.6, s.y[3] + Math.sin(a) * s.r[3] * 0.6, a, unit * 2, unit * 0.42, (col, row, t) => cells.solid(col, row, fin, 0.85 - t * 0.25, ':'), side * 0.25);
        const b = dir(8) + Math.PI + side * 0.8;
        leaf(grid2, s.x[8], s.y[8], b, unit * 0.9, unit * 0.2, (col, row) => cells.solid(col, row, fin, 0.7, ':'));
      }
      chain(grid2, s.x, s.y, s.r, 0, (col, row, k, v) => {
        const dome = Math.sqrt(Math.max(0, 1 - v * v));
        // The dorsal fin shows as a dark ridge along the spine.
        const ridge = k > 3.4 && k < 6.4 && Math.abs(v) < 0.22;
        const level = ridge ? 0.5 : 0.5 + 0.55 * dome;
        cells.solid(col, row, ridge ? fin : tone, level, skin(level));
      });
      const ax = s.x[0] - s.x[1];
      const ay = s.y[0] - s.y[1];
      const norm = Math.hypot(ax, ay) || 1;
      for (const side of [-1, 1]) {
        const ex = s.x[1] + (-ay / norm) * side * s.r[1] * 0.8;
        const ey = s.y[1] + (ax / norm) * side * s.r[1] * 0.8;
        cells.solid(Math.floor(ex / cellWidth), Math.floor(ey / cellHeight), [8, 10, 14], 0.7, 'o');
      }

      const pale = rgb(fish);
      for (const p of s.prey) {
        const v = Math.hypot(p.vx, p.vy) || 1;
        const col = Math.floor(p.x / cellWidth);
        const row = Math.floor(p.y / cellHeight);
        const flash = 0.95 + 0.25 * Math.sin(time * 9 + p.seed * 40);
        const across = Math.abs(p.vx) > Math.abs(p.vy);
        cells.solid(col, row, pale, flash, across ? (p.vx > 0 ? '>' : '<') : p.vy > 0 ? 'v' : '^');
        cells.solid(Math.floor((p.x - (p.vx / v) * cellWidth * 1.1) / cellWidth), Math.floor((p.y - (p.vy / v) * cellHeight * 1.1) / cellHeight), pale, 0.7, across ? '=' : '|');
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
