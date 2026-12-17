'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CHARSETS, asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiGlassProps = {
  /** Any image the browser can decode. Remote files need CORS headers. */
  src: string;
  alt?: string;
  cellSize?: number;
  charset?: string;
  /** Width of one rib of the glass, in characters. */
  rib?: number;
  /** How far each rib bends the image behind it. */
  strength?: number;
  /** Vertical smear of the glass, in rows. */
  blur?: number;
  /** Share of the image covered by glass when the pointer is away, from 0 to 1. */
  cover?: number;
  contrast?: number;
  /** The edge of the glass follows the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Sample = { key: string; value: Float32Array };

function sampleImage(image: HTMLImageElement, cols: number, rows: number, cellWidth: number, cellHeight: number, contrast: number) {
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const value = new Float32Array(cols * rows);
  if (!ctx) return value;
  // One pixel per cell, scaled to cover the grid.
  const boxWidth = cols * cellWidth;
  const boxHeight = rows * cellHeight;
  const sourceWidth = image.naturalWidth || 300;
  const sourceHeight = image.naturalHeight || 300;
  const ratio = Math.max(boxWidth / sourceWidth, boxHeight / sourceHeight);
  const drawWidth = (sourceWidth * ratio) / cellWidth;
  const drawHeight = (sourceHeight * ratio) / cellHeight;
  ctx.drawImage(image, (cols - drawWidth) / 2, (rows - drawHeight) / 2, drawWidth, drawHeight);
  const pixels = ctx.getImageData(0, 0, cols, rows).data;
  for (let i = 0; i < cols * rows; i++) {
    const light = (pixels[i * 4] * 0.299 + pixels[i * 4 + 1] * 0.587 + pixels[i * 4 + 2] * 0.114) / 255;
    value[i] = Math.max(0, Math.min(1, (light - 0.5) * contrast + 0.5)) * (pixels[i * 4 + 3] / 255);
  }
  return value;
}

/** An image seen through ribbed glass. Each rib bends and smears what is behind it. */
export default function AsciiGlass({
  src,
  alt = '',
  cellSize = 8,
  charset = CHARSETS.standard,
  rib = 5,
  strength = 3,
  blur = 3,
  cover = 0.5,
  contrast = 1.2,
  interactive = true,
  color,
  className,
  style,
}: AsciiGlassProps) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const state = useRef({ sample: null as Sample | null, edge: -1 });

  useEffect(() => {
    const next = new Image();
    next.crossOrigin = 'anonymous';
    next.onload = () => setImage(next);
    next.src = src;
    return () => {
      next.onload = null;
    };
  }, [src]);

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, delta, pointer, put }) => {
      if (!image) return;
      const s = state.current;
      const key = [image.src, cols, rows, contrast].join('|');
      if (s.sample?.key !== key) s.sample = { key, value: sampleImage(image, cols, rows, cellWidth, cellHeight, contrast) };
      const { value } = s.sample;

      const rest = cols * (cover + Math.sin(time * 0.5) * 0.04);
      const want = interactive && pointer.active ? pointer.col : rest;
      s.edge = s.edge < 0 ? want : s.edge + (want - s.edge) * (1 - Math.exp(-Math.min(delta, 0.05) * 8));
      const edge = Math.round(s.edge);
      const width = Math.max(2, Math.round(rib));
      const at = (col: number, row: number) => {
        const x = Math.max(0, Math.min(cols - 1.001, col));
        const y = Math.max(0, Math.min(rows - 1, row));
        const left = Math.floor(x);
        return value[y * cols + left] + (value[y * cols + left + 1] - value[y * cols + left]) * (x - left);
      };

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          let light: number;
          if (col === edge) {
            put(col, row, '|', 0.55);
            continue;
          }
          if (col < edge) {
            // Inside a rib the view is stretched sideways around the middle of the rib.
            const phase = (col % width) / width - 0.5;
            const source = Math.floor(col / width) * width + width / 2 + phase * width * strength;
            light = 0;
            for (let k = -blur; k <= blur; k++) light += at(source, row + k);
            light /= blur * 2 + 1;
            // The curve of the rib catches light in the middle and goes dark at the seams.
            light *= 0.72 + 0.28 * Math.cos(phase * Math.PI * 2);
          } else {
            light = value[row * cols + col];
          }
          if (light < 0.04) continue;
          put(col, row, glyph(charset, light), 0.3 + light * 0.7);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label={alt} aria-hidden={alt ? undefined : true} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
