'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, orbit, tone } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiShellProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Number of whorls. */
  turns?: number;
  /** How far the spiral is pulled out along its axis. Zero gives a flat nautilus, higher values a pointed snail shell. */
  spire?: number;
  /** The shell color and the color of its growth bands. */
  tint?: string;
  accent?: string;
  colored?: boolean;
  /** Turn the shell with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const TAU = Math.PI * 2;
const GROWTH = 0.1;

/** A seashell grown from a logarithmic spiral, with ribs, growth bands and an open mouth you can look into. */
export default function AsciiShell({
  cellSize = 10,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  turns = 4.5,
  spire = 1.5,
  tint = '#f2d9b8',
  accent = '#c9713f',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiShellProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0.2 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height } = frame;
      orbit(view.current, frame, speed, interactive, 0.2, 0.5);
      s.begin(frame, Math.min(width, height) * (0.56 - Math.min(0.2, spire * 0.09)) * size, 6);
      s.shine = 0.25;
      s.ambient = 0.28;
      // The shell stands on its mouth with the tip up, leans a little and turns around its own axis.
      s.pose(0.3, Math.PI / 2 + view.current.pitch, view.current.yaw);
      const a = tone(tint);
      const b = tone(accent);
      const end = turns * TAU;
      s.surface(
        (u, v, out) => {
          const theta = u * end;
          const grow = Math.exp(GROWTH * (theta - end));
          const around = v * TAU;
          const tube = 0.44 * (1 + 0.025 * Math.sin(theta * 14));
          const reach = grow * (0.5 + tube * Math.cos(around));
          out[0] = reach * Math.cos(theta);
          out[1] = reach * Math.sin(theta);
          out[2] = grow * tube * Math.sin(around) * 0.92 + spire * (grow - 0.5);
        },
        Math.min(1400, s.steps(10)),
        s.steps(TAU * 0.44),
        a,
        (u, v, ink) => blend(a, b, 0.8 * Math.pow(0.5 + 0.5 * Math.sin(u * end * 4), 4), ink),
      );
      s.flush(frame, charset, colored, 0.5, 0.07);
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label="A seashell" className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
