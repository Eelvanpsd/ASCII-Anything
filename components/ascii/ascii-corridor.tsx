'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiCorridorProps = {
  cellSize?: number;
  speed?: number;
  /** Figures standing in the corridor. */
  figures?: number;
  /** Characters the walls are made of. */
  glyphs?: string;
  /** Color of the code. */
  tint?: string;
  /** How fast the view moves down the corridor. Zero stands still. */
  travel?: number;
  /** The view leans with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const FAR = 4.5;
const HEAD = '#f0fff6';

function hash(a: number, b = 0) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** A long corridor whose walls, floor and ceiling are streams of falling code, with figures cut out of the same code. */
export default function AsciiCorridor({
  cellSize = 11,
  speed = 1,
  figures = 3,
  glyphs = '0123456789ABCDEF<>[]{}=+*/#$%&',
  tint = '#35f08c',
  travel = 0.5,
  interactive = true,
  color,
  className,
  style,
}: AsciiCorridorProps) {
  const state = useRef({ x: 0, y: 0, clock: 0, cam: 0 });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, width, height, delta, pointer, put, fill: plate } = frame;
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      s.clock += dt * speed;
      s.cam += dt * speed * travel;
      const t = s.clock;
      const wantX = interactive && pointer.active ? (pointer.x / width - 0.5) * 0.5 : Math.sin(t * 0.2) * 0.06;
      const wantY = interactive && pointer.active ? (pointer.y / height - 0.5) * 0.3 : 0;
      s.x += (wantX - s.x) * Math.min(1, dt * 3);
      s.y += (wantY - s.y) * Math.min(1, dt * 3);
      const set = glyphs || '01';
      const aspect = width / height;
      const A = Math.max(1, aspect * 0.62);
      const B = 0.7;
      const D = 9;

      /** Brightness of a stream at one step along its fall. `id` names the stream. */
      let head = false;
      const stream = (id: number, q: number) => {
        const period = 22 + hash(id, 1) * 22;
        const d = (((t * (5 + hash(id, 2) * 9) + hash(id, 3) * period - q) % period) + period) % period;
        head = d < 1;
        return d < 13 ? (1 - d / 13) * (1 - d / 13) : 0;
      };
      const pick = (col: number, row: number) => set[Math.floor(hash(col + Math.floor(t * 1.5 + hash(col, row) * 4) * 0.37, row) * set.length) % set.length];
      const zf = 1.3;
      const tall = B * 1.3;

      for (let row = 0; row < rows; row++) {
        const y = (((row + 0.5) / rows) * 2 - 1) * 0.8 + s.y;
        for (let col = 0; col < cols; col++) {
          const x = (((col + 0.5) / cols) * 2 - 1) * aspect * 0.8 + s.x;
          const tw = A / Math.abs(x || 1e-6);
          const tf = B / Math.abs(y || 1e-6);
          const depth = Math.min(tw, tf, FAR);

          // Figures stand between the viewer and the far door.
          if (figures > 0 && depth > zf) {
            const px = x * zf;
            const h = (B - y * zf) / tall;
            if (h > 0 && h < 1) {
              const slot = Math.round(px / 0.55 + (figures - 1) / 2);
              if (slot >= 0 && slot < figures) {
                const u = Math.abs(px - (slot - (figures - 1) / 2) * 0.55) * 0.78;
                const stride = Math.sin(t * 2 + slot * 2) * 0.012;
                const body =
                  (h > 0.86 && (u / 0.06) * (u / 0.06) + ((h - 0.93) / 0.07) * ((h - 0.93) / 0.07) < 1) ||
                  (h > 0.5 && h <= 0.85 && u < 0.118 - (0.85 - h) * 0.07) ||
                  (h > 0.43 && h < 0.82 && u > 0.122 && u < 0.165) ||
                  (h <= 0.5 && u > 0.012 + stride && u < 0.1 - (0.5 - h) * 0.05);
                if (body) {
                  const id = Math.floor(px * 46) + slot * 131;
                  const q = y * zf * 30;
                  const b = 0.72 + 0.28 * stream(id, q);
                  // A faint plate makes the figure a solid shape against the walls.
                  plate(col, row, tint, 0.26);
                  put(col, row, pick(col, row), b, HEAD);
                  continue;
                }
              }
            }
          }

          let id: number;
          let q: number;
          let glow = 0;
          if (depth === FAR) {
            const px = x * FAR;
            const py = y * FAR;
            // The far wall, with a lit doorway in it.
            if (Math.abs(px) < A * 0.4 && py > -B * 0.55) {
              put(col, row, pick(col, row), 0.75 + 0.25 * hash(col, row + Math.floor(t * 6)), HEAD);
              continue;
            }
            id = Math.floor(px * D) + 900;
            q = py * D * 1.6;
            glow = 0.3;
          } else if (tw < tf) {
            // Side walls: columns of code falling to the floor.
            const z = depth + s.cam;
            id = Math.floor(z * D) * 2 + (x > 0 ? 1 : 0);
            q = y * depth * D * 1.6;
            if ((((z / 1.2) % 1) + 1) % 1 < 0.07) glow = 0.75;
            else if (Math.abs((((y * depth) / 0.35) % 1) - 0.5) > 0.46) glow = 0.3;
          } else {
            // Floor and ceiling: the same streams, running down the corridor.
            id = Math.floor(x * depth * D) + (y > 0 ? 3000 : 6000);
            q = (y > 0 ? -1 : 1) * (depth + s.cam) * D * 1.4;
            if ((((depth + s.cam) / 1.2) % 1 + 1) % 1 < 0.07) glow = 0.75;
            else if (Math.abs(((((x * depth) / 0.5) % 1) + 1) % 1 - 0.5) > 0.45) glow = 0.45;
          }
          const seam = depth < FAR && Math.abs(tw - tf) < 0.11 * depth;
          if (seam) glow = 1.1;
          // Light comes from the doorway, so the far end glows and the near walls stay dim.
          const fog = 0.34 + 0.3 / (1 + depth * 0.5) + 0.75 * Math.exp(-(FAR - depth) * 0.55);
          const b = ((hash(id, 7) > 0.25 ? stream(id, q) * 0.75 : 0) + glow) * fog;
          if (b < 0.04) continue;
          put(col, row, pick(col, row), Math.min(1, b), seam || (head && b > 0.3) ? HEAD : tint);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
