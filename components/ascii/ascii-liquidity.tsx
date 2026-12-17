'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiLiquidityProps = {
  cellSize?: number;
  /** Token on the right of the active bin. */
  base?: string;
  /** Token on the left of the active bin. */
  quote?: string;
  /** Price of the bin the pool starts in. */
  price?: number;
  /** Price change from one bin to the next, in percent. */
  step?: number;
  /** Swaps per second. */
  rate?: number;
  /** Color of the quote token bins. */
  tint?: string;
  /** Color of the base token bins. */
  accent?: string;
  /** Show the bin under the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** Liquidity spread over price bins: one token on each side of the active bin, and swaps that eat through bins and move the price. Simulated. */
export default function AsciiLiquidity({
  cellSize = 11,
  base = 'AVAX',
  quote = 'USDC',
  price = 36.74,
  step = 0.2,
  rate = 1.2,
  tint = '#5b7cfa',
  accent = '#e84142',
  interactive = true,
  color,
  className,
  style,
}: AsciiLiquidityProps) {
  // The active bin is kept as a float: its fraction is how far the current bin has been traded through.
  const state = useRef({ at: 0, target: 0, due: 1, note: '', age: 9 });

  const ref = useAsciiCanvas(
    ({ cols, rows, delta, pointer, put }) => {
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      const write = (text: string, col: number, row: number, alpha: number, ink?: string) => {
        for (let i = 0; i < text.length; i++) if (col + i >= 0 && col + i < cols) put(col + i, row, text[i], alpha, ink);
      };
      const floor = rows - 4;
      const top = 3;
      const tall = floor - top;
      const bins = Math.floor((cols - 1) / 3);
      if (tall < 3 || bins < 6) return;
      const middle = Math.floor(bins / 2);

      if ((s.due -= dt * rate) <= 0) {
        s.due = 0.6 + Math.random() * 0.9;
        // Swaps drift back toward the middle of the range more often than away from it.
        const move = (Math.random() - 0.5 - s.target * 0.04) * 9;
        s.target = Math.max(-middle * 0.6, Math.min(middle * 0.6, s.target + move));
        s.note = `${move > 0 ? 'BUY' : 'SELL'} ${base}`;
        s.age = 0;
      }
      s.at += (s.target - s.at) * (1 - Math.exp(-dt * 3));
      s.age += dt;
      const active = Math.floor(s.at);
      const part = s.at - active;
      const priceOf = (bin: number) => price * Math.pow(1 + step / 100, bin);
      const digits = price >= 1000 ? 1 : price >= 1 ? 3 : 5;
      // Liquidity is deposited as a hill around the starting price, with a few uneven bins.
      const depthOf = (bin: number) => Math.max(0.08, Math.exp(-(bin * bin) / (middle * middle * 0.28)) * (0.9 + 0.1 * Math.sin(bin * 2.7)));

      for (let i = 0; i < bins; i++) {
        const bin = i - middle;
        const col = 1 + i * 3;
        const height = Math.max(1, Math.round(depthOf(bin) * tall));
        const isActive = bin === active;
        for (let k = 0; k < height; k++) {
          const row = floor - k;
          // The active bin holds both tokens: the share already traded through is on top.
          const upper = isActive && k >= Math.round(height * (1 - part));
          const ink = bin > active || upper ? accent : tint;
          for (let w = 0; w < 2; w++) put(col + w, row, isActive ? '#' : k === height - 1 ? '=' : '%', isActive ? 1 : 0.42 + 0.3 * (k / tall), ink);
        }
        if (isActive) put(col, floor - height, 'v', 1);
      }
      for (let col = 0; col < cols; col++) put(col, floor + 1, '-', 0.25);

      const activeCol = 1 + (active + middle) * 3;
      const label = priceOf(s.at).toFixed(digits);
      write(label, Math.max(0, Math.min(cols - label.length, activeCol - Math.floor(label.length / 2))), floor + 2, 0.95);
      write(priceOf(-middle).toFixed(digits), 1, floor + 3, 0.4);
      const high = priceOf(bins - 1 - middle).toFixed(digits);
      write(high, cols - high.length - 1, floor + 3, 0.4);
      write(`${base} / ${quote}`, 1, 0, 0.95);
      write(quote, 1, 1, 0.7, tint);
      write(base, cols - base.length - 1, 1, 0.7, accent);
      const head = `BIN STEP ${step}%`;
      write(head, cols - head.length - 1, 0, 0.45);
      if (s.age < 1.4) write(s.note, Math.max(1, Math.min(cols - s.note.length - 1, activeCol + 3)), top - 1, 1 - s.age / 1.4, s.note.startsWith('BUY') ? accent : tint);

      if (interactive && pointer.active && pointer.row >= top && pointer.row <= floor) {
        const bin = Math.max(0, Math.min(bins - 1, Math.floor((pointer.col - 1) / 3))) - middle;
        const text = ` bin ${bin >= 0 ? '+' : ''}${bin}  ${priceOf(bin).toFixed(digits)} `;
        write(text, Math.max(0, Math.min(cols - text.length, pointer.col + 2)), Math.max(top, pointer.row - 1), 1);
        for (let row = top; row <= floor; row++) put(1 + (bin + middle) * 3 + 2, row, '|', 0.35);
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
