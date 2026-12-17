'use client';

import { useRef, type CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiTextProps = {
  text: string;
  cellSize?: number;
  charset?: string;
  /** Font the letter shapes are taken from. */
  fontFamily?: string;
  fontWeight?: number | string;
  /** Depth of the wave that runs through the letters, from 0 to 1. */
  wave?: number;
  speed?: number;
  /** Scramble the characters around the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Sample = { key: string; value: Float32Array };

function hash(a: number, b: number, c: number) {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

function sampleText(text: string, font: string, cols: number, rows: number, cellRatio: number) {
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const value = new Float32Array(cols * rows);
  if (!ctx || !text) return value;

  // One pixel per cell. Squash the vertical axis so letters keep their proportions.
  ctx.setTransform(1, 0, 0, cellRatio, 0, 0);
  const unitsTall = rows / cellRatio;
  ctx.font = `${font.replace('SIZE', '100')}`;
  const measured = ctx.measureText(text).width || 1;
  const size = Math.min((cols * 0.94 * 100) / measured, unitsTall * 0.9);
  ctx.font = font.replace('SIZE', String(size));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(text, cols / 2, unitsTall / 2);

  const pixels = ctx.getImageData(0, 0, cols, rows).data;
  for (let i = 0; i < cols * rows; i++) value[i] = pixels[i * 4 + 3] / 255;
  return value;
}

export default function AsciiText({
  text,
  cellSize = 8,
  charset = CHARSETS.standard,
  fontFamily = 'system-ui, sans-serif',
  fontWeight = 700,
  wave = 0.5,
  speed = 1,
  interactive = true,
  color,
  className,
  style,
}: AsciiTextProps) {
  const sample = useRef<Sample | null>(null);

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, pointer, put }) => {
      const font = `${fontWeight} SIZEpx ${fontFamily}`;
      const key = [text, font, cols, rows].join('|');
      if (sample.current?.key !== key) {
        sample.current = { key, value: sampleText(text, font, cols, rows, cellWidth / cellHeight) };
      }
      const { value } = sample.current;
      const aspect = cellHeight / cellWidth;

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const coverage = value[row * cols + col];
          if (coverage < 0.08) continue;
          const swell = 1 - wave * (0.5 + 0.5 * Math.sin(col * 0.22 + row * 0.12 - time * speed * 2.4));
          const v = Math.max(0.12, coverage * swell);

          let char = glyph(charset, v);
          if (interactive && pointer.active) {
            const distance = Math.hypot(col - pointer.col, (row - pointer.row) * aspect);
            if (distance < 7) char = charset[1 + Math.floor(hash(col, row, time * 30) * (charset.length - 1))] ?? char;
          }
          put(col, row, char, 0.45 + v * 0.55);
        }
      }
    },
    { cellSize },
  );

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={text}
      className={className}
      style={{ ...asciiCanvasStyle, color, ...style }}
    />
  );
}
