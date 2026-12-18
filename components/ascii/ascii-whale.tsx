'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, chain, hash, leaf, mix, noise, rgb, skin, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiWhaleProps = {
  cellSize?: number;
  speed?: number;
  /** Size of the whale. */
  size?: number;
  /** Seconds from one breach to the next. */
  every?: number;
  /** Color of the back. */
  body?: string;
  /** Color of the belly and the underside of the fins. */
  belly?: string;
  /** Color of the sea. */
  water?: string;
  /** Draw a faint cell grid behind the scene. */
  grid?: boolean;
  /** A click calls the whale up right away. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const JOINTS = 14;
/** Seconds the whale spends in the air. */
const JUMP = 3.4;
const WHITE: Rgb = [244, 249, 252];

type Drop = { x: number; y: number; vx: number; vy: number; life: number };

function girth(t: number) {
  return t < 0.3 ? 0.62 + 0.38 * Math.sin((t / 0.3) * Math.PI * 0.5) : Math.max(0.09, 1 - Math.pow((t - 0.3) / 0.7, 1.2) * 0.93);
}

/** A humpback breaches: it climbs out of the sea, rolls onto its back and falls into its own spray. */
export default function AsciiWhale({
  cellSize = 8,
  speed = 1,
  size = 1,
  every = 9,
  body = '#3b4654',
  belly = '#e6ecf0',
  water = '#3d7ea8',
  grid = false,
  interactive = true,
  color,
  className,
  style,
}: AsciiWhaleProps) {
  const state = useRef({
    cells: new Cells(),
    xs: new Float32Array(JOINTS),
    ys: new Float32Array(JOINTS),
    rs: new Float32Array(JOINTS),
    drops: [] as Drop[],
    foam: new Float32Array(0),
    top: new Int16Array(0),
    clock: 0,
    at: 0.5,
    down: false,
  });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer } = frame;
      const s = state.current;
      const dt = Math.min(delta, 0.05) * speed;
      const grid2 = { cols, rows, cellWidth, cellHeight };
      const sea = Math.round(rows * 0.58);
      const surface = sea * cellHeight;
      const L = Math.min(width * 0.5, height * 0.8) * size;
      const span = Math.max(JUMP + 1, every);
      if (s.foam.length !== cols) {
        s.foam = new Float32Array(cols);
        s.top = new Int16Array(cols);
      }

      const before = s.clock / JUMP;
      s.clock += dt;
      if (s.clock > span) {
        s.clock -= span;
        s.at = 0.35 + Math.random() * 0.3;
      }
      if (interactive && pointer.down && !s.down && s.clock > JUMP) {
        s.clock = 0;
        s.at = Math.min(0.75, Math.max(0.25, pointer.x / width));
      }
      s.down = pointer.down;
      const u = s.clock / JUMP;
      const live = u < 1;
      const wet = (x: number, amount: number) => {
        const col = Math.floor(x / cellWidth);
        if (col >= 0 && col < cols) s.foam[col] = Math.min(1.6, s.foam[col] + amount);
      };

      const light = rgb(water);
      const deep = mix(light, [6, 22, 44], 0.62);
      const back = rgb(body);
      const pale = rgb(belly);
      const groove = mix(pale, back, 0.45);

      // Pose: a steep climb, a slow tip over and a flat landing.
      const ease = u * u * (3 - 2 * u);
      const angle = -1.36 + 1.85 * ease;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const x = s.at * width + (u - 0.5) * L * 0.5;
      const y = surface + L * 0.56 - Math.pow(Math.sin(Math.PI * Math.min(1, u)), 0.85) * L * 0.68;
      if (live) {
        const arch = Math.sin(Math.PI * u) * 0.1 * L;
        for (let i = 0; i < JOINTS; i++) {
          const t = i / (JOINTS - 1);
          const along = (0.5 - t) * L;
          const off = arch * ((2 * t - 1) * (2 * t - 1) - 0.3);
          s.xs[i] = x + cos * along - sin * off;
          s.ys[i] = y + sin * along + cos * off;
          s.rs[i] = L * 0.105 * girth(t);
        }
        // White water where the body cuts the surface.
        for (let i = 0; i < JOINTS - 1; i++) {
          if ((s.ys[i] - surface) * (s.ys[i + 1] - surface) >= 0) continue;
          const cross = (s.xs[i] + s.xs[i + 1]) * 0.5;
          wet(cross, dt * 5);
          wet(cross - cellWidth * 2, dt * 3);
          wet(cross + cellWidth * 2, dt * 3);
          for (let n = 0; n < 3; n++) {
            s.drops.push({ x: cross + (Math.random() - 0.5) * s.rs[i] * 2, y: surface, vx: (Math.random() - 0.5) * L * 0.9, vy: -(0.2 + Math.random() * 0.85) * L, life: 1.6 });
          }
        }
        // The landing throws up a wall of spray.
        if (before < 0.74 && u >= 0.74) {
          for (let n = 0; n < 170; n++) {
            const px = x + (Math.random() - 0.5) * L * 0.95;
            s.drops.push({ x: px, y: surface, vx: (Math.random() - 0.5) * L * 1.7, vy: -(0.25 + Math.random()) * L * 1.15, life: 2.4 });
          }
          for (let px = x - L * 0.55; px < x + L * 0.55; px += cellWidth) wet(px, 1.3);
        }
      } else if (s.clock > span - 1.3) {
        // The water stirs just before the next breach.
        for (let n = -3; n <= 3; n++) wet(s.at * width - L * 0.25 + n * cellWidth, dt * 0.7);
      }

      const gravity = L * 2.3;
      if (s.drops.length > 700) s.drops.splice(0, s.drops.length - 700);
      s.drops = s.drops.filter((drop) => {
        drop.vy += gravity * dt;
        drop.x += drop.vx * dt;
        drop.y += drop.vy * dt;
        drop.life -= dt;
        if (drop.y > surface + 2) {
          wet(drop.x, 0.07);
          return false;
        }
        return drop.life > 0;
      });
      const fade = Math.exp(-dt * 0.5);
      let carry = s.foam[0] || 0;
      for (let col = 0; col < cols; col++) {
        const here = s.foam[col];
        const next = col < cols - 1 ? s.foam[col + 1] : here;
        s.foam[col] = ((here * 2 + carry + next) / 4) * fade;
        carry = here;
      }

      const cells = s.cells;
      cells.begin(cols, rows);

      // A pale band of haze sits on the horizon.
      for (let row = Math.max(0, sea - 9); row < sea + 2; row++) {
        const k = 1 - (sea - row) / 9;
        for (let col = 0; col < cols; col++) {
          const mist = k * k * (0.35 + 0.5 * noise(col * 0.07 + time * 0.05, row * 0.6));
          if (mist > 0.2 && (col + row) % 2 === 0) cells.ghost(col, row, light, mist * 0.6, mist > 0.5 ? '-' : '.');
        }
      }
      for (let col = 0; col < cols; col++) {
        const foam = s.foam[col];
        const top = sea + Math.round(Math.sin(col * 0.23 + time * 1.4) * 0.5 + (noise(col * 0.11, time * 0.5) - 0.5) * 1.2 - Math.min(1.5, foam) * 0.9);
        s.top[col] = top;
        for (let row = Math.max(0, top); row < rows; row++) {
          const d = Math.max(0, (row - sea) / (rows - sea));
          const swell = noise(col * 0.16 + time * 0.35, row * 0.55 - time * 0.3);
          let level = 0.78 + 0.4 * swell - d * 0.2;
          let tone = mix(light, deep, Math.pow(d, 0.6));
          const f = Math.min(1, foam * Math.max(0, 1 - (row - top) / (2 + foam * 3)) + (row === top ? 0.35 : 0));
          if (f > 0.02) {
            tone = mix(tone, WHITE, f);
            level = Math.min(1.25, level + f * 0.5);
          }
          const char = f > 0.5 ? (hash(col + Math.floor(time * 6), row) > 0.5 ? 'o' : '%') : swell > 0.62 ? '~' : swell > 0.46 ? '-' : ' ';
          cells.solid(col, row, tone, level, char);
        }
      }

      if (live) {
        const roll = u * 2.4;
        const rollCos = Math.cos(roll);
        const rollSin = Math.sin(roll);
        // Parts under water sink into the color of the sea.
        const paint = (col: number, row: number, tone: Rgb, level: number) => {
          const under = row - s.top[col];
          if (under > 5) return;
          if (under > 0) cells.solid(col, row, mix(tone, deep, 0.45 + under * 0.1), level * 0.8, '~');
          else cells.solid(col, row, tone, level, skin(level));
        };
        const tail = JOINTS - 1;
        for (const side of [-1, 1]) {
          leaf(grid2, s.xs[tail], s.ys[tail], angle + Math.PI + side * 1.05, L * 0.17, L * 0.045, (col, row, t, v) => paint(col, row, back, 0.5 + 0.3 * (1 - Math.abs(v)) + t * 0.1));
        }
        chain(grid2, s.xs, s.ys, s.rs, 0, (col, row, k, v) => {
          const t = k / (JOINTS - 1);
          const side = v * rollCos + rollSin * 0.8;
          const tone = side > 0.25 ? (t < 0.55 && Math.sin(v * 12 + roll * 3) > 0.35 ? groove : pale) : back;
          paint(col, row, tone, 0.42 + 0.58 * Math.sqrt(Math.max(0, 1 - v * v)));
        });
        // The long flipper swings out as the whale rolls.
        const fin = angle + 1.95 - Math.sin(Math.PI * u) * 1.1;
        leaf(grid2, s.xs[4], s.ys[4], fin, L * 0.33, L * 0.04, (col, row, t, v) => paint(col, row, v > -0.2 ? pale : back, 0.62 + 0.38 * (1 - Math.abs(v))), 0.12);
        const ex = s.xs[1] + sin * s.rs[1] * 0.35;
        const ey = s.ys[1] - cos * s.rs[1] * 0.35;
        const ecol = Math.floor(ex / cellWidth);
        const erow = Math.floor(ey / cellHeight);
        if (ecol >= 0 && ecol < cols && erow < s.top[ecol]) cells.solid(ecol, erow, [16, 20, 26], 0.6, 'o');
      }

      for (const drop of s.drops) {
        const col = Math.floor(drop.x / cellWidth);
        const row = Math.floor(drop.y / cellHeight);
        const seed = hash(col * 0.7 + drop.vx, row);
        cells.ghost(col, row, WHITE, Math.min(0.95, drop.life * 0.9), seed > 0.7 ? 'o' : seed > 0.4 ? '*' : seed > 0.2 ? ':' : '.');
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
