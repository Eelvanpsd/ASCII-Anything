'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, hash, mix, rgb, skin } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiJellyHeartProps = {
  cellSize?: number;
  speed?: number;
  /** Size of the heart. */
  size?: number;
  /** Color of the left jellyfish. */
  primary?: string;
  /** Color of the right jellyfish. */
  secondary?: string;
  /** Tentacles on each jellyfish. */
  strands?: number;
  /** Let the two drift apart now and then. When off, they stay together as a heart. */
  drift?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** Half the width of a heart at every height, from its tip (-1) to its shoulders. */
const STEPS = 64;
const WIDTH = Array.from({ length: STEPS + 1 }, (_, i) => {
  const y = -1 + (i / STEPS) * 1.3;
  let x = 1.3;
  while (x > 0 && Math.pow(x * x + y * y - 1, 3) - x * x * y * y * y > 0) x -= 0.004;
  return Math.max(0, x);
});

/** Two jellyfish swim side by side. Their bells are the shoulders of a heart and their tentacles meet at its tip. */
export default function AsciiJellyHeart({
  cellSize = 8,
  speed = 1,
  size = 1,
  primary = '#f06fb6',
  secondary = '#58c6dc',
  strands = 6,
  drift = true,
  color,
  className,
  style,
}: AsciiJellyHeartProps) {
  const state = useRef({ cells: new Cells(), clock: 0 });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta } = frame;
      const s = state.current;
      s.clock += Math.min(delta, 0.05) * speed;
      const t = s.clock;
      const S = Math.min(width * 0.34, height * 0.36) * size;
      const cx = width * 0.5;
      const cy = height * 0.56 + Math.sin(t * 0.6) * S * 0.03;
      // Apart is 0 while they form the heart, and rises when they wander off.
      const wander = drift ? Math.max(0, Math.sin(t * 0.32 - 1.2)) : 0;
      const apart = wander * wander;
      const thick = Math.max(0.026, (cellWidth * 0.62) / S);

      const cells = s.cells;
      cells.begin(cols, rows);
      for (let i = 0; i < 50; i++) {
        const px = hash(i, 1) * width + Math.sin(time * 0.25 + i) * 10;
        const py = (((hash(i, 2) * height - time * 4 * (0.4 + hash(i, 3))) % height) + height) % height;
        cells.ghost(Math.floor(px / cellWidth), Math.floor(py / cellHeight), [140, 170, 210], 0.12 + hash(i, 4) * 0.2, '.');
      }

      for (const side of [-1, 1]) {
        const tone = rgb(side < 0 ? primary : secondary);
        const pale = mix(tone, [255, 255, 255], 0.55);
        const ox = cx + side * apart * S * 0.5;
        const oy = cy - side * apart * S * 0.16 + Math.sin(t * 0.9 + side) * apart * S * 0.05;
        const tilt = side * apart * 0.3;
        const cos = Math.cos(tilt);
        const sin = Math.sin(tilt);
        const pulse = Math.sin(t * 2.1 + side * 0.4);
        const rx = 0.62 * (1 + 0.045 * pulse);
        const ry = 0.6 * (1 - 0.06 * pulse);
        const inner = -0.02 - apart * 0.7;
        const fromCol = Math.max(0, Math.floor((ox - S * 1.5) / cellWidth));
        const toCol = Math.min(cols - 1, Math.floor((ox + S * 1.5) / cellWidth));
        const fromRow = Math.max(0, Math.floor((oy - S * 1.4) / cellHeight));
        const toRow = Math.min(rows - 1, Math.floor((oy + S * 1.3) / cellHeight));
        for (let row = fromRow; row <= toRow; row++) {
          for (let col = fromCol; col <= toCol; col++) {
            const px = ((col + 0.5) * cellWidth - ox) / S;
            const py = -((row + 0.5) * cellHeight - oy) / S;
            const X = (px * cos - py * sin) * side;
            const Y = px * sin + py * cos;
            if (X < inner) continue;
            const rim = 0.2 + 0.035 * Math.sin(X * 22 + t * 3) - 0.03 * pulse;
            const ex = (X - 0.56) / rx;
            const ey = (Y - 0.5) / ry;
            const e = ex * ex + ey * ey;
            if (e < 1 && Y > rim) {
              // The bell: a shaded dome with ribs running down to a bright fringe.
              const dome = Math.pow(1 - e, 0.55);
              const rib = Math.sin(Math.atan2(Y - 0.15, X - 0.56) * 11) > 0.55;
              const fringe = Y - rim < 0.07;
              const level = 0.46 + dome * 0.55 + (rib ? 0.16 : 0) + (fringe ? 0.3 : 0) + Math.max(0, 0.6 - Math.hypot(ex + 0.35, ey - 0.4)) * 0.6;
              cells.solid(col, row, fringe ? pale : tone, level, fringe ? 'w' : rib ? ')' : skin(Math.min(1, level)));
              continue;
            }
            if (Y >= rim || Y < -1) continue;
            const span = WIDTH[Math.max(0, Math.min(STEPS, Math.round(((Y + 1) / 1.3) * STEPS)))];
            const below = rim - Y;
            for (let k = 0; k < strands; k++) {
              const at = span * ((k + 0.75) / strands) + 0.05 * Math.sin(Y * 8 - t * 2.4 + k * 1.3 + side) * Math.min(1, below * 1.6);
              const off = Math.abs(X - at);
              const arm = k < 2;
              if (off > (arm ? thick * 1.9 : thick)) continue;
              const fade = 1 - below * 0.35;
              if (arm) cells.solid(col, row, pale, (0.7 + 0.3 * Math.sin(Y * 30 + k)) * fade, hash(col, row) > 0.5 ? '{' : '}');
              else cells.ghost(col, row, k === strands - 1 ? pale : tone, 0.95 * fade, hash(col + k, row) > 0.8 ? '|' : side > 0 ? '/' : '\\');
              break;
            }
          }
        }
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
