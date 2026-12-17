'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiGasProps = {
  cellSize?: number;
  /** Base fee the simulation moves around. */
  base?: number;
  /** Unit shown next to the fee. */
  unit?: string;
  /** Seconds between two blocks. */
  blockTime?: number;
  /** Share of a block that is filled when the fee holds steady. */
  target?: number;
  /** Color of blocks under the target. */
  tint?: string;
  /** Color of blocks over the target. */
  accent?: string;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Block = { used: number; fee: number };

/** Gas used block by block, with the base fee rising after full blocks and falling after empty ones. The data is simulated. */
export default function AsciiGas({
  cellSize = 11,
  base = 25,
  unit = 'nAVAX',
  blockTime = 0.9,
  target = 0.5,
  tint = '#5b7cfa',
  accent = '#e84142',
  color,
  className,
  style,
}: AsciiGasProps) {
  const state = useRef({ blocks: [] as Block[], fee: base, due: 0, height: 52104880, demand: 0.5, slide: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, time, delta, put }) => {
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      const write = (text: string, col: number, row: number, alpha: number, ink?: string) => {
        for (let i = 0; i < text.length; i++) if (col + i >= 0 && col + i < cols) put(col + i, row, text[i], alpha, ink);
      };
      const top = 3;
      const floor = rows - 5;
      const tall = floor - top;
      const right = cols - 9;
      const slots = Math.floor((right - 1) / 3);
      if (tall < 3 || slots < 4) return;

      // Start with a full chart instead of an empty one.
      if (s.blocks.length === 0) {
        for (let i = 0; i < slots; i++) {
          const used = Math.max(0.05, Math.min(1, 0.5 + 0.38 * Math.sin(i * 0.31) + 0.2 * Math.sin(i * 1.17) + (Math.random() - 0.5) * 0.3));
          s.fee = Math.max(base * 0.2, s.fee * (1 + ((used - target) / target) * 0.125));
          s.blocks.push({ used, fee: s.fee });
        }
      }
      s.slide = Math.max(0, s.slide - dt * 6);
      if ((s.due -= dt) <= 0) {
        s.due = blockTime;
        // Demand comes in waves. A block over the target raises the fee, one under it lowers it.
        s.demand = Math.max(0.05, Math.min(1, 0.5 + 0.38 * Math.sin(time * 0.35) + 0.2 * Math.sin(time * 1.3) + (Math.random() - 0.5) * 0.3));
        const used = s.demand;
        s.fee = Math.max(base * 0.2, s.fee * (1 + ((used - target) / target) * 0.125));
        s.blocks.push({ used, fee: s.fee });
        s.height += 1;
        s.slide = 1;
        if (s.blocks.length > 200) s.blocks.shift();
      }
      const shown = s.blocks.slice(-slots);
      const peak = Math.max(base * 1.5, ...shown.map((block) => block.fee));

      // The target line and the scale.
      const targetRow = Math.round(floor - target * tall);
      for (let col = 1; col < right; col++) put(col, targetRow, '-', 0.25);
      write('target', right + 1, targetRow, 0.4);
      write('100%', right + 1, top, 0.4);
      write('0%', right + 1, floor, 0.4);

      shown.forEach((block, i) => {
        const col = right - 3 * (shown.length - i);
        const height = Math.max(1, Math.round(block.used * tall));
        const over = block.used > target;
        const fresh = i === shown.length - 1 ? 0.4 + 0.6 * (1 - s.slide) : 1;
        for (let k = 0; k < height; k++) {
          const row = floor - k;
          const mark = k === height - 1 ? '=' : over && row < targetRow ? '#' : '%';
          put(col, row, mark, (0.5 + 0.4 * (k / tall)) * fresh, over && row <= targetRow ? accent : tint);
          put(col + 1, row, mark, (0.5 + 0.4 * (k / tall)) * fresh, over && row <= targetRow ? accent : tint);
        }
        // The base fee as a line of points along the bottom band.
        const feeRow = rows - 2 - Math.round((block.fee / peak) * 2);
        put(col, feeRow, '*', 0.9, accent);
        put(col + 1, feeRow, '-', 0.5, accent);
      });
      for (let col = 1; col < right; col++) put(col, floor + 1, '-', 0.25);

      const last = s.blocks[s.blocks.length - 1];
      write('BASE FEE', 1, 0, 0.45);
      write(`${s.fee.toFixed(2)} ${unit}`, 10, 0, 0.95, last && last.used > target ? accent : undefined);
      const head = `BLOCK ${s.height.toLocaleString('en-US')}`;
      write(head, cols - head.length - 1, 0, 0.6);
      write('GAS USED', 1, 1, 0.45);
      write(`${Math.round((last?.used ?? 0) * 100)}%`, 10, 1, 0.95);
      write('fee', right + 1, rows - 3, 0.4);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
