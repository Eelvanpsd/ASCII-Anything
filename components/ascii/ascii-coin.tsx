'use client';

import type { CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiCoinToken = 'btc' | 'eth' | 'sol' | 'avax' | 'bnb';

export type AsciiCoinProps = {
  cellSize?: number;
  /** Which mark is on the coin. 'all' shows the next one on every half turn. */
  token?: AsciiCoinToken | 'all';
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Tint the coin with the token's color. */
  colored?: boolean;
  /** Turn the coin with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Mark = (x: number, y: number) => boolean;

function polygon(points: number[][]): Mark {
  return (x, y) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
}

const any = (...marks: Mark[]): Mark => (x, y) => marks.some((mark) => mark(x, y));

// Simplified marks in a -1 to 1 box, y pointing down.
const MARKS: Record<AsciiCoinToken, { mark: Mark; tint: string }> = {
  btc: {
    tint: '#f7931a',
    mark: (x, y) => {
      const bump = (cy: number, rx: number) => {
        const outer = ((x - 0.05) / rx) ** 2 + ((y - cy) / 0.4) ** 2;
        const inner = ((x - 0.05) / (rx - 0.3)) ** 2 + ((y - cy) / 0.2) ** 2;
        return x > 0.05 && outer < 1 && inner > 1;
      };
      const stem = x > -0.55 && x < -0.22 && Math.abs(y) < 0.8;
      const bars = x > -0.72 && x < 0.1 && (Math.abs(Math.abs(y) - 0.69) < 0.11 || Math.abs(y) < 0.1);
      const ticks = Math.abs(Math.abs(y) - 0.9) < 0.12 && (Math.abs(x + 0.3) < 0.08 || Math.abs(x) < 0.08);
      return stem || bars || ticks || bump(-0.4, 0.55) || bump(0.4, 0.62);
    },
  },
  eth: {
    tint: '#8c9eff',
    mark: any(
      polygon([[0, -1], [0.62, 0.03], [0, 0.38], [-0.62, 0.03]]),
      polygon([[-0.62, 0.17], [0, 0.53], [0.62, 0.17], [0, 1]]),
    ),
  },
  sol: {
    tint: '#14f195',
    mark: (x, y) => {
      for (const [center, lean] of [[-0.56, 1], [0, -1], [0.56, 1]]) {
        if (Math.abs(y - center) < 0.17 && Math.abs(x + lean * (y - center)) < 0.72) return true;
      }
      return false;
    },
  },
  avax: {
    tint: '#e84142',
    mark: any(
      polygon([[-0.95, 0.78], [0, -0.88], [0.34, -0.28], [-0.24, 0.78]]),
      polygon([[0.2, 0.78], [0.95, 0.78], [0.575, 0.14]]),
    ),
  },
  bnb: {
    tint: '#f3ba2f',
    mark: (x, y) => {
      const ax = Math.abs(x);
      const ay = Math.abs(y);
      const sum = ax + ay;
      return sum < 0.24 || (sum > 0.5 && sum < 0.8 && ax < 0.52 && ay > 0.13) || Math.abs(ax - 0.8) + ay < 0.2;
    },
  },
};

const ORDER: AsciiCoinToken[] = ['btc', 'eth', 'sol', 'avax', 'bnb'];

/** A spinning coin with a token mark on its face. */
export default function AsciiCoin({
  cellSize = 10,
  token = 'all',
  speed = 1,
  size = 1,
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiCoinProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, pointer, put }) => {
      const radius = Math.min(width, height) * 0.4 * size;
      const follow = interactive && pointer.active;
      const angle = follow ? (pointer.x / width - 0.5) * Math.PI * 2.4 : time * speed * 1.3;
      const cos = Math.cos(angle);
      const flat = Math.max(0.05, Math.abs(cos));
      // The visible face sits half a coin thickness toward the viewer's side.
      const shift = 0.1 * Math.sin(angle) * Math.sign(cos || 1);
      const reach = Math.abs(shift);
      const turn = Math.floor((angle + Math.PI / 2) / Math.PI);
      const key = token === 'all' ? ORDER[((turn % ORDER.length) + ORDER.length) % ORDER.length] : token;
      const { mark, tint } = MARKS[key] ?? MARKS.btc;
      const paint = colored ? tint : undefined;
      const light = 0.4 + 0.6 * Math.abs(cos);

      for (let row = 0; row < rows; row++) {
        const y = ((row + 0.5) * cellHeight - height / 2) / radius;
        if (Math.abs(y) > 1) continue;
        for (let col = 0; col < cols; col++) {
          const x = ((col + 0.5) * cellWidth - width / 2) / radius;
          const edge = x - Math.max(-reach, Math.min(reach, x));
          if ((edge / flat) ** 2 + y * y > 1) continue;
          const u = (x - shift) / flat;
          const d = u * u + y * y;
          if (d > 1) put(col, row, '|', 0.45, paint);
          else if (d > 0.76) put(col, row, d > 0.9 ? '#' : '=', light, paint);
          else if (mark(u / 0.6, y / 0.6)) put(col, row, '@', Math.min(1, light + 0.15), paint);
          else if ((col + row) % 2 === 0) put(col, row, ':', light * 0.4, paint);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
