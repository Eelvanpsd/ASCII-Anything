'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiImageProps = {
  /** Any image the browser can decode, SVG included. Remote files need CORS headers. */
  src: string;
  alt?: string;
  cellSize?: number;
  charset?: string;
  /** Tint each character with the color of the pixel under it. */
  colored?: boolean;
  /** Map dark pixels to dense characters. Use it on light backgrounds. */
  invert?: boolean;
  contrast?: number;
  fit?: 'contain' | 'cover';
  /** Random flicker between neighboring characters, from 0 to 1. */
  shimmer?: number;
  /** Scramble the characters around the pointer. */
  interactive?: boolean;
  /** Seconds the grid takes to dissolve into a new image when `src` changes. 0 swaps at once. */
  transition?: number;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Sample = { key: string; src: string; cells: number; value: Float32Array; tint: string[] };

function hash(a: number, b: number, c: number) {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

function sampleImage(
  image: HTMLImageElement,
  cols: number,
  rows: number,
  cellWidth: number,
  cellHeight: number,
  fit: 'contain' | 'cover',
  invert: boolean,
  contrast: number,
  colored: boolean,
) {
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const value = new Float32Array(cols * rows);
  const tint: string[] = [];
  if (!ctx) return { value, tint };

  // One canvas pixel per cell. Cells are taller than wide, so scale each axis on its own.
  const sourceWidth = image.naturalWidth || 300;
  const sourceHeight = image.naturalHeight || 300;
  const boxWidth = cols * cellWidth;
  const boxHeight = rows * cellHeight;
  const ratio =
    fit === 'cover'
      ? Math.max(boxWidth / sourceWidth, boxHeight / sourceHeight)
      : Math.min(boxWidth / sourceWidth, boxHeight / sourceHeight);
  const drawWidth = (sourceWidth * ratio) / cellWidth;
  const drawHeight = (sourceHeight * ratio) / cellHeight;
  ctx.drawImage(image, (cols - drawWidth) / 2, (rows - drawHeight) / 2, drawWidth, drawHeight);

  let pixels: Uint8ClampedArray;
  try {
    pixels = ctx.getImageData(0, 0, cols, rows).data;
  } catch {
    console.warn('AsciiImage: the image is cross-origin without CORS headers and cannot be read.');
    return { value, tint };
  }

  for (let i = 0; i < cols * rows; i++) {
    const r = pixels[i * 4];
    const g = pixels[i * 4 + 1];
    const b = pixels[i * 4 + 2];
    const alpha = pixels[i * 4 + 3] / 255;
    let luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    if (invert) luma = 1 - luma;
    luma = (luma - 0.5) * contrast + 0.5;
    value[i] = (luma < 0 ? 0 : luma > 1 ? 1 : luma) * alpha;
    if (colored) {
      // Lift dark pixels so a sparse character still shows its hue.
      const lift = Math.min(2.5, 190 / Math.max(r, g, b, 1));
      const k = lift > 1 ? lift : 1;
      tint.push(`rgb(${Math.min(255, r * k) | 0},${Math.min(255, g * k) | 0},${Math.min(255, b * k) | 0})`);
    }
  }
  return { value, tint };
}

export default function AsciiImage({
  src,
  alt = '',
  cellSize = 8,
  charset = CHARSETS.detailed,
  colored = false,
  invert = false,
  contrast = 1,
  fit = 'contain',
  shimmer = 0,
  interactive = true,
  transition = 0,
  color,
  className,
  style,
}: AsciiImageProps) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const sample = useRef<Sample | null>(null);
  const outgoing = useRef<{ value: Float32Array; startedAt: number } | null>(null);

  useEffect(() => {
    let live = true;
    const next = new Image();
    next.crossOrigin = 'anonymous';
    next.onload = () => {
      if (live) setImage(next);
    };
    next.src = src;
    return () => {
      live = false;
    };
  }, [src]);

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, pointer, put }) => {
      if (!image) return;
      const key = [image.src, cols, rows, fit, invert, contrast, colored].join('|');
      if (sample.current?.key !== key) {
        const previous = sample.current;
        // A new image on the same grid dissolves in. Anything else swaps at once.
        outgoing.current =
          transition > 0 && previous && previous.src !== image.src && previous.cells === cols * rows
            ? { value: previous.value, startedAt: time }
            : null;
        sample.current = {
          key,
          src: image.src,
          cells: cols * rows,
          ...sampleImage(image, cols, rows, cellWidth, cellHeight, fit, invert, contrast, colored),
        };
      }
      const { value, tint } = sample.current;
      const progress = outgoing.current ? (time - outgoing.current.startedAt) / transition : 1;
      if (progress >= 1) outgoing.current = null;
      const old = outgoing.current?.value;
      const aspect = cellHeight / cellWidth;
      const beat = Math.floor(time * 10);

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const index = row * cols + col;
          let v = value[index];
          let scrambled = false;
          if (old) {
            // Each cell flips at its own moment, passing through a random character on the way.
            const moment = hash(col, row, 3);
            if (moment > progress) {
              scrambled = moment - progress < 0.18 && (v >= 0.02 || old[index] >= 0.02);
              v = old[index];
            }
          }
          if (v < 0.02 && !scrambled) continue;
          if (shimmer) v += (hash(col, row, beat) - 0.5) * shimmer;

          let char = scrambled
            ? charset[1 + Math.floor(hash(col, row, time * 30) * (charset.length - 1))] ?? '.'
            : glyph(charset, v);
          if (interactive && pointer.active) {
            const distance = Math.hypot(col - pointer.col, (row - pointer.row) * aspect);
            if (distance < 7) char = charset[1 + Math.floor(hash(col, row, time * 30) * (charset.length - 1))] ?? char;
          }
          put(col, row, char, 1, colored ? tint[index] : undefined);
        }
      }
    },
    { cellSize, paused: !shimmer && !interactive && !transition },
  );

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={alt}
      className={className}
      style={{ ...asciiCanvasStyle, color, ...style }}
    />
  );
}
