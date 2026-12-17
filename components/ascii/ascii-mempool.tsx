'use client';

import { useRef, type CSSProperties } from 'react';
import { mix, rgb, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiMempoolProps = {
  cellSize?: number;
  /** Transactions that reach the mempool per second. */
  rate?: number;
  /** Seconds it takes to fill and mine a block. */
  blockTime?: number;
  /** Color of transactions that pay a low fee. */
  tint?: string;
  /** Color of transactions that pay a high fee. */
  accent?: string;
  /** Show block heights and counts. */
  labels?: boolean;
  /** Draw a faint cell grid behind the scene. */
  grid?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Block = { height: number; fees: number[] };

const TEXT = '#ededed';

/** Pending transactions wait in a pool, the best paying ones are packed into the next block, and full blocks are mined. The data is simulated. */
export default function AsciiMempool({
  cellSize = 10,
  rate = 16,
  blockTime = 6,
  tint = '#5b7cfa',
  accent = '#f0b03f',
  labels = true,
  grid = true,
  color,
  className,
  style,
}: AsciiMempoolProps) {
  const state = useRef({ key: '', pool: new Float32Array(0), born: new Float32Array(0), mined: [] as Block[], next: [] as number[], height: 18204331, arrive: 0, pack: 0, slide: 0, flash: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, time, delta, tile, put }) => {
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      // Blocks are squares on screen, so they are wider than tall in cells.
      const kept = cols < 64 ? 1 : cols < 96 ? 2 : 3;
      const side = Math.max(4, Math.min(16, Math.floor((cols * 0.6 - (kept + 1) * 2) / (kept + 1)), Math.floor(((rows - 6) * cellHeight) / cellWidth)));
      const tall = Math.max(3, Math.round((side * cellWidth) / cellHeight));
      const slots = side * tall;
      const top = Math.floor((rows - tall) / 2);
      const pitch = side + 2;
      const blocksWide = (kept + 1) * pitch;
      const poolLeft = blocksWide + 3;
      const poolWide = Math.max(4, cols - poolLeft - 1);
      const poolTall = Math.max(3, Math.min(rows - 4, tall + 4));
      const poolTop = Math.floor((rows - poolTall) / 2);
      const key = `${poolWide}|${poolTall}|${slots}`;
      if (s.key !== key) {
        s.key = key;
        s.pool = new Float32Array(poolWide * poolTall);
        s.born = new Float32Array(poolWide * poolTall);
        s.next = [];
        s.mined = Array.from({ length: kept }, (_, i) => ({ height: s.height - kept + i, fees: Array.from({ length: slots }, () => 0.15 + Math.random() * 0.8) }));
        for (let i = 0; i < s.pool.length * 0.35; i++) s.pool[Math.floor(Math.random() * s.pool.length)] = 0.05 + Math.pow(Math.random(), 2) * 0.95;
      }
      const low = rgb(tint);
      const high = rgb(accent);
      const tone = (fee: number): Rgb => mix(low, high, fee);

      // New transactions land in a free spot of the pool.
      s.arrive += dt * rate;
      while (s.arrive >= 1) {
        s.arrive--;
        const spot = Math.floor(Math.random() * s.pool.length);
        if (!s.pool[spot]) {
          s.pool[spot] = 0.05 + Math.pow(Math.random(), 2) * 0.95;
          s.born[spot] = time;
        }
      }
      // The next block takes the best paying transaction that is waiting.
      s.pack += (dt * slots) / Math.max(0.5, blockTime);
      while (s.pack >= 1 && s.next.length < slots) {
        s.pack--;
        let best = -1;
        for (let i = 0; i < s.pool.length; i++) if (s.pool[i] > (best < 0 ? 0 : s.pool[best])) best = i;
        if (best < 0) break;
        s.next.push(s.pool[best]);
        s.pool[best] = 0;
      }
      if (s.next.length >= slots) {
        s.mined.push({ height: s.height++, fees: s.next });
        if (s.mined.length > kept) s.mined.shift();
        s.next = [];
        s.slide = 1;
        s.flash = 1;
      }
      s.slide = Math.max(0, s.slide - dt * 2.2);
      s.flash = Math.max(0, s.flash - dt * 1.3);
      const shift = Math.round(s.slide * s.slide * pitch);

      const drawBlock = (left: number, fees: number[], level: number, glow: number) => {
        for (let i = 0; i < slots; i++) {
          // Blocks fill from the bottom row up.
          const col = left + (i % side);
          const row = top + tall - 1 - Math.floor(i / side);
          if (col < 0 || col >= cols) continue;
          if (i < fees.length) tile(col, row, mix(tone(fees[i]), [255, 255, 255], glow * 0.5), level, fees[i] > 0.8 ? '#' : fees[i] > 0.45 ? '+' : ' ');
          else tile(col, row, [24, 26, 32], 1, ' ');
        }
      };
      const write = (text: string, col: number, row: number, alpha: number, ink = TEXT) => {
        for (let i = 0; i < text.length; i++) if (col + i >= 0 && col + i < cols) put(col + i, row, text[i], alpha, ink);
      };

      s.mined.forEach((block, i) => {
        const newest = i === s.mined.length - 1;
        const left = 1 + (i + kept - s.mined.length) * pitch + shift;
        drawBlock(left, block.fees, newest ? 0.78 : 0.56, newest ? s.flash : 0);
        if (labels) write(`#${String(block.height).slice(-side + 1)}`, left, top - 2, newest ? 0.9 : 0.5, newest && s.flash > 0.05 ? accent : TEXT);
      });
      const nextLeft = 1 + kept * pitch + shift;
      drawBlock(nextLeft, s.next, 1.05, 0);
      if (labels) {
        write('next', nextLeft, top - 2, 0.9, accent);
        write(`${Math.round((s.next.length / slots) * 100)}%`.padStart(4), nextLeft + side - 4, top + tall + 1, 0.8);
        write('mined', 1, top + tall + 1, 0.45);
        write('mempool', poolLeft, poolTop - 2, 0.9);
      }
      for (let row = 1; row < rows - 1; row++) if (row % 2) put(blocksWide + 1, row, '|', 0.3);

      let waiting = 0;
      for (let i = 0; i < s.pool.length; i++) {
        const fee = s.pool[i];
        const col = poolLeft + (i % poolWide);
        const row = poolTop + Math.floor(i / poolWide);
        if (!fee) {
          if ((col + row) % 2 === 0) put(col, row, '.', 0.12);
          continue;
        }
        waiting++;
        // A transaction blinks white for a moment when it arrives.
        const fresh = Math.max(0, 1 - (time - s.born[i]) * 3);
        tile(col, row, mix(tone(fee), [255, 255, 255], fresh * 0.7), 0.7 + fee * 0.4, fee > 0.8 ? '#' : fee > 0.45 ? '+' : ' ');
      }
      if (labels) write(`${waiting} waiting`, poolLeft, poolTop + poolTall + 1, 0.5);
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
