'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, hash, orbit, tone, type Ink } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiParticleSphereProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Number of particles. */
  count?: number;
  /** How closely the particles keep to the surface, from a filled ball at 0 to a thin shell at 1. */
  shell?: number;
  /** How far the pointer pushes particles away. */
  push?: number;
  /** Colors at the core and at the surface. */
  tint?: string;
  accent?: string;
  colored?: boolean;
  /** Turn the ball and push its particles with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** A ball of drifting particles inside a faint glass rim. They swirl at their own pace and scatter from the pointer. */
export default function AsciiParticleSphere({
  cellSize = 9,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  count = 1400,
  shell = 0.6,
  push = 0.5,
  tint = '#ff7ad9',
  accent = '#8fb4ff',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiParticleSphereProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0.2 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, time, pointer, cols, rows, cellWidth, cellHeight, put } = frame;
      orbit(view.current, frame, speed, false, 0.25, 0.35);
      const unit = Math.min(width, height) * 0.4 * size;
      s.begin(frame, unit, 0);
      const core = tone(tint);
      const rim = tone(accent);
      const ink: Ink = [0, 0, 0];
      const t = time * speed;
      const cy = Math.cos(view.current.yaw);
      const sy = Math.sin(view.current.yaw);
      const cp = Math.cos(view.current.pitch);
      const sp = Math.sin(view.current.pitch);
      const mx = (pointer.x - width / 2) / unit;
      const my = (height / 2 - pointer.y) / unit;
      const reach = interactive && pointer.active ? push : 0;
      const total = Math.max(1, Math.round(count));
      for (let i = 0; i < total; i++) {
        const up = 1 - (2 * (i + 0.5)) / total;
        const flat = Math.sqrt(1 - up * up);
        const depth = Math.pow(hash(i, 1), 0.34);
        const radius = (shell + (1 - shell) * depth) * (0.96 + 0.04 * Math.sin(t * 1.7 + i));
        // Particles deep inside turn faster than the ones on the surface.
        const angle = i * GOLDEN + t * (0.15 + (1 - radius) * 1.4 + hash(i, 2) * 0.15);
        const x0 = Math.cos(angle) * flat * radius;
        const z0 = Math.sin(angle) * flat * radius;
        const y0 = up * radius;
        let x = x0 * cy + z0 * sy;
        const z1 = -x0 * sy + z0 * cy;
        let y = y0 * cp - z1 * sp;
        const z = y0 * sp + z1 * cp;
        if (reach > 0) {
          const dx = x - mx;
          const dy = y - my;
          const d = Math.hypot(dx, dy) || 1e-3;
          if (d < reach) {
            const shove = ((reach - d) / reach) ** 2 * reach * 0.9;
            x += (dx / d) * shove;
            y += (dy / d) * shove;
          }
        }
        blend(core, rim, radius * radius, ink);
        s.glow(x, y, z, ink, 0.35 + 0.65 * (z * 0.5 + 0.5) * (0.6 + 0.4 * hash(i, 3)));
      }
      s.flush(frame, charset, colored, 0.4, 0);
      // The glass: a faint rim, brighter where the light catches it.
      const dots = Math.ceil((Math.PI * 2 * unit * 1.04) / cellWidth);
      for (let i = 0; i < dots; i++) {
        const a = (i / dots) * Math.PI * 2;
        const col = Math.floor((width / 2 + Math.cos(a) * unit * 1.04 - (width - cols * cellWidth) / 2) / cellWidth);
        const row = Math.floor((height / 2 - Math.sin(a) * unit * 1.04 - (height - rows * cellHeight) / 2) / cellHeight);
        const shine = Math.pow(Math.max(0, Math.cos(a - 2.2)), 6);
        put(col, row, shine > 0.5 ? ':' : '.', 0.22 + shine * 0.6, colored ? accent : undefined);
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
