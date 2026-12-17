'use client';

import { useRef, type CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiRadarProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Number of contacts on the screen. */
  blips?: number;
  /** Number of range rings. */
  rings?: number;
  /** Color of the contacts. */
  accent?: string;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Blip = { angle: number; range: number };
const TURN = Math.PI * 2;

/** A radar screen. The sweep leaves a fading wake and lights up contacts as it passes. */
export default function AsciiRadar({
  cellSize = 11,
  charset = CHARSETS.standard,
  speed = 1,
  blips = 7,
  rings = 4,
  accent = '#f0b03f',
  color,
  className,
  style,
}: AsciiRadarProps) {
  const state = useRef({ list: [] as Blip[] });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, put }) => {
      const s = state.current;
      while (s.list.length < blips) s.list.push({ angle: Math.random() * TURN, range: 0.2 + Math.random() * 0.7 });
      s.list.length = blips;

      const sweep = (time * speed * 1.4) % TURN;
      const reach = Math.min(width, height) * 0.46;
      const cx = width / 2;
      const cy = height / 2;
      const marks = new Map<number, number>();

      for (const blip of s.list) {
        const wake = (sweep - blip.angle + TURN) % TURN;
        // Move a contact while the wake has fully faded, so it never jumps on screen.
        if (wake > TURN * 0.94) {
          blip.angle = (blip.angle + 0.5 + Math.random() * 2) % TURN;
          blip.range = 0.2 + Math.random() * 0.7;
          continue;
        }
        const col = Math.floor((cx + Math.cos(blip.angle) * blip.range * reach) / cellWidth);
        const row = Math.floor((cy + Math.sin(blip.angle) * blip.range * reach) / cellHeight);
        marks.set(row * cols + col, Math.exp(-wake * 0.9));
      }

      for (let row = 0; row < rows; row++) {
        const dy = (row + 0.5) * cellHeight - cy;
        for (let col = 0; col < cols; col++) {
          const mark = marks.get(row * cols + col);
          if (mark !== undefined) {
            put(col, row, '@', 0.15 + mark * 0.85, accent);
            continue;
          }
          const dx = (col + 0.5) * cellWidth - cx;
          const r = Math.hypot(dx, dy) / reach;
          if (r > 1.02) continue;
          const wake = (sweep - Math.atan2(dy, dx) + TURN * 2) % TURN;
          const glow = Math.exp(-wake * 1.7) * Math.min(1, r * 8);
          const ring = Math.abs(r * rings - Math.round(r * rings)) * (reach / rings) < cellHeight * 0.45 && r > 0.1;

          if (glow > 0.12) put(col, row, glyph(charset, Math.min(0.99, glow)), 0.2 + glow * 0.8);
          else if (ring) put(col, row, ':', 0.4);
          else if (Math.abs(dy) < cellHeight / 2) put(col, row, '-', 0.2);
          else if (Math.abs(dx) < cellWidth / 2) put(col, row, '|', 0.2);
          else if ((col + row * 2) % 4 === 0 && row % 2 === 0) put(col, row, '.', 0.12);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
