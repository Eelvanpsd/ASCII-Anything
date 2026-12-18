'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, disk, hash, mix, noise, rgb, skin, turn, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiSubmarineProps = {
  cellSize?: number;
  speed?: number;
  /** Size of the submarine. */
  size?: number;
  /** Color of the hull. */
  hull?: string;
  /** Color of the lamps. */
  lamp?: string;
  /** Color of the rock. */
  rock?: string;
  /** How far the lamps reach, 0.4 to 2. */
  reach?: number;
  /** The front lamp follows the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Bubble = { x: number; y: number; life: number; seed: number };

/** A small submarine sinks through a cavern of basalt columns. Only what its two lamps touch can be seen. */
export default function AsciiSubmarine({
  cellSize = 8,
  speed = 1,
  size = 1,
  hull = '#e0a13a',
  lamp = '#ffe2b0',
  rock = '#5c8199',
  reach = 1,
  interactive = true,
  color,
  className,
  style,
}: AsciiSubmarineProps) {
  const state = useRef({ cells: new Cells(), bubbles: [] as Bubble[], aim: 0.3, depth: 0, puff: 0 });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer } = frame;
      const s = state.current;
      const dt = Math.min(delta, 0.05) * speed;
      const grid2 = { cols, rows, cellWidth, cellHeight };
      const unit = Math.min(width * 0.09, height * 0.17) * size;
      s.depth += dt * 0.11;

      // The cavern is a winding shaft. `lane` is the middle of it at a given depth.
      const lane = (wy: number) => 0.22 * Math.sin(wy * 0.8) + 0.1 * Math.sin(wy * 1.9 + 1);
      const span = width / height;
      const subY = height * 0.45 + Math.sin(time * 0.7) * unit * 0.12;
      const subX = width * 0.5 + lane(s.depth + subY / height) * height * 0.5 - unit * 0.3;
      const solid = (px: number, py: number) => {
        const wy = s.depth + py / height;
        const wx = (px - width * 0.5) / height;
        const off = Math.abs(wx - lane(wy) * 0.5);
        const rough = (noise(wx * 3.2 + 9, wy * 3.2) - 0.5) * 0.3;
        const open = Math.min(span * 0.36, 0.5) + 0.12 * Math.sin(wy * 1.3 + 2);
        if (off > open + rough) return true;
        // Slabs hang into the shaft and leave an arch to pass under.
        return off > 0.24 && noise(wx * 1.5 + 4, wy * 1.1) > 0.68;
      };

      const facing = 0.28;
      const sweep = facing + Math.sin(time * 0.45) * 0.75;
      const noseX = subX + unit * 0.95;
      const noseY = subY + unit * 0.1;
      const want = interactive && pointer.active ? Math.atan2(pointer.y - noseY, pointer.x - noseX) : sweep;
      s.aim += turn(s.aim, want) * Math.min(1, dt * 3);
      const lamps = [
        { x: noseX, y: noseY, a: s.aim, cone: 0.42, power: 1.25 },
        { x: subX - unit * 0.1, y: subY + unit * 0.7, a: Math.PI * 0.62 + Math.sin(time * 0.3) * 0.25, cone: 0.6, power: 0.7 },
      ];
      const range = Math.min(width, height) * 0.55 * reach;
      const lit = (px: number, py: number) => {
        let sum = 0;
        for (const l of lamps) {
          const dx = px - l.x;
          const dy = py - l.y;
          const d = Math.hypot(dx, dy) || 1;
          const along = (dx * Math.cos(l.a) + dy * Math.sin(l.a)) / d;
          const edge = Math.cos(l.cone);
          if (along < edge) continue;
          const beam = Math.min(1, (along - edge) / (1 - edge) / 0.35);
          sum += (beam * l.power) / (1 + (d / range) * (d / range) * 3);
        }
        const dx = px - subX;
        const dy = py - subY;
        return sum + 0.3 / (1 + (dx * dx + dy * dy) / (unit * unit * 2.2));
      };

      const cells = s.cells;
      cells.begin(cols, rows);
      const stone = rgb(rock);
      const warm = rgb(lamp);
      const column = cellWidth * 3.2;
      for (let row = 0; row < rows; row++) {
        const py = (row + 0.5) * cellHeight;
        const wy = s.depth + py / height;
        for (let col = 0; col < cols; col++) {
          const px = (col + 0.5) * cellWidth;
          const light = lit(px, py);
          if (solid(px, py)) {
            // Basalt: long vertical columns, each its own shade, split by cracks.
            const where = px / column + noise(wy * 0.7, 3) * 1.4;
            const id = Math.floor(where);
            const seam = where - id < 0.16;
            const crack = hash(id, Math.floor(wy * 9 + hash(id, 1) * 7)) > 0.82;
            const face = (0.5 + 0.5 * hash(id, 5)) * (seam ? 0.45 : 1) * (crack ? 0.6 : 1);
            const level = Math.min(1.25, face * (0.05 + light * 1.5));
            if (level < 0.035) continue;
            cells.solid(col, row, mix(stone, warm, Math.min(0.55, light * 0.5)), level, seam ? '|' : crack ? '=' : skin(level));
          } else if (light > 0.1) {
            // Silt drifting through the beams.
            const mote = hash(col + Math.floor(time * 1.5 + hash(row) * 9), row);
            if (mote > 0.86) cells.ghost(col, row, warm, Math.min(0.75, light * 0.55), mote > 0.96 ? '*' : '.');
            else if (light > 0.45 && mote > 0.5) cells.ghost(col, row, warm, light * 0.14, ':');
          }
        }
      }

      // Hull: a fat amber capsule lit from above.
      const amber = rgb(hull);
      const shade = mix(amber, [30, 14, 4], 0.6);
      const steel: Rgb = [72, 84, 96];
      const rx = unit;
      const ry = unit * 0.7;
      for (let row = Math.floor((subY - ry * 1.9) / cellHeight); row <= Math.floor((subY + ry * 1.6) / cellHeight); row++) {
        for (let col = Math.floor((subX - rx * 1.9) / cellWidth); col <= Math.floor((subX + rx * 1.3) / cellWidth); col++) {
          const dx = ((col + 0.5) * cellWidth - subX) / rx;
          const dy = ((row + 0.5) * cellHeight - subY) / ry;
          const m = dx * dx + dy * dy;
          if (m < 1) {
            const dome = Math.sqrt(1 - m);
            const level = Math.max(0.3, 0.52 + dome * 0.4 - dy * 0.38 + dx * 0.08);
            const band = Math.abs(dy - 0.42) < 0.09;
            cells.solid(col, row, band ? shade : amber, level, Math.abs(dx + 0.25) < 0.05 ? ':' : skin(level));
          } else if (Math.abs(dx + 0.05) < 0.34 && dy < -0.8 && dy > -1.45) {
            cells.solid(col, row, dy < -1.25 ? steel : amber, 0.75, dy < -1.25 ? '=' : '#');
          } else if (dx < -0.92 && dx > -1.5 && Math.abs(dy) < 0.24) {
            cells.solid(col, row, steel, 0.8, '=');
          } else if (dx < -1.5 && dx > -1.75 && Math.abs(dy) < 0.75) {
            // The screw at the stern.
            cells.solid(col, row, steel, 0.6 + 0.4 * Math.abs(Math.sin(time * 14 + dy * 3)), Math.sin(time * 14 + dy * 3) > 0 ? '/' : '\\');
          } else if (dy > 1.15 && dy < 1.4 && Math.abs(dx) < 0.75) {
            cells.solid(col, row, steel, 0.6, '_');
          } else if (dy >= 1 && dy <= 1.15 && (Math.abs(dx - 0.45) < 0.08 || Math.abs(dx + 0.45) < 0.08)) {
            cells.solid(col, row, steel, 0.6, '|');
          }
        }
      }
      // The glass bubble at the bow.
      disk(grid2, subX + rx * 0.42, subY - ry * 0.1, ry * 0.5, (col, row, m, dx, dy) => {
        if (m > 0.78) cells.solid(col, row, steel, 0.95, 'O');
        else cells.solid(col, row, [70, 150, 190], 0.6 + 0.6 * Math.max(0, 1 - Math.hypot(dx + ry * 0.15, dy + ry * 0.15) / (ry * 0.3)), m < 0.3 ? 'o' : ' ');
      });
      for (const l of lamps) cells.solid(Math.floor(l.x / cellWidth), Math.floor(l.y / cellHeight), warm, 1.6, '@');

      s.puff += dt;
      if (s.puff > 0.22) {
        s.puff = 0;
        s.bubbles.push({ x: subX - rx * (0.6 + Math.random() * 0.9), y: subY - ry * 0.6, life: 3.5, seed: Math.random() });
      }
      s.bubbles = s.bubbles.filter((bubble) => {
        bubble.life -= dt;
        bubble.y -= (unit * 0.9 + bubble.seed * unit * 0.6) * dt;
        bubble.x += Math.sin(time * 3 + bubble.seed * 20) * unit * 0.25 * dt;
        cells.ghost(Math.floor(bubble.x / cellWidth), Math.floor(bubble.y / cellHeight), [190, 225, 240], Math.min(0.85, bubble.life * 0.4), bubble.seed > 0.6 ? 'o' : bubble.seed > 0.3 ? '°' : '.');
        return bubble.life > 0 && bubble.y > 0;
      });
      cells.flush(frame);
    },
    { cellSize, tiles: true },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
