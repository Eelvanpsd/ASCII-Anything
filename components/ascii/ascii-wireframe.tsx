'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

type Shape = { points: number[][]; edges: number[][] };

const P = 1.618;
const SHAPES: Record<string, Shape> = {
  cube: {
    points: [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]],
  },
  pyramid: {
    points: [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]],
    edges: [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]],
  },
  octahedron: {
    points: [[1.5, 0, 0], [-1.5, 0, 0], [0, 1.5, 0], [0, -1.5, 0], [0, 0, 1.5], [0, 0, -1.5]],
    edges: [[0, 2], [0, 3], [0, 4], [0, 5], [1, 2], [1, 3], [1, 4], [1, 5], [2, 4], [2, 5], [3, 4], [3, 5]],
  },
  icosahedron: {
    points: [
      [0, 1, P], [0, -1, P], [0, 1, -P], [0, -1, -P], [1, P, 0], [-1, P, 0],
      [1, -P, 0], [-1, -P, 0], [P, 0, 1], [-P, 0, 1], [P, 0, -1], [-P, 0, -1],
    ].map((point) => point.map((value) => value * 0.82)),
    edges: [],
  },
};

// An icosahedron's edges join every pair of points two units apart.
const ico = SHAPES.icosahedron;
for (let a = 0; a < 12; a++) {
  for (let b = a + 1; b < 12; b++) {
    if (Math.abs(Math.hypot(...ico.points[a].map((value, k) => value - ico.points[b][k])) - 1.64) < 0.05) ico.edges.push([a, b]);
  }
}

export type AsciiWireframeProps = {
  cellSize?: number;
  shape?: 'cube' | 'pyramid' | 'octahedron' | 'icosahedron';
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Character drawn on each corner. */
  vertex?: string;
  /** Tilt the shape toward the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const STROKES = ['-', '\\', '|', '/'];

/** A rotating wireframe solid. Edges pick the stroke that matches their slope. */
export default function AsciiWireframe({
  cellSize = 12,
  shape = 'cube',
  speed = 1,
  size = 1,
  vertex = '+',
  interactive = true,
  color,
  className,
  style,
}: AsciiWireframeProps) {
  const buffer = useRef({ alpha: new Float32Array(0), char: [] as string[] });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, pointer, put }) => {
      const b = buffer.current;
      if (b.alpha.length !== cols * rows) b.alpha = new Float32Array(cols * rows);
      else b.alpha.fill(0);

      const { points, edges } = SHAPES[shape] ?? SHAPES.cube;
      const follow = interactive && pointer.active;
      const ax = time * speed * 0.6 + (follow ? (pointer.y / height - 0.5) * 2.4 : 0);
      const ay = time * speed * 0.85 + (follow ? (pointer.x / width - 0.5) * 2.4 : 0);
      const unit = Math.min(width, height) * 0.27 * size;

      const projected = points.map(([x, y, z]) => {
        const y1 = y * Math.cos(ax) - z * Math.sin(ax);
        const z1 = y * Math.sin(ax) + z * Math.cos(ax);
        const x2 = x * Math.cos(ay) + z1 * Math.sin(ay);
        const z2 = z1 * Math.cos(ay) - x * Math.sin(ay);
        const scale = (unit * 4.5) / (4.5 - z2);
        return [width / 2 + x2 * scale, height / 2 + y1 * scale, z2];
      });

      const plot = (x: number, y: number, char: string, alpha: number) => {
        const col = Math.floor(x / cellWidth);
        const row = Math.floor(y / cellHeight);
        if (col < 0 || col >= cols || row < 0 || row >= rows) return;
        const index = row * cols + col;
        if (alpha <= b.alpha[index]) return;
        b.alpha[index] = alpha;
        b.char[index] = char;
      };

      for (const [from, to] of edges) {
        const [x1, y1, z1] = projected[from];
        const [x2, y2, z2] = projected[to];
        const steps = Math.ceil(Math.max(Math.abs(x2 - x1) / cellWidth, Math.abs(y2 - y1) / cellHeight) * 1.5) + 1;
        const stroke = STROKES[((Math.round(Math.atan2(y2 - y1, x2 - x1) / (Math.PI / 4)) % 4) + 4) % 4];
        for (let i = 0; i <= steps; i++) {
          const k = i / steps;
          plot(x1 + (x2 - x1) * k, y1 + (y2 - y1) * k, stroke, 0.3 + 0.6 * ((z1 + (z2 - z1) * k + 1.8) / 3.6));
        }
      }
      if (vertex) for (const [x, y, z] of projected) plot(x, y, vertex, 0.5 + 0.5 * ((z + 1.8) / 3.6) + 0.01);

      for (let i = 0; i < b.alpha.length; i++) {
        if (b.alpha[i] > 0) put(i % cols, Math.floor(i / cols), b.char[i], Math.min(1, b.alpha[i]));
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
