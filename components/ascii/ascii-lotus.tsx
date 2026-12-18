'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, orbit, tone } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiLotusProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Petals in each ring. */
  petals?: number;
  /** Rings of petals. */
  layers?: number;
  /** How far the flower is open, from 0 to 1. */
  open?: number;
  /** Let the flower slowly open and close. */
  breathe?: boolean;
  /** Color of the petal tips. */
  tint?: string;
  /** Color of the heart of the flower. */
  accent?: string;
  /** Color of the leaf the flower rests on. */
  leaf?: string;
  colored?: boolean;
  /** Turn the flower with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const TAU = Math.PI * 2;
const PALE = [255, 244, 248] as const;
const WATER = [120, 170, 200] as const;

/** A lotus on the water: rings of cupped petals around a golden heart, opening and closing as it breathes. */
export default function AsciiLotus({
  cellSize = 8,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  petals = 8,
  layers = 3,
  open = 0.8,
  breathe = true,
  tint = '#f2619c',
  accent = '#f6c445',
  leaf = '#2f8f5b',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiLotusProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0.6 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, time } = frame;
      orbit(view.current, frame, speed, interactive, 0.62, 0.3);
      s.begin(frame, Math.min(width, height) * 0.4 * size, 7);
      s.shine = 0.12;
      s.ambient = 0.46;
      s.pose(view.current.yaw, view.current.pitch);
      const tip = tone(tint);
      const green = tone(leaf);
      const t = time * speed;
      const amount = Math.max(0, Math.min(1, open)) * (breathe ? 0.78 + 0.22 * Math.sin(t * 0.6) : 1);
      const rings = Math.max(1, Math.round(layers));
      const count = Math.max(3, Math.round(petals));
      const lift = -0.3;

      // The leaf under the flower, with a notch cut out of it.
      s.surface(
        (u, v, out) => {
          const a = 0.25 + u * (TAU - 0.5);
          out[0] = v * 1.25 * Math.cos(a);
          out[1] = lift - 0.02 + 0.03 * Math.sin(a * 5) * v;
          out[2] = v * 1.25 * Math.sin(a);
        },
        s.steps(TAU * 1.25),
        s.steps(1.25),
        green,
        (u, v, ink) => blend(green, PALE, Math.abs(Math.sin(u * 22)) > 0.97 ? 0.35 : 0, ink),
      );

      for (let k = 0; k < rings; k++) {
        const inner = rings > 1 ? k / (rings - 1) : 0;
        // Outer rings lie almost flat, inner rings stand up around the heart.
        const lean = (1.32 - 0.92 * inner) * (0.3 + 0.7 * amount) + (1 - amount) * 0.05;
        const length = 1 - 0.2 * inner;
        const wide = 0.36 * length;
        const cos = Math.cos(lean);
        const sin = Math.sin(lean);
        for (let i = 0; i < count; i++) {
          const a = ((i + (k % 2) * 0.5) / count) * TAU;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          s.surface(
            (u, v, out) => {
              const along = u * length;
              const side = (v - 0.5) * 2;
              const across = side * wide * Math.sin(Math.PI * Math.pow(u, 0.62));
              // Each petal is cupped across its width and curls in at the tip.
              const cup = side * side * 0.13 * length + 0.22 * length * u * u;
              const r = 0.1 + along * sin - cup * cos;
              out[0] = r * ca - across * sa;
              out[1] = lift + along * cos + cup * sin;
              out[2] = r * sa + across * ca;
            },
            s.steps(length),
            s.steps(wide * 2),
            tip,
            (u, v, ink) => blend(PALE, tip, Math.pow(u, 1.3) * 0.95 + Math.abs(v - 0.5) * 0.25, ink),
          );
        }
      }
      s.shine = 0.4;
      s.sphere(0, lift + 0.12, 0, 0.17, tone(accent), (nx, ny, nz) => (Math.sin(nx * 22) * Math.sin(nz * 22) > 0.2 ? 0.6 : 1));

      // Rings spreading over the water.
      for (let j = 0; j < 3; j++) {
        const phase = (t * 0.22 + j / 3) % 1;
        const radius = 1.3 + phase * 1.5;
        const dots = s.steps(TAU * radius);
        for (let i = 0; i < dots; i++) {
          const a = (i / dots) * TAU;
          s.glow(radius * Math.cos(a), lift - 0.03, radius * Math.sin(a), WATER, (1 - phase) * 0.5, i % 3 ? '-' : '~');
        }
      }
      s.flush(frame, charset, colored, 0.5, 0.1);
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label="A lotus flower" className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
