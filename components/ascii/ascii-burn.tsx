'use client';

import { useRef, type CSSProperties } from 'react';
import { mix, noise, rgb, skin, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiBurnProps = {
  cellSize?: number;
  /** Token that is burned. */
  symbol?: string;
  /** Amount burned so far. */
  burned?: number;
  /** Amount burned per second while the counter runs on its own. */
  rate?: number;
  /** How high the fire reaches, as a share of the canvas. */
  height?: number;
  speed?: number;
  /** Color of the hot core of the fire. */
  tint?: string;
  /** Color of the flame tips. */
  accent?: string;
  /** Draw a faint cell grid behind the fire. */
  grid?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

// 5 by 5 pixel digits, one number per row, one bit per pixel.
const FONT: Record<string, number[]> = {
  0: [14, 19, 21, 25, 14], 1: [4, 12, 4, 4, 14], 2: [30, 1, 14, 16, 31], 3: [30, 1, 14, 1, 30], 4: [18, 18, 31, 2, 2],
  5: [31, 16, 30, 1, 30], 6: [14, 16, 30, 17, 14], 7: [31, 1, 2, 4, 4], 8: [14, 17, 14, 17, 14], 9: [14, 17, 15, 1, 14],
};

type Coin = { x: number; y: number; fall: number };

/** Fees going up in flames: a fire along the bottom, coins dropping into it and a running count of what was burned. The numbers are simulated. */
export default function AsciiBurn({
  cellSize = 10,
  symbol = 'AVAX',
  burned = 4812640,
  rate = 3.2,
  height = 0.55,
  speed = 1,
  tint = '#ffd36a',
  accent = '#e84142',
  grid = true,
  color,
  className,
  style,
}: AsciiBurnProps) {
  const state = useRef({ heat: new Float32Array(0), cols: 0, rows: 0, total: burned, base: burned, coins: [] as Coin[], due: 0, step: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, time, delta, put, tile }) => {
      const s = state.current;
      const dt = Math.min(delta, 0.05) * speed;
      if (s.cols !== cols || s.rows !== rows) {
        s.cols = cols;
        s.rows = rows;
        s.heat = new Float32Array(cols * rows);
      }
      if (s.base !== burned) s.total = s.base = burned;
      s.total += dt * rate;
      const heat = s.heat;

      // The fire: heat is fed along the bottom row, then drifts up and cools.
      s.step += dt * 24;
      while (s.step >= 1) {
        s.step -= 1;
        // Some stretches of the bed burn hotter than others, which is what makes separate tongues of flame.
        for (let col = 0; col < cols; col++) heat[(rows - 1) * cols + col] = Math.min(1, 0.25 + 1.1 * noise(col * 0.16, time * speed * 0.7) + Math.random() * 0.2);
        const cool = 2.5 / Math.max(4, rows * height);
        for (let row = 0; row < rows - 1; row++) {
          for (let col = 0; col < cols; col++) {
            const below = (row + 1) * cols;
            // Each cell takes its heat from below, a little to one side or the other, so the flames lick sideways.
            const from = Math.max(0, Math.min(cols - 1, col + Math.floor(Math.random() * 3) - 1));
            heat[row * cols + col] = Math.max(0, (heat[below + from] * 3 + heat[below + col]) / 4 - Math.random() * cool);
          }
        }
      }

      const text = Math.floor(s.total).toLocaleString('en-US');
      const wide = text.length * 6 - 1;
      const label = `${symbol} BURNED`;
      // First row under the counter and its label.
      const top = (wide * 2 <= cols - 4 ? 10 : wide <= cols - 2 ? 5 : 3) + 4;

      // Coins drop in from above and feed the fire where they land.
      s.due -= dt * 2.2;
      if (s.due <= 0) {
        s.due = 0.3 + Math.random() * 0.7;
        s.coins.push({ x: 2 + Math.random() * (cols - 4), y: 0, fall: 5 + Math.random() * 5 });
      }
      const core = rgb(tint);
      const tip = rgb(accent);
      const ember: Rgb = [70, 14, 10];
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const level = heat[row * cols + col];
          if (level < 0.07) continue;
          const shade = level > 0.55 ? mix(tip, core, (level - 0.55) / 0.45) : mix(ember, tip, level / 0.55);
          tile(col, row, shade, 0.35 + level * 0.9, skin(Math.min(1, level * 1.2)));
        }
      }
      s.coins = s.coins.filter((coin) => {
        coin.y += dt * coin.fall;
        if (coin.y < top) return true;
        const col = Math.round(coin.x);
        const row = Math.round(coin.y);
        if (row >= rows - 1 || heat[row * cols + col] > 0.45) {
          for (let k = -1; k <= 1; k++) if (row < rows && col + k >= 0 && col + k < cols) heat[Math.min(rows - 1, row) * cols + col + k] = 1;
          return false;
        }
        put(col, row, symbol[0] ?? '@', 0.95, accent);
        put(col, row - 1, ':', 0.35, accent);
        return true;
      });

      // The count, in block digits as large as the width allows.
      const scale = wide * 2 <= cols - 4 ? 2 : wide <= cols - 2 ? 1 : 0;
      const start = Math.round((cols - wide * scale) / 2);
      if (scale) {
        for (let i = 0; i < text.length; i++) {
          const bits = FONT[text[i]];
          for (let r = 0; r < 5 * scale; r++) {
            for (let b = 0; b < 5 * scale; b++) {
              const pr = Math.floor(r / scale);
              const pb = Math.floor(b / scale);
              if (bits ? (bits[pr] >> (4 - pb)) & 1 : (pr === 3 && pb === 2) || (pr === 4 && pb === 1)) tile(start + (i * 6) * scale + b, 1 + r, [236, 236, 240], 1, '#');
            }
          }
        }
      } else for (let i = 0; i < text.length; i++) put(Math.round((cols - text.length) / 2) + i, 3, text[i], 1);
      for (let i = 0; i < label.length; i++) put(Math.round((cols - label.length) / 2) + i, top - 1, label[i], 0.7, accent);
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} role="img" aria-label={`${symbol} burned`} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
