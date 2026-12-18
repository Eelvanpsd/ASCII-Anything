'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, hash, leaf, mix, noise, rgb, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiCanopyProps = {
  cellSize?: number;
  speed?: number;
  /** How much of the sky the leaves cover, 0 to 1. */
  density?: number;
  /** Seconds between two passes of the bird. Zero keeps the sky empty. */
  every?: number;
  /** Color of the light. */
  light?: string;
  /** Color of the leaves where light shines through them. */
  leaves?: string;
  /** The view leans with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const TRUNKS = 7;
const BIRD: Rgb = [10, 12, 12];

/** Lying on the forest floor and looking straight up: crowns, shafts of light, and a bird that crosses the sun. */
export default function AsciiCanopy({
  cellSize = 8,
  speed = 1,
  density = 0.6,
  every = 8,
  light = '#eaf4f6',
  leaves = '#8fae4a',
  interactive = true,
  color,
  className,
  style,
}: AsciiCanopyProps) {
  const state = useRef({ cells: new Cells(), x: 0, y: 0, clock: 0 });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, delta, pointer } = frame;
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      s.clock += dt * speed;
      const grid2 = { cols, rows, cellWidth, cellHeight };
      const R = Math.min(width, height) * 0.6;
      const wantX = interactive && pointer.active ? (pointer.x / width - 0.5) * R * 0.3 : 0;
      const wantY = interactive && pointer.active ? (pointer.y / height - 0.5) * R * 0.3 : 0;
      s.x += (wantX - s.x) * Math.min(1, dt * 3);
      s.y += (wantY - s.y) * Math.min(1, dt * 3);
      const cx = width * 0.5 + s.x;
      const cy = height * 0.42 + s.y;
      const t = s.clock;

      // The bird glides across on a shallow arc, a little above the sun.
      const cross = 4.5;
      const q = every > 0 ? (t % Math.max(every, cross)) / cross : 2;
      const flying = q < 1;
      const bx = -R * 0.2 + q * (width + R * 0.4);
      const by = cy - R * 0.12 + (q - 0.5) * R * 0.34 + Math.sin(q * 7) * R * 0.02;
      const heading = Math.atan2(R * 0.34 + Math.cos(q * 7) * R * 0.14, width + R * 0.4);
      const unit = R * 0.05;
      const bdx = bx - cx;
      const bdy = by - cy;
      const bd = Math.hypot(bdx, bdy) || 1;

      const cells = s.cells;
      cells.begin(cols, rows);
      const sun = rgb(light);
      const sky = mix(sun, [86, 150, 196], 0.55);
      const lit = rgb(leaves);
      const dark = mix(lit, [2, 10, 6], 0.86);
      const bark: Rgb = [30, 24, 18];
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const dx = (col + 0.5) * cellWidth - cx;
          const dy = (row + 0.5) * cellHeight - cy;
          const d = Math.hypot(dx, dy) || 1;
          const r = d / R;
          const glow = 1 / (1 + r * 2.6 * (r * 2.6));
          // Shafts fan out from the sun. They are tied to the angle, so they never swim.
          const ca = dx / d;
          const sa = dy / d;
          const shaft = Math.pow(noise(ca * 5.5 + 12 + t * 0.03, sa * 5.5 + 4), 2.6) * 1.7;

          // The bird's wing throws a shadow down its own shaft.
          let shadow = 0;
          if (flying) {
            const along = (dx * bdx + dy * bdy) / bd;
            if (along > bd) {
              const perp = Math.abs(dx * bdy - dy * bdx) / bd;
              const wide = unit * (1.3 + ((along - bd) / bd) * 1.6);
              if (perp < wide) shadow = 0.6 * (1 - perp / wide) * Math.exp(-(along - bd) / (R * 0.9));
            }
          }

          if (r < 0.055) {
            cells.solid(col, row, sun, 2, ' ');
            continue;
          }
          let trunk = -1;
          for (let k = 0; k < TRUNKS; k++) {
            const a = (k / TRUNKS) * Math.PI * 2 + hash(k, 2) * 0.6;
            const from = 0.34 + hash(k, 5) * 0.32;
            const out = dx * Math.cos(a) + dy * Math.sin(a);
            if (out < from * R) continue;
            const half = R * (0.012 + (out / R - from) * 0.07);
            const side = Math.abs(dx * Math.sin(a) - dy * Math.cos(a));
            if (side < half) trunk = side / half;
          }
          if (trunk >= 0) {
            cells.solid(col, row, bark, 0.5 + 2.2 * glow * trunk * trunk * trunk, '|');
            continue;
          }
          const qx = dx / R + Math.sin(t * 0.6 + dy * 0.012) * 0.012;
          const qy = dy / R + Math.cos(t * 0.5 + dx * 0.012) * 0.01;
          const crown = noise(qx * 2.3 + 20, qy * 2.3 + 7) * 0.65 + noise(qx * 6.1, qy * 6.1 + 3) * 0.35;
          const depth = crown - (0.92 - density * 0.5 - r * 0.36);
          if (depth > 0) {
            // Thin leaves at the rim of a crown glow. The thick middle stays black.
            const edge = 1 - Math.min(1, depth / 0.11);
            const level = (0.16 + edge * (0.3 + glow * 1.5) + shaft * glow * 1.1 + shaft * 0.12) * (1 - shadow);
            const seed = hash(col, row);
            cells.solid(col, row, mix(dark, lit, Math.min(1, edge * (0.35 + glow * 1.4))), level * 1.9, seed > 0.7 ? '&' : seed > 0.4 ? '%' : seed > 0.15 ? '#' : '*');
          } else {
            const level = (0.5 + glow * 1.3 + shaft * 0.5 * (1 - r * 0.4)) * (1 - shadow);
            cells.solid(col, row, mix(sky, sun, Math.min(1, glow * 1.4 + shaft * 0.5)), level, shaft > 0.55 ? ':' : shaft > 0.3 ? '.' : ' ');
          }
        }
      }

      if (flying) {
        // Wings beat a few times, then lock into a glide.
        const beat = q < 0.35 || q > 0.8 ? Math.abs(Math.cos(t * 9)) : 1;
        const reach = unit * 2.4 * (0.45 + 0.55 * beat);
        for (const side of [-1, 1]) {
          leaf(grid2, bx, by, heading + side * (Math.PI / 2 + 0.25), reach, unit * 0.55, (col, row) => cells.solid(col, row, BIRD, 1, ' '), -side * 0.3);
        }
        leaf(grid2, bx - Math.cos(heading) * unit * 1.5, by - Math.sin(heading) * unit * 1.5, heading, unit * 2.6, unit * 0.36, (col, row) => cells.solid(col, row, BIRD, 1, ' '));
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
