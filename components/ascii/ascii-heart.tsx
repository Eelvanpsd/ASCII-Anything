'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, hash, orbit, tone } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiHeartProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Beats per minute. Zero keeps the heart still. */
  bpm?: number;
  /** Number of sparks rising around the heart. */
  sparks?: number;
  /** Color of the heart. */
  tint?: string;
  colored?: boolean;
  /** Turn the heart with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** A solid, glossy heart that beats: two quick pulses, then a rest. */
export default function AsciiHeart({
  cellSize = 10,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  bpm = 64,
  sparks = 10,
  tint = '#ee3355',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiHeartProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, time, cellWidth, cellHeight, put } = frame;
      orbit(view.current, frame, speed, interactive, 0.05, 0.8);
      const unit = Math.min(width, height) * 0.4 * size;
      s.begin(frame, unit, 6);
      s.shine = 0.7;
      s.gloss = 26;
      const beat = ((time * bpm) / 60) % 1;
      const pulse = Math.exp(-beat * 9) + 0.6 * Math.exp(-Math.abs(beat - 0.28) * 16);
      s.pose(view.current.yaw, view.current.pitch, 0, 0, 0, 0, 1 + pulse * 0.09);
      s.march(
        (x, y, z) => {
          const X = x * 1.22;
          const Y = y * 1.22 + 0.12;
          const Z = z * 1.22;
          const a = X * X + 2.25 * Z * Z + Y * Y - 1;
          return a * a * a - X * X * Y * Y * Y - 0.1125 * Z * Z * Y * Y * Y;
        },
        1.12,
        tone(tint),
        0.045,
      );
      s.flush(frame, charset, colored, 0.6, 0);
      for (let i = 0; i < sparks; i++) {
        const lap = (time * speed * (0.1 + hash(i, 1) * 0.12) + hash(i, 2)) % 1;
        const angle = hash(i, 3) * Math.PI * 2 + time * speed * 0.3;
        const col = Math.round((width / 2 + Math.cos(angle) * unit * (1.15 + hash(i, 4) * 0.7)) / cellWidth);
        const row = Math.round((height / 2 + unit * (1 - lap * 2.2)) / cellHeight);
        put(col, row, lap > 0.7 ? '.' : hash(i, 5) > 0.5 ? '+' : '*', Math.sin(lap * Math.PI) * 0.8, colored ? tint : undefined);
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label="A beating heart" className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
