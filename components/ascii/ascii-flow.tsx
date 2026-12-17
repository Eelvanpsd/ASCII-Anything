'use client';

import { useRef, type CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiFlowProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size of the swirls. Higher values zoom out. */
  scale?: number;
  /** Particles per hundred cells. */
  density?: number;
  /** How fast the trails fade. */
  decay?: number;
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

/** Particles ride a noise flow field and leave fading trails behind them. */
export default function AsciiFlow({
  cellSize = 11,
  charset = CHARSETS.standard,
  speed = 1,
  scale = 1,
  density = 4,
  decay = 1.4,
  color,
  className,
  style,
}: AsciiFlowProps) {
  const state = useRef({ cols: 0, rows: 0, trail: new Float32Array(0), points: new Float32Array(0) });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, delta, put }) => {
      const s = state.current;
      const wanted = Math.round((cols * rows * density) / 100) * 2;
      if (s.cols !== cols || s.rows !== rows || s.points.length !== wanted) {
        s.cols = cols;
        s.rows = rows;
        s.trail = new Float32Array(cols * rows);
        s.points = new Float32Array(wanted);
        for (let i = 0; i < wanted; i += 2) {
          s.points[i] = Math.random() * cols;
          s.points[i + 1] = Math.random() * rows;
        }
      }

      const fade = Math.exp(-delta * decay);
      for (let i = 0; i < s.trail.length; i++) s.trail[i] *= fade;

      const aspect = cellHeight / cellWidth;
      const unit = 0.035 * scale;
      const step = 14 * speed * delta;
      for (let i = 0; i < s.points.length; i += 2) {
        let x = s.points[i];
        let y = s.points[i + 1];
        const angle = noise(x * unit, y * unit * aspect + time * 0.04 * speed) * Math.PI * 4;
        x += Math.cos(angle) * step;
        y += (Math.sin(angle) * step) / aspect;
        if (x < 0 || x >= cols || y < 0 || y >= rows || Math.random() < delta * 0.25) {
          x = Math.random() * cols;
          y = Math.random() * rows;
        }
        s.points[i] = x;
        s.points[i + 1] = y;
        const index = Math.floor(y) * cols + Math.floor(x);
        s.trail[index] = Math.min(1, s.trail[index] + 0.22);
      }

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const value = s.trail[row * cols + col];
          if (value < 0.06) continue;
          put(col, row, glyph(charset, Math.max(0.12, value * 0.8)), 0.2 + value * 0.8);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
