'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, disk, hash, mix, noise, rgb, skin, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiPlanetProps = {
  cellSize?: number;
  speed?: number;
  /** Size of the planet. */
  size?: number;
  /** Color of the light cloud bands. */
  from?: string;
  /** Color of the dark cloud bands. */
  to?: string;
  /** Show the ring. */
  ring?: boolean;
  /** Number of moons. */
  moons?: number;
  /** Tilt of the planet and its ring, in radians. */
  tilt?: number;
  /** Draw a faint cell grid behind the scene. */
  grid?: boolean;
  /** The light follows the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const SQUASH = 0.3;
const WHITE: Rgb = [255, 255, 255];

/** A ringed gas giant lit from one side, with banded clouds and moons that pass in front and behind. */
export default function AsciiPlanet({
  cellSize = 11,
  speed = 1,
  size = 1,
  from = '#f0c27a',
  to = '#9a4a2a',
  ring = true,
  moons = 2,
  tilt = 0.38,
  grid = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiPlanetProps) {
  const state = useRef({ cells: new Cells(), lx: -0.6, ly: -0.45 });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer } = frame;
      const s = state.current;
      const cx = width / 2;
      const cy = height / 2;
      const r = Math.min(height * 0.33, width * (ring ? 0.2 : 0.36)) * size;
      const cos = Math.cos(tilt);
      const sin = Math.sin(tilt);

      const wantX = interactive && pointer.active ? Math.max(-1.4, Math.min(1.4, (pointer.x - cx) / r)) : -0.6;
      const wantY = interactive && pointer.active ? Math.max(-1.4, Math.min(1.4, (pointer.y - cy) / r)) : -0.45;
      const ease = 1 - Math.exp(-Math.min(delta, 0.05) * 5);
      s.lx += (wantX - s.lx) * ease;
      s.ly += (wantY - s.ly) * ease;
      const norm = Math.hypot(s.lx, s.ly, 0.62);
      const lightX = s.lx / norm;
      const lightY = s.ly / norm;
      const lightZ = 0.62 / norm;

      const light: Rgb = rgb(from);
      const dark: Rgb = rgb(to);
      const dust: Rgb = mix(light, WHITE, 0.3);
      const rock: Rgb = mix(dark, [205, 205, 215], 0.72);
      const cells = s.cells;
      cells.begin(cols, rows);
      const grid2 = { cols, rows, cellWidth, cellHeight };

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const seed = hash(col, row);
          if (seed > 0.962) cells.ghost(col, row, WHITE, 0.14 + 0.3 * (0.5 + 0.5 * Math.sin(time * (1 + seed * 40) + seed * 90)) * (seed > 0.99 ? 2 : 1), seed > 0.99 ? '+' : '.');
        }
      }

      const moon = (index: number, front: boolean) => {
        const angle = (time * 0.42 * speed) / (1 + index * 0.55) + index * 2.3;
        if (Math.sin(angle) > 0 !== front) return;
        const reach = r * (ring ? 2.55 + index * 0.55 : 1.7 + index * 0.6);
        const ox = Math.cos(angle) * reach;
        const oy = Math.sin(angle) * reach * SQUASH;
        const x = cx + ox * cos - oy * sin;
        const y = cy + ox * sin + oy * cos;
        const radius = r * (0.11 + 0.045 * (index % 2));
        disk(grid2, x, y, radius, (col, row, m, dx, dy) => {
          const nz = Math.sqrt(1 - m * m);
          const lit = (dx / radius) * lightX + (dy / radius) * lightY + nz * lightZ;
          const level = lit <= 0 ? 0.08 : 0.14 + 0.95 * lit * (0.8 + 0.2 * noise(col * 0.9 + index * 9, row * 0.9));
          cells.solid(col, row, rock, level, skin(Math.min(1, level)));
        });
      };
      for (let i = 0; i < moons; i++) moon(i, false);

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const nx = ((col + 0.5) * cellWidth - cx) / r;
          const ny = ((row + 0.5) * cellHeight - cy) / r;
          const d2 = nx * nx + ny * ny;
          // The same point in the planet's own tilted frame.
          const rx = nx * cos + ny * sin;
          const ry = -nx * sin + ny * cos;
          const q = Math.hypot(rx, ry / SQUASH);
          const band = (q - 1.36) / 0.82;
          const onRing = ring && band > 0 && band < 1 && !(band > 0.58 && band < 0.66);
          const inFront = ry > 0;

          if (onRing && (inFront || d2 >= 1)) {
            const density = 0.5 + 0.5 * Math.sin(band * 30) * (0.6 + 0.4 * noise(band * 40, 3));
            // The planet throws a shadow across the far side of the ring.
            const shade = !inFront && Math.abs(ry / SQUASH) < 0.8 && rx * lightX < 0 ? 0.35 : 1;
            const level = (0.2 + 0.42 * density) * shade * (0.75 + 0.25 * lightZ);
            if (density > 0.34) cells.solid(col, row, dust, level, density > 0.7 ? '=' : '-');
            else cells.ghost(col, row, dust, 0.5 * shade, '-');
            continue;
          }
          if (d2 >= 1) {
            const edge = (Math.sqrt(d2) - 1) * r;
            if (edge < cellWidth * 0.6 && nx * lightX + ny * lightY > -0.1) cells.ghost(col, row, light, 0.6 * (1 - edge / (cellWidth * 0.6)), ':');
            continue;
          }
          const nz = Math.sqrt(1 - d2);
          const lat = Math.asin(Math.max(-1, Math.min(1, ry)));
          const lon = Math.atan2(rx, nz) + time * 0.2 * speed;
          const swirl = noise(lon * 1.5, lat * 4) - 0.5;
          const stripe = 0.5 + 0.5 * Math.sin(lat * 8.5 + swirl * 3.2);
          const storm = noise(lon * 2.6 + 3, lat * 7 + 1) > 0.78 ? 0.3 : 0;
          const tone = mix(dark, light, Math.min(1, stripe + storm));
          const lit = nx * lightX + ny * lightY + nz * lightZ;
          const level = lit <= 0 ? 0.07 : 0.1 + 1.02 * Math.pow(lit, 0.85);
          cells.solid(col, row, tone, level, skin(Math.min(1, level * (0.75 + stripe * 0.25))));
        }
      }
      for (let i = 0; i < moons; i++) moon(i, true);
      cells.flush(frame);
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
