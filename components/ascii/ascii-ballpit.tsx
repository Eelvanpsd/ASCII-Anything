'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, hash, tone } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiBallpitProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Number of balls. */
  count?: number;
  /** Size of the balls. */
  size?: number;
  /** Pull toward the floor. Zero lets the balls float. */
  gravity?: number;
  /** How much speed a ball keeps when it hits something, from 0 to 1. */
  bounce?: number;
  /** The three ball colors. */
  tint?: string;
  accent?: string;
  third?: string;
  colored?: boolean;
  /** Push the balls away from the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Pit = { count: number; p: Float32Array; v: Float32Array; r: Float32Array };

/** A pit of shaded balls that fall, pile up and bounce off each other. The pointer shoves them aside. */
export default function AsciiBallpit({
  cellSize = 9,
  charset = CHARSETS.standard,
  speed = 1,
  count = 50,
  size = 1,
  gravity = 1,
  bounce = 0.55,
  tint = '#f4f1ea',
  accent = '#f0b03f',
  third = '#e8544e',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiBallpitProps) {
  const stage = useRef<Stage | null>(null);
  const pit = useRef<Pit>({ count: 0, p: new Float32Array(0), v: new Float32Array(0), r: new Float32Array(0) });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, delta, pointer } = frame;
      const unit = Math.min(width, height) * 0.36;
      const wallX = width / 2 / unit;
      const wallY = height / 2 / unit;
      const wallZ = 0.55;
      const total = Math.max(1, Math.round(count));
      if (pit.current.count !== total) {
        const p = new Float32Array(total * 3);
        const v = new Float32Array(total * 3);
        const r = new Float32Array(total);
        for (let i = 0; i < total; i++) {
          p[i * 3] = (hash(i, 1) * 2 - 1) * wallX * 0.9;
          p[i * 3 + 1] = (hash(i, 2) * 2 - 1) * wallY + wallY;
          p[i * 3 + 2] = (hash(i, 3) * 2 - 1) * wallZ;
          r[i] = 0.16 + hash(i, 4) * 0.15;
        }
        pit.current = { count: total, p, v, r };
      }
      const { p, v, r } = pit.current;
      const px = (pointer.x - width / 2) / unit;
      const py = (height / 2 - pointer.y) / unit;
      const push = interactive && pointer.active;
      const steps = 2;
      const dt = (Math.min(delta, 0.04) * speed) / steps;
      for (let step = 0; step < steps; step++) {
        for (let i = 0; i < total; i++) {
          const o = i * 3;
          const ri = r[i] * size;
          v[o + 1] -= gravity * 5 * dt;
          if (push) {
            const dx = p[o] - px;
            const dy = p[o + 1] - py;
            const d = Math.hypot(dx, dy) || 1e-3;
            const reach = 0.55 + ri;
            if (d < reach) {
              v[o] += (dx / d) * (reach - d) * 60 * dt;
              v[o + 1] += (dy / d) * (reach - d) * 60 * dt;
            }
          }
          p[o] += v[o] * dt;
          p[o + 1] += v[o + 1] * dt;
          p[o + 2] += v[o + 2] * dt;
          for (let axis = 0; axis < 3; axis++) {
            const wall = (axis === 0 ? wallX : axis === 1 ? wallY : wallZ) - ri;
            // The pit has no lid, so balls thrown up come back down on their own.
            if (p[o + axis] > wall && axis !== 1) {
              p[o + axis] = wall;
              v[o + axis] *= -bounce;
            } else if (p[o + axis] < -wall) {
              p[o + axis] = -wall;
              v[o + axis] *= -bounce;
            }
          }
        }
        for (let i = 0; i < total; i++) {
          for (let j = i + 1; j < total; j++) {
            const a = i * 3;
            const b = j * 3;
            const dx = p[b] - p[a];
            const dy = p[b + 1] - p[a + 1];
            const dz = p[b + 2] - p[a + 2];
            const reach = (r[i] + r[j]) * size;
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 >= reach * reach || d2 === 0) continue;
            const d = Math.sqrt(d2);
            const nx = dx / d;
            const ny = dy / d;
            const nz = dz / d;
            const overlap = (reach - d) / 2;
            p[a] -= nx * overlap;
            p[a + 1] -= ny * overlap;
            p[a + 2] -= nz * overlap;
            p[b] += nx * overlap;
            p[b + 1] += ny * overlap;
            p[b + 2] += nz * overlap;
            const closing = (v[b] - v[a]) * nx + (v[b + 1] - v[a + 1]) * ny + (v[b + 2] - v[a + 2]) * nz;
            if (closing >= 0) continue;
            const kick = (-(1 + bounce) * closing) / 2;
            v[a] -= nx * kick;
            v[a + 1] -= ny * kick;
            v[a + 2] -= nz * kick;
            v[b] += nx * kick;
            v[b + 1] += ny * kick;
            v[b + 2] += nz * kick;
          }
        }
      }
      s.begin(frame, unit, 0);
      s.shine = 0.5;
      s.ambient = 0.25;
      const tones = [tone(tint), tone(accent), tone(third)];
      for (let i = 0; i < total; i++) s.sphere(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], r[i] * size, tones[i % 3]);
      s.flush(frame, charset, colored, 0.6, 0.1);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
