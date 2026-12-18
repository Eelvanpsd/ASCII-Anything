'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, orbit, tone } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiGyroscopeProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Number of rings. */
  rings?: number;
  /** Color of the rings. */
  tint?: string;
  /** Color of the core. */
  accent?: string;
  colored?: boolean;
  /** Turn the gyroscope with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const TAU = Math.PI * 2;

/** Nested rings that each turn on their own axis around a bright core, like a gyroscope or an armillary sphere. */
export default function AsciiGyroscope({
  cellSize = 10,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  rings = 4,
  tint = '#d9dde6',
  accent = '#f0b03f',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiGyroscopeProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0.3 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, time } = frame;
      orbit(view.current, frame, speed, interactive, 0.3, 0.25);
      s.begin(frame, Math.min(width, height) * 0.43 * size, 6);
      s.shine = 0.6;
      s.pose(view.current.yaw, view.current.pitch);
      const metal = tone(tint);
      const count = Math.max(1, Math.round(rings));
      const t = time * speed;
      for (let i = 0; i < count; i++) {
        const radius = 1 - (i * 0.72) / count;
        // Each ring leans on one axis and spins on another, at its own pace.
        const lean = t * (0.5 + i * 0.22) * (i % 2 ? -1 : 1) + i * 1.3;
        const turn = t * 0.35 * (i % 2 ? 1 : -1) + i * 0.8;
        const cl = Math.cos(lean);
        const sl = Math.sin(lean);
        const ct = Math.cos(turn);
        const st = Math.sin(turn);
        s.surface(
          (u, v, out) => {
            const a = u * TAU;
            const c = v * TAU;
            const reach = radius + 0.035 * Math.cos(c);
            const x = reach * Math.cos(a);
            const y0 = 0.085 * Math.sin(c);
            const z0 = reach * Math.sin(a);
            const y = y0 * cl - z0 * sl;
            const z = y0 * sl + z0 * cl;
            out[0] = x * ct + z * st;
            out[1] = y;
            out[2] = -x * st + z * ct;
          },
          s.steps(TAU * radius),
          10,
          metal,
        );
      }
      s.shine = 1;
      s.sphere(0, 0, 0, 0.2 + 0.015 * Math.sin(t * 3), tone(accent));
      s.flush(frame, charset, colored, 0.5, 0.2);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
