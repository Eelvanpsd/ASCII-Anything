'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, orbit, tone } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiButterflyProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Wing beats per second. */
  flap?: number;
  /** Let the butterfly drift around instead of hovering in place. */
  roam?: boolean;
  /** Color of the wings. */
  tint?: string;
  /** Color of the veins, the wing borders and the body. */
  accent?: string;
  colored?: boolean;
  /** Turn the butterfly with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const SPOT = [255, 250, 240] as const;

/** A butterfly seen from above, beating two pairs of patterned wings. */
export default function AsciiButterfly({
  cellSize = 8,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  flap = 1.4,
  roam = true,
  tint = '#f58a1f',
  accent = '#2a2130',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiButterflyProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0.9 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, time } = frame;
      orbit(view.current, frame, speed, interactive, 0.95, 0);
      s.begin(frame, Math.min(width, height) * 0.36 * size, 7);
      s.shine = 0.1;
      s.ambient = 0.45;
      const t = time * speed;
      const beat = Math.sin(t * flap * Math.PI * 2);
      const drift = roam ? 1 : 0;
      s.pose(
        view.current.yaw + drift * Math.sin(t * 0.35) * 0.5,
        view.current.pitch,
        drift * Math.cos(t * 0.35) * 0.18,
        drift * Math.sin(t * 0.31) * 0.3,
        drift * Math.sin(t * 0.47) * 0.12 - beat * 0.05,
      );
      const wing = tone(tint);
      const dark = tone(accent);

      for (const side of [-1, 1]) {
        for (const hind of [0, 1]) {
          // The hind wings follow a moment after the fore wings.
          const lift = 0.12 + 0.95 * Math.pow(0.5 + 0.5 * Math.sin(t * flap * Math.PI * 2 - hind * 0.5), 1.2);
          const cos = Math.cos(lift);
          const sin = Math.sin(lift);
          s.surface(
            (u, v, out) => {
              const angle = hind ? -0.15 - u * 1.2 : -0.12 + u * 1.3;
              const reach = hind
                ? 0.8 * Math.pow(Math.sin(Math.PI * (0.1 + 0.9 * u)), 0.5)
                : 1.08 * Math.pow(Math.sin(Math.PI * (0.14 + 0.86 * u)), 0.55) * (0.72 + 0.28 * Math.sin(Math.PI * u));
              const out2 = v * reach * Math.cos(angle) + 0.04;
              out[0] = side * out2 * cos;
              out[1] = out2 * sin;
              out[2] = -v * reach * Math.sin(angle) + (hind ? 0.08 : -0.04);
            },
            s.steps(1.6),
            s.steps(1.1),
            wing,
            (u, v, ink) => {
              const vein = Math.abs(Math.sin(u * Math.PI * (hind ? 5 : 7))) < 0.13 && v > 0.22;
              const border = v > 0.8;
              const spot = v > 0.86 && v < 0.96 && Math.sin(u * (hind ? 30 : 44)) > 0.45;
              if (spot) blend(SPOT, SPOT, 0, ink);
              else if (border || vein || v < 0.12) blend(dark, wing, 0.08, ink);
              else blend(wing, SPOT, (1 - v) * 0.35, ink);
            },
          );
        }
      }
      for (let i = 0; i < 7; i++) s.sphere(0, 0.02, -0.3 + i * 0.12, i === 0 ? 0.075 : i < 3 ? 0.085 : 0.085 - (i - 2) * 0.012, dark);
      for (const side of [-1, 1]) s.line(side * 0.03, 0.05, -0.35, side * 0.22, 0.16, -0.72, dark, 0.9, side < 0 ? '\\' : '/');
      s.flush(frame, charset, colored, 0.55, 0.08);
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label="A butterfly" className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
