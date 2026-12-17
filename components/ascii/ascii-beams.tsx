'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiBeamsProps = {
  cellSize?: number;
  /** Beams started per second. */
  rate?: number;
  speed?: number;
  /** Length of a beam, in rows. */
  length?: number;
  /** Number of sparks an impact throws. */
  sparks?: number;
  /** Color of the beam heads and the sparks. */
  accent?: string;
  /** A click drops a beam from the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Beam = { col: number; y: number; pace: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number };
type Impact = { col: number; age: number };

/** Beams of light fall from the top and burst into sparks where they hit the floor. */
export default function AsciiBeams({
  cellSize = 11,
  rate = 4,
  speed = 1,
  length = 12,
  sparks = 9,
  accent = '#f0b03f',
  interactive = true,
  color,
  className,
  style,
}: AsciiBeamsProps) {
  const state = useRef({ beams: [] as Beam[], sparks: [] as Spark[], impacts: [] as Impact[], due: 0, wasDown: false });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, delta, pointer, put }) => {
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      const floor = rows - 2;
      const aspect = cellHeight / cellWidth;

      s.due -= dt * rate * speed;
      if (s.due <= 0) {
        s.due = 0.5 + Math.random();
        s.beams.push({ col: 1 + Math.floor(Math.random() * (cols - 2)), y: -Math.random() * 4, pace: 14 + Math.random() * 16 });
      }
      const pressed = interactive && pointer.down && !s.wasDown;
      s.wasDown = pointer.down;
      if (pressed) s.beams.push({ col: pointer.col, y: pointer.row, pace: 26 });

      // The floor, brighter around fresh impacts.
      s.impacts = s.impacts.filter((impact) => (impact.age += dt) < 1.2);
      for (let col = 0; col < cols; col++) {
        let glow = 0;
        for (const impact of s.impacts) glow = Math.max(glow, (1 - impact.age / 1.2) * Math.max(0, 1 - Math.abs(col - impact.col) / 9));
        put(col, floor, glow > 0.5 ? '=' : '_', 0.16 + glow * 0.8, glow > 0.25 ? accent : undefined);
      }

      s.beams = s.beams.filter((beam) => {
        beam.y += beam.pace * speed * dt;
        const head = Math.floor(beam.y);
        const landed = head >= floor;
        for (let k = 0; k < length; k++) {
          const row = Math.min(head, floor - 1) - k;
          if (row < 0 || row >= floor) continue;
          const fade = Math.pow(1 - k / length, 1.6);
          put(beam.col, row, k < length * 0.55 ? '|' : k < length * 0.8 ? ':' : '.', 0.15 + fade * 0.85, k < 2 ? accent : undefined);
        }
        if (!landed) return true;
        s.impacts.push({ col: beam.col, age: 0 });
        for (let i = 0; i < sparks; i++) {
          const angle = -Math.PI * (0.12 + 0.76 * Math.random());
          const force = 9 + Math.random() * 14;
          s.sparks.push({ x: beam.col, y: floor - 1, vx: Math.cos(angle) * force * aspect, vy: Math.sin(angle) * force, life: 0.5 + Math.random() * 0.7 });
        }
        return false;
      });

      s.sparks = s.sparks.filter((spark) => {
        spark.life -= dt;
        spark.vy += 38 * dt;
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
        if (spark.life <= 0 || spark.y >= floor) return false;
        put(Math.round(spark.x), Math.round(spark.y), spark.life > 0.6 ? '*' : spark.life > 0.3 ? '+' : '.', Math.min(1, spark.life * 2.2), accent);
        return true;
      });

      // A few slow dust motes so the empty air is not dead.
      for (let i = 0; i < 14; i++) {
        const col = Math.floor((Math.sin(i * 91.7) * 0.5 + 0.5) * cols);
        const row = Math.floor((((Math.sin(i * 47.3) * 0.5 + 0.5) * floor + time * (0.4 + (i % 5) * 0.12)) % floor) + 0);
        put(col, row, '.', 0.14);
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
