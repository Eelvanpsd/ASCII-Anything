'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiGaugeProps = {
  cellSize?: number;
  /** Value shown. Leave it out to let the gauge wander on its own. */
  value?: number;
  min?: number;
  max?: number;
  /** Words for the zones, from the low end to the high end. */
  zones?: string[];
  /** Colors of the zones, from the low end to the high end. */
  colors?: string[];
  /** Text under the value. */
  label?: string;
  speed?: number;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const ZONES = ['EXTREME FEAR', 'FEAR', 'NEUTRAL', 'GREED', 'EXTREME GREED'];
const COLORS = ['#f85149', '#f26b21', '#f0b03f', '#9bc53d', '#3fb950'];

/** A half circle gauge with colored zones and a needle, like a fear and greed index or a gas meter. */
export default function AsciiGauge({
  cellSize = 11,
  value,
  min = 0,
  max = 100,
  zones = ZONES,
  colors = COLORS,
  label = 'FEAR AND GREED',
  speed = 1,
  color,
  className,
  style,
}: AsciiGaugeProps) {
  const state = useRef({ shown: -1 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, delta, put }) => {
      const s = state.current;
      const t = time * speed;
      const target = value ?? min + (max - min) * (0.5 + 0.32 * Math.sin(t * 0.21) + 0.12 * Math.sin(t * 0.9));
      const want = Math.max(0, Math.min(1, (target - min) / (max - min || 1)));
      // The needle eases toward the value instead of jumping.
      s.shown = s.shown < 0 ? want : s.shown + (want - s.shown) * (1 - Math.exp(-Math.min(delta, 0.05) * 3));

      const ratio = cellHeight / cellWidth;
      // Radius in columns. The dial is as large as the box allows.
      const radius = Math.max(6, Math.min((cols - 4) / 2, (rows - 5) * ratio));
      const cx = cols / 2;
      const cy = Math.min(rows - 4, Math.round((rows - 4 + radius / ratio) / 2));
      const zoneOf = (k: number) => Math.min(colors.length - 1, Math.floor(k * colors.length));

      for (let row = 0; row <= cy; row++) {
        for (let col = 0; col < cols; col++) {
          const dx = col + 0.5 - cx;
          const dy = (cy + 0.5 - row) * ratio;
          const far = Math.hypot(dx, dy) / radius;
          const k = 1 - Math.atan2(dy, dx) / Math.PI;
          // Small ticks sit just inside the band, one at every tenth of the dial.
          if (far < 0.85 && far > 0.79 && Math.abs(k * 10 - Math.round(k * 10)) < 0.012) put(col, row, '.', 0.5);
          if (far > 1 || far < 0.88) continue;
          const lit = k <= s.shown;
          // A thin gap separates the zones.
          const gap = Math.abs(k * colors.length - Math.round(k * colors.length)) < 0.012 && k > 0.02 && k < 0.98;
          if (!gap) put(col, row, lit ? '#' : ':', lit ? 1 : 0.5, colors[zoneOf(k)]);
        }
      }

      const angle = Math.PI * (1 - s.shown);
      const reach = radius * 0.7;
      for (let k = 0; k <= reach; k += 0.5) {
        const col = Math.round(cx + Math.cos(angle) * k - 0.5);
        const row = Math.round(cy - (Math.sin(angle) * k) / ratio);
        const lean = Math.abs(Math.cos(angle));
        put(col, row, k > reach - 1 ? '*' : lean > 0.92 ? '-' : lean < 0.38 ? '|' : Math.cos(angle) > 0 ? '/' : '\\', 0.95);
      }
      put(Math.round(cx - 0.5), cy, 'O', 1);

      const write = (text: string, row: number, alpha: number, ink?: string) => {
        const start = Math.round(cx - text.length / 2);
        for (let i = 0; i < text.length; i++) if (start + i >= 0 && start + i < cols) put(start + i, row, text[i], alpha, ink);
      };
      const zone = zoneOf(Math.min(0.999, s.shown));
      write(String(Math.round(min + (max - min) * s.shown)), cy + 1, 1, colors[zone]);
      write(zones[Math.min(zones.length - 1, Math.floor(Math.min(0.999, s.shown) * zones.length))] ?? '', cy + 2, 0.95, colors[zone]);
      write(label, cy + 3, 0.45);
      const left = String(min);
      const right = String(max);
      for (let i = 0; i < left.length; i++) put(Math.round(cx - radius) + i, cy + 1, left[i], 0.45);
      for (let i = 0; i < right.length; i++) put(Math.round(cx + radius) - right.length + i, cy + 1, right[i], 0.45);
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label={`${label} gauge`} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
