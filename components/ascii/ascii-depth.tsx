'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiDepthProps = {
  cellSize?: number;
  /** Asset the depth is counted in. */
  asset?: string;
  /** Mid price the book is built around. */
  price?: number;
  /** Price distance covered on each side, as a share of the price. */
  range?: number;
  speed?: number;
  /** Color of the bids. */
  up?: string;
  /** Color of the asks. */
  down?: string;
  /** Show a crosshair with price and depth under the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

function hash(n: number) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

function wave(x: number, t: number) {
  return 0.5 + 0.25 * Math.sin(x * 1.7 + t) + 0.25 * Math.sin(x * 0.61 - t * 1.3);
}

/** A market depth chart: bids pile up to the left of the mid price, asks to the right. The book is simulated. */
export default function AsciiDepth({
  cellSize = 10,
  asset = 'AVAX',
  price = 36.74,
  range = 0.02,
  speed = 1,
  up = '#3fb950',
  down = '#f85149',
  interactive = true,
  color,
  className,
  style,
}: AsciiDepthProps) {
  const state = useRef({ mid: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, time, pointer, put }) => {
      const s = state.current;
      const t = time * speed;
      // The mid price wanders a little, which slides the whole book sideways.
      s.mid = price * (1 + 0.0012 * Math.sin(t * 0.5) + 0.0005 * Math.sin(t * 1.9));
      const center = Math.floor(cols / 2);
      const half = center - 1;
      const floor = rows - 3;
      const room = Math.max(3, floor - 3);
      const write = (text: string, col: number, row: number, alpha: number, ink?: string) => {
        for (let i = 0; i < text.length; i++) if (col + i >= 0 && col + i < cols) put(col + i, row, text[i], alpha, ink);
      };

      const sides = [-1, 1].map((side) => {
        // Every level adds some size. A few levels are walls that add a lot.
        const depth: number[] = [];
        let sum = 0;
        for (let i = 0; i < half; i++) {
          const wall = hash(i * 3.1 + side * 17) > 0.88 ? 7 + 6 * wave(i, t * 0.3) : 1;
          sum += (0.15 + wave(i * 0.4 + side * 9, t * 0.8) * (0.4 + i / half)) * wall;
          depth.push(sum);
        }
        return depth;
      });
      const peak = Math.max(sides[0][half - 1] ?? 1, sides[1][half - 1] ?? 1);

      sides.forEach((depth, index) => {
        const side = index ? 1 : -1;
        const ink = index ? down : up;
        for (let i = 0; i < half; i++) {
          const col = center + side * (i + 1);
          const height = (depth[i] / peak) * room;
          const full = Math.floor(height);
          for (let k = 0; k < full; k++) put(col, floor - k, (k + i) % 3 === 0 ? ':' : '.', 0.3 + 0.3 * (k / room), ink);
          // The outline uses a lower character when the column is only partly full.
          const part = height - full;
          put(col, floor - full, part > 0.66 ? '#' : part > 0.33 ? '=' : '_', 1, ink);
        }
      });

      for (let row = 2; row <= floor; row++) put(center, row, row % 2 ? '|' : ' ', 0.4);
      for (let col = 0; col < cols; col++) put(col, floor + 1, '-', 0.25);
      // Cheap assets need more digits to show a move.
      const digits = price >= 1000 ? 2 : price >= 1 ? 3 : 5;
      const format = (value: number, places = digits) => value.toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places });
      const label = format(s.mid);
      write(label, center - Math.floor(label.length / 2), 0, 0.95);
      write('BIDS', 1, 0, 0.6, up);
      write('ASKS', cols - 5, 0, 0.6, down);
      const edge = (side: number) => format(s.mid * (1 + side * range), Math.max(0, digits - 1));
      write(edge(-1), 1, floor + 2, 0.5);
      write(edge(1), cols - 1 - edge(1).length, floor + 2, 0.5);
      write(`SPREAD ${format(s.mid * 0.00008, digits + 1)}`, center - 6, floor + 2, 0.5);

      if (interactive && pointer.active && pointer.col !== center && pointer.col > 0 && pointer.col < cols - 1) {
        const side = pointer.col > center ? 1 : -1;
        const i = Math.min(half - 1, Math.abs(pointer.col - center) - 1);
        const at = s.mid * (1 + (side * range * (i + 1)) / half);
        for (let row = 2; row <= floor; row++) put(pointer.col, row, '|', 0.7);
        const text = ` ${format(at)}  ${(sides[side > 0 ? 1 : 0][i] * 190).toFixed(0)} ${asset} `;
        write(text, Math.max(0, Math.min(cols - text.length, pointer.col + (side > 0 ? -text.length - 1 : 2))), 2, 1, side > 0 ? down : up);
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
