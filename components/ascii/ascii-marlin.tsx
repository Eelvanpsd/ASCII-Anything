'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, chain, hash, leaf, mix, noise, rgb, skin, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiMarlinProps = {
  cellSize?: number;
  /** Number of sardines. */
  count?: number;
  speed?: number;
  /** Size of the marlin. */
  size?: number;
  /** Color of the marlin's back and fins. */
  body?: string;
  /** Color of its flanks, and of the sardines. */
  silver?: string;
  /** Color of the water. */
  water?: string;
  /** Strength of the light shafts falling from the surface, 0 to 1. */
  rays?: number;
  /** Sardines scatter from the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const JOINTS = 14;

type Prey = { x: number; y: number; vx: number; vy: number; seed: number };

function profile(t: number) {
  return t < 0.3 ? 0.3 + 0.7 * Math.sin((t / 0.3) * Math.PI * 0.5) : Math.max(0.1, 1 - Math.pow((t - 0.3) / 0.7, 1.3) * 0.92);
}

/** A marlin circles a ball of sardines in deep blue water, under shafts of light from the surface. */
export default function AsciiMarlin({
  cellSize = 8,
  count = 90,
  speed = 1,
  size = 1,
  body = '#2a3486',
  silver = '#d5deea',
  water = '#1b4fc4',
  rays = 0.7,
  interactive = true,
  color,
  className,
  style,
}: AsciiMarlinProps) {
  const state = useRef({ cells: new Cells(), prey: [] as Prey[], x: new Float32Array(JOINTS), y: new Float32Array(JOINTS), r: new Float32Array(JOINTS), clock: 0, ready: false });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer } = frame;
      const s = state.current;
      const dt = Math.min(delta, 0.05) * speed;
      s.clock += dt;
      const grid2 = { cols, rows, cellWidth, cellHeight };
      const unit = Math.min(width * 0.036, height * 0.07) * size;
      const link = unit * 0.9;

      // The marlin swims a wide, lazy figure of eight.
      const hx = width * 0.5 + Math.cos(s.clock * 0.42) * width * 0.34;
      const hy = height * 0.52 + Math.sin(s.clock * 0.84) * height * 0.2;
      if (!s.ready) {
        s.ready = true;
        for (let k = 0; k < JOINTS; k++) {
          s.x[k] = hx;
          s.y[k] = hy + k * link;
        }
      }
      s.x[0] = hx;
      s.y[0] = hy + Math.sin(s.clock * 5) * unit * 0.12;
      s.r[0] = unit * 1.3 * profile(0);
      for (let k = 1; k < JOINTS; k++) {
        const dx = s.x[k] - s.x[k - 1];
        const dy = s.y[k] - s.y[k - 1];
        const d = Math.hypot(dx, dy) || 1;
        s.x[k] = s.x[k - 1] + (dx / d) * link;
        s.y[k] = s.y[k - 1] + (dy / d) * link;
        s.r[k] = unit * 1.3 * profile(k / (JOINTS - 1));
      }
      const facing = s.x[0] >= s.x[2] ? 1 : -1;

      while (s.prey.length < count) {
        const a = Math.random() * 6.28;
        s.prey.push({ x: width * 0.5 + Math.cos(a) * Math.random() * 80, y: height * 0.5 + Math.sin(a) * Math.random() * 50, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30, seed: Math.random() });
      }
      s.prey.length = count;
      // The ball of sardines keeps to the far side of the marlin.
      const bx = width * 0.5 - Math.cos(s.clock * 0.42) * width * 0.2;
      const by = height * 0.5 - Math.sin(s.clock * 0.84) * height * 0.14;
      const fear = unit * 6.5;
      const cruise = unit * 4;
      for (let i = 0; i < s.prey.length; i++) {
        const p = s.prey[i];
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
          if (d2 > 2500) continue;
          seen++;
          ax += q.vx;
          ay += q.vy;
          if (d2 < 150) {
            px -= dx / (d2 + 4);
            py -= dy / (d2 + 4);
          }
        }
        // Pulled to the middle of the ball, and swept around it.
        const ox = bx - p.x;
        const oy = by - p.y;
        let fx = px * 480 + ox * 1.1 - oy * 0.8;
        let fy = py * 480 + oy * 1.6 + ox * 0.5;
        if (seen) {
          fx += (ax / seen - p.vx) * 1.2;
          fy += (ay / seen - p.vy) * 1.2;
        }
        const flee = (fromX: number, fromY: number, reach: number, force: number) => {
          const dx = p.x - fromX;
          const dy = p.y - fromY;
          const d = Math.hypot(dx, dy) || 1;
          if (d > reach) return;
          fx += (dx / d) * (1 - d / reach) * force;
          fy += (dy / d) * (1 - d / reach) * force;
        };
        flee(s.x[0] + facing * unit * 2, s.y[0], fear, 1500);
        flee(s.x[4], s.y[4], fear * 0.7, 1200);
        if (interactive && pointer.active) flee(pointer.x, pointer.y, fear * 1.2, 1800);
        p.vx += fx * dt;
        p.vy += fy * dt;
        const v = Math.hypot(p.vx, p.vy) || 1;
        const want = v + (Math.min(Math.max(v, cruise * 0.6), cruise * 2.4) - v) * Math.min(1, dt * 5);
        p.vx *= want / v;
        p.vy *= want / v;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      const cells = s.cells;
      cells.begin(cols, rows);
      const blue = rgb(water);
      const deep = mix(blue, [2, 6, 40], 0.78);
      const glow = mix(blue, [190, 225, 255], 0.55);
      for (let row = 0; row < rows; row++) {
        const d = row / rows;
        const base = mix(blue, deep, Math.pow(d, 0.8));
        for (let col = 0; col < cols; col++) {
          // Shafts lean to the right and fade with depth.
          const lane = (col * cellWidth - row * cellHeight * 0.42) / (width * 0.09);
          const shaft = Math.pow(noise(lane, time * 0.12), 3) * rays * (1.25 - d);
          let level = 0.62 + shaft * 1.1;
          let tone = shaft > 0.05 ? mix(base, glow, Math.min(1, shaft * 1.6)) : base;
          let char = shaft > 0.3 ? ':' : shaft > 0.14 ? '.' : ' ';
          if (row < 3) {
            // The surface from below: a bright, rippling ceiling.
            const ripple = noise(col * 0.2 + time * 0.8, row * 0.9 + time * 0.3);
            const lit = (1 - row / 3) * (0.35 + ripple * 0.75);
            tone = mix(tone, glow, Math.min(1, lit));
            level += lit * 0.4;
            char = ripple > 0.62 ? '~' : ripple > 0.45 ? '-' : char;
          }
          cells.solid(col, row, tone, level, char);
        }
      }

      const back = rgb(body);
      const flank = rgb(silver);
      const dim = (tone: Rgb, row: number) => mix(tone, deep, Math.max(0, row / rows - 0.2) * 0.5);
      const away = Math.atan2(s.y[1] - s.y[0], s.x[1] - s.x[0]);
      const tail = JOINTS - 1;
      const stern = Math.atan2(s.y[tail] - s.y[tail - 1], s.x[tail] - s.x[tail - 1]);
      for (const side of [-1, 1]) {
        leaf(grid2, s.x[tail], s.y[tail], stern + side * 1.05, unit * 2.6, unit * 0.55, (col, row, t) => cells.solid(col, row, dim(back, row), 0.85 - t * 0.25, '/'), side * 0.2);
      }
      // The sail stands up from the back and leans toward the tail.
      const up = Math.atan2(-1, -facing * 0.55);
      leaf(grid2, s.x[3], s.y[3] - s.r[3] * 0.6, up, unit * 2.4, unit * 0.75, (col, row, t, v) => {
        const level = 0.55 + 0.35 * (1 - t) + (Math.sin(v * 9 + t * 4) > 0.5 ? 0.12 : 0);
        cells.solid(col, row, dim(back, row), level, '|');
      });
      leaf(grid2, s.x[4], s.y[4] + s.r[4] * 0.5, Math.atan2(1, -facing * 1.3), unit * 1.9, unit * 0.3, (col, row) => cells.solid(col, row, dim(back, row), 0.7, '\\'));
      chain(grid2, s.x, s.y, s.r, 0, (col, row, k, v) => {
        const below = v * facing < 0 ? Math.abs(v) : -Math.abs(v);
        const dome = Math.sqrt(Math.max(0, 1 - v * v));
        const bar = Math.sin(k * 3.2) > 0.55 && below < 0.35;
        const tone = below > 0.05 ? flank : bar ? mix(back, flank, 0.35) : back;
        const level = (below > 0.05 ? 0.6 : 0.5) + 0.5 * dome;
        cells.solid(col, row, dim(tone, row), level, skin(level));
      });
      // The bill: a thin spear ahead of the head.
      for (let n = 1; n <= Math.round((unit * 4.2) / cellWidth); n++) {
        const px = s.x[0] - Math.cos(away) * (s.r[0] * 0.6 + n * cellWidth);
        const py = s.y[0] - Math.sin(away) * (s.r[0] * 0.6 + n * cellWidth);
        cells.solid(Math.floor(px / cellWidth), Math.floor(py / cellHeight), back, 0.9 - n * 0.02, '-');
      }
      cells.solid(Math.floor((s.x[1] - Math.cos(away) * s.r[1] * 0.2) / cellWidth), Math.floor((s.y[1] - s.r[1] * 0.25) / cellHeight), [8, 8, 20], 0.7, 'o');

      for (const p of s.prey) {
        const col = Math.floor(p.x / cellWidth);
        const row = Math.floor(p.y / cellHeight);
        // Each fish flashes as it rolls in the light.
        const flash = 0.75 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(time * 7 + p.seed * 50 + col * 0.3), 3);
        cells.solid(col, row, flank, flash, p.vx > 0 ? '>' : '<');
        cells.solid(col - (p.vx > 0 ? 1 : -1), row, mix(flank, blue, 0.35), flash * 0.75, hash(p.seed, 3) > 0.5 ? '=' : '-');
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
