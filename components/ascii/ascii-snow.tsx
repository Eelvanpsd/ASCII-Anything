'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiSnowProps = {
  cellSize?: number;
  /** Characters from far flakes to near ones. */
  charset?: string;
  speed?: number;
  /** Flakes per hundred cells. */
  density?: number;
  /** Steady sideways drift. Negative values blow left. */
  wind?: number;
  /** Let the pointer blow the flakes sideways. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Flake = { x: number; y: number; depth: number; phase: number };

/** Snowfall in three depths. Near flakes are larger, brighter and faster. */
export default function AsciiSnow({
  cellSize = 12,
  charset = '.·+*',
  speed = 1,
  density = 3,
  wind = 0.3,
  interactive = true,
  color,
  className,
  style,
}: AsciiSnowProps) {
  const state = useRef({ flakes: [] as Flake[], cells: 0, gust: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, time, delta, pointer, put }) => {
      const s = state.current;
      const wanted = Math.round((cols * rows * density) / 100);
      if (s.cells !== cols * rows || s.flakes.length !== wanted) {
        s.cells = cols * rows;
        s.flakes = Array.from({ length: wanted }, () => ({
          x: Math.random() * cols,
          y: Math.random() * rows,
          depth: Math.random(),
          phase: Math.random() * 6.28,
        }));
      }

      const target = interactive && pointer.active ? (pointer.col / cols - 0.5) * 14 : 0;
      s.gust += (target - s.gust) * Math.min(1, delta * 2);

      for (const flake of s.flakes) {
        const pace = (1.5 + flake.depth * 5) * speed;
        flake.y += pace * delta;
        flake.x += (Math.sin(time * 1.3 + flake.phase) * 1.2 + (wind * 4 + s.gust) * (0.4 + flake.depth)) * delta;
        if (flake.y >= rows) {
          flake.y -= rows;
          flake.x = Math.random() * cols;
        }
        if (flake.x < 0) flake.x += cols;
        else if (flake.x >= cols) flake.x -= cols;
        put(
          Math.floor(flake.x),
          Math.floor(flake.y),
          charset[Math.min(charset.length - 1, Math.floor(flake.depth * charset.length))],
          0.25 + flake.depth * 0.75,
        );
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
