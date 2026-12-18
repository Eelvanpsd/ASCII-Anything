'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, tone, type Ink } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiSilkProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size of the folds. Higher values zoom out. */
  scale?: number;
  /** How deep the folds are. */
  depth?: number;
  /** How glossy the cloth is. */
  sheen?: number;
  /** The two colors woven through the cloth. */
  tint?: string;
  accent?: string;
  colored?: boolean;
  /** Send a ripple out from the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** A sheet of silk that fills the canvas, rolling in slow folds that catch the light. */
export default function AsciiSilk({
  cellSize = 10,
  charset = CHARSETS.standard,
  speed = 1,
  scale = 1,
  depth = 1,
  sheen = 0.7,
  tint = '#7c5cff',
  accent = '#ff5c9d',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiSilkProps) {
  const stage = useRef<Stage | null>(null);
  const touch = useRef({ x: 0, z: 0, power: 0 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer } = frame;
      s.begin(frame, 1, 0);
      const t = time * speed;
      const unit = 150 / scale;
      const a = tone(tint);
      const b = tone(accent);
      const ink: Ink = [0, 0, 0];
      const tp = touch.current;
      const over = interactive && pointer.active;
      // The cloth is seen at a slant: screen position turns into a place on the sheet.
      const place = (px: number, py: number, out: number[]) => {
        const sx = (px - width / 2) / unit;
        const sy = (py - height / 2) / unit;
        out[0] = sx * 0.94 + sy * 0.34;
        out[1] = (-sx * 0.34 + sy * 0.94) * 1.7;
      };
      const at = [0, 0];
      if (over) {
        place(pointer.x, pointer.y, at);
        tp.x = at[0];
        tp.z = at[1];
      }
      tp.power += ((over ? 1 : 0) - tp.power) * Math.min(1, delta * 4);
      const lift = (x: number, z: number) => {
        const warp = Math.sin(z * 0.9 + t * 0.4) * 0.8;
        let h = Math.sin(x * 1.4 + warp + t * 0.7) * 0.5 + Math.sin((x + z) * 0.8 - t * 0.5 + Math.sin(x * 0.5) * 1.5) * 0.35 + Math.sin(z * 2.1 + x * 0.3 + t * 0.9) * 0.12;
        if (tp.power > 0.01) {
          const d = Math.hypot(x - tp.x, z - tp.z);
          h += tp.power * 0.35 * Math.exp(-d * d * 0.6) * Math.sin(d * 5 - t * 5);
        }
        return h * depth;
      };
      const e = 0.04;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          place((col + 0.5) * cellWidth, (row + 0.5) * cellHeight, at);
          const x = at[0];
          const z = at[1];
          const h = lift(x, z);
          let nx = -(lift(x + e, z) - h) / e;
          let nz = -(lift(x, z + e) - h) / e;
          const length = Math.hypot(nx, 1, nz);
          nx /= length;
          nz /= length;
          const ny = 1 / length;
          const diffuse = Math.max(0, nx * -0.45 + ny * 0.7 + nz * -0.55);
          const glint = Math.pow(Math.max(0, nx * -0.26 + ny * 0.92 + nz * -0.3), 26) * sheen;
          blend(a, b, 0.5 + 0.5 * Math.sin(x * 0.55 + z * 0.35 + h * 1.6), ink);
          s.cell(col, row, 0, 0.1 + 0.8 * diffuse * diffuse + glint, ink);
        }
      }
      s.flush(frame, charset, colored, 0.6, 0);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
