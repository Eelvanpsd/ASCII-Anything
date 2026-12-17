'use client';

import { useRef, type CSSProperties } from 'react';
import { hash, mix, noise, rgb, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiMountainsProps = {
  cellSize?: number;
  speed?: number;
  /** Color at the top of the sky. */
  sky?: string;
  /** Color of the sky at the horizon. */
  horizon?: string;
  /** Color of the sun. */
  sun?: string;
  /** Color of the farthest ridge. */
  far?: string;
  /** Color of the nearest ridge. */
  near?: string;
  /** Number of birds. */
  birds?: number;
  /** Draw a faint cell grid over the scene. */
  grid?: boolean;
  /** The ridges shift with the pointer, nearer ones more than far ones. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const WHITE: Rgb = [245, 245, 250];
// Lowest point of each ridge and how far its peaks rise above that, as shares of the canvas height.
const RISE = [0.1, 0.08, 0.05, 0.02];
const SWING = [0.46, 0.3, 0.18, 0.09];

/** Height of a ridge at a column, from 0 to 1. Folding the noise gives sharp peaks, and smaller bumps add detail. */
function ridge(x: number, layer: number) {
  const fold = 1 - Math.abs(noise(x, layer * 13.7) * 2 - 1);
  const small = 1 - Math.abs(noise(x * 2.7, layer * 13.7 + 5) * 2 - 1);
  return Math.pow(fold, 2.4) * 0.8 + small * small * small * 0.14 + noise(x * 7, layer * 13.7 + 9) * 0.06;
}

/** A mountain lake at sunrise: layered ridges, a sun, drifting clouds, birds and a rippling reflection. */
export default function AsciiMountains({
  cellSize = 10,
  speed = 1,
  sky = '#1b1a44',
  horizon = '#f08a5d',
  sun = '#ffd98a',
  far = '#7a74b5',
  near = '#15121f',
  birds = 5,
  grid = false,
  interactive = true,
  color,
  className,
  style,
}: AsciiMountainsProps) {
  const state = useRef({ tones: new Float32Array(0), chars: [] as string[], shift: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, time, delta, pointer, tile, put }) => {
      const s = state.current;
      if (s.tones.length !== cols * rows * 3) s.tones = new Float32Array(cols * rows * 3);
      const t = time * speed;
      const shore = Math.floor(rows * 0.7);
      const top = rgb(sky);
      const low = rgb(horizon);
      const light = rgb(sun);
      const farTone = rgb(far);
      const nearTone = rgb(near);
      const want = interactive && pointer.active ? pointer.x / width - 0.5 : 0;
      s.shift += (want - s.shift) * (1 - Math.exp(-Math.min(delta, 0.05) * 4));

      const sunCol = cols * 0.62;
      const sunRow = shore * (0.3 + 0.03 * Math.sin(t * 0.2));
      const sunSize = Math.max(2.2, Math.min(cols, rows) * 0.12);
      const ratio = cellHeight / cellWidth;
      const peaks = RISE.map((_, layer) =>
        Array.from({ length: cols }, (_, col) => ridge(((col + s.shift * (6 + layer * 14) + t * (0.15 + layer * 0.25)) * cellWidth) / (120 - layer * 18), layer)),
      );
      const lines = RISE.map((rise, layer) =>
        peaks[layer].map((peak, col) => shore - rows * (rise + peak * SWING[layer]) - (layer === 3 ? hash(col + Math.floor(s.shift * 48), 3) * 1.6 : 0)),
      );

      const paint = (col: number, row: number, tone: Rgb, char: string) => {
        const i = (row * cols + col) * 3;
        s.tones[i] = tone[0];
        s.tones[i + 1] = tone[1];
        s.tones[i + 2] = tone[2];
        s.chars[row * cols + col] = char;
        tile(col, row, tone, 1, char);
      };

      for (let row = 0; row < shore; row++) {
        for (let col = 0; col < cols; col++) {
          // Sky first, then whatever ridge covers this cell, nearest last.
          const depth = Math.pow(row / shore, 1.4);
          let tone = mix(top, low, depth);
          let char = ' ';
          const away = Math.hypot(col - sunCol, (row - sunRow) * ratio) / sunSize;
          if (away < 1) {
            tone = mix(light, WHITE, 0.35 * (1 - away));
            char = ' ';
          } else {
            tone = mix(tone, light, Math.max(0, 0.55 - (away - 1) * 0.22));
            const star = hash(col, row);
            if (depth < 0.45 && star > 0.975) char = 0.5 + 0.5 * Math.sin(t * (1 + star * 30) + star * 500) > 0.6 ? '+' : '.';
            // Long, flat clouds drift across the upper sky.
            const cloud = noise(col * 0.06 + t * 0.12, row * 0.8 + 3) * noise(col * 0.17 - t * 0.05, row * 1.5 + 7);
            if (cloud > 0.34 && depth > 0.15 && depth < 0.75) {
              tone = mix(tone, WHITE, Math.min(0.32, (cloud - 0.34) * 3));
              char = cloud > 0.44 ? '-' : ' ';
            }
          }
          for (let layer = 0; layer < 4; layer++) {
            const under = row - lines[layer][col];
            if (under < 0) continue;
            // Far ridges take on the color of the air in front of them.
            tone = mix(mix(farTone, nearTone, layer / 3), low, (1 - layer / 3) * 0.22);
            const shade = Math.min(0.3, under * 0.035);
            tone = mix(tone, nearTone, shade);
            char = layer < 2 ? (hash(col, row + layer * 31) > 0.72 ? ':' : ' ') : hash(col, row + layer * 31) > 0.6 ? ';' : ' ';
            // Snow on the high peaks of the two far ridges.
            if (layer < 2 && peaks[layer][col] > 0.42 && under < Math.min(3.2, (peaks[layer][col] - 0.42) * 9)) {
              tone = mix(WHITE, farTone, 0.18 + under * 0.08);
              char = under < 1 ? '^' : '.';
            }
          }
          paint(col, row, tone, char);
        }
      }

      const water = mix(top, [10, 12, 26], 0.4);
      for (let row = shore; row < rows; row++) {
        const down = row - shore;
        for (let col = 0; col < cols; col++) {
          // The lake mirrors the scene above it, squeezed and pushed sideways by ripples.
          const wobble = Math.round(Math.sin(down * 1.7 + t * 2.2 + col * 0.05) * (0.6 + down * 0.12));
          const fromRow = Math.max(0, shore - 1 - Math.round(down * 1.6));
          const fromCol = Math.max(0, Math.min(cols - 1, col + wobble));
          const i = (fromRow * cols + fromCol) * 3;
          const seen: Rgb = [s.tones[i], s.tones[i + 1], s.tones[i + 2]];
          const glint = Math.sin(col * 0.9 + down * 2.1 - t * 3) > 0.92;
          const tone = mix(mix(seen, water, 0.42 + Math.min(0.3, down * 0.03)), WHITE, glint ? 0.18 : 0);
          tile(col, row, tone, 1, glint ? '~' : (down + col + Math.floor(t * 2)) % 9 === 0 ? '-' : ' ');
        }
      }

      for (let i = 0; i < birds; i++) {
        const lap = (t * (0.035 + hash(i, 1) * 0.03) + hash(i, 2)) % 1;
        const col = Math.round(lap * (cols + 8) - 4);
        const row = Math.round(shore * (0.14 + hash(i, 3) * 0.28) + Math.sin(t * 0.8 + i * 2) * 1.2);
        const flap = Math.sin(t * 7 + i * 1.7) > 0;
        put(col, row, flap ? 'v' : '-', 0.9, '#0d0c16');
        put(col + 1, row, flap ? ' ' : '-', 0.9, '#0d0c16');
      }
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(0,0,0,0.12)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
