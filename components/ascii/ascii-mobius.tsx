'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, orbit, tone } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiMobiusProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Half twists in the band. One gives a Möbius strip. */
  twists?: number;
  /** Width of the band. */
  band?: number;
  /** The two colors of the stripes that run around the band. */
  tint?: string;
  accent?: string;
  colored?: boolean;
  /** Turn the band with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const TAU = Math.PI * 2;

/** A Möbius strip: a band with a half twist, with stripes that travel around its single side. */
export default function AsciiMobius({
  cellSize = 10,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  twists = 1,
  band = 0.36,
  tint = '#6aa7ff',
  accent = '#f4f1ea',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiMobiusProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0.5 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, time } = frame;
      orbit(view.current, frame, speed, interactive, 0.55, 0.5);
      s.begin(frame, Math.min(width, height) * 0.4 * size, 6);
      s.shine = 0.3;
      s.pose(view.current.yaw, view.current.pitch);
      const a = tone(tint);
      const b = tone(accent);
      const stripes = 14;
      s.surface(
        (u, v, out) => {
          const angle = u * TAU;
          const across = (v - 0.5) * 2 * band;
          const twist = (angle * twists) / 2;
          const reach = 0.82 + across * Math.cos(twist);
          out[0] = reach * Math.cos(angle);
          out[1] = across * Math.sin(twist);
          out[2] = reach * Math.sin(angle);
        },
        s.steps(TAU * 0.95),
        s.steps(band * 2),
        a,
        (u, v, ink) => {
          const stripe = Math.floor(u * stripes * 2 + time * speed * 1.5) % 2 === 0;
          blend(a, b, Math.abs(v - 0.5) > 0.42 ? 1 : stripe ? 0 : 0.55, ink);
        },
      );
      s.flush(frame, charset, colored);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
