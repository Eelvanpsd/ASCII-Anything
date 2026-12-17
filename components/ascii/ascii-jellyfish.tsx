'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, hash, mix, noise, rgb, skin, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiJellyfishProps = {
  cellSize?: number;
  /** Number of jellyfish. */
  count?: number;
  speed?: number;
  /** Size of the bells. */
  size?: number;
  /** One end of the color range. */
  from?: string;
  /** The other end of the color range. */
  to?: string;
  /** Draw a faint cell grid behind the scene. */
  grid?: boolean;
  /** Jellyfish drift away from the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Jelly = { x: number; y: number; phase: number; seed: number; scale: number; push: number };

/** A bloom of jellyfish. Bells pulse, glow at the rim and trail soft tentacles. */
export default function AsciiJellyfish({
  cellSize = 9,
  count = 6,
  speed = 1,
  size = 1,
  from = '#8b5cff',
  to = '#38d6ff',
  grid = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiJellyfishProps) {
  const state = useRef({ list: [] as Jelly[], cells: new Cells() });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer, put } = frame;
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      const unit = Math.min(cellWidth * 8 * size, height * 0.2 * size);

      if (s.list.length !== count) {
        s.list = Array.from({ length: count }, (_, i) => ({
          x: width * ((i + 0.5) / count + (hash(i, 4) - 0.5) * 0.1),
          y: height * (0.2 + hash(i, 8) * 0.8),
          phase: hash(i, 2) * 6,
          seed: hash(i + 1, 11),
          scale: 0.6 + hash(i + 1, 5) * 0.7,
          push: 0,
        }));
      }

      const cells = s.cells;
      cells.begin(cols, rows);
      const a: Rgb = rgb(from);
      const b: Rgb = rgb(to);

      // Slow marine snow gives the water some depth.
      for (let i = 0; i < Math.round((cols * rows) / 90); i++) {
        const x = (hash(i, 1) * width + Math.sin(time * 0.3 + i) * 8 + width) % width;
        const y = (hash(i, 2) * height + time * (4 + hash(i, 3) * 7) * speed) % height;
        cells.ghost(Math.floor(x / cellWidth), Math.floor(y / cellHeight), mix(a, b, hash(i, 6)), 0.16 + hash(i, 5) * 0.2, hash(i, 9) > 0.7 ? '+' : '.');
      }

      const order = [...s.list].sort((p, q) => p.scale - q.scale);
      for (const jelly of order) {
        const r = unit * jelly.scale;
        jelly.phase += dt * (1.5 + jelly.seed * 0.7) * speed;
        const beat = Math.sin(jelly.phase);
        // The bell shoots up as it closes and coasts as it opens.
        const thrust = Math.max(0, Math.cos(jelly.phase));
        jelly.y -= (7 + 30 * thrust * thrust) * dt * speed * (0.6 + jelly.scale * 0.5);
        jelly.x += (Math.sin(time * 0.25 + jelly.seed * 30) * 5 + jelly.push) * dt;
        jelly.push *= Math.exp(-dt * 1.2);
        if (interactive && pointer.active) {
          const dx = jelly.x - pointer.x;
          const dy = jelly.y - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < r * 2.4) {
            jelly.push += (dx / (distance || 1)) * 220 * dt;
            jelly.y += (dy / (distance || 1)) * 40 * dt;
          }
        }
        if (jelly.y < -r * 3.4) {
          jelly.y = height + r * 1.2;
          jelly.x = width * (0.08 + 0.84 * Math.random());
        }
        if (jelly.x < -r) jelly.x = width + r;
        if (jelly.x > width + r) jelly.x = -r;

        const tone = mix(a, b, jelly.seed);
        const depth = 0.55 + jelly.scale * 0.45;
        const wide = r * (1 + 0.13 * beat);
        const tall = r * (1.05 - 0.13 * beat);
        const cx = jelly.x;
        const cy = jelly.y;

        // Tentacles hang from the rim and lag behind the bell.
        const strands = 7;
        for (let i = 0; i < strands; i++) {
          const offset = (i / (strands - 1) - 0.5) * 1.7;
          const long = r * (i % 2 ? 2.7 : 1.9);
          let before = cx + offset * wide;
          for (let y = 0; y < long; y += cellHeight) {
            const t = y / long;
            const x = cx + offset * wide * (1 - t * 0.35) + Math.sin(time * 1.5 * speed + i * 1.3 + t * 5 - jelly.phase * 0.5) * r * 0.2 * t;
            const lean = x - before;
            before = x;
            cells.ghost(
              Math.floor(x / cellWidth),
              Math.floor((cy + y + cellHeight * 0.4) / cellHeight),
              tone,
              (1 - t) * 0.75 * depth,
              lean > cellWidth * 0.3 ? '\\' : lean < -cellWidth * 0.3 ? '/' : i % 2 ? '|' : ':',
            );
          }
        }
        // Frilly arms under the middle of the bell.
        for (let i = -1; i <= 1; i++) {
          for (let y = 0; y < r * 1.5; y += cellHeight) {
            const t = y / (r * 1.5);
            const x = cx + i * wide * 0.24 + Math.sin(time * 1.9 * speed + i + t * 6 - jelly.phase) * r * 0.16 * t;
            cells.ghost(Math.floor(x / cellWidth), Math.floor((cy + y + cellHeight * 0.4) / cellHeight), mix(tone, [255, 255, 255], 0.35), (1 - t * 0.8) * 0.95 * depth, '}{S$'[Math.floor(hash(i, Math.floor(y / cellHeight)) * 4)]);
          }
        }

        for (let row = Math.max(0, Math.floor((cy - tall) / cellHeight)); row <= Math.min(rows - 1, Math.floor(cy / cellHeight)); row++) {
          for (let col = Math.max(0, Math.floor((cx - wide) / cellWidth)); col <= Math.min(cols - 1, Math.floor((cx + wide) / cellWidth)); col++) {
            const lx = ((col + 0.5) * cellWidth - cx) / wide;
            const ly = ((row + 0.5) * cellHeight - cy) / tall;
            if (ly > 0) continue;
            const m = Math.hypot(lx, ly);
            if (m >= 1) {
              if (m < 1 + (cellWidth * 0.6) / wide) cells.ghost(col, row, tone, 0.55 * depth, ':');
              continue;
            }
            const frill = ly > -(cellHeight * 1.05) / tall;
            if (m > 0.8 || frill) {
              // The rim and the lower frill are solid and catch the light.
              const level = (frill ? 0.62 + 0.3 * Math.sin(lx * 9 + jelly.phase * 2) : 0.72 + 0.5 * (m - 0.8) * 5 * (ly < -0.5 ? 1 : 0.5)) * depth;
              cells.solid(col, row, tone, level, frill ? (Math.sin(lx * 9 + jelly.phase * 2) > 0 ? 'u' : 'v') : skin(Math.min(1, level)));
            } else {
              // The inside is see-through, with four pale lobes near the top.
              const lobe = Math.hypot(Math.abs(lx) - 0.26, ly + 0.42) < 0.17;
              if (lobe) cells.solid(col, row, mix(tone, [255, 255, 255], 0.5), 0.85 * depth, 'o');
              else cells.ghost(col, row, tone, (0.3 + 0.45 * m + 0.2 * noise(lx * 4 + jelly.seed * 9, ly * 4 - time * 0.4)) * depth, m > 0.55 ? '%' : m > 0.3 ? ';' : ':');
            }
          }
        }
      }

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) if (cells.empty(col, row) && hash(col, row) > 0.975) put(col, row, '.', 0.12);
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.035)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
