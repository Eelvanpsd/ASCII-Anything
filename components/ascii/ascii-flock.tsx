'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, hash, mix, rgb, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiFlockProps = {
  cellSize?: number;
  /** Number of birds. */
  count?: number;
  speed?: number;
  /** How tightly the flock holds together. */
  cohesion?: number;
  /** Color of the birds. */
  accent?: string;
  /** Color of the trail left in the air. */
  trail?: string;
  /** Draw a faint cell grid behind the flock. */
  grid?: boolean;
  /** The flock scatters away from the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

// One character per heading, clockwise from pointing right.
const HEADINGS = ['>', '\\', 'v', '/', '<', '\\', '^', '/'];

/** A murmuration. Each bird is a character, and where the flock is dense it turns into solid tiles. */
export default function AsciiFlock({
  cellSize = 9,
  count = 220,
  speed = 1,
  cohesion = 1,
  accent = '#f0b03f',
  trail = '#6ee6ff',
  grid = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiFlockProps) {
  const state = useRef({
    x: new Float32Array(0),
    y: new Float32Array(0),
    vx: new Float32Array(0),
    vy: new Float32Array(0),
    crowd: new Uint8Array(0),
    face: new Uint8Array(0),
    wake: new Float32Array(0),
    cells: new Cells(),
  });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer, put } = frame;
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      const total = Math.max(1, Math.round(count));

      if (s.x.length !== total) {
        s.x = new Float32Array(total);
        s.y = new Float32Array(total);
        s.vx = new Float32Array(total);
        s.vy = new Float32Array(total);
        for (let i = 0; i < total; i++) {
          const angle = Math.random() * Math.PI * 2;
          const reach = Math.random() * Math.min(width, height) * 0.25;
          s.x[i] = width * 0.5 + Math.cos(angle) * reach;
          s.y[i] = height * 0.5 + Math.sin(angle) * reach;
          s.vx[i] = Math.cos(angle) * 60;
          s.vy[i] = Math.sin(angle) * 60;
        }
      }
      if (s.crowd.length !== cols * rows) {
        s.crowd = new Uint8Array(cols * rows);
        s.face = new Uint8Array(cols * rows);
        s.wake = new Float32Array(cols * rows);
      }

      // The flock is drawn toward a point that wanders around the canvas.
      const lx = width * (0.5 + 0.28 * Math.sin(time * 0.37 * speed) + 0.08 * Math.sin(time * 1.1 * speed));
      const ly = height * (0.5 + 0.22 * Math.sin(time * 0.53 * speed + 1.3));
      const see = 54;
      const near = 19;
      const top = 120 * speed;
      for (let i = 0; i < total; i++) {
        let cx = 0;
        let cy = 0;
        let ax = 0;
        let ay = 0;
        let sx = 0;
        let sy = 0;
        let seen = 0;
        for (let j = 0; j < total; j++) {
          if (j === i) continue;
          const dx = s.x[j] - s.x[i];
          const dy = s.y[j] - s.y[i];
          if (dx > see || dx < -see || dy > see || dy < -see) continue;
          const distance = Math.hypot(dx, dy);
          if (distance > see) continue;
          seen++;
          cx += dx;
          cy += dy;
          ax += s.vx[j];
          ay += s.vy[j];
          if (distance < near) {
            sx -= dx / (distance + 0.5);
            sy -= dy / (distance + 0.5);
          }
        }
        let fx = (lx - s.x[i]) * 0.5 * cohesion + sx * 120;
        let fy = (ly - s.y[i]) * 0.5 * cohesion + sy * 120;
        if (seen) {
          fx += (cx / seen) * 0.8 * cohesion + (ax / seen - s.vx[i]) * 1.8;
          fy += (cy / seen) * 0.8 * cohesion + (ay / seen - s.vy[i]) * 1.8;
        }
        // Turn back before leaving the canvas.
        const edgeX = width * 0.1;
        const edgeY = height * 0.12;
        if (s.x[i] < edgeX) fx += (edgeX - s.x[i]) * 9;
        else if (s.x[i] > width - edgeX) fx -= (s.x[i] - width + edgeX) * 9;
        if (s.y[i] < edgeY) fy += (edgeY - s.y[i]) * 9;
        else if (s.y[i] > height - edgeY) fy -= (s.y[i] - height + edgeY) * 9;
        if (interactive && pointer.active) {
          const dx = s.x[i] - pointer.x;
          const dy = s.y[i] - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < 120) {
            const fear = (1 - distance / 120) * 900;
            fx += (dx / (distance || 1)) * fear;
            fy += (dy / (distance || 1)) * fear;
          }
        }
        s.vx[i] += fx * dt;
        s.vy[i] += fy * dt;
        const pace = Math.hypot(s.vx[i], s.vy[i]) || 1;
        const clamp = pace > top ? top / pace : pace < top * 0.55 ? (top * 0.55) / pace : 1;
        s.vx[i] *= clamp;
        s.vy[i] *= clamp;
      }

      s.crowd.fill(0);
      const fade = Math.exp(-dt * 2.4);
      for (let i = 0; i < s.wake.length; i++) s.wake[i] *= fade;
      for (let i = 0; i < total; i++) {
        s.x[i] += s.vx[i] * dt;
        s.y[i] += s.vy[i] * dt;
        const col = Math.floor(s.x[i] / cellWidth);
        const row = Math.floor(s.y[i] / cellHeight);
        if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
        const index = row * cols + col;
        if (s.crowd[index] < 255) s.crowd[index]++;
        s.face[index] = Math.round((Math.atan2(s.vy[i], s.vx[i]) / (Math.PI * 2)) * 8 + 8) % 8;
        s.wake[index] = 1;
      }

      const cells = s.cells;
      cells.begin(cols, rows);
      const tone: Rgb = rgb(accent);
      const pale: Rgb = mix(tone, [255, 255, 255], 0.3);
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const index = row * cols + col;
          const crowd = s.crowd[index];
          const glyph = HEADINGS[s.face[index]];
          if (crowd >= 2) cells.solid(col, row, tone, Math.min(1.15, 0.2 + crowd * 0.25), glyph);
          else if (crowd === 1) cells.ghost(col, row, pale, 1, glyph);
          else if (s.wake[index] > 0.06) put(col, row, '.', s.wake[index] * 0.5, trail);
          else if (hash(col, row) > 0.97) put(col, row, '.', 0.13);
        }
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
