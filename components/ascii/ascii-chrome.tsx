'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas, type AsciiRgb } from './use-ascii-canvas';

export type AsciiChromeProps = {
  text: string;
  cellSize?: number;
  /** Font the letter shapes are taken from. */
  fontFamily?: string;
  fontWeight?: number | string;
  /** Color of the metal. */
  tint?: string;
  speed?: number;
  /** Let a highlight sweep across the letters. */
  shine?: boolean;
  /** The reflected horizon follows the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Sample = { key: string; value: Float32Array; top: number; bottom: number };

const SKIN = ':;t%SX8#@';

function sampleText(text: string, font: string, cols: number, rows: number, cellRatio: number): Omit<Sample, 'key'> {
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const value = new Float32Array(cols * rows);
  if (!ctx || !text) return { value, top: 0, bottom: rows - 1 };

  // One pixel per cell. Squash the vertical axis so letters keep their proportions.
  ctx.setTransform(1, 0, 0, cellRatio, 0, 0);
  const unitsTall = rows / cellRatio;
  ctx.font = font.replace('SIZE', '100');
  const measured = ctx.measureText(text).width || 1;
  const size = Math.min((cols * 0.92 * 100) / measured, unitsTall * 0.9);
  ctx.font = font.replace('SIZE', String(size));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(text, cols / 2, unitsTall / 2);

  const pixels = ctx.getImageData(0, 0, cols, rows).data;
  let top = rows;
  let bottom = 0;
  for (let i = 0; i < cols * rows; i++) {
    value[i] = pixels[i * 4 + 3] / 255;
    if (value[i] > 0.3) {
      top = Math.min(top, Math.floor(i / cols));
      bottom = Math.max(bottom, Math.floor(i / cols));
    }
  }
  return { value, top, bottom };
}

function rgbOf(hex: string): AsciiRgb {
  const value = hex.replace('#', '');
  const n = parseInt(value.length === 3 ? value.replace(/./g, '$&$&') : value, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Big chrome lettering. Each letter reflects a sky, a dark horizon and a ground, in shaded tiles. */
export default function AsciiChrome({
  text,
  cellSize = 8,
  fontFamily = 'system-ui, sans-serif',
  fontWeight = 900,
  tint = '#d5dceb',
  speed = 1,
  shine = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiChromeProps) {
  const state = useRef({ sample: null as Sample | null, horizon: 0.52 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, delta, pointer, tile, put }) => {
      const s = state.current;
      const font = `${fontWeight} SIZEpx ${fontFamily}`;
      const key = [text, font, cols, rows].join('|');
      if (s.sample?.key !== key) s.sample = { key, ...sampleText(text, font, cols, rows, cellWidth / cellHeight) };
      const { value, top, bottom } = s.sample;
      const metal = rgbOf(tint);
      const span = Math.max(1, bottom - top);

      const want = interactive && pointer.active ? Math.max(0.2, Math.min(0.8, (pointer.row - top) / span)) : 0.52;
      s.horizon += (want - s.horizon) * (1 - Math.exp(-Math.min(delta, 0.05) * 6));
      const sweep = ((time * speed * 0.28) % 1.6) * (cols + rows) - rows;

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const coverage = value[row * cols + col];
          if (coverage < 0.12) continue;
          if (coverage < 0.5) {
            put(col, row, ':', coverage * 1.4);
            continue;
          }
          // The horizon line wobbles a little, like a reflection on a curved surface.
          const line = s.horizon + Math.sin(col * 0.16 + time * speed * 0.8) * 0.035;
          const y = (row - top) / span;
          let level: number;
          if (y < line - 0.05) level = 1.05 - 0.6 * (y / Math.max(0.05, line));
          else if (y < line + 0.07) level = 0.1;
          else level = 0.28 + 0.75 * Math.pow((y - line) / Math.max(0.05, 1 - line), 1.4);
          if (shine) level += 0.75 * Math.exp(-Math.pow((col + row * 0.7 - sweep) / 3.5, 2));
          tile(col, row, metal, level, SKIN[Math.max(0, Math.min(SKIN.length - 1, Math.floor((1 - Math.min(1, level)) * SKIN.length)))]);
        }
      }
    },
    { cellSize, tiles: true },
  );

  return <canvas ref={ref} role="img" aria-label={text} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
