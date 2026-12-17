'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiFireworksProps = {
  cellSize?: number;
  /** Launches per second. */
  frequency?: number;
  /** Sparks in each burst. */
  sparks?: number;
  /** Give every burst its own color. */
  colored?: boolean;
  /** Launch a rocket to where the pointer is pressed. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Rocket = { x: number; y: number; target: number; tint?: string };
type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number; tint?: string };

const STAGES = '@*+:.';

/** Rockets climb, burst into sparks and fall under gravity. */
export default function AsciiFireworks({
  cellSize = 12,
  frequency = 1,
  sparks = 46,
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiFireworksProps) {
  const state = useRef({ rockets: [] as Rocket[], sparks: [] as Spark[], wait: 0.1, wasDown: false });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, delta, pointer, put }) => {
      const s = state.current;
      const aspect = cellHeight / cellWidth;
      const tint = () => (colored ? `hsl(${Math.floor(Math.random() * 360)} 90% 68%)` : undefined);

      s.wait -= delta;
      if (s.wait <= 0 && frequency > 0) {
        s.rockets.push({ x: cols * (0.12 + Math.random() * 0.76), y: rows, target: rows * (0.12 + Math.random() * 0.4), tint: tint() });
        s.wait = (0.5 + Math.random()) / frequency;
      }
      if (interactive && pointer.down && !s.wasDown) {
        s.rockets.push({ x: pointer.col, y: rows, target: pointer.row, tint: tint() });
      }
      s.wasDown = pointer.down;

      s.rockets = s.rockets.filter((rocket) => {
        rocket.y -= delta * rows * 0.95;
        if (rocket.y > rocket.target) {
          put(Math.floor(rocket.x), Math.floor(rocket.y), '|', 0.9, rocket.tint);
          put(Math.floor(rocket.x), Math.floor(rocket.y) + 1, ':', 0.5, rocket.tint);
          put(Math.floor(rocket.x), Math.floor(rocket.y) + 2, '.', 0.3, rocket.tint);
          return true;
        }
        const power = rows * (0.32 + Math.random() * 0.2);
        for (let i = 0; i < sparks; i++) {
          const angle = (i / sparks) * Math.PI * 2 + Math.random() * 0.2;
          const pace = power * (0.45 + Math.random() * 0.55);
          s.sparks.push({
            x: rocket.x,
            y: rocket.target,
            vx: Math.cos(angle) * pace * aspect,
            vy: Math.sin(angle) * pace,
            age: 0,
            life: 1 + Math.random() * 0.7,
            tint: rocket.tint,
          });
        }
        return false;
      });

      const drag = Math.exp(-delta * 1.6);
      s.sparks = s.sparks.filter((spark) => {
        spark.age += delta;
        if (spark.age >= spark.life) return false;
        spark.vx *= drag;
        spark.vy = spark.vy * drag + rows * 0.5 * delta;
        spark.x += spark.vx * delta;
        spark.y += spark.vy * delta;
        const k = spark.age / spark.life;
        const col = Math.floor(spark.x);
        const row = Math.floor(spark.y);
        if (col >= 0 && col < cols && row >= 0 && row < rows) {
          put(col, row, STAGES[Math.min(4, Math.floor(k * 5))], 1 - k * k, spark.tint);
        }
        return true;
      });
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
