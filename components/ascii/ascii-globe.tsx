'use client';

import type { CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiGlobeProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Axis tilt in radians. */
  tilt?: number;
  /** Draw latitude and longitude lines over the sea. */
  graticule?: boolean;
  /** Turn the globe with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const GRID = Math.PI / 9;

/** A lit, spinning planet. Land is dense characters, the sea is a faint dot grid. */
export default function AsciiGlobe({
  cellSize = 10,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  tilt = 0.35,
  graticule = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiGlobeProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, pointer, put }) => {
      const radius = Math.min(width, height) * 0.43 * size;
      const follow = interactive && pointer.active;
      const spin = time * speed * 0.5 + (follow ? (pointer.x / width - 0.5) * 3 : 0);
      const lean = tilt + (follow ? (pointer.y / height - 0.5) * 0.8 : 0);
      const cosT = Math.cos(lean);
      const sinT = Math.sin(lean);
      const cosS = Math.cos(spin);
      const sinS = Math.sin(spin);

      for (let row = 0; row < rows; row++) {
        const y = ((row + 0.5) * cellHeight - height / 2) / radius;
        for (let col = 0; col < cols; col++) {
          const x = ((col + 0.5) * cellWidth - width / 2) / radius;
          const d = x * x + y * y;
          if (d > 1) {
            if (d < 1.16 && (col + row) % 2 === 0) put(col, row, '.', (1.16 - d) * 2.2);
            continue;
          }
          const z = Math.sqrt(1 - d);
          const ty = y * cosT - z * sinT;
          const tz = y * sinT + z * cosT;
          const px = x * cosS + tz * sinS;
          const pz = tz * cosS - x * sinS;

          const land =
            Math.sin(px * 3.1 + 1.3) * Math.sin(ty * 2.7 + 0.4) +
            Math.sin(pz * 3.7 + 2.1) * Math.sin(px * 1.9) +
            Math.sin((ty + pz) * 4.3) * 0.6 +
            Math.sin((px - ty) * 6.1 + 1) * 0.35;
          const light = Math.max(0, -x * 0.45 - y * 0.45 + z * 0.77);

          if (land > 0.28) {
            put(col, row, glyph(charset, 0.3 + light * 0.69), 0.4 + light * 0.6);
          } else if (graticule) {
            const lat = Math.asin(Math.max(-1, Math.min(1, ty))) / GRID;
            const lon = Math.atan2(px, pz) / GRID;
            const onLine = Math.abs(lat - Math.round(lat)) < 0.07 || Math.abs(lon - Math.round(lon)) < 0.07 / Math.max(0.2, Math.sqrt(1 - ty * ty));
            if (onLine) put(col, row, ':', 0.16 + light * 0.3);
            else if ((col + row) % 2 === 0) put(col, row, '.', 0.08 + light * 0.2);
          } else if ((col + row) % 2 === 0) {
            put(col, row, '.', 0.08 + light * 0.25);
          }
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
