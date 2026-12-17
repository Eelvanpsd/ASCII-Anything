'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, chain, hash, noise, rgb, skin, turn, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiKoiProps = {
  cellSize?: number;
  /** Number of fish. */
  count?: number;
  speed?: number;
  /** Size of the fish. */
  size?: number;
  /** Color of the patches. */
  primary?: string;
  /** Color of the rest of the body. */
  secondary?: string;
  /** Color of the ripples the fish leave behind. */
  water?: string;
  /** Draw a faint cell grid behind the pond. */
  grid?: boolean;
  /** Fish dart away from the pointer, and a click drops a ripple. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const JOINTS = 12;
const INK: Rgb = [58, 54, 62];

type Fish = { x: Float32Array; y: Float32Array; r: Float32Array; angle: number; phase: number; seed: number; scale: number; boost: number };
type Ring = { x: number; y: number; age: number };

function profile(t: number) {
  return t < 0.2 ? 0.62 + 0.38 * Math.sin((t / 0.2) * Math.PI * 0.5) : 1 - 0.72 * Math.pow((t - 0.2) / 0.8, 1.1);
}

/** A koi pond seen from above. Fish are shaded tile by tile and leave ripples behind. */
export default function AsciiKoi({
  cellSize = 9,
  count = 7,
  speed = 1,
  size = 1,
  primary = '#f26b21',
  secondary = '#f2ede4',
  water = '#5fd8f0',
  grid = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiKoiProps) {
  const state = useRef({ fish: [] as Fish[], rings: [] as Ring[], cells: new Cells(), wake: new Float32Array(0), next: new Float32Array(0), down: false });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer, put } = frame;
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      const unit = Math.min(cellWidth * 3.1 * size, height * 0.085 * size);
      const tones: Rgb[] = [rgb(primary), rgb(secondary), INK];

      if (s.fish.length !== count) {
        s.fish = Array.from({ length: count }, (_, i) => {
          const angle = Math.random() * Math.PI * 2;
          const fish: Fish = {
            x: new Float32Array(JOINTS),
            y: new Float32Array(JOINTS),
            r: new Float32Array(JOINTS),
            angle,
            phase: Math.random() * 6,
            seed: hash(i + 1, 7),
            scale: 0.75 + hash(i + 1, 3) * 0.5,
            boost: 0,
          };
          const x = width * (0.15 + 0.7 * Math.random());
          const y = height * (0.15 + 0.7 * Math.random());
          for (let k = 0; k < JOINTS; k++) {
            fish.x[k] = x - Math.cos(angle) * k * unit * 0.6;
            fish.y[k] = y - Math.sin(angle) * k * unit * 0.6;
          }
          return fish;
        });
      }
      if (s.wake.length !== cols * rows) {
        s.wake = new Float32Array(cols * rows);
        s.next = new Float32Array(cols * rows);
      }

      if (interactive && pointer.down && !s.down) s.rings.push({ x: pointer.x, y: pointer.y, age: 0 });
      s.down = pointer.down;

      const stir = (x: number, y: number, amount: number) => {
        const col = Math.floor(x / cellWidth);
        const row = Math.floor(y / cellHeight);
        if (col >= 0 && row >= 0 && col < cols && row < rows) s.wake[row * cols + col] = Math.min(1, s.wake[row * cols + col] + amount);
      };

      for (const fish of s.fish) {
        const body = unit * fish.scale;
        const link = body * 0.66;
        let steer = Math.sin(time * 0.35 + fish.seed * 40) * 0.5 + Math.sin(time * 0.9 + fish.seed * 13) * 0.25;
        const hx = fish.x[0];
        const hy = fish.y[0];
        // Turn back toward the middle when the head gets near an edge.
        const mx = Math.min(width * 0.14, 90);
        const my = Math.min(height * 0.18, 70);
        if (hx < mx || hx > width - mx || hy < my || hy > height - my) {
          steer += turn(fish.angle, Math.atan2(height * 0.5 - hy, width * 0.5 - hx)) * 1.6;
        }
        if (interactive && pointer.active) {
          const distance = Math.hypot(hx - pointer.x, hy - pointer.y);
          if (distance < 130) {
            const fear = 1 - distance / 130;
            steer += turn(fish.angle, Math.atan2(hy - pointer.y, hx - pointer.x)) * 3 * fear;
            fish.boost = Math.max(fish.boost, fear * 1.6);
          }
        }
        fish.angle += steer * dt;
        fish.boost *= Math.exp(-dt * 1.5);
        const pace = (30 + fish.seed * 18) * speed * (1 + fish.boost) * fish.scale;
        fish.phase += dt * (2.4 + pace * 0.09);
        const heading = fish.angle + Math.sin(fish.phase) * 0.24;
        fish.x[0] += Math.cos(heading) * pace * dt;
        fish.y[0] += Math.sin(heading) * pace * dt;
        for (let k = 1; k < JOINTS; k++) {
          const dx = fish.x[k] - fish.x[k - 1];
          const dy = fish.y[k] - fish.y[k - 1];
          const distance = Math.hypot(dx, dy) || 1;
          fish.x[k] = fish.x[k - 1] + (dx / distance) * link;
          fish.y[k] = fish.y[k - 1] + (dy / distance) * link;
          fish.r[k] = body * profile(k / (JOINTS - 1));
        }
        fish.r[0] = body * profile(0);
        stir(fish.x[0], fish.y[0], dt * 2.2 * (1 + fish.boost));
        stir(fish.x[JOINTS - 1], fish.y[JOINTS - 1], dt * 3 * (1 + fish.boost));
      }

      // Ripples spread through the wake field and fade.
      s.rings = s.rings.filter((ring) => (ring.age += dt) < 2.4);
      for (const ring of s.rings) {
        const reach = ring.age * 70;
        const strength = (1 - ring.age / 2.4) * 0.9;
        for (let a = 0; a < 64; a++) {
          const angle = (a / 64) * Math.PI * 2;
          const x = ring.x + Math.cos(angle) * reach;
          const y = ring.y + Math.sin(angle) * reach;
          const col = Math.floor(x / cellWidth);
          const row = Math.floor(y / cellHeight);
          if (col >= 0 && row >= 0 && col < cols && row < rows) s.wake[row * cols + col] = Math.max(s.wake[row * cols + col], strength);
        }
      }
      const fade = Math.exp(-dt * 1.1);
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const i = row * cols + col;
          const around =
            (col > 0 ? s.wake[i - 1] : 0) + (col < cols - 1 ? s.wake[i + 1] : 0) + (row > 0 ? s.wake[i - cols] : 0) + (row < rows - 1 ? s.wake[i + cols] : 0);
          s.next[i] = ((s.wake[i] * 4 + around) / 8) * fade;
        }
      }
      [s.wake, s.next] = [s.next, s.wake];

      const cells = s.cells;
      cells.begin(cols, rows);
      const grid2 = { cols, rows, cellWidth, cellHeight };
      for (const fish of s.fish) {
        const body = unit * fish.scale;
        const mark = 0.36 + hash(fish.seed, 5) * 0.3;
        const spotted = hash(fish.seed, 9) > 0.45;
        const patch = (u: number, v: number) => {
          if (spotted && noise(u * 0.95 + fish.seed * 3, v * 2 + 9) > 0.86) return tones[2];
          return noise(u * 0.5 + fish.seed * 31.7, v * 1.3 + fish.seed * 7.3) > mark ? tones[0] : tones[1];
        };

        // Tail fan and side fins are loose characters, so they read as translucent.
        const fan = (joint: number, side: number, length: number, spread: number, alpha: number) => {
          const before = Math.max(0, joint - 1);
          let ax = fish.x[joint] - fish.x[before];
          let ay = fish.y[joint] - fish.y[before];
          const norm = Math.hypot(ax, ay) || 1;
          ax /= norm;
          ay /= norm;
          const ox = fish.x[joint] + -ay * side * fish.r[joint];
          const oy = fish.y[joint] + ax * side * fish.r[joint];
          const swing = side === 0 ? Math.sin(fish.phase - 2.2) * 0.5 : side * 0.9;
          const fx = ax * Math.cos(swing) - ay * Math.sin(swing);
          const fy = ax * Math.sin(swing) + ay * Math.cos(swing);
          const reach = length + 2;
          for (let row = Math.floor((oy - reach) / cellHeight); row <= Math.floor((oy + reach) / cellHeight); row++) {
            for (let col = Math.floor((ox - reach) / cellWidth); col <= Math.floor((ox + reach) / cellWidth); col++) {
              const px = (col + 0.5) * cellWidth - ox;
              const py = (row + 0.5) * cellHeight - oy;
              const along = px * fx + py * fy;
              const across = Math.abs(-px * fy + py * fx);
              if (along < 0 || along > length || across > body * 0.1 + along * spread) continue;
              cells.ghost(col, row, patch(joint, side), alpha * (1 - (along / length) * 0.55), hash(col, row) > 0.5 ? '~' : ';');
            }
          }
        };
        fan(JOINTS - 1, 0, body * 1.7, 0.6, 0.9);
        fan(3, 1, body * 1.1, 0.55, 0.8);
        fan(3, -1, body * 1.1, 0.55, 0.8);

        chain(grid2, fish.x, fish.y, fish.r, cellWidth * 0.6, (col, row, u, v, edge) => {
          const tone = patch(u, v);
          if (edge >= 0) {
            cells.ghost(col, row, tone, 0.7 * (1 - edge / (cellWidth * 0.6)), ':');
            return;
          }
          const dome = Math.sqrt(Math.max(0, 1 - v * v));
          const level = 0.42 + 0.58 * dome;
          cells.solid(col, row, tone, level, skin(level));
        });

        // Eyes sit on both sides of the head.
        const ax = fish.x[0] - fish.x[1];
        const ay = fish.y[0] - fish.y[1];
        const norm = Math.hypot(ax, ay) || 1;
        for (const side of [-1, 1]) {
          const ex = fish.x[0] + (ax / norm) * fish.r[0] * 0.15 + (-ay / norm) * side * fish.r[0] * 0.62;
          const ey = fish.y[0] + (ay / norm) * fish.r[0] * 0.15 + (ax / norm) * side * fish.r[0] * 0.62;
          cells.solid(Math.floor(ex / cellWidth), Math.floor(ey / cellHeight), INK, 0.5, 'o');
        }
      }

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          if (!cells.empty(col, row)) continue;
          const value = s.wake[row * cols + col];
          if (value > 0.045) put(col, row, value > 0.42 ? 'o' : value > 0.16 ? '~' : '.', Math.min(0.85, value * 1.6 + 0.12), water);
          else if (hash(col, row) > 0.955) put(col, row, '.', 0.16);
        }
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
