'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiMeteorsProps = {
  cellSize?: number;
  /** Meteors on screen at once. */
  count?: number;
  speed?: number;
  /** Length of a tail, in characters. */
  length?: number;
  /** Side the meteors fall toward. */
  direction?: 'left' | 'right';
  /** Share of cells that hold a star, from 0 to 1. */
  stars?: number;
  /** Color of the meteor heads. */
  accent?: string;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Meteor = { x: number; y: number; pace: number; size: number; wait: number };

function hash(a: number, b: number) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Meteors streak across a field of twinkling stars, each with a tail of slashes. */
export default function AsciiMeteors({
  cellSize = 11,
  count = 12,
  speed = 1,
  length = 12,
  direction = 'left',
  stars = 0.035,
  accent = '#f0b03f',
  color,
  className,
  style,
}: AsciiMeteorsProps) {
  const state = useRef({ list: [] as Meteor[] });

  const ref = useAsciiCanvas(
    ({ cols, rows, time, delta, put }) => {
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      const side = direction === 'left' ? -1 : 1;
      const tail = direction === 'left' ? '/' : '\\';

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const seed = hash(col, row);
          if (seed > stars) continue;
          const twinkle = 0.5 + 0.5 * Math.sin(time * (0.6 + seed * 40) + seed * 900);
          put(col, row, twinkle > 0.85 ? '+' : '.', 0.12 + twinkle * 0.4);
        }
      }

      const spawn = (meteor: Meteor, fresh: boolean) => {
        // Enter from the top edge or from the side the meteors come from.
        const along = Math.random() * (cols + rows);
        meteor.x = along < cols ? along + (side < 0 ? rows * 0.4 : -rows * 0.4) : side < 0 ? cols + 2 : -2;
        meteor.y = along < cols ? -2 : along - cols;
        meteor.pace = 16 + Math.random() * 22;
        meteor.size = 0.6 + Math.random() * 0.8;
        meteor.wait = fresh ? Math.random() * 3 : Math.random() * 2.5;
      };
      while (s.list.length < count) {
        const meteor = { x: 0, y: 0, pace: 0, size: 1, wait: 0 };
        spawn(meteor, true);
        s.list.push(meteor);
      }
      s.list.length = Math.max(0, Math.round(count));

      for (const meteor of s.list) {
        if ((meteor.wait -= dt * speed) > 0) continue;
        const step = meteor.pace * speed * dt;
        meteor.x += side * step;
        meteor.y += step;
        const reach = Math.round(length * meteor.size);
        const col = Math.round(meteor.x);
        const row = Math.round(meteor.y);
        for (let k = reach; k >= 1; k--) put(col - side * k, row - k, tail, Math.pow(1 - k / (reach + 1), 1.3));
        put(col, row, meteor.size > 1 ? '@' : '*', 1, accent);
        if (row - reach > rows || col + reach < 0 || col - reach > cols) spawn(meteor, false);
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
