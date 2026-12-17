'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiBlocksProps = {
  cellSize?: number;
  /** Seconds between two new blocks. */
  interval?: number;
  /** Height of the first block. */
  height?: number;
  /** Color of the newest block. */
  accent?: string;
  /** Mine a block when the pointer is pressed. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Block = { number: number; hash: string; txs: number; age: number };

const WIDTH = 16;
const PITCH = 21;
const HEX = '0123456789abcdef';
const hex = (length: number) => Array.from({ length }, () => HEX[Math.floor(Math.random() * 16)]).join('');

/** A blockchain sliding by. Each new block scrambles until its hash settles. */
export default function AsciiBlocks({
  cellSize = 12,
  interval = 2.4,
  height = 18204113,
  accent = '#f0b03f',
  interactive = true,
  color,
  className,
  style,
}: AsciiBlocksProps) {
  const state = useRef({ blocks: [] as Block[], wait: 0, slide: 0, wasDown: false });

  const ref = useAsciiCanvas(
    ({ cols, rows, delta, pointer, put }) => {
      const s = state.current;
      const mine = () => {
        const number = s.blocks.length ? s.blocks[0].number + 1 : height;
        s.blocks.unshift({ number, hash: `0x${hex(4)}..${hex(4)}`, txs: 40 + Math.floor(Math.random() * 260), age: 0 });
        s.blocks.length = Math.min(s.blocks.length, 24);
        s.slide = PITCH;
        s.wait = interval;
      };
      while (s.blocks.length < Math.ceil(cols / PITCH) + 1) {
        mine();
        s.blocks[0].age = 9;
        s.slide = 0;
      }
      s.wait -= delta;
      if (s.wait <= 0 || (interactive && pointer.down && !s.wasDown)) mine();
      s.wasDown = pointer.down;
      s.slide *= Math.exp(-delta * 7);
      for (const block of s.blocks) block.age += delta;

      const text = (col: number, row: number, value: string, alpha: number, tint?: string) => {
        for (let i = 0; i < value.length; i++) {
          if (col + i >= 0 && col + i < cols && row >= 0 && row < rows) put(col + i, row, value[i], alpha, tint);
        }
      };
      const top = Math.floor((rows - 5) / 2);
      const right = cols - WIDTH - 2 + Math.round(s.slide);
      const border = `+${'-'.repeat(WIDTH - 2)}+`;
      const line = (value: string) => `| ${value.padEnd(WIDTH - 4).slice(0, WIDTH - 4)} |`;

      s.blocks.forEach((block, i) => {
        const col = right - i * PITCH;
        if (col + WIDTH < 0) return;
        const fresh = block.age < 0.9;
        const tint = i === 0 ? accent : undefined;
        const alpha = i === 0 ? 1 : Math.max(0.35, 0.85 - i * 0.1);
        text(col, top, border, alpha, tint);
        text(col, top + 1, line(`#${block.number}`), alpha, tint);
        text(col, top + 2, line(fresh ? `0x${hex(4)}..${hex(4)}` : block.hash), alpha, tint);
        text(col, top + 3, line(fresh ? 'mining' + '.'.repeat(1 + (Math.floor(block.age * 6) % 3)) : `${block.txs} txs`), alpha * 0.8, tint);
        text(col, top + 4, border, alpha, tint);
        if (i > 0) text(col + WIDTH, top + 2, '-'.repeat(PITCH - WIDTH), 0.45);
      });
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
