'use client';

import { useRef, type CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiBounceProps = {
  cellSize?: number;
  charset?: string;
  /** Number of balls. */
  count?: number;
  /** Ball radius, as a share of the canvas height. */
  size?: number;
  /** Downward pull. 0 lets the balls float. */
  gravity?: number;
  /** Push the balls away from the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Ball = { x: number; y: number; vx: number; vy: number; r: number };

/** Shaded balls that fall, collide and scatter away from the pointer. */
export default function AsciiBounce({
  cellSize = 10,
  charset = CHARSETS.standard,
  count = 9,
  size = 0.09,
  gravity = 1,
  interactive = true,
  color,
  className,
  style,
}: AsciiBounceProps) {
  const state = useRef({ balls: [] as Ball[], key: '', shade: new Float32Array(0) });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, delta, pointer, put }) => {
      const s = state.current;
      const key = `${cols}x${rows}:${count}:${size}`;
      if (s.key !== key) {
        s.key = key;
        s.shade = new Float32Array(cols * rows);
        s.balls = Array.from({ length: count }, (_, i) => ({
          x: width * (0.1 + 0.8 * Math.random()),
          y: height * (0.1 + 0.5 * Math.random()),
          vx: (Math.random() - 0.5) * 260,
          vy: (Math.random() - 0.5) * 120,
          r: height * size * (0.7 + 0.6 * ((i * 0.618) % 1)),
        }));
      }

      const dt = Math.min(delta, 0.05);
      for (const ball of s.balls) {
        ball.vy += gravity * 900 * dt;
        if (interactive && pointer.active) {
          const dx = ball.x - pointer.x;
          const dy = ball.y - pointer.y;
          const d = Math.hypot(dx, dy) || 1;
          const reach = ball.r + 70;
          if (d < reach) {
            ball.vx += (dx / d) * (reach - d) * 60 * dt;
            ball.vy += (dy / d) * (reach - d) * 60 * dt;
          }
        }
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;
        if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx) * 0.86; }
        if (ball.x > width - ball.r) { ball.x = width - ball.r; ball.vx = -Math.abs(ball.vx) * 0.86; }
        if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy) * 0.86; }
        if (ball.y > height - ball.r) {
          ball.y = height - ball.r;
          // A resting ball gets a kick so the scene never settles for good.
          ball.vy = Math.abs(ball.vy) < 60 && gravity > 0 ? -(380 + Math.random() * 420) : -Math.abs(ball.vy) * 0.86;
          if (Math.abs(ball.vx) < 30) ball.vx = (Math.random() - 0.5) * 300;
        }
      }

      for (let i = 0; i < s.balls.length; i++) {
        for (let j = i + 1; j < s.balls.length; j++) {
          const a = s.balls[i];
          const b = s.balls[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 1;
          const overlap = a.r + b.r - d;
          if (overlap <= 0) continue;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= (nx * overlap) / 2;
          a.y -= (ny * overlap) / 2;
          b.x += (nx * overlap) / 2;
          b.y += (ny * overlap) / 2;
          const along = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (along < 0) {
            a.vx += nx * along;
            a.vy += ny * along;
            b.vx -= nx * along;
            b.vy -= ny * along;
          }
        }
      }

      s.shade.fill(0);
      for (const ball of s.balls) {
        const c0 = Math.max(0, Math.floor((ball.x - ball.r) / cellWidth));
        const c1 = Math.min(cols - 1, Math.floor((ball.x + ball.r) / cellWidth));
        const r0 = Math.max(0, Math.floor((ball.y - ball.r) / cellHeight));
        const r1 = Math.min(rows - 1, Math.floor((ball.y + ball.r) / cellHeight));
        for (let row = r0; row <= r1; row++) {
          for (let col = c0; col <= c1; col++) {
            const x = ((col + 0.5) * cellWidth - ball.x) / ball.r;
            const y = ((row + 0.5) * cellHeight - ball.y) / ball.r;
            const d = x * x + y * y;
            if (d > 1) continue;
            const light = Math.max(0, -x * 0.45 - y * 0.55 + Math.sqrt(1 - d) * 0.7);
            s.shade[row * cols + col] = Math.max(s.shade[row * cols + col], 0.22 + light * 0.77);
          }
        }
      }
      for (let i = 0; i < s.shade.length; i++) {
        if (s.shade[i] > 0) put(i % cols, Math.floor(i / cols), glyph(charset, s.shade[i]), 0.35 + s.shade[i] * 0.65);
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
