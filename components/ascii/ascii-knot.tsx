'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, orbit, tone } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiKnotProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Times the rope goes around the ring. */
  p?: number;
  /** Times the rope goes through the hole. */
  q?: number;
  /** Thickness of the rope. */
  thickness?: number;
  /** The two colors that run along the rope. */
  tint?: string;
  accent?: string;
  colored?: boolean;
  /** Turn the knot with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const TAU = Math.PI * 2;

/** A torus knot: one thick rope wound around a ring, shaded and turning in space. */
export default function AsciiKnot({
  cellSize = 10,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  p = 2,
  q = 3,
  thickness = 0.17,
  tint = '#f0b03f',
  accent = '#e8544e',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiKnotProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0.4 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, time } = frame;
      // The knot spins around its own axis and only rocks from side to side, so it always reads as a knot.
      orbit(view.current, frame, 0, interactive, 0.25);
      if (!(interactive && frame.pointer.active)) view.current.yaw += (Math.sin(time * speed * 0.5) * 0.6 - view.current.yaw) * Math.min(1, frame.delta * 3);
      s.begin(frame, Math.min(width, height) * 0.4 * size, 6);
      s.shine = 0.45;
      s.pose(view.current.yaw, view.current.pitch, time * speed * 0.45);
      const a = tone(tint);
      const b = tone(accent);
      const scale = 0.84 / 3;
      s.surface(
        (u, v, out) => {
          const t = u * TAU;
          const ring = 2 + Math.cos(q * t);
          const cp = Math.cos(p * t);
          const sp = Math.sin(p * t);
          // The direction the rope runs in, and two directions across it.
          const tx = -q * Math.sin(q * t) * cp - p * ring * sp;
          const ty = -q * Math.sin(q * t) * sp + p * ring * cp;
          const tz = q * Math.cos(q * t);
          const flat = Math.hypot(tx, ty) || 1;
          const full = Math.hypot(tx, ty, tz);
          const ax = ty / flat;
          const ay = -tx / flat;
          const bx = (ty / full) * 0 - (tz / full) * ay;
          const by = (tz / full) * ax;
          const bz = (tx / full) * ay - (ty / full) * ax;
          const c = Math.cos(v * TAU) * thickness;
          const d = Math.sin(v * TAU) * thickness;
          out[0] = ring * cp * scale + ax * c + bx * d;
          out[1] = ring * sp * scale + ay * c + by * d;
          out[2] = Math.sin(q * t) * scale + bz * d;
        },
        Math.min(1400, s.steps(TAU * Math.hypot(2 * p, q) * scale)),
        Math.max(8, s.steps(TAU * thickness)),
        a,
        (u, v, ink) => blend(a, b, 0.5 + 0.5 * Math.sin(u * TAU * 2 + time * speed), ink),
      );
      s.flush(frame, charset, colored, 0.5, 0.1);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
