'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiTopographyProps = {
  cellSize?: number;
  speed?: number;
  /** Size of the terrain features. Higher values zoom out. */
  scale?: number;
  /** Number of contour lines between the lowest and highest point. */
  levels?: number;
  /** Raise the terrain under the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const STROKES = ['-', '\\', '|', '/'];

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function noise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const top = hash(xi, yi) + (hash(xi + 1, yi) - hash(xi, yi)) * u;
  const bottom = hash(xi, yi + 1) + (hash(xi + 1, yi + 1) - hash(xi, yi + 1)) * u;
  return top + (bottom - top) * v;
}

/** A slowly shifting contour map. Each line follows one height of a noise terrain. */
export default function AsciiTopography({
  cellSize = 11,
  speed = 1,
  scale = 1,
  levels = 6,
  interactive = true,
  color,
  className,
  style,
}: AsciiTopographyProps) {
  const field = useRef(new Float32Array(0));

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, pointer, put }) => {
      const t = time * speed;
      const w = cols + 2;
      const h = rows + 2;
      if (field.current.length !== w * h) field.current = new Float32Array(w * h);
      const f = field.current;
      const unit = 0.0045 * scale;
      const follow = interactive && pointer.active;

      for (let row = 0; row < h; row++) {
        const y = row * cellHeight * unit;
        for (let col = 0; col < w; col++) {
          const x = col * cellWidth * unit;
          let value = noise(x + t * 0.05, y - t * 0.035) * 0.8 + noise(x * 2.1 - t * 0.04, y * 2.1 + 7) * 0.2;
          if (follow) {
            const d = Math.hypot((col - pointer.col) * cellWidth, (row - pointer.row) * cellHeight);
            value += Math.exp(-(d * d) / 9000) * 0.35;
          }
          f[row * w + col] = value * levels;
        }
      }

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const i = row * w + col;
          const here = Math.floor(f[i]);
          const right = Math.floor(f[i + 1]);
          const below = Math.floor(f[i + w]);
          if (here === right && here === below) continue;
          // The contour runs across the slope, so turn the gradient a quarter.
          const gx = (f[i + 1] - f[i]) / cellWidth;
          const gy = (f[i + w] - f[i]) / cellHeight;
          const sector = ((Math.round(Math.atan2(gx, -gy) / (Math.PI / 4)) % 4) + 4) % 4;
          const major = Math.max(here, right, below) % 3 === 0;
          put(col, row, STROKES[sector], major ? 0.95 : 0.45);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
