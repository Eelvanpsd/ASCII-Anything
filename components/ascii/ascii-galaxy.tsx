'use client';

import type { CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiGalaxyProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Number of spiral arms. */
  arms?: number;
  /** How tightly the arms wind. */
  twist?: number;
  /** Size relative to the canvas. */
  size?: number;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** A tilted spiral galaxy with a bright core and twinkling field stars. */
export default function AsciiGalaxy({
  cellSize = 11,
  charset = CHARSETS.standard,
  speed = 1,
  arms = 2,
  twist = 5,
  size = 1,
  color,
  className,
  style,
}: AsciiGalaxyProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, put }) => {
      const t = time * speed;
      const unit = 1 / (Math.min(width, height * 1.6) * 0.5 * size);

      for (let row = 0; row < rows; row++) {
        const y = ((row + 0.5) * cellHeight - height / 2) * unit * 1.6;
        for (let col = 0; col < cols; col++) {
          const x = ((col + 0.5) * cellWidth - width / 2) * unit;
          const r = Math.hypot(x, y);
          const angle = Math.atan2(y, x);
          const arm = 0.5 + 0.5 * Math.cos(angle * arms - Math.log(r + 0.04) * twist + t * 0.5);
          const dust = hash(col, row);
          let value = Math.exp(-r * r * 26) * 1.4 + arm * arm * Math.exp(-r * 1.7) * Math.min(1, r * 8) * (0.75 + dust * 0.5) * 1.15;
          if (dust > 0.975) value += 0.22 + 0.18 * Math.sin(t * 2 + dust * 400);
          if (value < 0.08) continue;
          put(col, row, glyph(charset, Math.min(0.99, value)), 0.25 + Math.min(1, value) * 0.75);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
