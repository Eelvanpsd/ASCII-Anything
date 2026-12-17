'use client';

import { useRef, type CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiParticleTextProps = {
  text: string;
  cellSize?: number;
  charset?: string;
  /** Font the letter shapes are taken from. */
  fontFamily?: string;
  fontWeight?: number | string;
  /** How fast the characters fly back into place. */
  speed?: number;
  /** Reach of the pointer, in characters. */
  radius?: number;
  /** Seconds between automatic bursts. 0 turns them off. */
  burstEvery?: number;
  /** The pointer pushes characters away. A click blows the text apart. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Field = {
  key: string;
  count: number;
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  homeX: Float32Array;
  homeY: Float32Array;
  weight: Float32Array;
  wake: Float32Array;
  seen: Uint8Array;
};

function sampleText(text: string, font: string, cols: number, rows: number, cellRatio: number) {
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const value = new Float32Array(cols * rows);
  if (!ctx || !text) return value;

  // One pixel per cell. Squash the vertical axis so letters keep their proportions.
  ctx.setTransform(1, 0, 0, cellRatio, 0, 0);
  const unitsTall = rows / cellRatio;
  ctx.font = font.replace('SIZE', '100');
  const measured = ctx.measureText(text).width || 1;
  const size = Math.min((cols * 0.9 * 100) / measured, unitsTall * 0.8);
  ctx.font = font.replace('SIZE', String(size));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(text, cols / 2, unitsTall / 2);

  const pixels = ctx.getImageData(0, 0, cols, rows).data;
  for (let i = 0; i < cols * rows; i++) value[i] = pixels[i * 4 + 3] / 255;
  return value;
}

/** Lettering made of loose characters. They fly in, dodge the pointer and reassemble after a burst. */
export default function AsciiParticleText({
  text,
  cellSize = 8,
  charset = CHARSETS.standard,
  fontFamily = 'system-ui, sans-serif',
  fontWeight = 800,
  speed = 1,
  radius = 9,
  burstEvery = 0,
  interactive = true,
  color,
  className,
  style,
}: AsciiParticleTextProps) {
  const state = useRef({ field: null as Field | null, wasDown: false, lastBurst: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, delta, pointer, put }) => {
      const s = state.current;
      const font = `${fontWeight} SIZEpx ${fontFamily}`;
      const key = [text, font, cols, rows].join('|');
      const aspect = cellHeight / cellWidth;

      if (s.field?.key !== key) {
        const value = sampleText(text, font, cols, rows, cellWidth / cellHeight);
        const homes: number[] = [];
        for (let i = 0; i < value.length; i++) if (value[i] > 0.2) homes.push(i);
        const count = homes.length;
        const field: Field = {
          key,
          count,
          x: new Float32Array(count),
          y: new Float32Array(count),
          vx: new Float32Array(count),
          vy: new Float32Array(count),
          homeX: new Float32Array(count),
          homeY: new Float32Array(count),
          weight: new Float32Array(count),
          wake: new Float32Array(count),
          seen: new Uint8Array(cols * rows),
        };
        homes.forEach((cell, i) => {
          field.homeX[i] = cell % cols;
          field.homeY[i] = Math.floor(cell / cols);
          field.weight[i] = value[cell];
          // Start scattered over the whole canvas and gather from left to right.
          field.x[i] = Math.random() * cols;
          field.y[i] = Math.random() * rows;
          field.wake[i] = time + (field.homeX[i] / cols) * 0.9 + Math.random() * 0.3;
        });
        s.field = field;
        s.lastBurst = time;
      }

      const f = s.field;
      const burst = (cx: number, cy: number, force: number) => {
        for (let i = 0; i < f.count; i++) {
          const dx = f.x[i] - cx;
          const dy = (f.y[i] - cy) * aspect;
          const distance = Math.hypot(dx, dy) + 2;
          const push = (force / distance) * (0.5 + Math.random());
          f.vx[i] += (dx / distance) * push + (Math.random() - 0.5) * 12;
          f.vy[i] += ((dy / distance) * push) / aspect + (Math.random() - 0.5) * 8;
          f.wake[i] = time + 0.35 + distance * 0.012;
        }
        s.lastBurst = time;
      };
      const pressed = interactive && pointer.down && !s.wasDown;
      s.wasDown = pointer.down;
      if (pressed) burst(pointer.col, pointer.row, 900);
      else if (burstEvery > 0 && time - s.lastBurst > burstEvery) burst(cols / 2, rows / 2, 700);

      const dt = Math.min(delta, 0.033);
      f.seen.fill(0);
      for (let i = 0; i < f.count; i++) {
        const awake = time > f.wake[i];
        if (awake) {
          // A spring pulls each character home. It is a little under damped, so it overshoots once.
          f.vx[i] += ((f.homeX[i] - f.x[i]) * 42 * speed - f.vx[i] * 9) * dt;
          f.vy[i] += ((f.homeY[i] - f.y[i]) * 42 * speed - f.vy[i] * 9) * dt;
        } else {
          f.vx[i] *= 1 - dt * 1.5;
          f.vy[i] *= 1 - dt * 1.5;
        }
        if (interactive && pointer.active) {
          const dx = f.x[i] - pointer.col;
          const dy = (f.y[i] - pointer.row) * aspect;
          const distance = Math.hypot(dx, dy);
          if (distance < radius) {
            const push = (1 - distance / radius) * 520 * dt;
            f.vx[i] += (dx / (distance + 0.5)) * push;
            f.vy[i] += ((dy / (distance + 0.5)) * push) / aspect;
          }
        }
        f.x[i] += f.vx[i] * dt;
        f.y[i] += f.vy[i] * dt;

        const col = Math.round(f.x[i]);
        const row = Math.round(f.y[i]);
        if (col < 0 || col >= cols || row < 0 || row >= rows || f.seen[row * cols + col]) continue;
        f.seen[row * cols + col] = 1;
        const pace = Math.hypot(f.vx[i], f.vy[i] * aspect);
        const away = Math.abs(f.homeX[i] - f.x[i]) + Math.abs(f.homeY[i] - f.y[i]);
        if (away < 0.6 && pace < 3) put(col, row, glyph(charset, f.weight[i]), 0.45 + f.weight[i] * 0.55);
        else put(col, row, pace > 26 ? '.' : pace > 9 ? ':' : '*', 0.5 + Math.min(0.5, pace / 60));
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label={text} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
