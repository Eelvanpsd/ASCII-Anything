'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiStarfieldProps = {
  cellSize?: number;
  /** Characters from far to near. */
  charset?: string;
  /** Number of stars. */
  count?: number;
  speed?: number;
  /** Steer the vanishing point with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Star = { x: number; y: number; z: number };

const spawn = (z = Math.random()): Star => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z });

export default function AsciiStarfield({
  cellSize = 12,
  charset = '.·+*@',
  count = 160,
  speed = 1,
  interactive = true,
  color,
  className,
  style,
}: AsciiStarfieldProps) {
  const stars = useRef<Star[]>([]);
  const center = useRef({ x: 0, y: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, delta, pointer, put }) => {
      if (stars.current.length !== count) {
        stars.current = Array.from({ length: count }, () => spawn());
      }

      const targetX = interactive && pointer.active ? (pointer.col / cols - 0.5) * 0.5 : 0;
      const targetY = interactive && pointer.active ? (pointer.row / rows - 0.5) * 0.5 : 0;
      center.current.x += (targetX - center.current.x) * 0.08;
      center.current.y += (targetY - center.current.y) * 0.08;
      const cx = cols * (0.5 + center.current.x);
      const cy = rows * (0.5 + center.current.y);

      for (const star of stars.current) {
        star.z -= delta * speed * 0.35;
        const col = Math.floor(cx + (star.x / star.z) * cols * 0.5);
        const row = Math.floor(cy + (star.y / star.z) * rows * 0.5);
        if (star.z <= 0.02 || col < 0 || col >= cols || row < 0 || row >= rows) {
          Object.assign(star, spawn(1));
          continue;
        }
        const near = 1 - star.z;
        put(col, row, glyph(charset, near), 0.2 + near * 0.8);
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
