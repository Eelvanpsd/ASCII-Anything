'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, chain, hash, mix, rgb, skin, turn, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiDragonProps = {
  cellSize?: number;
  speed?: number;
  /** Thickness of the body. */
  size?: number;
  /** Number of joints in the body. More joints make a longer dragon. */
  length?: number;
  /** Color at the head. */
  from?: string;
  /** Color at the tail. */
  to?: string;
  /** Color of the ridge along the back, the eyes and the embers. */
  accent?: string;
  /** Breathe a trail of embers. */
  embers?: boolean;
  /** Draw a faint cell grid behind the dragon. */
  grid?: boolean;
  /** The dragon chases the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Ember = { x: number; y: number; vx: number; vy: number; age: number; life: number };

/** A long dragon that winds across the canvas in shaded tiles and chases the pointer. */
export default function AsciiDragon({
  cellSize = 9,
  speed = 1,
  size = 1,
  length = 44,
  from = '#e84142',
  to = '#7a2cf0',
  accent = '#ffcf5c',
  embers = true,
  grid = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiDragonProps) {
  const state = useRef({
    x: new Float32Array(0),
    y: new Float32Array(0),
    r: new Float32Array(0),
    angle: 0,
    phase: 0,
    cells: new Cells(),
    embers: [] as Ember[],
    wait: 0,
  });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer } = frame;
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      const joints = Math.max(8, Math.round(length));
      const unit = Math.min(cellWidth * 3.6 * size, height * 0.1 * size);
      const link = unit * 0.62;

      if (s.x.length !== joints) {
        s.x = new Float32Array(joints);
        s.y = new Float32Array(joints);
        s.r = new Float32Array(joints);
        for (let k = 0; k < joints; k++) {
          s.x[k] = width * 0.3 - k * link;
          s.y[k] = height * 0.5;
        }
      }

      // Without a pointer the head follows a slow looping path.
      const chasing = interactive && pointer.active;
      const tx = chasing ? pointer.x : width * 0.5 + Math.cos(time * 0.31 * speed) * width * 0.36 + Math.cos(time * 0.83 * speed) * width * 0.07;
      const ty = chasing ? pointer.y : height * 0.5 + Math.sin(time * 0.47 * speed) * height * 0.3;
      const away = Math.hypot(tx - s.x[0], ty - s.y[0]);
      const want = Math.atan2(ty - s.y[0], tx - s.x[0]);
      const limit = 2.6 * dt * speed;
      const diff = turn(s.angle, want);
      s.angle += diff < -limit ? -limit : diff > limit ? limit : diff;
      const pace = (chasing ? Math.min(1, away / 60) : 1) * 150 * speed;
      s.phase += dt * 4.2 * speed;
      const heading = s.angle + Math.sin(s.phase) * 0.3;
      s.x[0] += Math.cos(heading) * pace * dt;
      s.y[0] += Math.sin(heading) * pace * dt;
      for (let k = 1; k < joints; k++) {
        const dx = s.x[k] - s.x[k - 1];
        const dy = s.y[k] - s.y[k - 1];
        const distance = Math.hypot(dx, dy) || 1;
        s.x[k] = s.x[k - 1] + (dx / distance) * link;
        s.y[k] = s.y[k - 1] + (dy / distance) * link;
      }
      for (let k = 0; k < joints; k++) {
        const t = k / (joints - 1);
        // A wide head, a thin neck, a full body and a long tail.
        const neck = 1 - 0.34 * Math.exp(-Math.pow((t - 0.07) / 0.035, 2));
        const body = t < 0.04 ? 1.12 : Math.pow(1 - t, 0.75);
        s.r[k] = unit * Math.max(0.1, body * neck);
      }

      const head: Rgb = rgb(from);
      const tail: Rgb = rgb(to);
      const spark: Rgb = rgb(accent);
      const fx = Math.cos(heading);
      const fy = Math.sin(heading);

      if (embers) {
        s.wait -= dt;
        while (s.wait <= 0) {
          s.wait += 0.035;
          const spread = (Math.random() - 0.5) * 0.9;
          const power = 60 + Math.random() * 90;
          s.embers.push({
            x: s.x[0] + fx * unit * 1.2,
            y: s.y[0] + fy * unit * 1.2,
            vx: Math.cos(heading + spread) * power,
            vy: Math.sin(heading + spread) * power,
            age: 0,
            life: 0.5 + Math.random() * 0.7,
          });
        }
      }
      s.embers = s.embers.filter((ember) => {
        ember.age += dt;
        ember.x += ember.vx * dt;
        ember.y += ember.vy * dt - 14 * dt;
        ember.vx *= Math.exp(-dt * 2.2);
        ember.vy *= Math.exp(-dt * 2.2);
        return ember.age < ember.life;
      });

      const cells = s.cells;
      cells.begin(cols, rows);
      const cellAt = (x: number, y: number) => [Math.floor(x / cellWidth), Math.floor(y / cellHeight)] as const;

      for (const ember of s.embers) {
        const left = 1 - ember.age / ember.life;
        const [col, row] = cellAt(ember.x, ember.y);
        cells.ghost(col, row, mix(head, spark, left), left, left > 0.66 ? '*' : left > 0.33 ? '+' : '.');
      }

      // Tail fin, horns and whiskers are loose characters.
      const last = joints - 1;
      const bx = (s.x[last] - s.x[last - 1]) / link;
      const by = (s.y[last] - s.y[last - 1]) / link;
      for (let i = 1; i <= 7; i++) {
        for (let w = -i; w <= i; w++) {
          const sway = Math.sin(s.phase - 3 + i * 0.4) * i * 0.12;
          const [col, row] = cellAt(s.x[last] + bx * i * cellWidth * 0.9 - by * (w * 0.5 + sway) * cellWidth, s.y[last] + by * i * cellWidth * 0.9 + bx * (w * 0.5 + sway) * cellWidth);
          cells.ghost(col, row, tail, 0.75 - i * 0.07, Math.abs(w) === i ? '~' : ';');
        }
      }
      for (const side of [-1, 1]) {
        for (let i = 1; i <= 5; i++) {
          const [col, row] = cellAt(s.x[0] - fx * i * cellWidth * 0.95 - fy * side * (unit * 0.75 + i * cellWidth * 0.55), s.y[0] - fy * i * cellWidth * 0.95 + fx * side * (unit * 0.75 + i * cellWidth * 0.55));
          cells.ghost(col, row, spark, 0.95 - i * 0.12, side * (Math.abs(fx) > Math.abs(fy) ? fx : -fy) > 0 ? '\\' : '/');
        }
        for (let i = 1; i <= 9; i++) {
          const wave = Math.sin(s.phase * 0.8 - i * 0.6) * i * 0.9;
          const [col, row] = cellAt(
            s.x[0] + fx * (unit * 0.9 - i * cellWidth * 0.7) - fy * side * (unit * 1.05 + i * cellWidth * 0.5 + wave),
            s.y[0] + fy * (unit * 0.9 - i * cellWidth * 0.7) + fx * side * (unit * 1.05 + i * cellWidth * 0.5 + wave),
          );
          cells.ghost(col, row, head, 0.7 - i * 0.06, '~');
        }
      }

      chain({ cols, rows, cellWidth, cellHeight }, s.x, s.y, s.r, cellWidth * 0.6, (col, row, u, v, edge) => {
        const t = u / (joints - 1);
        const tone = mix(head, tail, t);
        if (edge >= 0) {
          // Spines stand along the outline.
          cells.ghost(col, row, tone, 0.8 * (1 - edge / (cellWidth * 0.6)), Math.floor(u * 1.5) % 2 ? '^' : ':');
          return;
        }
        const dome = Math.sqrt(Math.max(0, 1 - v * v));
        const ridge = Math.abs(v) < 0.2 && u > 1.5;
        if (ridge) {
          cells.solid(col, row, spark, 0.72 + 0.28 * Math.sin(u * 1.4 - time * 5), '=');
          return;
        }
        // Rows of scales alternate so the body reads as armor.
        const scale = (Math.floor(u * 1.6) + Math.floor((v + 1) * 2)) % 2;
        const level = (0.34 + 0.6 * dome) * (scale ? 1 : 0.8);
        cells.solid(col, row, tone, level, scale ? skin(level) : v > 0 ? ')' : '(');
      });

      for (const side of [-1, 1]) {
        const [col, row] = cellAt(s.x[0] + fx * unit * 0.25 - fy * side * unit * 0.55, s.y[0] + fy * unit * 0.25 + fx * side * unit * 0.55);
        cells.solid(col, row, spark, 1.25, '@');
      }

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          if (cells.empty(col, row) && hash(col, row) > 0.965) frame.put(col, row, '.', 0.14);
        }
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
