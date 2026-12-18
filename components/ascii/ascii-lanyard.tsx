'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, hash, tone, type Ink } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiLanyardProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Name printed on the badge. */
  name?: string;
  /** Line under the name. */
  role?: string;
  /** Pull toward the floor. */
  gravity?: number;
  /** Color of the badge. */
  tint?: string;
  /** Color of the strap and the details. */
  accent?: string;
  colored?: boolean;
  /** Drag the badge with the pointer and let it swing. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const LINKS = 9;
const WHITE = [255, 255, 255] as const;

type Rope = { x: Float32Array; y: Float32Array; px: Float32Array; py: Float32Array; ready: boolean; yaw: number; spin: number; grab: boolean; lastX: number; lastY: number };

/** A badge on a strap that hangs from the top of the canvas. Grab it, throw it, and it swings and twists back to rest. */
export default function AsciiLanyard({
  cellSize = 9,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  name = 'ADA LOVELACE',
  role = 'ENGINEER',
  gravity = 1,
  tint = '#ededed',
  accent = '#f0b03f',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiLanyardProps) {
  const stage = useRef<Stage | null>(null);
  const rope = useRef<Rope>({
    x: new Float32Array(LINKS),
    y: new Float32Array(LINKS),
    px: new Float32Array(LINKS),
    py: new Float32Array(LINKS),
    ready: false,
    yaw: 0,
    spin: 0,
    grab: false,
    lastX: 0,
    lastY: 0,
  });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, delta, pointer, time } = frame;
      const r = rope.current;
      const unit = Math.min(width, height) * 0.36 * size;
      const top = height / 2 / unit + 0.05;
      const link = 0.1;
      const w = 0.92;
      const h = 1.3;
      if (!r.ready) {
        for (let i = 0; i < LINKS; i++) {
          r.x[i] = r.px[i] = i * link * 0.5;
          r.y[i] = r.py[i] = top - i * link * 0.86;
        }
        r.ready = true;
      }
      const mx = (pointer.x - width / 2) / unit;
      const my = (height / 2 - pointer.y) / unit;
      const end = LINKS - 1;
      const overCard = Math.abs(mx - r.x[end]) < w * 0.7 && my < r.y[end] + 0.1 && my > r.y[end] - h - 0.1;
      if (!interactive || !pointer.down) r.grab = false;
      else if (overCard) r.grab = true;

      const dt = Math.min(delta, 0.033) * speed;
      const before = r.x[end];
      for (let i = 1; i < LINKS; i++) {
        const vx = (r.x[i] - r.px[i]) * 0.992;
        const vy = (r.y[i] - r.py[i]) * 0.992;
        r.px[i] = r.x[i];
        r.py[i] = r.y[i];
        // The last link carries the badge, so it is heavier, and a slow draft keeps it from ever hanging dead still.
        r.x[i] += vx + (i === end ? Math.sin(time * 0.7) * 0.25 : 0) * dt * dt;
        r.y[i] += vy - gravity * (i === end ? 16 : 9) * dt * dt;
      }
      if (interactive && pointer.active && !r.grab && overCard) {
        // A passing pointer knocks the badge.
        r.x[end] += (mx - r.lastX) * 0.12;
        r.y[end] += (my - r.lastY) * 0.06;
      }
      r.lastX = mx;
      r.lastY = my;
      for (let pass = 0; pass < 10; pass++) {
        r.x[0] = 0;
        r.y[0] = top;
        if (r.grab) {
          r.x[end] = mx;
          r.y[end] = my + h * 0.45;
        }
        for (let i = 0; i < end; i++) {
          const dx = r.x[i + 1] - r.x[i];
          const dy = r.y[i + 1] - r.y[i];
          const d = Math.hypot(dx, dy) || 1e-4;
          const fix = (d - link) / d;
          const a = i === 0 ? 0 : 0.5;
          const b = i === 0 ? 1 : 0.5;
          r.x[i] += dx * fix * a;
          r.y[i] += dy * fix * a;
          r.x[i + 1] -= dx * fix * b;
          r.y[i + 1] -= dy * fix * b;
        }
      }
      // Sideways motion twists the badge, and a spring turns it back to face the viewer.
      r.spin += (-r.yaw * 14 - r.spin * 2.2) * dt + (r.x[end] - before) * 3.2;
      r.yaw += r.spin * dt;

      s.begin(frame, unit, 6);
      s.shine = 0.15;
      s.ambient = 0.55;
      const strap = tone(accent);
      const card = tone(tint);
      const back: Ink = [card[0] * 0.55, card[1] * 0.55, card[2] * 0.55];
      for (let i = 0; i < end; i++) {
        const lean = (r.x[i + 1] - r.x[i]) / link;
        s.line(r.x[i], r.y[i], 0, r.x[i + 1], r.y[i + 1], 0, strap, 0.95, lean > 0.4 ? '\\' : lean < -0.4 ? '/' : '|');
      }
      const roll = Math.atan2(r.x[end] - r.x[end - 2], r.y[end - 2] - r.y[end]);
      s.pose(r.yaw, 0, roll, r.x[end], r.y[end], 0);
      s.quad(-w / 2, -h, 0, w, 0, 0, 0, h, 0, card, (u, v) => {
        if (u < 0.035 || u > 0.965 || v < 0.03 || v > 0.97) return 1.3;
        // The slot the strap clips into.
        if (Math.abs(u - 0.5) < 0.12 && Math.abs(v - 0.93) < 0.02) return -1;
        // A portrait: a head over a pair of shoulders.
        const head = Math.hypot(u - 0.5, (v - 0.68) * 1.35);
        if (head < 0.13) {
          s.ink = strap;
          return 1.25 - head * 2;
        }
        if (((u - 0.5) / 0.26) ** 2 + ((v - 0.44) / 0.1) ** 2 < 1 && v > 0.44) {
          s.ink = strap;
          return 1;
        }
        if (v < 0.15 && v > 0.05 && u > 0.12 && u < 0.88) return hash(Math.floor(u * 46), 3) > 0.45 ? 0.15 : 1.1;
        return 0.42;
      });
      s.quad(-w / 2, -h, -0.03, w, 0, 0, 0, h, 0, back, (u, v) => (u < 0.03 || u > 0.97 || v < 0.02 || v > 0.98 ? 1.2 : Math.floor((u + v) * 14) % 2 ? 0.8 : 0.65));
      if (Math.cos(r.yaw) > 0.55) {
        s.text(0, -h * 0.68, 0, name, WHITE, 1, true);
        s.text(0, -h * 0.78, 0, role, strap, 0.9, true);
      }
      s.text(0, 0.02, 0, '[=]', WHITE, 0.95, true);
      s.flush(frame, charset, colored, 0.7, 0);
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label={`Badge: ${name}, ${role}`} className={className} style={{ ...asciiCanvasStyle, color, touchAction: 'none', ...style }} />;
}
