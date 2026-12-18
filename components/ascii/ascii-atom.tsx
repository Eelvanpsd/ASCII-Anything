'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, hash, orbit, tone } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiAtomProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Number of orbits, each with one electron. */
  orbits?: number;
  /** Length of the trail behind each electron. */
  trail?: number;
  /** Colors of the nucleus and of the electrons. */
  tint?: string;
  accent?: string;
  colored?: boolean;
  /** Turn the atom with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const TAU = Math.PI * 2;
const PALE = [200, 205, 215] as const;

/** The classic picture of an atom: a nucleus of packed balls with electrons racing around it on tilted orbits. */
export default function AsciiAtom({
  cellSize = 9,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  orbits = 3,
  trail = 0.9,
  tint = '#e8544e',
  accent = '#6ad1ff',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiAtomProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0.2 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, time } = frame;
      orbit(view.current, frame, speed, interactive, 0.15, 0.3);
      s.begin(frame, Math.min(width, height) * 0.42 * size, 6);
      s.shine = 0.5;
      s.pose(view.current.yaw, view.current.pitch);
      const hot = tone(tint);
      const cool = tone(accent);
      const t = time * speed;
      for (let i = 0; i < 9; i++) {
        const a = hash(i, 1) * TAU;
        const up = hash(i, 2) * 2 - 1;
        const flat = Math.sqrt(1 - up * up);
        const far = i === 0 ? 0 : 0.15;
        s.sphere(Math.cos(a) * flat * far, up * far, Math.sin(a) * flat * far, 0.13, i % 2 ? hot : PALE);
      }
      const count = Math.max(1, Math.round(orbits));
      for (let i = 0; i < count; i++) {
        // Every orbit is the same ring, leaned over and turned to its own angle.
        const turn = (i / count) * Math.PI;
        const ct = Math.cos(turn);
        const st = Math.sin(turn);
        const place = (a: number, out: number[]) => {
          const x = Math.cos(a);
          const y = Math.sin(a) * 0.36;
          out[0] = (x * ct - y * st) * 0.98;
          out[1] = (x * st + y * ct) * 0.98;
          out[2] = Math.sin(a) * 0.93 * 0.98;
        };
        const p = [0, 0, 0];
        const dots = s.steps(TAU);
        const at = t * (1.7 + i * 0.35) + i * 2.1;
        for (let k = 0; k < dots; k++) {
          const a = (k / dots) * TAU;
          place(a, p);
          const behind = (((at - a) % TAU) + TAU) % TAU;
          const lit = behind < trail * 2 ? 1 - behind / (trail * 2) : 0;
          s.glow(p[0], p[1], p[2], lit > 0 ? cool : PALE, 0.42 + lit * 0.58);
        }
        place(at, p);
        s.sphere(p[0], p[1], p[2], 0.095, cool);
      }
      s.flush(frame, charset, colored, 0.5, 0);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
