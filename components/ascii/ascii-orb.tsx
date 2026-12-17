'use client';

import type { CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiOrbProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** How strongly the surface churns. */
  turbulence?: number;
  /** Move the light with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** A glowing sphere with a churning surface and a soft halo. */
export default function AsciiOrb({
  cellSize = 10,
  charset = CHARSETS.detailed,
  speed = 1,
  size = 1,
  turbulence = 1,
  interactive = true,
  color,
  className,
  style,
}: AsciiOrbProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, pointer, put }) => {
      const t = time * speed;
      const radius = Math.min(width, height) * 0.36 * size * (1 + 0.025 * Math.sin(t * 1.6));
      const follow = interactive && pointer.active;
      let lx = follow ? (pointer.x / width - 0.5) * 2 : Math.cos(t * 0.5) * 0.7;
      let ly = follow ? (pointer.y / height - 0.5) * 2 : -0.45 + Math.sin(t * 0.37) * 0.25;
      let lz = 0.75;
      const norm = Math.hypot(lx, ly, lz);
      lx /= norm;
      ly /= norm;
      lz /= norm;

      for (let row = 0; row < rows; row++) {
        const y = ((row + 0.5) * cellHeight - height / 2) / radius;
        for (let col = 0; col < cols; col++) {
          const x = ((col + 0.5) * cellWidth - width / 2) / radius;
          const d = x * x + y * y;
          if (d > 1) {
            const halo = Math.exp(-(Math.sqrt(d) - 1) * 7) * (0.3 + 0.08 * Math.sin(t * 1.6));
            if (halo > 0.05 && (col + row) % 2 === 0) put(col, row, '.', halo);
            continue;
          }
          const z = Math.sqrt(1 - d);
          const churn =
            Math.sin(x * 4.2 + t * 0.9 + Math.sin(y * 3.1 - t * 0.6) * 1.6) * Math.sin(y * 3.7 + z * 2.4 - t * 0.7) * 0.5 + 0.5;
          const light = Math.max(0, x * lx + y * ly + z * lz);
          const rim = Math.pow(1 - z, 3) * 0.5;
          const value = Math.min(0.99, light * (1 - 0.45 * turbulence + churn * 0.45 * turbulence) + rim + 0.06);
          put(col, row, glyph(charset, value), 0.25 + value * 0.75);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
