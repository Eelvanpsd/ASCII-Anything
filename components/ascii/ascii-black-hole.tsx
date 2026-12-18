'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, hash, noise, tone, type Ink } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiBlackHoleProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** How far the disk is tipped toward the viewer, from edge on at 0 to wide open at 1. */
  tilt?: number;
  /** How far the disk reaches, in radii of the hole. */
  disk?: number;
  /** Number of stars around the hole. */
  stars?: number;
  /** Colors of the hot inner gas and of the cooler outer gas. */
  tint?: string;
  accent?: string;
  colored?: boolean;
  /** Tip the disk with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** A black hole: a ring of hot gas whose far side is bent up and over the dark by gravity. */
export default function AsciiBlackHole({
  cellSize = 9,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  tilt = 0.3,
  disk = 4,
  stars = 60,
  tint = '#fff1c9',
  accent = '#ff6a1f',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiBlackHoleProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ tilt, roll: -0.16 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer, put } = frame;
      const v = view.current;
      const over = interactive && pointer.active;
      const ease = Math.min(1, delta * 4);
      v.tilt += ((over ? tilt + (pointer.y / height - 0.5) * 0.5 : tilt) - v.tilt) * ease;
      v.roll += ((over ? (pointer.x / width - 0.5) * 0.7 : -0.16) - v.roll) * ease;
      const unit = Math.min(width / (disk * 2.3), height / 4.6) * size;
      const squash = 0.08 + 0.5 * Math.max(0, Math.min(1, v.tilt));
      const cos = Math.cos(v.roll);
      const sin = Math.sin(v.roll);
      const t = time * speed;
      s.begin(frame, 1, 0);
      const hot = tone(tint);
      const cool = tone(accent);
      const ink: Ink = [0, 0, 0];
      const left = (width - cols * cellWidth) / 2;
      const top = (height - rows * cellHeight) / 2;
      for (let row = 0; row < rows; row++) {
        const py = (top + (row + 0.5) * cellHeight - height / 2) / unit;
        for (let col = 0; col < cols; col++) {
          const px = (left + (col + 0.5) * cellWidth - width / 2) / unit;
          const x = px * cos + py * sin;
          const y = -px * sin + py * cos;
          const r = Math.hypot(x, y);
          if (r > disk + 0.5) continue;
          // The disk itself, as a squashed ring. Its near half passes in front of the hole.
          const dy = y / squash;
          const rd = Math.hypot(x, dy);
          let glow = 0;
          let heat = 0;
          if (rd > 1.45 && rd < disk && (y > 0 || r > 1)) {
            const a = Math.atan2(dy, x) - (t * 1.6) / Math.pow(rd, 1.5);
            const streak = 0.45 + 0.55 * noise(Math.cos(a) * 2.2 + rd * 1.7, Math.sin(a) * 2.2 + rd * 0.9);
            const fade = Math.pow((disk - rd) / (disk - 1.45), 1.3) * Math.min(1, (rd - 1.45) * 5);
            // The side turning toward the viewer is brighter.
            glow = fade * streak * (1 + 0.55 * (-x / rd)) * 1.25;
            heat = fade;
          }
          if (r > 1) {
            // Light from the far side of the disk, bent over the top and under the bottom of the hole.
            const a = Math.atan2(y, x) + t * 0.5;
            const arch = Math.exp(-(((r - 1.62) / 0.38) ** 2)) * (y < 0 ? 0.95 : 0.5) * (0.6 + 0.4 * noise(Math.cos(a) * 3 + 5, Math.sin(a) * 3));
            const ring = Math.exp(-(((r - 1.1) / 0.1) ** 2)) * 1.1;
            if (arch > glow) heat = Math.max(heat, 0.55);
            glow = Math.max(glow, arch, ring);
            if (ring > 0.4) heat = 1;
          }
          if (glow < 0.05) continue;
          blend(cool, hot, heat * 0.6 + glow * 0.5, ink);
          s.cell(col, row, 0, Math.min(1.3, glow), ink);
        }
      }
      s.flush(frame, charset, colored, 0.6, 0);
      for (let i = 0; i < stars; i++) {
        const sx = hash(i, 1) * width;
        const sy = hash(i, 2) * height;
        if (Math.hypot(sx - width / 2, sy - height / 2) < unit * 2.2) continue;
        put(Math.floor(sx / cellWidth), Math.floor(sy / cellHeight), hash(i, 3) > 0.85 ? '+' : '.', 0.15 + 0.3 * (0.5 + 0.5 * Math.sin(t * (0.6 + hash(i, 4)) + i)));
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label="A black hole" className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
