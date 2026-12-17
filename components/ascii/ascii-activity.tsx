'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas, type AsciiRgb } from './use-ascii-canvas';

export type AsciiActivityProps = {
  cellSize?: number;
  /** One count per day, oldest first. The last entry is today. Defaults to sample data. */
  data?: number[];
  /** Weeks shown. Fewer are drawn when the canvas is narrow. */
  weeks?: number;
  /** Word for what is counted. */
  label?: string;
  /** Color of a busy day. */
  accent?: string;
  /** Color of an empty day. */
  empty?: string;
  /** Fill the calendar in a sweep when it appears. */
  animate?: boolean;
  /** Show the count and date of the day under the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SHADES = [0, 0.3, 0.52, 0.76, 1];

function rgbOf(hex: string): AsciiRgb {
  const value = hex.replace('#', '');
  const n = parseInt(value.length === 3 ? value.replace(/./g, '$&$&') : value, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function sample(days: number) {
  return Array.from({ length: days }, (_, i) => {
    const seed = Math.sin(i * 127.1) * 43758.5453;
    const noise = seed - Math.floor(seed);
    // Busy stretches come and go over the year, and weekends are quiet.
    const season = 0.55 + 0.45 * Math.sin(i * 0.045) * Math.sin(i * 0.011 + 1);
    const weekend = i % 7 === 5 || i % 7 === 6 ? 0.25 : 1;
    return Math.floor(Math.pow(noise, 1.8) * 16 * season * weekend);
  });
}

/** A contribution calendar in tiles: one column per week, brighter tiles for busier days. */
export default function AsciiActivity({
  cellSize = 16,
  data,
  weeks = 52,
  label = 'contributions',
  accent = '#3fb950',
  empty = '#1b1d23',
  animate = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiActivityProps) {
  const state = useRef({ key: '', days: [] as number[], today: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, time, pointer, tile, put }) => {
      const s = state.current;
      const key = `${data ? data.join() : 'sample'}|${weeks}`;
      if (s.key !== key) {
        s.key = key;
        s.days = data ?? sample(weeks * 7);
        s.today = Date.now();
      }
      // Leave room for the weekday names on the left.
      const shown = Math.max(1, Math.min(weeks, cols - 5, Math.ceil(s.days.length / 7)));
      const left = Math.floor((cols - shown - 4) / 2) + 4;
      const top = Math.max(1, Math.floor((rows - 10) / 2) + 1);
      const days = s.days.slice(-shown * 7);
      const peak = Math.max(1, ...days);
      const low = rgbOf(empty);
      const high = rgbOf(accent);
      const dateOf = (index: number) => new Date(s.today - (days.length - 1 - index) * 86400000);

      ['Mon', 'Wed', 'Fri'].forEach((name, i) => {
        for (let k = 0; k < 3; k++) put(left - 4 + k, top + 1 + i * 2, name[k], 0.45);
      });

      let total = 0;
      let hover = -1;
      let lastMonth = -1;
      let lastLabel = -9;
      for (let week = 0; week < shown; week++) {
        const month = dateOf(week * 7).getMonth();
        if (month !== lastMonth && week - lastLabel > 3 && week + 3 <= shown) {
          for (let k = 0; k < 3; k++) put(left + week + k, top - 1, MONTHS[month][k], 0.45);
          lastLabel = week;
        }
        lastMonth = month;
        for (let day = 0; day < 7; day++) {
          const index = week * 7 + day;
          const count = days[index] ?? 0;
          total += count;
          const level = count === 0 ? 0 : Math.min(4, Math.ceil((count / peak) * 4));
          const col = left + week;
          const row = top + day;
          const over = interactive && pointer.active && pointer.col === col && pointer.row === row;
          if (over) hover = index;
          // The sweep runs from the oldest week to today.
          const reveal = animate ? Math.max(0, Math.min(1, time * 3 - (week + day * 0.6) * 0.07)) : 1;
          const k = SHADES[level] * reveal;
          const tone: AsciiRgb = [low[0] + (high[0] - low[0]) * k, low[1] + (high[1] - low[1]) * k, low[2] + (high[2] - low[2]) * k];
          const newest = index === days.length - 1;
          tile(col, row, tone, over ? 1.5 : newest ? 1.15 + 0.25 * Math.sin(time * 3) : 1, level >= 3 && reveal > 0.9 ? (level === 4 ? '#' : '+') : ' ');
        }
      }

      const line =
        hover >= 0
          ? `${days[hover]} ${label} on ${MONTHS[dateOf(hover).getMonth()]} ${dateOf(hover).getDate()}`
          : `${total.toLocaleString('en-US')} ${label} in the last ${shown} weeks`;
      for (let i = 0; i < line.length && left - 4 + i < cols; i++) put(left - 4 + i, top + 8, line[i], hover >= 0 ? 0.95 : 0.6);

      // Legend on the right, when there is room next to the summary.
      const legend = left + shown - 14;
      if (legend > left - 4 + line.length + 2) {
        'less'.split('').forEach((char, i) => put(legend + i, top + 8, char, 0.45));
        SHADES.forEach((shade, i) => tile(legend + 5 + i, top + 8, [low[0] + (high[0] - low[0]) * shade, low[1] + (high[1] - low[1]) * shade, low[2] + (high[2] - low[2]) * shade], 1));
        'more'.split('').forEach((char, i) => put(legend + 11 + i, top + 8, char, 0.45));
      }
    },
    { cellSize, tiles: true },
  );

  return <canvas ref={ref} role="img" aria-label={`Calendar of ${label} over the last ${weeks} weeks`} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
