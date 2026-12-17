'use client';

import type { CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiNoiseProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size of the noise features. Higher values zoom out. */
  scale?: number;
  /** Pushes values toward empty and dense characters. */
  contrast?: number;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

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

function fbm(x: number, y: number) {
  return (noise(x, y) * 0.5 + noise(x * 2, y * 2) * 0.25 + noise(x * 4, y * 4) * 0.125) / 0.875;
}

export default function AsciiNoise({
  cellSize = 12,
  charset = CHARSETS.standard,
  speed = 1,
  scale = 1,
  contrast = 1.8,
  color,
  className,
  style,
}: AsciiNoiseProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, put }) => {
      const t = time * speed;
      const step = 0.06 * scale;
      const aspect = cellHeight / cellWidth;

      for (let row = 0; row < rows; row++) {
        const y = row * step * aspect;
        for (let col = 0; col < cols; col++) {
          const x = col * step;
          const warp = fbm(x - t * 0.15, y + t * 0.1);
          let value = fbm(x + warp * 2 + t * 0.2, y + warp * 2);
          value = (value - 0.5) * contrast + 0.5;
          const v = value < 0 ? 0 : value > 1 ? 1 : value;
          put(col, row, glyph(charset, v), 0.3 + v * 0.7);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
