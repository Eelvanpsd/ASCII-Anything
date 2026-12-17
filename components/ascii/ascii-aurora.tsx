'use client';

import { useMemo, type CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiAuroraProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Brightness of the curtains. */
  intensity?: number;
  /** Hex color at the lower edge of a curtain. */
  from?: string;
  /** Hex color at the top of a curtain. */
  to?: string;
  className?: string;
  style?: CSSProperties;
};

const STEPS = 12;
const CURTAINS = 2;

function ramp(from: string, to: string) {
  const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0);
  const a = parse(from);
  const b = parse(to);
  return Array.from(
    { length: STEPS },
    (_, i) => `rgb(${a.map((channel, k) => Math.round(channel + ((b[k] - channel) * i) / (STEPS - 1))).join(' ')})`,
  );
}

/** Northern lights: curtains with a sharp lower edge and rays that fade upward. */
export default function AsciiAurora({
  cellSize = 12,
  charset = CHARSETS.standard,
  speed = 1,
  intensity = 1,
  from = '#5eead4',
  to = '#a78bfa',
  className,
  style,
}: AsciiAuroraProps) {
  const palette = useMemo(() => ramp(from, to), [from, to]);

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, height, time, put }) => {
      const t = time * speed;
      const base = [0, 0];
      const ray = [0, 0];

      for (let col = 0; col < cols; col++) {
        const x = (col * cellWidth) / height;
        for (let i = 0; i < CURTAINS; i++) {
          base[i] = 0.88 - i * 0.34 + 0.1 * Math.sin(x * 1.7 + t * 0.25 + i * 2.1) + 0.05 * Math.sin(x * 4.3 - t * 0.4 + i);
          const beam = 0.5 + 0.5 * Math.sin(x * (13 + i * 6) + t * (0.6 + i * 0.25) + Math.sin(x * 2.3 + t * 0.2 + i) * 2.4);
          ray[i] = beam * beam * beam;
        }
        for (let row = 0; row < rows; row++) {
          const y = row / rows;
          let value = 0;
          let rise = 0;
          for (let i = 0; i < CURTAINS; i++) {
            const d = base[i] - y;
            const glow = (d < 0 ? Math.exp(-(d * d) / 0.0004) : Math.exp(-d / (0.06 + ray[i] * 0.34))) * (0.1 + 0.9 * ray[i]) * (1 - i * 0.15);
            if (glow > value) rise = d;
            value += glow;
          }
          value *= intensity;
          if (value < 0.07) continue;
          const shade = Math.max(0, Math.min(1, rise / 0.34));
          put(col, row, glyph(charset, Math.min(0.99, value)), 0.2 + Math.min(1, value) * 0.8, palette[Math.round(shade * (STEPS - 1))]);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, ...style }} />;
}
