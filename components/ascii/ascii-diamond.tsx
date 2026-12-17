'use client';

import { useRef, type CSSProperties } from 'react';
import { hash, mix, rgb, skin } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiDiamondProps = {
  cellSize?: number;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Color of the upper half. */
  from?: string;
  /** Color of the lower half. */
  to?: string;
  /** Number of sparks drifting around the token. */
  sparks?: number;
  /** Draw a faint cell grid behind the token. */
  grid?: boolean;
  /** Turn the token with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Point = [number, number, number];

/** A faceted token that spins in place: two pyramids joined at the middle, shaded face by face. */
export default function AsciiDiamond({
  cellSize = 10,
  speed = 1,
  size = 1,
  from = '#8ea2ff',
  to = '#4b3fd1',
  sparks = 14,
  grid = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiDiamondProps) {
  const state = useRef({ turn: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer, tile, put }) => {
      const s = state.current;
      const follow = interactive && pointer.active;
      s.turn += Math.min(delta, 0.05) * speed * (follow ? (pointer.x / width - 0.5) * 5 : 0.9);
      const unit = Math.min(width * 0.3, height * 0.36) * size;
      const cx = width / 2;
      const cy = height / 2 + Math.sin(time * speed * 1.2) * unit * 0.05;
      const lean = 0.28 + (follow ? (pointer.y / height - 0.5) * 0.6 : 0);
      const upper = rgb(from);
      const lower = rgb(to);

      // Four corners around the waist, a tip above and a tip below. The lower half sits a little apart.
      const turned = (x: number, y: number, z: number): Point => {
        const rx = x * Math.cos(s.turn) + z * Math.sin(s.turn);
        const rz = -x * Math.sin(s.turn) + z * Math.cos(s.turn);
        return [rx, y * Math.cos(lean) - rz * Math.sin(lean), y * Math.sin(lean) + rz * Math.cos(lean)];
      };
      const faces: { points: Point[]; top: boolean }[] = [];
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const b = ((i + 1) * Math.PI) / 2;
        faces.push({ points: [turned(0, -1.25, 0), turned(Math.cos(a) * 0.78, -0.08, Math.sin(a) * 0.78), turned(Math.cos(b) * 0.78, -0.08, Math.sin(b) * 0.78)], top: true });
        faces.push({ points: [turned(0, 1.05, 0), turned(Math.cos(a) * 0.78, 0.16, Math.sin(a) * 0.78), turned(Math.cos(b) * 0.78, 0.16, Math.sin(b) * 0.78)], top: false });
        // The slanted cap that closes each half toward the gap.
        faces.push({ points: [turned(0, 0.2, 0), turned(Math.cos(a) * 0.78, -0.08, Math.sin(a) * 0.78), turned(Math.cos(b) * 0.78, -0.08, Math.sin(b) * 0.78)], top: true });
        faces.push({ points: [turned(0, 0.42, 0), turned(Math.cos(a) * 0.78, 0.16, Math.sin(a) * 0.78), turned(Math.cos(b) * 0.78, 0.16, Math.sin(b) * 0.78)], top: false });
      }
      const shaded = faces.map((face) => {
        const [a, b, c] = face.points;
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const length = Math.hypot(nx, ny, nz) || 1;
        // Face the normal toward the viewer, then light it from the upper left.
        const flip = nz < 0 ? -1 : 1;
        nx = (nx / length) * flip;
        ny = (ny / length) * flip;
        nz = (nz / length) * flip;
        return { ...face, light: Math.max(0, -nx * 0.5 - ny * 0.55 + nz * 0.67) };
      });

      for (let row = 0; row < rows; row++) {
        const y = ((row + 0.5) * cellHeight - cy) / unit;
        if (y < -1.4 || y > 1.5) continue;
        for (let col = 0; col < cols; col++) {
          const x = ((col + 0.5) * cellWidth - cx) / unit;
          if (x < -0.9 || x > 0.9) continue;
          let depth = -Infinity;
          let hit = -1;
          let rim = 1;
          for (let i = 0; i < shaded.length; i++) {
            const [a, b, c] = shaded[i].points;
            const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
            if (Math.abs(area) < 1e-5) continue;
            const w1 = ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / area;
            const w2 = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / area;
            const w3 = 1 - w1 - w2;
            if (w1 < 0 || w2 < 0 || w3 < 0) continue;
            const z = w1 * a[2] + w2 * b[2] + w3 * c[2];
            if (z > depth) {
              depth = z;
              hit = i;
              rim = Math.min(w1, w2, w3);
            }
          }
          if (hit < 0) continue;
          const face = shaded[hit];
          // Edges between faces are drawn a touch darker so the facets read clearly.
          const level = 0.42 + face.light * 0.85 - (rim < 0.035 ? 0.14 : 0);
          tile(col, row, mix(face.top ? upper : lower, [255, 255, 255], Math.max(0, face.light - 0.75) * 1.2), level, skin(Math.min(1, level)));
        }
      }

      // A soft shadow on the floor and a few drifting sparks.
      const floor = Math.round((cy + unit * 1.45) / cellHeight);
      for (let col = 0; col < cols; col++) {
        const away = Math.abs((col + 0.5) * cellWidth - cx) / (unit * 0.7);
        if (away < 1 && floor < rows) put(col, floor, away < 0.5 ? '=' : '-', (1 - away) * 0.5);
      }
      for (let i = 0; i < sparks; i++) {
        const lap = (time * speed * (0.08 + hash(i, 1) * 0.1) + hash(i, 2)) % 1;
        const angle = hash(i, 3) * Math.PI * 2 + time * speed * 0.2;
        const col = Math.round((cx + Math.cos(angle) * unit * (0.9 + hash(i, 4) * 0.9)) / cellWidth);
        const row = Math.round((cy + unit * (1.2 - lap * 2.6)) / cellHeight);
        put(col, row, lap > 0.7 ? '.' : hash(i, 5) > 0.5 ? '+' : '*', Math.sin(lap * Math.PI) * 0.8, from);
      }
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
