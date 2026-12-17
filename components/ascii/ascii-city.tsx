'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, disk, hash, mix, noise, rgb, skin, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiCityProps = {
  cellSize?: number;
  /** How fast the skyline scrolls. 0 keeps it still. */
  speed?: number;
  /** Color of the lit windows. */
  windows?: string;
  /** Color of the buildings. */
  buildings?: string;
  /** Share of windows that are lit, 0 to 1. */
  lit?: number;
  /** Show the moon. */
  moon?: boolean;
  /** Draw a faint cell grid behind the scene. */
  grid?: boolean;
  /** Windows near the pointer switch on. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const WALL = 1;
const DARK = 2;
const LIT = 3;
const RED: Rgb = [255, 70, 60];
const MOON: Rgb = [232, 228, 212];

/** A night skyline over water. Windows switch on and off, traffic passes, and the lights reflect below. */
export default function AsciiCity({
  cellSize = 10,
  speed = 1,
  windows = '#ffc45c',
  buildings = '#8fa3d9',
  lit = 0.42,
  moon = true,
  grid = false,
  interactive = true,
  color,
  className,
  style,
}: AsciiCityProps) {
  const state = useRef({ cells: new Cells() });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, pointer } = frame;
      const cells = state.current.cells;
      cells.begin(cols, rows);
      const glow: Rgb = rgb(windows);
      const wall: Rgb = rgb(buildings);
      const quay = Math.max(3, Math.round(rows * 0.8));

      // What a layer of the skyline has at a cell: nothing, wall, dark window or lit window.
      const sample = (col: number, row: number, slotWidth: number, scroll: number, low: number, high: number, salt: number) => {
        if (row >= quay) return 0;
        const x = col + Math.floor(scroll);
        const slot = Math.floor(x / slotWidth);
        const local = x - slot * slotWidth;
        const wide = slotWidth - 1 - Math.floor(hash(slot, salt + 1) * 3);
        if (local >= wide) return 0;
        const tall = Math.max(2, Math.floor(quay * (low + (high - low) * hash(slot, salt + 2))));
        const top = quay - tall;
        // Some towers step in near the top.
        const crown = hash(slot, salt + 3) > 0.55 ? 2 + Math.floor(hash(slot, salt + 4) * 3) : 0;
        if (row < top) return 0;
        if (row < top + crown && (local < 1 || local >= wide - 1)) return 0;
        if (local % 2 === 1 && (row - top) % 2 === 1 && local < wide - 1 && row < quay - 1) {
          const id = hash(slot * 131 + local * 7, (row - top) * 13 + salt);
          const on = hash(id * 977, Math.floor(time * 0.12 + id * 20)) < lit;
          const hover = interactive && pointer.active && Math.hypot((col - pointer.col) * 0.6, row - pointer.row) < 3.2;
          return on || hover ? LIT : DARK;
        }
        return WALL;
      };
      const far = (col: number, row: number) => sample(col, row, 6, time * 0.5 * speed, 0.3, 0.7, 40);
      const near = (col: number, row: number) => sample(col, row, 9, time * 1.5 * speed + 300, 0.18, 0.6, 0);

      for (let row = 0; row < quay; row++) {
        for (let col = 0; col < cols; col++) {
          const seed = hash(col, row);
          if (seed > 0.955) cells.ghost(col, row, [255, 255, 255], (0.12 + 0.3 * (0.5 + 0.5 * Math.sin(time * (0.6 + seed * 30) + seed * 70))) * (1 - row / quay), seed > 0.992 ? '+' : '.');
        }
      }
      const mx = width * 0.76;
      const my = height * 0.2;
      const mr = Math.min(height * 0.13, width * 0.08);
      if (moon) {
        disk({ cols, rows, cellWidth, cellHeight }, mx, my, mr, (col, row, m, dx, dy) => {
          const crater = noise(col * 0.6 + 7, row * 0.7) > 0.68 ? 0.72 : 1;
          const level = (0.62 + 0.38 * Math.sqrt(1 - m * m) - (dx + dy) / mr * 0.1) * crater;
          cells.solid(col, row, MOON, level, skin(Math.min(1, level)));
        });
      }

      for (let row = 0; row < quay; row++) {
        for (let col = 0; col < cols; col++) {
          const front = near(col, row);
          if (front) {
            const face = 0.16 + 0.07 * hash(Math.floor((col + Math.floor(time * 1.5 * speed + 300)) / 9), 6);
            if (front === LIT) cells.solid(col, row, glow, 0.7 + 0.4 * hash(col * 3 + row, 5), hash(col, row * 7) > 0.5 ? '#' : '=');
            else if (front === DARK) cells.solid(col, row, wall, face + 0.07, ':');
            else cells.solid(col, row, wall, face, near(col - 1, row) ? ' ' : '|');
            continue;
          }
          const back = far(col, row);
          if (back === LIT) cells.solid(col, row, glow, 0.34, '.');
          else if (back) cells.solid(col, row, wall, 0.085, ' ');
        }
      }

      // Masts with a blinking light stand on some of the near towers.
      for (let col = 0; col < cols; col++) {
        const x = col + Math.floor(time * 1.5 * speed + 300);
        const slot = Math.floor(x / 9);
        if (x - slot * 9 !== 2 || hash(slot, 9) < 0.5) continue;
        let top = 0;
        while (top < quay && !near(col, top)) top++;
        if (top >= quay || top < 4) continue;
        for (let k = 1; k <= 2; k++) cells.ghost(col, top - k, wall, 0.7, '|');
        cells.solid(col, top - 3, RED, Math.sin(time * 2.4 + slot) > 0.2 ? 1 : 0.22, '*');
      }

      // The quay, with headlights one way and tail lights the other.
      for (let col = 0; col < cols; col++) cells.solid(col, quay, wall, 0.16, '=');
      for (let i = 0; i < Math.max(2, Math.round(cols / 22)); i++) {
        const right = i % 2 === 0;
        const pace = (5 + hash(i, 3) * 6) * (right ? 1 : -1);
        const col = Math.floor((((hash(i, 1) * cols + time * pace) % cols) + cols) % cols);
        cells.solid(col, quay, right ? [255, 244, 214] : RED, right ? 1.1 : 0.9, right ? '>' : '<');
      }

      // Water reflects the lights, stretched and wobbling.
      for (let row = quay + 1; row < rows; row++) {
        const depth = (row - quay) / Math.max(1, rows - quay);
        for (let col = 0; col < cols; col++) {
          const source = quay - 1 - Math.floor((row - quay - 1) * 1.7);
          const shift = Math.round(Math.sin(time * 1.3 + row * 1.1 + col * 0.15) * (0.6 + depth * 1.6));
          const front = near(col + shift, source);
          if (front === LIT) cells.ghost(col, row, glow, 0.75 * (1 - depth * 0.7), depth > 0.5 ? '~' : '=');
          else if (front) cells.ghost(col, row, wall, 0.22 * (1 - depth * 0.6), '-');
          else if (moon && Math.abs((col + shift + 0.5) * cellWidth - mx) < mr * (0.5 + depth * 0.5) && hash(col, row + Math.floor(time * 2)) > 0.35) cells.ghost(col, row, MOON, 0.5 * (1 - depth * 0.5), '~');
          else if (hash(col + Math.floor(time * 0.8), row) > 0.93) cells.ghost(col, row, mix(wall, [255, 255, 255], 0.2), 0.2, '~');
        }
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
