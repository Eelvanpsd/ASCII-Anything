'use client';

import type { CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiPlasmaProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size of the blobs. Higher values zoom out. */
  scale?: number;
  /** Tint each character by its value, around the hue below. */
  colored?: boolean;
  /** Base hue in degrees, used when colored is on. */
  hue?: number;
  /** Add a source that follows the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const TINTS = 24;

/** The demoscene plasma: four sine sources summed into one field. */
export default function AsciiPlasma({
  cellSize = 12,
  charset = CHARSETS.standard,
  speed = 1,
  scale = 1,
  colored = false,
  hue = 200,
  interactive = true,
  color,
  className,
  style,
}: AsciiPlasmaProps) {
  const tints = Array.from({ length: TINTS }, (_, i) => `hsl(${(hue + (i / TINTS) * 140) % 360} 85% ${52 + (i / TINTS) * 22}%)`);

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, height, time, pointer, put }) => {
      const t = time * speed;
      const unit = (4 * scale) / height;
      const px = pointer.x * unit;
      const py = pointer.y * unit;
      const follow = interactive && pointer.active;

      for (let row = 0; row < rows; row++) {
        const y = row * cellHeight * unit;
        for (let col = 0; col < cols; col++) {
          const x = col * cellWidth * unit;
          let v =
            Math.sin(x * 1.3 + t) +
            Math.sin(y * 1.7 - t * 1.3) +
            Math.sin((x + y) * 1.1 + t * 0.7) +
            Math.sin(Math.hypot(x - 2 - Math.sin(t * 0.5) * 2, y - 2 - Math.cos(t * 0.4) * 2) * 2.2);
          if (follow) v += Math.sin(Math.hypot(x - px, y - py) * 3 - t * 3) * 1.2;
          const value = 0.5 + 0.5 * Math.sin(v * 1.4);
          if (value < 0.1) continue;
          put(col, row, glyph(charset, value * 0.999), 0.3 + value * 0.7, colored ? tints[Math.floor(value * (TINTS - 1))] : undefined);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
