'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas, type AsciiRgb } from './use-ascii-canvas';

export type AsciiTreemapItem = { label: string; value: number };

export type AsciiTreemapProps = {
  cellSize?: number;
  items?: AsciiTreemapItem[];
  /** Text after every value, such as MB. */
  unit?: string;
  /** Colors the blocks are picked from. */
  palette?: string[];
  /** Let the values drift so the map keeps rearranging. 0 keeps it still. */
  live?: number;
  /** Highlight the block under the pointer and show its share. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Box = { index: number; value: number; x: number; y: number; w: number; h: number };

const ITEMS: AsciiTreemapItem[] = [
  { label: 'node_modules', value: 412 },
  { label: '.git', value: 180 },
  { label: 'cache', value: 140 },
  { label: 'backups', value: 120 },
  { label: 'dist', value: 96 },
  { label: 'src', value: 64 },
  { label: 'public', value: 38 },
  { label: 'logs', value: 22 },
  { label: 'docs', value: 14 },
];
const PALETTE = ['#f0b03f', '#5b7cfa', '#2bb673', '#ec4899', '#8b5cff', '#22b8cf', '#f26b21', '#94a3b8'];

function rgbOf(hex: string): AsciiRgb {
  const value = hex.replace('#', '');
  const n = parseInt(value.length === 3 ? value.replace(/./g, '$&$&') : value, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Split a list in two halves of about equal weight and cut the box along its longer side, again and again. */
function divide(list: { index: number; value: number }[], x: number, y: number, w: number, h: number, ratio: number, out: Box[]) {
  if (!list.length || w < 1 || h < 1) return;
  if (list.length === 1) {
    out.push({ ...list[0], x, y, w, h });
    return;
  }
  const total = list.reduce((sum, item) => sum + item.value, 0);
  let cut = 1;
  let first = list[0].value;
  while (cut < list.length - 1 && first + list[cut].value / 2 < total / 2) first += list[cut++].value;
  const share = first / total;
  if (w * ratio >= h) {
    const part = Math.max(1, Math.min(w - 1, Math.round(w * share)));
    divide(list.slice(0, cut), x, y, part, h, ratio, out);
    divide(list.slice(cut), x + part, y, w - part, h, ratio, out);
  } else {
    const part = Math.max(1, Math.min(h - 1, Math.round(h * share)));
    divide(list.slice(0, cut), x, y, w, part, ratio, out);
    divide(list.slice(cut), x, y + part, w, h - part, ratio, out);
  }
}

/** A treemap built from tiles. Every block is as large as its value, with its name and size written inside. */
export default function AsciiTreemap({
  cellSize = 11,
  items = ITEMS,
  unit = 'MB',
  palette = PALETTE,
  live = 1,
  interactive = true,
  color,
  className,
  style,
}: AsciiTreemapProps) {
  const state = useRef({ boxes: [] as Box[] });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, pointer, tile }) => {
      const list = items
        .map((item, index) => ({ index, value: Math.max(0.001, item.value * (1 + 0.18 * live * Math.sin(time * 0.35 + index * 1.9))) }))
        .sort((a, b) => b.value - a.value);
      const total = list.reduce((sum, item) => sum + item.value, 0);
      const boxes: Box[] = [];
      divide(list, 0, 0, cols, rows, cellWidth / cellHeight, boxes);
      state.current.boxes = boxes;

      for (const box of boxes) {
        const item = items[box.index];
        const tone = rgbOf(palette[box.index % palette.length]);
        // One free column and row between blocks.
        const w = box.w - 1;
        const h = box.h - 1;
        const over = interactive && pointer.active && pointer.col >= box.x && pointer.col < box.x + w && pointer.row >= box.y && pointer.row < box.y + h;
        const amount = `${Math.round(box.value).toLocaleString('en-US')} ${unit}`;
        const lines = [item.label, over ? `${((box.value / total) * 100).toFixed(1)}%` : amount];
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
            const text = w >= 4 && y >= 1 && y - 1 < lines.length && h >= y + 2 ? lines[y - 1] : '';
            const char = text && text.length <= w - 2 ? (text[x - 1] ?? ' ') : ' ';
            // A dim field with a brighter rim, so the block reads as a panel.
            const level = (edge ? 0.72 : 0.36) + (over ? 0.28 : 0) + (char !== ' ' ? 0 : ((x + y) % 2) * 0.03);
            tile(box.x + x, box.y + y, tone, level, char, y === 1 ? '#ffffff' : 'rgba(255,255,255,0.72)');
          }
        }
      }
    },
    { cellSize, tiles: true },
  );

  const label = `Treemap: ${items.map((item) => `${item.label} ${item.value} ${unit}`).join(', ')}`;
  return <canvas ref={ref} role="img" aria-label={label} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
