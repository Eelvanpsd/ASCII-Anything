'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, orbit, shadow, tone } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiLatheShape = 'vase' | 'goblet' | 'pawn' | 'bottle' | 'bowl';

export type AsciiLatheProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** One of the built in shapes. */
  shape?: AsciiLatheShape;
  /** Your own outline, as radius and height pairs from the bottom up. Heights run from -1 to 1. Replaces `shape`. */
  profile?: [number, number][];
  /** Painted bands around the body. */
  bands?: number;
  /** Color of the body and of the bands. */
  tint?: string;
  accent?: string;
  colored?: boolean;
  /** Turn the object with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const SHAPES: Record<AsciiLatheShape, [number, number][]> = {
  vase: [[0, -1], [0.36, -1], [0.5, -0.86], [0.63, -0.4], [0.55, 0.1], [0.3, 0.5], [0.24, 0.72], [0.36, 1], [0.3, 1], [0.18, 0.7], [0, 0.6]],
  goblet: [[0, -1], [0.42, -1], [0.44, -0.94], [0.1, -0.86], [0.07, -0.3], [0.12, -0.1], [0.5, 0.25], [0.56, 0.7], [0.54, 1], [0.5, 1], [0.5, 0.7], [0.4, 0.3], [0, 0.1]],
  pawn: [[0, -1], [0.5, -1], [0.52, -0.85], [0.36, -0.75], [0.24, -0.45], [0.17, 0], [0.3, 0.1], [0.32, 0.18], [0.16, 0.26], [0.25, 0.42], [0.3, 0.62], [0.25, 0.84], [0.12, 0.96], [0, 1]],
  bottle: [[0, -1], [0.4, -1], [0.42, -0.9], [0.42, 0.1], [0.36, 0.35], [0.15, 0.55], [0.13, 0.9], [0.17, 0.92], [0.17, 1], [0.1, 1], [0, 0.98]],
  bowl: [[0, -0.5], [0.25, -0.5], [0.3, -0.42], [0.75, -0.05], [0.95, 0.4], [0.9, 0.42], [0.7, 0], [0.2, -0.3], [0, -0.32]],
};

const TAU = Math.PI * 2;

/** An object turned on a lathe: an outline spun around its axis into a vase, a goblet, a chess pawn, a bottle or a bowl. */
export default function AsciiLathe({
  cellSize = 9,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  shape = 'vase',
  profile,
  bands = 3,
  tint = '#e9e2d3',
  accent = '#3f6fd0',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiLatheProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0.3 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height } = frame;
      orbit(view.current, frame, speed, interactive, 0.32, 0.6);
      const unit = Math.min(width, height) * 0.36 * size;
      s.begin(frame, unit, 7);
      s.shine = 0.5;
      s.gloss = 28;
      s.pose(view.current.yaw, view.current.pitch);
      const line = profile && profile.length > 1 ? profile : (SHAPES[shape] ?? SHAPES.vase);
      const last = line.length - 1;
      let widest = 0;
      let length = 0;
      for (let i = 0; i <= last; i++) {
        widest = Math.max(widest, line[i][0]);
        if (i > 0) length += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      }
      const body = tone(tint);
      const paint = tone(accent);
      s.surface(
        (u, v, out) => {
          // A smooth curve through the outline points.
          const at = v * last;
          const i = Math.min(last - 1, Math.floor(at));
          const f = at - i;
          const a = line[Math.max(0, i - 1)];
          const b = line[i];
          const c = line[i + 1];
          const d = line[Math.min(last, i + 2)];
          const spline = (k: number) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f);
          const r = Math.max(0, spline(0));
          out[0] = r * Math.cos(u * TAU);
          out[1] = spline(1);
          out[2] = r * Math.sin(u * TAU);
        },
        s.steps(TAU * widest),
        s.steps(length),
        body,
        bands > 0
          ? (u, v, ink) => {
              const stripe = Math.abs(((v * 0.62 * (bands * 2 + 1) + 0.5) % 2) - 1) < 0.22 && v < 0.62;
              const dash = stripe || (v > 0.2 && v < 0.24 && Math.sin(u * TAU * 12) > 0);
              blend(body, paint, dash ? 1 : 0, ink);
            }
          : undefined,
      );
      s.flush(frame, charset, colored, 0.55, 0.15);
      shadow(frame, width / 2, height / 2 + unit * 1.1, unit * (widest + 0.25), 0.45);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
