'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, noise, tone, type Ink } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiTerrainProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** How rough the land is. */
  relief?: number;
  /** Height of the sea, from 0 to 1. */
  sea?: number;
  /** How far the view reaches before the land fades out. */
  range?: number;
  /** Colors of the lowland, the peaks and the water. */
  tint?: string;
  accent?: string;
  water?: string;
  colored?: boolean;
  /** Steer with the pointer: left and right to turn, up and down to climb. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

function land(x: number, z: number) {
  return noise(x * 0.55, z * 0.55) * 0.62 + noise(x * 1.3 + 9, z * 1.3) * 0.26 + noise(x * 3.1, z * 3.1 + 4) * 0.12;
}

/** A flight over an endless landscape: hills, peaks and a sea, drawn column by column all the way to the horizon. */
export default function AsciiTerrain({
  cellSize = 9,
  charset = CHARSETS.standard,
  speed = 1,
  relief = 1,
  sea = 0.36,
  range = 7,
  tint = '#4f9d5d',
  accent = '#f1ede4',
  water = '#3f7fd0',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiTerrainProps) {
  const stage = useRef<Stage | null>(null);
  const cam = useRef({ x: 0, z: 0, h: 1.5, turn: 0 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { cols, rows, width, height, delta, pointer, time } = frame;
      const c = cam.current;
      const dt = Math.min(delta, 0.05);
      const over = interactive && pointer.active;
      c.turn += ((over ? (pointer.x / width - 0.5) * 1.6 : Math.sin(time * speed * 0.15) * 0.3) - c.turn) * Math.min(1, dt * 3);
      c.h += ((over ? 1.5 + (0.5 - pointer.y / height) * 0.7 : 1.5) - c.h) * Math.min(1, dt * 3);
      c.x += c.turn * dt * speed * 1.2;
      c.z += dt * speed * 0.9;
      s.begin(frame, 1, 0);
      const low = tone(tint);
      const high = tone(accent);
      const wet = tone(water);
      const rock: Ink = [low[0] * 0.5 + 60, low[1] * 0.35 + 55, low[2] * 0.3 + 50];
      const ink: Ink = [0, 0, 0];
      const horizon = rows * 0.3;
      const spread = (cols / rows) * 0.42;
      // A low sun behind the land.
      const sunCol = cols * 0.7;
      const sunRow = horizon * 0.62;
      const sunSize = rows * 0.2;
      for (let row = 0; row < horizon + 2; row++) {
        for (let col = Math.floor(sunCol - sunSize * 2.4); col <= sunCol + sunSize * 2.4; col++) {
          const away = Math.hypot((col - sunCol) / 2, row - sunRow) / sunSize;
          if (away < 1) s.cell(col, row, -1, away < 0.62 ? 1.25 : 0.9 - away * 0.6, high);
        }
      }
      for (let col = 0; col < cols; col++) {
        const side = (col / cols - 0.5) * 2 * spread;
        let floor = rows;
        // Walk away from the camera. Each step can only draw above what nearer land already covers.
        for (let d = 0.25; d < range && floor > 0; d *= 1.045) {
          const x = c.x + side * d;
          const z = c.z + d;
          let h = land(x, z);
          const flat = h < sea;
          if (flat) h = sea;
          const top = Math.max(0, Math.ceil(horizon + ((c.h - h * 2.3 * relief) * rows * 0.55) / d));
          if (top >= floor) continue;
          const fog = 0.25 + 0.75 * Math.pow(1 - d / range, 0.8);
          let level: number;
          if (flat) {
            level = 0.55 + 0.3 * Math.sin(x * 9 + time * speed * 2 + Math.sin(z * 7) * 2);
            blend(wet, high, level * 0.25, ink);
          } else {
            // Slopes that face the light from the left are bright, the others fall into shade.
            const slope = (h - land(x - 0.07, z + 0.03)) * 11 * relief;
            level = Math.max(0.36, Math.min(1.2, 0.7 + slope * 1.5));
            const rise = (h - sea) / (1 - sea);
            if (rise < 0.42) blend(low, rock, rise / 0.42, ink);
            else blend(rock, high, (rise - 0.42) / 0.2, ink);
          }
          for (let row = top; row < floor; row++) s.cell(col, row, 0, level * fog, ink);
          floor = top;
        }
      }
      s.flush(frame, charset, colored, 0.6, 0);
      // A low sun and a few stars in the empty sky.
      for (let i = 0; i < 26; i++) {
        const col = Math.floor(noise(i * 7.3, 1) * cols);
        const row = Math.floor(noise(i * 3.1, 5) * horizon);
        frame.put(col, row, i % 5 ? '.' : '+', 0.18 + 0.2 * Math.sin(time * 1.5 + i));
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
