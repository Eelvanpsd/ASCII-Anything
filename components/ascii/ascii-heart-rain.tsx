'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiHeartRainProps = {
  /** Words spelled out under the heart. Leave empty for the heart alone. */
  text?: string;
  cellSize?: number;
  speed?: number;
  /** Size of the heart. */
  size?: number;
  /** Characters the rain is made of. */
  glyphs?: string;
  /** Color of the rain and the heart. */
  tint?: string;
  /** Color of the sparks that form the words. */
  accent?: string;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Target = { col: number; row: number; order: number; seed: number };

/** Seconds: the heart fills, the words arrive, everything holds, then drains away. */
const FILL = 4;
const HOLD = 12;
const LOOP = 15;
/** Dense characters for the letters, so their strokes stay solid. */
const SOLID = '#$%&8@B';

function hash(a: number, b = 0) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Code rain pools inside a heart until it is full. Then sparks fly out of it and settle into words. */
export default function AsciiHeartRain({
  text = 'LOVE YOU',
  cellSize = 11,
  speed = 1,
  size = 1,
  glyphs = '0123456789ABCDEF<>[]{}=+*/#$%&',
  tint = '#38f59a',
  accent = '#ffcf5a',
  color,
  className,
  style,
}: AsciiHeartRainProps) {
  const state = useRef({ heads: new Float32Array(0), rates: new Float32Array(0), targets: [] as Target[], key: '', clock: 0 });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, put, fill: plate } = frame;
      const s = state.current;
      const dt = Math.min(delta, 0.05) * speed;
      s.clock = (s.clock + dt) % LOOP;
      const set = glyphs || '01';
      const pickGlyph = (col: number, row: number, rate: number) => set[Math.floor(hash(col * 1.3 + Math.floor(time * rate + hash(col, row) * 5), row) * set.length) % set.length];

      if (s.heads.length !== cols * 2) {
        s.heads = Float32Array.from({ length: cols * 2 }, () => Math.random() * rows * 2);
        s.rates = Float32Array.from({ length: cols * 2 }, () => 8 + Math.random() * 16);
      }
      // The words are drawn once with the browser's own font, then read back as a grid of cells.
      const key = `${text}|${cols}|${rows}`;
      if (s.key !== key) {
        s.key = key;
        s.targets = [];
        const boxCols = Math.floor(cols * 0.74);
        const boxRows = Math.max(6, Math.floor(rows * 0.28));
        const canvas = text.trim() ? document.createElement('canvas') : null;
        const ctx = canvas?.getContext('2d', { willReadFrequently: true });
        if (canvas && ctx) {
          const sx = 6;
          const sy = Math.round((6 * cellHeight) / cellWidth);
          canvas.width = boxCols * sx;
          canvas.height = boxRows * sy;
          let px = canvas.height * 1.05;
          ctx.font = `900 ${px}px ui-monospace, Menlo, monospace`;
          px *= Math.min(1, (canvas.width * 0.96) / (ctx.measureText(text).width || 1));
          ctx.font = `900 ${px}px ui-monospace, Menlo, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fff';
          ctx.fillText(text, canvas.width / 2, canvas.height / 2);
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          const left = Math.floor((cols - boxCols) / 2);
          const top = Math.floor(rows * 0.66);
          for (let j = 0; j < boxRows; j++) {
            for (let i = 0; i < boxCols; i++) {
              const at = (Math.floor((j + 0.5) * sy) * canvas.width + Math.floor((i + 0.5) * sx)) * 4 + 3;
              if (data[at] > 90) s.targets.push({ col: left + i, row: top + j, order: i / boxCols, seed: Math.random() });
            }
          }
        }
      }

      const S = Math.min(width * 0.2, height * (s.targets.length ? 0.22 : 0.34)) * size;
      const cx = width * 0.5;
      const cy = height * (s.targets.length ? 0.31 : 0.47);
      const t = s.clock;
      const drain = Math.max(0, (t - HOLD) / (LOOP - HOLD - 0.6));
      const fill = Math.min(1, t / FILL) * (1 - Math.min(1, drain));
      const line = -1.02 + fill * 2.3;

      for (let col = 0; col < cols; col++) {
        for (let n = 0; n < 2; n++) {
          const i = col * 2 + n;
          s.heads[i] += s.rates[i] * dt;
          if (s.heads[i] > rows + 18) s.heads[i] = -Math.random() * rows * 0.6;
        }
        const X = ((col + 0.5) * cellWidth - cx) / S;
        for (let row = 0; row < rows; row++) {
          let trail = 0;
          let head = false;
          for (let n = 0; n < 2; n++) {
            const d = s.heads[col * 2 + n] - row;
            if (d >= 0 && d < 16) {
              trail = Math.max(trail, 1 - d / 16);
              if (d < 1) head = true;
            }
          }
          const Y = -((row + 0.5) * cellHeight - cy) / S;
          const f = Math.pow(X * X + Y * Y - 1, 3) - X * X * Y * Y * Y;
          if (f < 0) {
            const edge = f > -0.09;
            if (Y < line) {
              // Pooled code: every cell is lit and flickers on its own clock.
              const flicker = hash(col, row + Math.floor(time * 3 + hash(col, row) * 7));
              const top = line - Y < (cellHeight / S) * 1.1;
              put(col, row, pickGlyph(col, row, 3), 0.5 + 0.4 * flicker + trail * 0.3, top || edge || head ? '#effff6' : tint);
            } else if (trail > 0 || edge) {
              put(col, row, pickGlyph(col, row, 6), Math.max(edge ? 0.4 : 0, trail * 0.85), head ? '#effff6' : tint);
            }
          } else if (trail > 0.04) {
            put(col, row, pickGlyph(col, row, 6), head ? 0.75 : trail * trail * 0.34, tint);
          }
        }
      }

      // Sparks leave the tip of the heart one letter after another and land on their cells.
      const tipCol = cx / cellWidth;
      const tipRow = (cy + S) / cellHeight;
      for (const target of s.targets) {
        const age = t - FILL - 0.4 - target.order * 2.4 - target.seed * 0.35;
        if (age < 0) continue;
        const fall = t - HOLD - target.order * 0.9 - target.seed * 0.5;
        if (age < 0.8) {
          const q = age / 0.8;
          const ease = 1 - (1 - q) * (1 - q);
          const col = tipCol + (target.col - tipCol) * ease;
          const row = tipRow + (target.row - tipRow) * ease - Math.sin(q * Math.PI) * rows * 0.12 * (0.5 + target.seed);
          put(Math.round(col), Math.round(row), q > 0.6 ? '*' : '+', 1, '#fff6d8');
        } else if (fall < 0) {
          const flicker = hash(target.col, target.row + Math.floor(time * 4 + target.seed * 9));
          // A faint plate behind each cell keeps the letters readable through the rain.
          plate(target.col, target.row, accent, 0.2);
          put(target.col, target.row, SOLID[Math.floor(flicker * SOLID.length) % SOLID.length], age < 1.1 ? 1 : 0.78 + 0.22 * flicker, age < 1.1 || flicker > 0.93 ? '#fff6d8' : accent);
        } else {
          const row = target.row + fall * fall * 26;
          if (row < rows) put(target.col, Math.round(row), pickGlyph(target.col, target.row, 9), Math.max(0, 1 - fall * 0.9), accent);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} role={text ? 'img' : undefined} aria-label={text || undefined} aria-hidden={text ? undefined : true} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
