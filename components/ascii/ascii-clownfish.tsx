'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, chain, hash, leaf, mix, rgb, skin, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiClownfishProps = {
  cellSize?: number;
  speed?: number;
  /** Size of the fish. */
  size?: number;
  /** Number of anemone arms. */
  arms?: number;
  /** Color of the fish. */
  body?: string;
  /** Color of its bands. */
  bands?: string;
  /** Color of the anemone. */
  anemone?: string;
  /** Color of the tips of the arms. */
  tips?: string;
  /** The fish comes to the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const JOINTS = 9;
const SEGMENTS = 8;
const BLACK: Rgb = [14, 12, 14];

function profile(t: number) {
  return t < 0.35 ? 0.45 + 0.55 * Math.sin((t / 0.35) * Math.PI * 0.5) : 1 - Math.pow((t - 0.35) / 0.65, 1.5) * 0.74;
}

/** A clownfish keeps house in a swaying sea anemone. The arms lean out of its way as it passes. */
export default function AsciiClownfish({
  cellSize = 8,
  speed = 1,
  size = 1,
  arms = 26,
  body = '#f27a1a',
  bands = '#f6f3ee',
  anemone = '#86aeb0',
  tips = '#e58bb0',
  interactive = true,
  color,
  className,
  style,
}: AsciiClownfishProps) {
  const state = useRef({
    cells: new Cells(),
    x: new Float32Array(JOINTS),
    y: new Float32Array(JOINTS),
    r: new Float32Array(JOINTS),
    ax: new Float32Array(SEGMENTS + 1),
    ay: new Float32Array(SEGMENTS + 1),
    ar: new Float32Array(SEGMENTS + 1),
    vx: 0,
    vy: 0,
    turn: 1,
    clock: 0,
    ready: false,
  });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer } = frame;
      const s = state.current;
      const dt = Math.min(delta, 0.05) * speed;
      s.clock += dt;
      const grid2 = { cols, rows, cellWidth, cellHeight };
      const unit = Math.min(width * 0.07, height * 0.13) * size;
      const link = unit * 0.5;
      const bed = Math.min(width * 0.86, height * 1.9);

      if (!s.ready) {
        s.ready = true;
        for (let k = 0; k < JOINTS; k++) {
          s.x[k] = width * 0.5 - k * link;
          s.y[k] = height * 0.42;
        }
      }
      // The fish patrols its patch, and comes over to look at the pointer.
      let tx = width * 0.5 + Math.sin(s.clock * 0.5) * bed * 0.26;
      let ty = height * 0.42 + Math.sin(s.clock * 0.83 + 1) * height * 0.13;
      if (interactive && pointer.active) {
        tx = pointer.x;
        ty = Math.min(pointer.y, height * 0.8);
      }
      const dx = tx - s.x[0];
      const dy = ty - s.y[0];
      const far = Math.hypot(dx, dy) || 1;
      const pace = Math.min(unit * 4.5, far * 2.2);
      s.vx += ((dx / far) * pace - s.vx) * Math.min(1, dt * 2.5);
      s.vy += ((dy / far) * pace - s.vy) * Math.min(1, dt * 2.5);
      const beat = Math.sin(s.clock * 9) * unit * 0.07 * Math.min(1, Math.hypot(s.vx, s.vy) / unit);
      s.x[0] += s.vx * dt;
      s.y[0] += s.vy * dt + beat;
      s.r[0] = unit * profile(0);
      // The body is a stiff line behind the head that tilts with the climb. A turn squeezes it flat and opens it the other way.
      s.turn += ((s.vx >= 0 ? 1 : -1) - s.turn) * Math.min(1, dt * 4);
      const flat = Math.abs(s.turn) < 0.3 ? (s.turn >= 0 ? 0.3 : -0.3) : s.turn;
      const tilt = Math.max(-0.5, Math.min(0.5, (s.vy / (unit * 4.5)) * 0.9));
      for (let k = 1; k < JOINTS; k++) {
        const t = k / (JOINTS - 1);
        s.x[k] = s.x[0] - flat * k * link * Math.cos(tilt);
        s.y[k] = s.y[0] - Math.abs(flat) * k * link * Math.sin(tilt) + Math.sin(s.clock * 9 - k * 0.7) * unit * 0.09 * t * t;
        s.r[k] = unit * profile(t);
      }
      const facing = flat >= 0 ? 1 : -1;
      const midX = s.x[3];
      const midY = s.y[3];

      const cells = s.cells;
      cells.begin(cols, rows);

      // Plankton drifting up through the dark.
      for (let i = 0; i < 46; i++) {
        const px = hash(i, 1) * width + Math.sin(time * 0.3 + i) * 12;
        const py = (((hash(i, 2) * height - time * 5 * (0.4 + hash(i, 3))) % height) + height) % height;
        cells.ghost(Math.floor(px / cellWidth), Math.floor(py / cellHeight), [150, 190, 210], 0.14 + hash(i, 4) * 0.22, '.');
      }

      const stalk = rgb(anemone);
      const tip = rgb(tips);
      const arm = (k: number, front: boolean) => {
        const f = (k + 0.5) / arms + (hash(k, 7) - 0.5) * 0.02;
        const reach = height * (0.42 + 0.3 * hash(k, 3)) * (1 - 0.4 * Math.abs(2 * f - 1));
        const seg = reach / SEGMENTS;
        const thick = Math.max(cellWidth * 1.7, unit * 0.3) * (0.85 + hash(k, 5) * 0.4);
        s.ax[0] = width * 0.5 + (f - 0.5) * bed;
        s.ay[0] = height + thick;
        s.ar[0] = thick;
        for (let j = 1; j <= SEGMENTS; j++) {
          const up = j / SEGMENTS;
          let a = -Math.PI / 2 + (2 * f - 1) * 0.55 + Math.sin(s.clock * 0.9 + k * 1.7 - j * 0.55) * 0.3 * up + Math.sin(s.clock * 0.37 + k) * 0.12 * up;
          const push = (fromX: number, fromY: number, range: number) => {
            const ox = s.ax[j - 1] - fromX;
            const oy = s.ay[j - 1] - fromY;
            const d = Math.hypot(ox, oy);
            if (d < range) a += (ox >= 0 ? 1 : -1) * 0.75 * (1 - d / range) * up;
          };
          push(midX, midY, unit * 3.2);
          if (interactive && pointer.active) push(pointer.x, pointer.y, unit * 2.4);
          s.ax[j] = s.ax[j - 1] + Math.cos(a) * seg;
          s.ay[j] = s.ay[j - 1] + Math.sin(a) * seg;
          s.ar[j] = thick * (j === SEGMENTS ? 0.9 : 1 - 0.38 * up);
        }
        const dim = front ? 1 : 0.55;
        chain(grid2, s.ax, s.ay, s.ar, 0, (col, row, u, v) => {
          const up = u / SEGMENTS;
          const level = (0.3 + 0.7 * Math.sqrt(Math.max(0, 1 - v * v)) * (0.45 + 0.55 * up)) * dim;
          cells.solid(col, row, mix(stalk, tip, up * up * up), level, skin(level));
        });
      };
      for (let k = 0; k < arms; k++) if (hash(k, 9) < 0.55) arm(k, false);

      const orange = rgb(body);
      const white = rgb(bands);
      const fin = (x: number, y: number, angle: number, length: number, wide: number, bend = 0) =>
        leaf(grid2, x, y, angle, length, wide, (col, row, t, v) => cells.solid(col, row, t > 0.78 || Math.abs(v) > 0.72 ? BLACK : orange, 0.7 + 0.3 * (1 - t), t > 0.78 || Math.abs(v) > 0.72 ? ' ' : '/'), bend);
      const tail = JOINTS - 1;
      const stern = Math.atan2(s.y[tail] - s.y[tail - 1], s.x[tail] - s.x[tail - 1]);
      fin(s.x[tail] - Math.cos(stern) * link * 0.6, s.y[tail] - Math.sin(stern) * link * 0.6, stern + Math.sin(s.clock * 9 - 2) * 0.3, unit * 1.25, unit * 0.62);
      fin(s.x[2], s.y[2] - s.r[2] * 0.6, Math.atan2(-1, -facing * 0.9), unit * 1.15, unit * 0.55);
      fin(s.x[5], s.y[5] - s.r[5] * 0.5, Math.atan2(-1, -facing * 1.2), unit * 0.9, unit * 0.42);
      fin(s.x[3], s.y[3] + s.r[3] * 0.6, Math.atan2(1, -facing * 0.8), unit * 1, unit * 0.42);
      fin(s.x[6], s.y[6] + s.r[6] * 0.4, Math.atan2(1, -facing * 1.3), unit * 0.75, unit * 0.34);
      chain(grid2, s.x, s.y, s.r, 0, (col, row, k, v) => {
        const t = k / (JOINTS - 1);
        const band = (from: number, to: number) => (t > from && t < to ? 2 : t > from - 0.028 && t < to + 0.028 ? 1 : 0);
        const mark = Math.max(band(0.2, 0.31), band(0.5, 0.62), band(0.87, 0.96));
        const below = v * facing < 0 ? 0.08 : 0;
        const level = 0.55 + 0.5 * Math.sqrt(Math.max(0, 1 - v * v)) - below;
        cells.solid(col, row, mark === 2 ? white : mark === 1 ? BLACK : orange, mark === 1 ? 0.9 : level, mark === 1 ? ' ' : skin(level));
      });
      // Side fin and eye sit on top of the body.
      fin(s.x[2] - facing * unit * 0.1, s.y[2] + s.r[2] * 0.15, Math.atan2(0.5 + Math.sin(s.clock * 11) * 0.5, -facing), unit * 0.8, unit * 0.3);
      cells.solid(Math.floor((s.x[0] + facing * unit * 0.1) / cellWidth), Math.floor((s.y[0] - s.r[0] * 0.25) / cellHeight), [250, 250, 250], 1, 'o');

      for (let k = 0; k < arms; k++) if (hash(k, 9) >= 0.55) arm(k, true);
      cells.flush(frame);
    },
    { cellSize, tiles: true },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
