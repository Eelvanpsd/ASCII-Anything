'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiCandle = { open: number; high: number; low: number; close: number; volume?: number };

export type AsciiChartProps = {
  cellSize?: number;
  /** Candlesticks, or a line with a shaded area under it. */
  mode?: 'candles' | 'area';
  /** Your own candles, oldest first. Leave it out to run the built-in simulation. */
  candles?: AsciiCandle[];
  /** Simulation speed. */
  speed?: number;
  /** Seconds one simulated candle lasts. */
  interval?: number;
  /** How wild the simulated price is. */
  volatility?: number;
  /** Starting price of the simulation. */
  price?: number;
  /** Character candle bodies are filled with. */
  body?: string;
  /** Show the volume strip under the chart. */
  volume?: boolean;
  /** Color of rising candles. */
  up?: string;
  /** Color of falling candles. */
  down?: string;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const AXIS = 10;
const FILL = '#*+=-:.';

function label(value: number) {
  return value >= 1000 ? value.toFixed(0) : value >= 10 ? value.toFixed(2) : value.toFixed(4);
}

/** A candlestick chart drawn in characters. Runs on simulated prices unless you pass candles. */
export default function AsciiChart({
  cellSize = 11,
  mode = 'candles',
  candles,
  speed = 1,
  interval = 1.2,
  volatility = 1,
  price = 64000,
  body = '#',
  volume = true,
  up = '#3fb950',
  down = '#f85149',
  color,
  className,
  style,
}: AsciiChartProps) {
  const state = useRef({ list: [] as AsciiCandle[], clock: 0, trend: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, delta, put }) => {
      const s = state.current;
      const walk = (from: number, dt: number) => {
        s.trend = s.trend * 0.9 + (Math.random() - 0.5) * 0.1;
        return Math.max(from * 0.2, from * (1 + (s.trend * 0.004 + (Math.random() - 0.5) * 0.012) * volatility * Math.sqrt(dt * 4)));
      };

      if (!candles) {
        if (s.list.length === 0) {
          let last = price;
          for (let i = 0; i < 240; i++) {
            const open = last;
            let high = open;
            let low = open;
            for (let k = 0; k < 6; k++) {
              last = walk(last, 0.25);
              high = Math.max(high, last);
              low = Math.min(low, last);
            }
            s.list.push({ open, high, low, close: last, volume: 0.2 + Math.random() + (high - low) / open * 40 });
          }
        }
        const current = s.list[s.list.length - 1];
        current.close = walk(current.close, delta * speed);
        current.high = Math.max(current.high, current.close);
        current.low = Math.min(current.low, current.close);
        current.volume = (current.volume ?? 0) + Math.random() * delta * speed * 1.2;
        s.clock += delta * speed;
        if (s.clock >= interval) {
          s.clock = 0;
          s.list.push({ open: current.close, high: current.close, low: current.close, close: current.close, volume: 0.1 });
          if (s.list.length > 400) s.list.shift();
        }
      }

      const plot = cols - AXIS;
      const pitch = mode === 'area' ? 1 : 4;
      const visible = (candles ?? s.list).slice(-Math.floor(plot / pitch));
      if (visible.length === 0 || rows < 4) return;

      // The lower rows hold the volume strip when there is room for it.
      const strip = volume && rows >= 14 ? Math.min(5, Math.floor(rows / 5)) : 0;
      const area = strip ? rows - strip - 1 : rows;

      let max = -Infinity;
      let min = Infinity;
      let busiest = 0;
      for (const candle of visible) {
        max = Math.max(max, candle.high);
        min = Math.min(min, candle.low);
        busiest = Math.max(busiest, candle.volume ?? 0);
      }
      const pad = (max - min || 1) * 0.08;
      max += pad;
      min -= pad;
      const rowOf = (value: number) => Math.round(((max - value) / (max - min)) * (area - 1));
      const text = (col: number, row: number, value: string, alpha: number, tint?: string) => {
        for (let i = 0; i < value.length; i++) if (col + i < cols) put(col + i, row, value[i], alpha, tint);
      };

      const last = visible[visible.length - 1];
      const lastRow = rowOf(last.close);
      const lastTint = last.close >= last.open ? up : down;
      const offset = plot - visible.length * pitch;
      // A candle is three columns wide. Guides use the fourth column between two candles.
      const free = (offset + 3) % 4;

      // Axis, grid and labels.
      for (let row = 0; row < rows; row++) {
        const tick = row < area && row % 4 === 2;
        put(plot, row, row === area ? '+' : tick ? '+' : '|', 0.3);
        if (row === area) {
          for (let col = 0; col < plot; col++) put(col, row, '-', 0.22);
          text(plot + 2, row, 'vol', 0.4);
        } else if (tick && row !== lastRow) {
          if (pitch === 4) for (let col = free; col < plot; col += 4) put(col, row, '.', 0.2);
          text(plot + 2, row, label(max - ((max - min) * row) / (area - 1)), 0.45);
        }
      }

      if (mode === 'area') {
        const tint = last.close >= visible[0].close ? up : down;
        let before = rowOf(visible[0].close);
        visible.forEach((candle, i) => {
          const col = offset + i;
          const row = rowOf(candle.close);
          put(col, row, row < before ? '/' : row > before ? '\\' : '_', 1, tint);
          // Fill under the line, fading toward the floor.
          for (let below = row + 1; below < area; below++) {
            const depth = (below - row) / Math.max(1, area - row);
            put(col, below, FILL[Math.min(FILL.length - 1, Math.floor(depth * FILL.length))], (1 - depth) * 0.55, tint);
          }
          before = row;
        });
      } else {
        for (let col = free; col < plot; col += 4) put(col, lastRow, '-', 0.6, lastTint);
        visible.forEach((candle, i) => {
          const col = offset + i * 4;
          const tint = candle.close >= candle.open ? up : down;
          const top = rowOf(Math.max(candle.open, candle.close));
          const bottom = rowOf(Math.min(candle.open, candle.close));
          for (let row = rowOf(candle.high); row <= rowOf(candle.low); row++) {
            if (row >= top && row <= bottom) {
              const char = top === bottom ? '=' : body;
              for (let k = 0; k < 3; k++) put(col + k, row, char, 1, tint);
            } else {
              put(col + 1, row, '|', 0.7, tint);
            }
          }
        });
      }

      if (strip && busiest > 0) {
        visible.forEach((candle, i) => {
          const size = Math.round(((candle.volume ?? 0) / busiest) * strip);
          const tint = candle.close >= candle.open ? up : down;
          for (let k = 0; k < size; k++) {
            for (let w = 0; w < (pitch === 4 ? 3 : 1); w++) put(offset + i * pitch + w, rows - 1 - k, k === size - 1 ? '.' : ':', 0.6, tint);
          }
        });
      }
      text(plot, lastRow, `<${label(last.close)}`, 1, lastTint);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
