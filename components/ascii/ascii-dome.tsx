'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, hash, picture, tone } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiDomeProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Rows of tiles from pole to pole. */
  rows?: number;
  /** Space between tiles, as a share of a tile. */
  gap?: number;
  /** How strongly the wall bulges. Lower values give a flatter wall. */
  curve?: number;
  /** The two colors the tiles are mixed from. */
  tint?: string;
  accent?: string;
  colored?: boolean;
  /** Look around the dome with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** A gallery wall wrapped around a dome: rows of picture tiles that drift past and bend away at the edges. */
export default function AsciiDome({
  cellSize = 9,
  charset = CHARSETS.standard,
  speed = 1,
  rows = 12,
  gap = 0.12,
  curve = 1,
  tint = '#ededed',
  accent = '#f0b03f',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiDomeProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, look: 0, pitch: 0 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, delta, pointer, time } = frame;
      const v = view.current;
      const ease = Math.min(1, delta * 4);
      const over = interactive && pointer.active;
      v.yaw += Math.min(delta, 0.05) * speed * 0.12;
      v.look += ((over ? (pointer.x / width - 0.5) * 0.9 : 0) - v.look) * ease;
      v.pitch += ((over ? (pointer.y / height - 0.5) * 0.6 : 0) - v.pitch) * ease;
      const unit = Math.min(width, height) / 2;
      s.begin(frame, unit, 0);
      s.shine = 0;
      s.ambient = 0.5;
      s.pose(v.yaw + v.look, v.pitch);
      const base = tone(tint);
      const warm = tone(accent);
      const bands = Math.max(3, Math.round(rows));
      const step = Math.PI / bands;
      const radius = (Math.hypot(width, height) / 2 / unit) * (0.55 + 0.55 / Math.max(0.2, curve));
      s.sphere(0, 0, 0, radius, base, (nx, ny, nz) => {
        const lat = Math.asin(ny < -1 ? -1 : ny > 1 ? 1 : ny) + Math.PI / 2;
        const band = Math.floor(lat / step);
        const fv = lat / step - band;
        // Fewer tiles near the poles, so every tile stays close to square.
        const around = Math.max(3, Math.round(bands * 2 * Math.sin((band + 0.5) * step)));
        const turn = (Math.atan2(nx, nz) / (Math.PI * 2) + 1.5 + band * 0.37) % 1;
        const tile = Math.floor(turn * around);
        const fu = turn * around - tile;
        if (fu < gap || fu > 1 - gap || fv < gap || fv > 1 - gap) return -1;
        const id = band * 97 + tile;
        const u = (fu - gap) / (1 - 2 * gap);
        const w = (fv - gap) / (1 - 2 * gap);
        blend(base, warm, hash(id, 5) > 0.72 ? 0.85 : hash(id, 6) * 0.2, s.ink);
        const blink = Math.pow(Math.max(0, Math.sin(time * speed * 0.8 + hash(id, 2) * 40)), 24) * 0.5;
        return (0.5 + 0.5 * picture(u, w, id)) * (0.75 + hash(id, 7) * 0.35) + blink;
      });
      s.flush(frame, charset, colored, 0.6, 0);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
