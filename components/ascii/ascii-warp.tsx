'use client';

import type { CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiWarpProps = {
  cellSize?: number;
  speed?: number;
  /** Number of streak lanes around the center. */
  density?: number;
  /** Length of each streak. */
  length?: number;
  /** Pull the vanishing point toward the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const STROKES = ['-', '\\', '|', '/'];

function hash(n: number) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

/** Light-speed streaks flying out of a vanishing point. */
export default function AsciiWarp({
  cellSize = 12,
  speed = 1,
  density = 160,
  length = 1,
  interactive = true,
  color,
  className,
  style,
}: AsciiWarpProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, pointer, put }) => {
      const t = time * speed;
      const follow = interactive && pointer.active;
      const cx = width / 2 + (follow ? (pointer.x - width / 2) * 0.4 : 0);
      const cy = height / 2 + (follow ? (pointer.y - height / 2) * 0.4 : 0);
      const reach = Math.hypot(width, height) * 0.6;

      for (let row = 0; row < rows; row++) {
        const dy = (row + 0.5) * cellHeight - cy;
        for (let col = 0; col < cols; col++) {
          const dx = (col + 0.5) * cellWidth - cx;
          const r = Math.hypot(dx, dy) / reach;
          const angle = Math.atan2(dy, dx);
          const lane = Math.floor((angle / (Math.PI * 2) + 0.5) * density);
          const seed = hash(lane + 1);
          const pace = hash(lane + 0.5);
          const progress = (seed * 13 + t * (0.25 + pace * 0.55)) % 1;
          const head = progress * progress * 1.15;
          const tail = (0.05 + progress * 0.34 * (0.4 + pace * 0.6)) * length;
          if (r > head || r < head - tail) continue;
          const k = 1 - (head - r) / tail;
          const sector = ((Math.round(angle / (Math.PI / 4)) % 4) + 4) % 4;
          put(col, row, k > 0.92 ? '*' : STROKES[sector], k * (0.25 + 0.75 * progress));
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
