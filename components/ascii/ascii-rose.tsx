'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, orbit, tone, type Ink } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiRoseProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** How far the petals have opened, from a bud at 0 to a full bloom at 1. */
  bloom?: number;
  /** Draw the stem and its leaves. */
  stem?: boolean;
  /** Color of the petals. */
  tint?: string;
  /** Color of the stem and leaves. */
  leaf?: string;
  /** Paint in the tints. Turn it off for a one color rose. */
  colored?: boolean;
  /** Turn the rose with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const TAU = Math.PI * 2;
const WHITE = [255, 235, 240] as const;

/** A rose in three dimensions: a spiral of petals around a bud, on a stem with two leaves. */
export default function AsciiRose({
  cellSize = 8,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  bloom = 1,
  stem = true,
  tint = '#e0284f',
  leaf = '#3c9a52',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiRoseProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0.6 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, time } = frame;
      orbit(view.current, frame, speed, interactive, 0.9, 0.45);
      s.begin(frame, Math.min(width, height) * (stem ? 0.3 : 0.42) * size, 7);
      s.shine = 0.1;
      s.ambient = 0.3;
      s.pose(view.current.yaw, view.current.pitch, Math.sin(time * speed * 0.8) * 0.05);

      const petal = tone(tint);
      const deep: Ink = [petal[0] * 0.38, petal[1] * 0.3, petal[2] * 0.36];
      const green = tone(leaf);
      const dark: Ink = [green[0] * 0.5, green[1] * 0.55, green[2] * 0.5];
      // The model turns around this height, so the whole flower stays in the middle of the canvas.
      const pivot = stem ? -0.5 : 0.38;
      const open = 0.62 + 0.38 * Math.max(0, Math.min(1, bloom));

      s.surface(
        (u, v, out) => {
          const theta = -TAU + u * 17 * Math.PI;
          const phi = (Math.PI / 2) * Math.exp(-theta / (8 * Math.PI)) * open;
          const wrap = (((3.6 * theta) % TAU) + TAU) % TAU;
          const edge = 1 - 0.5 * ((5 / 4) * (1 - wrap / Math.PI) ** 2 - 0.25) ** 2;
          const curl = 1.95653 * v * v * (1.27689 * v - 1) ** 2 * Math.sin(phi);
          const r = edge * (v * Math.sin(phi) + curl * Math.cos(phi));
          out[0] = r * Math.sin(theta);
          out[1] = edge * (v * Math.cos(phi) - curl * Math.sin(phi)) - pivot;
          out[2] = r * Math.cos(theta);
        },
        Math.min(1500, s.steps(22)),
        Math.min(40, s.steps(1)),
        petal,
        (u, v, ink) => {
          blend(deep, petal, 0.15 + 0.85 * v - u * 0.15, ink);
          // The rim of every petal catches the light.
          if (v > 0.86) blend(ink, WHITE, (v - 0.86) * 2.6, ink);
        },
      );

      if (stem) {
        const bend = (t: number) => 0.14 * Math.sin(t * 2.4);
        s.surface(
          (u, v, out) => {
            const a = v * TAU;
            out[0] = bend(u) + 0.045 * Math.cos(a);
            out[1] = 0.04 - u * 1.85 - pivot;
            out[2] = 0.045 * Math.sin(a);
          },
          s.steps(1.85),
          8,
          green,
        );
        // The cup of green sepals under the petals.
        s.surface(
          (u, v, out) => {
            const a = u * TAU;
            const r = (0.05 + 0.3 * v) * (0.7 + 0.3 * Math.cos(5 * a));
            out[0] = r * Math.cos(a);
            out[1] = -0.04 + 0.22 * v * v - pivot;
            out[2] = r * Math.sin(a);
          },
          s.steps(1.6),
          s.steps(0.35),
          green,
        );
        for (const [at, angle, length] of [[0.42, 0.6, 0.85], [0.68, 3.5, 0.7]]) {
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          s.surface(
            (u, v, out) => {
              const along = u * length;
              const across = (v - 0.5) * 0.62 * length * Math.sin(Math.PI * Math.pow(u, 0.7));
              out[0] = bend(at) + cos * along - sin * across;
              out[1] = 0.04 - at * 1.85 + along * 0.55 - along * along * 0.6 + Math.abs(across) * 0.35 - pivot;
              out[2] = sin * along + cos * across;
            },
            s.steps(length),
            s.steps(length * 0.6),
            green,
            (u, v, ink) => blend(green, dark, Math.abs(v - 0.5) < 0.06 ? 0.8 : 0.1, ink),
          );
        }
      }
      s.flush(frame, charset, colored, 0.5, 0.04);
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label="A rose" className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
