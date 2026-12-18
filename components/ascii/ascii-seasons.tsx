'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, hash, noise, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiSeasonsProps = {
  cellSize?: number;
  speed?: number;
  /** Hold one season, or let the year turn. */
  season?: 'cycle' | 'spring' | 'summer' | 'autumn' | 'winter';
  /** Seconds a full year takes. */
  cycle?: number;
  /** Petals, leaves and snow in the air. */
  weather?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const NAMES = ['spring', 'summer', 'autumn', 'winter'] as const;
type Four = [Rgb, Rgb, Rgb, Rgb];

// One color per season for every part of the picture. The year is a blend between neighbors.
const SKY_TOP: Four = [[104, 164, 216], [66, 138, 212], [118, 136, 182], [146, 166, 194]];
const SKY_LOW: Four = [[212, 230, 238], [188, 220, 242], [244, 206, 168], [218, 228, 238]];
const PEAK: Four = [[104, 124, 152], [92, 116, 150], [112, 112, 142], [142, 158, 182]];
const FOREST: Four = [[60, 116, 76], [38, 96, 58], [156, 98, 44], [84, 108, 116]];
const GRASS: Four = [[116, 180, 86], [84, 160, 68], [176, 152, 70], [234, 240, 246]];
const LEAF: Four = [[246, 178, 208], [56, 142, 62], [230, 122, 34], [238, 244, 250]];
const LAKE: Four = [[70, 132, 172], [48, 118, 170], [84, 110, 142], [196, 218, 232]];
const ROOF: Four = [[98, 54, 44], [98, 54, 44], [92, 50, 42], [232, 238, 244]];
const MOTE: Four = [[250, 196, 220], [255, 255, 255], [232, 132, 40], [255, 255, 255]];
const COVER = [0.8, 1, 0.74, 0.2];
const CAP = [0.36, 0.16, 0.28, 1];
const SUN = [0.2, 0.13, 0.23, 0.3];
const AIR = [0.5, 0, 0.8, 1];

const WOOD: Rgb = [124, 80, 48];
const BARK: Rgb = [84, 58, 42];
const SNOW: Rgb = [244, 248, 252];
const CROWN = [
  [0, 0, 0.14],
  [-0.125, 0.05, 0.1],
  [0.13, 0.04, 0.105],
  [-0.055, -0.09, 0.095],
  [0.08, -0.08, 0.09],
];

/** A cabin, an apple tree and a lake under a mountain, through a whole year. The lake mirrors it all and freezes in winter. */
export default function AsciiSeasons({ cellSize = 8, speed = 1, season = 'cycle', cycle = 40, weather = true, color, className, style }: AsciiSeasonsProps) {
  const state = useRef({ cells: new Cells(), year: 0 });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, width, height, time, delta } = frame;
      const s = state.current;
      s.year += (Math.min(delta, 0.05) * speed) / Math.max(4, cycle);
      const at = season === 'cycle' ? ((s.year + 0.125) % 1) * 4 : NAMES.indexOf(season) + 0.5;
      const w = [0, 0, 0, 0];
      let total = 0;
      for (let i = 0; i < 4; i++) {
        let d = Math.abs(at - (i + 0.5));
        d = Math.min(d, 4 - d);
        const k = Math.max(0, 1 - d);
        w[i] = k * k * (3 - 2 * k);
        total += w[i];
      }
      for (let i = 0; i < 4; i++) w[i] /= total;
      const tone = (set: Four): Rgb => [0, 1, 2].map((c) => set[0][c] * w[0] + set[1][c] * w[1] + set[2][c] * w[2] + set[3][c] * w[3]) as Rgb;
      const pick = (set: number[]) => set[0] * w[0] + set[1] * w[1] + set[2] * w[2] + set[3] * w[3];
      const skyTop = tone(SKY_TOP);
      const skyLow = tone(SKY_LOW);
      const peak = tone(PEAK);
      const forest = tone(FOREST);
      const grass = tone(GRASS);
      const leafy = tone(LEAF);
      const lake = tone(LAKE);
      const roof = tone(ROOF);
      const cover = pick(COVER);
      const cap = pick(CAP);
      const sunY = pick(SUN);
      const ice = w[3];

      const a = width / height;
      const treeX = a * 0.27;
      const cabinX = a * 0.7;
      const shore = 0.66;
      let r = 0;
      let g = 0;
      let b = 0;
      let level = 1;
      let char = ' ';
      const set = (c: Rgb, l: number, ch: string) => {
        r = c[0];
        g = c[1];
        b = c[2];
        level = l;
        char = ch;
      };

      /** The color of the land and sky at one point. The lake calls it again, upside down. */
      const land = (x: number, y: number) => {
        const cell = hash(Math.floor(x * 230), Math.floor(y * 125));

        // Apple tree.
        const sway = Math.sin(time * 0.9 + y * 5) * 0.004;
        const lx = x - treeX - 0.02 - sway;
        const ly = y - 0.37;
        let inside = 9;
        let top = 0;
        for (const blob of CROWN) {
          const m = Math.hypot(lx - blob[0], ly - blob[1]) / (blob[2] * (0.86 + 0.28 * noise(x * 40, y * 40)));
          if (m < inside) {
            inside = m;
            top = (ly - blob[1]) / blob[2];
          }
        }
        if (inside < 1) {
          if (cell < cover) return set(leafy, 0.62 + 0.4 * Math.max(0, 0.5 - top * 0.5) + (cell < cover * 0.12 ? 0.25 : 0), cell < cover * 0.3 ? '@' : cell < cover * 0.65 ? '&' : '%');
          for (const blob of CROWN) {
            // Bare branches run from the fork to the middle of each clump.
            const t = Math.max(0, Math.min(1, (lx * blob[0] + (ly - 0.09) * (blob[1] - 0.09)) / (blob[0] * blob[0] + (blob[1] - 0.09) * (blob[1] - 0.09) || 1)));
            if (Math.hypot(lx - blob[0] * t, ly - 0.09 - (blob[1] - 0.09) * t) < 0.006) return set(BARK, 0.8, t > 0.5 ? '/' : '|');
          }
        }
        if (y > 0.42 && y < 0.645 && Math.abs(x - treeX - (0.645 - y) * 0.09) < 0.014 + (y - 0.42) * 0.04) return set(BARK, 0.7 + cell * 0.3, '|');

        // Cabin.
        const cx = x - cabinX;
        if (y > 0.455 && y < 0.54 && Math.abs(cx) < ((y - 0.455) / 0.085) * 0.1) return set(roof, cx < 0 ? 0.95 : 0.72, cx < 0 ? '/' : '\\');
        if (y >= 0.53 && y < 0.618 && Math.abs(cx) < 0.078) {
          if (Math.abs(cx - 0.032) < 0.019 && y > 0.555 && y < 0.587) return set([255, 214, 120], 1.15 + 0.2 * noise(time * 2, 3) + ice * 0.2, '#');
          if (Math.abs(cx + 0.036) < 0.014 && y > 0.562) return set([58, 36, 24], 0.8, '|');
          return set(WOOD, Math.floor(y * 95) % 2 ? 0.95 : 0.74, '=');
        }
        if (Math.abs(cx - 0.05) < 0.011 && y > 0.462 && y < 0.52) return set([118, 110, 106], 0.8, '#');

        // Meadow, with flowers while it is warm.
        if (y > 0.6 + 0.012 * Math.sin(x * 5)) {
          if (y > shore - 0.008) return set([70, 62, 48], 0.7 + ice * 0.9, '_');
          if (w[0] + w[1] > 0.5 && cell > 0.972) return set(cell > 0.986 ? [250, 220, 90] : [246, 150, 190], 1.1, '*');
          return set(grass, 0.72 + 0.28 * noise(x * 28, y * 60), ice > 0.6 ? (cell > 0.9 ? '.' : ' ') : cell > 0.6 ? '"' : cell > 0.3 ? ',' : '.');
        }
        // Treeline.
        if (y > 0.553 - 0.03 * noise(x * 7, 1) - 0.014 * Math.abs(Math.sin(x * 62))) return set(forest, 0.5 + 0.3 * noise(x * 30, y * 40), cell > 0.5 ? 'A' : '^');
        // Mountain, with a snow cap that grows and shrinks.
        const wide = 0.42 * Math.max(1, a * 0.7);
        const ridge = Math.min(0.5 - 0.3 * Math.max(0, 1 - Math.abs(x - a * 0.56) / wide), 0.5 - 0.18 * Math.max(0, 1 - Math.abs(x - a * 0.16) / 0.32)) - noise(x * 5, 2) * 0.05;
        if (y > ridge) {
          if (y - ridge < cap * 0.16 * (0.55 + 0.9 * noise(x * 14, 5))) return set(SNOW, 0.86 + 0.2 * noise(x * 20, y * 20), '*');
          return set(peak, 0.58 + 0.34 * noise(x * 9 + y * 14, y * 6), x < a * 0.56 ? '/' : '\\');
        }
        // Sky, sun, clouds and chimney smoke.
        const sun = Math.hypot(x - a * 0.84, y - sunY);
        if (sun < 0.042) return set([255, 244, 206], 1.5, 'O');
        const k = Math.min(1, y / 0.55);
        set([skyTop[0] + (skyLow[0] - skyTop[0]) * k, skyTop[1] + (skyLow[1] - skyTop[1]) * k, skyTop[2] + (skyLow[2] - skyTop[2]) * k], 0.94 + Math.max(0, 0.1 - sun) * 2.2, ' ');
        const rise = 0.462 - y;
        const drift = cx - 0.05 - rise * rise * 1.1;
        if (rise > 0 && rise < 0.24 && Math.abs(drift) < 0.008 + rise * 0.13 && noise(drift * 42, y * 34 + time * 0.9) > 0.52) return set([214, 216, 220], 1 - rise, '~');
        if (y < 0.3 && noise(x * 2.2 - time * 0.02, y * 11) > 0.74) set([246, 248, 252], 0.98, '~');
      };

      const cells = s.cells;
      cells.begin(cols, rows);
      const out: Rgb = [0, 0, 0];
      for (let row = 0; row < rows; row++) {
        const y = (row + 0.5) / rows;
        for (let col = 0; col < cols; col++) {
          const x = ((col + 0.5) / cols) * a;
          if (y < shore) {
            land(x, y);
          } else {
            // The lake: the same picture upside down, broken by ripples until it freezes.
            const t = (y - shore) / (1 - shore);
            const wave = Math.sin(y * 150 + time * 2 + noise(x * 8, y * 30) * 4);
            land(x + wave * 0.004 * (1 + t * 2) * (1 - ice), shore - (y - shore));
            const k = Math.min(0.9, 0.42 + t * 0.26 + ice * 0.34);
            r += (lake[0] - r) * k;
            g += (lake[1] - g) * k;
            b += (lake[2] - b) * k;
            level = level * 0.82 + ice * 0.12;
            char = ice > 0.5 ? (hash(col, row) > 0.95 ? '/' : ' ') : wave > 0.72 ? '~' : wave < -0.86 ? '-' : ' ';
          }
          out[0] = r;
          out[1] = g;
          out[2] = b;
          cells.solid(col, row, out, level, char);
        }
      }

      if (weather) {
        const count = Math.round(90 * pick(AIR));
        const mote = tone(MOTE);
        for (let i = 0; i < count; i++) {
          const fall = 0.05 + 0.06 * hash(i, 3);
          const x = (((hash(i, 1) * a + Math.sin(time * 0.8 + i) * 0.03 + time * 0.025) % a) + a) % a;
          const y = (hash(i, 2) + time * speed * fall) % 1;
          cells.solid(Math.floor((x / a) * cols), Math.floor(y * rows), mote, 1.1, ice > 0.5 ? '*' : ',');
        }
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
