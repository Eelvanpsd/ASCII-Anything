'use client';

import { useRef, type CSSProperties } from 'react';
import { hash, mix, rgb, skin } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiAvaxProps = {
  cellSize?: number;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Thickness of the logo, relative to its width. */
  depth?: number;
  /** Color of the logo. */
  tint?: string;
  /** Number of sparks drifting around the logo. */
  sparks?: number;
  /** Draw a faint cell grid behind the logo. */
  grid?: boolean;
  /** Turn the logo with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

function inside(points: number[][], x: number, y: number) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

// The Avalanche mark in a -1 to 1 box, y pointing up: the large peak and the small one beside it.
const PEAK = [[-0.95, -0.78], [0, 0.88], [0.34, 0.28], [-0.24, -0.78]];
const SMALL = [[0.2, -0.78], [0.95, -0.78], [0.575, -0.14]];
const mark = (x: number, y: number) => inside(PEAK, x, y) || inside(SMALL, x, y);

/** The Avalanche logo as a solid block that spins in place, shaded face by face. */
export default function AsciiAvax({
  cellSize = 10,
  speed = 1,
  size = 1,
  depth = 0.3,
  tint = '#e84142',
  sparks = 14,
  grid = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiAvaxProps) {
  const state = useRef({ yaw: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer, tile, put }) => {
      const s = state.current;
      const follow = interactive && pointer.active;
      if (follow) s.yaw += ((pointer.x / width - 0.5) * Math.PI * 2 - s.yaw) * Math.min(1, delta * 10);
      else s.yaw += Math.min(delta, 0.05) * speed * 0.9;
      const unit = Math.min(width * 0.36, height * 0.4) * size;
      const cx = width / 2;
      const cy = height / 2 + Math.sin(time * speed * 1.2) * unit * 0.04;
      const tilt = 0.22 + (follow ? (pointer.y / height - 0.5) * 0.5 : 0);
      const cosY = Math.cos(s.yaw);
      const sinY = Math.sin(s.yaw);
      const cosT = Math.cos(tilt);
      const sinT = Math.sin(tilt);
      const base = rgb(tint);
      const dark = mix(base, [20, 6, 8], 0.55);

      for (let row = 0; row < rows; row++) {
        const vy = (cy - (row + 0.5) * cellHeight) / unit;
        if (Math.abs(vy) > 1.3) continue;
        for (let col = 0; col < cols; col++) {
          const vx = ((col + 0.5) * cellWidth - cx) / unit;
          if (Math.abs(vx) > 1.3) continue;

          // A ray straight into the screen, moved into the logo's own space.
          const oy = vy * cosT + 5 * sinT;
          const oz1 = -vy * sinT + 5 * cosT;
          const dy = -sinT;
          const dz1 = -cosT;
          const ox = vx * cosY - oz1 * sinY;
          const oz = vx * sinY + oz1 * cosY;
          const dx = -dz1 * sinY;
          const dz = dz1 * cosY;
          // The part of the ray inside the logo's box: between its two faces, and no wider or taller than the mark.
          let near = -1e9;
          let far = 1e9;
          const clip = (origin: number, step: number, limit: number) => {
            if (Math.abs(step) < 1e-6) return Math.abs(origin) <= limit;
            const a = (-limit - origin) / step;
            const b = (limit - origin) / step;
            near = Math.max(near, Math.min(a, b));
            far = Math.min(far, Math.max(a, b));
            return true;
          };
          if (!clip(oz, dz, depth) || !clip(ox, dx, 1) || !clip(oy, dy, 0.9) || near >= far) continue;

          // Walk through it in small steps, however long the path is, so the logo stays solid when seen edge on.
          // A hit on the first step of a ray that came in through a face is that face, any other hit is a side wall.
          const entered = Math.abs(Math.abs(oz + dz * near) - depth) < 1e-4;
          const steps = Math.min(160, Math.max(2, Math.ceil(((far - near) * Math.hypot(dx, dy)) / 0.02)));
          let found = -1;
          let px = 0;
          let py = 0;
          let reach = 0;
          for (let i = 0; i <= steps; i++) {
            reach = near + ((far - near) * i) / steps;
            px = ox + dx * reach;
            py = oy + dy * reach;
            if (mark(px, py)) {
              found = i === 0 && entered ? 0 : i + 1;
              break;
            }
          }
          if (found < 0) continue;

          let nx = 0;
          let ny = 0;
          let nz = 0;
          if (found === 0) nz = dz < 0 ? 1 : -1;
          else {
            // A wall faces away from the solid: probe around the hit to find which way that is.
            const e = 0.04;
            nx = (mark(px - e, py) ? 1 : 0) - (mark(px + e, py) ? 1 : 0);
            ny = (mark(px, py - e) ? 1 : 0) - (mark(px, py + e) ? 1 : 0);
            const length = Math.hypot(nx, ny);
            if (length > 0) [nx, ny] = [nx / length, ny / length];
            else [nx, ny] = [-dx / (Math.hypot(dx, dy) || 1), -dy / (Math.hypot(dx, dy) || 1)];
          }
          const lx = nx * cosY + nz * sinY;
          const lz1 = -nx * sinY + nz * cosY;
          const ly = ny * cosT - lz1 * sinT;
          const lz = ny * sinT + lz1 * cosT;
          const light = Math.max(0, lx * -0.35 + ly * 0.45 + lz * 0.82);
          // Parts of a wall that are nearer to the viewer are a little brighter, which keeps an edge on view readable.
          const toward = -(dx * px + dy * py + dz * (oz + dz * reach));
          const level = found === 0 ? 0.55 + light * 0.7 : 0.5 + light * 0.45 + toward * 0.38;
          tile(col, row, found === 0 ? mix(base, [255, 255, 255], Math.max(0, light - 0.8) * 1.5) : dark, level, skin(Math.min(1, level)));
        }
      }

      // A soft shadow on the floor and a few drifting sparks.
      const floor = Math.round((cy + unit * 1.12) / cellHeight);
      const spread = 0.35 + 0.65 * Math.abs(cosY);
      for (let col = 0; col < cols; col++) {
        const away = Math.abs((col + 0.5) * cellWidth - cx) / (unit * spread);
        if (away < 1 && floor < rows) put(col, floor, away < 0.5 ? '=' : '-', (1 - away) * 0.5);
      }
      for (let i = 0; i < sparks; i++) {
        const lap = (time * speed * (0.08 + hash(i, 1) * 0.1) + hash(i, 2)) % 1;
        const angle = hash(i, 3) * Math.PI * 2 + time * speed * 0.2;
        const col = Math.round((cx + Math.cos(angle) * unit * (1.2 + hash(i, 4) * 0.8)) / cellWidth);
        const row = Math.round((cy + unit * (1.1 - lap * 2.4)) / cellHeight);
        put(col, row, lap > 0.7 ? '.' : hash(i, 5) > 0.5 ? '+' : '*', Math.sin(lap * Math.PI) * 0.8, tint);
      }
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} role="img" aria-label="Avalanche logo" className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
