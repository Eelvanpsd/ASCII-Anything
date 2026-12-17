'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiTradesProps = {
  cellSize?: number;
  /** Pair shown in the header. */
  pair?: string;
  /** Price the tape starts at. */
  price?: number;
  /** Trades per second. */
  rate?: number;
  /** Color of buys. */
  up?: string;
  /** Color of sells. */
  down?: string;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Trade = { buy: boolean; size: number; price: number; at: number; born: number };

/** A trade tape. Every fill slides in at the top with its side, size and price, and large ones stand out. The trades are simulated. */
export default function AsciiTrades({ cellSize = 12, pair = 'AVAX / USD', price = 36.74, rate = 5, up = '#3fb950', down = '#f85149', color, className, style }: AsciiTradesProps) {
  const state = useRef({ list: [] as Trade[], last: 0, due: 0, start: 0, buys: 0, sells: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, time, delta, put }) => {
      const s = state.current;
      // Cheap assets need more digits to show a move.
      const digits = price >= 1000 ? 2 : price >= 1 ? 3 : 5;
      if (!s.last) {
        s.last = price;
        s.start = Date.now() - time * 1000;
      }
      s.due -= Math.min(delta, 0.05) * rate;
      while (s.due <= 0) {
        s.due += 0.4 + Math.random() * 1.2;
        const buy = Math.random() < 0.5 + 0.25 * Math.sin(time * 0.3);
        // Most trades are small. Now and then a large one goes through.
        const size = Math.random() < 0.06 ? 2 + Math.random() * 6 : Math.pow(Math.random(), 2.5) * 1.4 + 0.002;
        s.last *= 1 + (buy ? 1 : -1) * size * 0.00006 + (Math.random() - 0.5) * 0.0003;
        s.list.unshift({ buy, size, price: s.last, at: s.start + time * 1000, born: time });
        if (buy) s.buys += size;
        else s.sells += size;
        if (s.list.length > 80) s.list.pop();
      }

      const write = (text: string, col: number, row: number, alpha: number, ink?: string) => {
        for (let i = 0; i < text.length; i++) if (col + i >= 0 && col + i < cols) put(col + i, row, text[i], alpha, ink);
      };
      const wide = cols >= 44;
      const lastText = s.last.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
      write(pair, 1, 0, 0.95);
      write(lastText, cols - 1 - lastText.length, 0, 0.95, s.list[0]?.buy ? up : down);
      write(wide ? 'TIME      SIDE      SIZE        PRICE' : 'SIDE      SIZE        PRICE', 1, 2, 0.4);
      for (let col = 1; col < cols - 1; col++) put(col, 3, '-', 0.2);

      const body = rows - 6;
      const barFrom = (wide ? 40 : 30) + 1;
      const barRoom = Math.max(0, cols - barFrom - 1);
      for (let i = 0; i < body && i < s.list.length; i++) {
        const trade = s.list[i];
        const ink = trade.buy ? up : down;
        const age = time - trade.born;
        const big = trade.size > 2;
        // Rows fade toward the bottom, and a new row flashes as it arrives.
        const alpha = Math.max(0.3, 1 - (i / body) * 0.6) * (age < 0.12 ? 0.5 : 1);
        const row = 4 + i;
        let col = 1;
        if (wide) {
          write(new Date(trade.at).toTimeString().slice(0, 8), col, row, alpha * 0.55);
          col += 10;
        }
        write(trade.buy ? 'BUY ' : 'SELL', col, row, alpha, ink);
        write(trade.size.toFixed(4).padStart(8), col + 6, row, alpha, big ? ink : undefined);
        write(trade.price.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }).padStart(13), col + 16, row, alpha, ink);
        const bar = Math.min(barRoom, Math.max(1, Math.round(Math.sqrt(trade.size / 8) * barRoom)));
        for (let k = 0; k < bar; k++) put(barFrom + k, row, big ? '#' : '=', alpha * (big ? 1 : 0.7), ink);
      }

      // Share of buy volume against sell volume since the start.
      const total = s.buys + s.sells || 1;
      const split = Math.round((s.buys / total) * (cols - 2));
      for (let k = 0; k < cols - 2; k++) put(1 + k, rows - 1, '|', 0.8, k < split ? up : down);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
