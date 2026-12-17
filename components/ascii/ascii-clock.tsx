'use client';

import type { CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiClockProps = {
  cellSize?: number;
  /** Character the lit segments are filled with. */
  char?: string;
  /** Show the seconds. */
  seconds?: boolean;
  /** Use a 12 hour clock. */
  twelveHour?: boolean;
  /** Show the unlit segments as faint dots. */
  ghost?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

// 3 by 5 pixel digits, one bit per pixel, top row first.
const DIGITS = [
  [7, 5, 5, 5, 7], [2, 6, 2, 2, 7], [7, 1, 7, 4, 7], [7, 1, 7, 1, 7], [5, 5, 7, 1, 1],
  [7, 4, 7, 1, 7], [7, 4, 7, 5, 7], [7, 1, 1, 1, 1], [7, 5, 7, 5, 7], [7, 5, 7, 1, 7],
];

/** The current time in large pixel digits, drawn from characters. */
export default function AsciiClock({
  cellSize = 12,
  char = '#',
  seconds = true,
  twelveHour = false,
  ghost = true,
  color,
  className,
  style,
}: AsciiClockProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, put }) => {
      const now = new Date();
      const hours = twelveHour ? now.getHours() % 12 || 12 : now.getHours();
      const parts = [hours, now.getMinutes(), ...(seconds ? [now.getSeconds()] : [])];
      const text = parts.map((part) => String(part).padStart(2, '0')).join(':');

      // Width in font pixels: 3 per digit, 1 per colon, 1 between glyphs.
      const span = text.length * 4 - 1 - (parts.length - 1) * 2;
      // Pixels are two cells wide to look square, unless the canvas is too narrow for that.
      const square = Math.max(1, Math.round(cellHeight / cellWidth));
      const wide = span * square <= cols * 0.95 ? square : 1;
      const scale = Math.max(1, Math.floor(Math.min((cols * 0.9) / (span * wide), (rows * 0.7) / 5)));
      const pixelW = scale * wide;
      const left = Math.floor((cols - span * pixelW) / 2);
      const top = Math.floor((rows - 5 * scale) / 2);
      const blink = now.getMilliseconds() < 500;

      const pixel = (px: number, py: number, on: boolean) => {
        for (let y = 0; y < scale; y++) {
          for (let x = 0; x < pixelW; x++) {
            if (on) put(left + px * pixelW + x, top + py * scale + y, char, 1);
            else if (ghost && x === 0 && y === 0) put(left + px * pixelW, top + py * scale, '.', 0.16);
          }
        }
      };

      let cursor = 0;
      for (const symbol of text) {
        if (symbol === ':') {
          pixel(cursor, 1, blink);
          pixel(cursor, 3, blink);
          cursor += 2;
          continue;
        }
        const rowsOf = DIGITS[Number(symbol)];
        for (let py = 0; py < 5; py++) {
          for (let px = 0; px < 3; px++) pixel(cursor + px, py, (rowsOf[py] & (4 >> px)) !== 0);
        }
        cursor += 4;
      }
    },
    { cellSize, fps: 10 },
  );

  return <canvas ref={ref} role="img" aria-label="Clock" className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
