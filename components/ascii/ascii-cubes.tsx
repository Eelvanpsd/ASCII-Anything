'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, tone, type Ink } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiCubesProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Blocks along each side of the field. */
  grid?: number;
  /** Space between blocks, as a share of a block. */
  gap?: number;
  /** Height of the wave that runs through the field. */
  wave?: number;
  /** How far blocks rise under the pointer. */
  lift?: number;
  /** Color of the blocks at rest. */
  tint?: string;
  /** Color of the blocks the pointer has raised. */
  accent?: string;
  colored?: boolean;
  /** Raise the blocks under the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** A field of blocks seen from a corner. A slow wave runs through it and the blocks under the pointer rise. */
export default function AsciiCubes({
  cellSize = 9,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  grid = 8,
  gap = 0.3,
  wave = 0.45,
  lift = 0.8,
  tint = '#8f96a8',
  accent = '#f0b03f',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiCubesProps) {
  const stage = useRef<Stage | null>(null);
  const state = useRef({ x: 0, z: 0, power: 0, hit: [0, 0] });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, time, delta, pointer } = frame;
      const st = state.current;
      s.begin(frame, Math.min(width / 3.1, height / 2.5) * size, 9);
      s.shine = 0;
      s.ambient = 0.3;
      s.pose(Math.PI / 4 + Math.sin(time * speed * 0.2) * 0.25, 0.9, 0, 0, -0.1);
      const over = interactive && pointer.active && s.ground(pointer.x, pointer.y, 0.15, st.hit);
      const ease = Math.min(1, delta * 10);
      if (over) {
        st.x += (st.hit[0] - st.x) * ease;
        st.z += (st.hit[1] - st.z) * ease;
      }
      st.power += ((over ? 1 : 0) - st.power) * Math.min(1, delta * 5);

      const count = Math.max(2, Math.round(grid));
      const cell = 2 / count;
      const half = (cell * (1 - gap)) / 2;
      const base = tone(tint);
      const hot = tone(accent);
      const ink: Ink = [0, 0, 0];
      const t = time * speed;
      for (let i = 0; i < count; i++) {
        for (let j = 0; j < count; j++) {
          const x = -1 + (i + 0.5) * cell;
          const z = -1 + (j + 0.5) * cell;
          const swell = 0.5 + 0.5 * Math.sin(t * 1.3 + x * 2.4 + z * 1.7) * Math.cos(t * 0.7 - x * 1.1 + z * 2);
          const near = st.power * Math.exp(-((x - st.x) ** 2 + (z - st.z) ** 2) / 0.16);
          const tall = 0.1 + wave * swell + lift * near;
          blend(base, hot, near * 1.2, ink);
          // Tall blocks have brighter tops, so the wave reads even where the sides are hidden.
          const top = 0.7 + 0.55 * Math.min(1, (tall - 0.1) / (wave + lift * 0.6 + 0.01));
          s.box(x, tall / 2, z, half, tall / 2, half, ink, (u, v, face) => (face !== 2 ? (face === 0 || face === 4 ? 0.62 : 0.42) : u < 0.08 || v < 0.08 || u > 0.92 || v > 0.92 ? top * 0.75 : top));
        }
      }
      s.flush(frame, charset, colored, 0.6, 0);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
