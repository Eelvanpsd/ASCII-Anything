'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas, type AsciiRgb } from './use-ascii-canvas';

export type AsciiKeyboardProps = {
  cellSize?: number;
  /** Light up keys as the visitor types. */
  listen?: boolean;
  /** Text the keyboard types by itself while nobody is typing. An empty string turns it off. */
  text?: string;
  speed?: number;
  /** Color of the keys. */
  keys?: string;
  /** Color of a pressed key. */
  accent?: string;
  /** Show the typed line above the keyboard. */
  output?: boolean;
  /** Keys can be pressed with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Key = { label: string; id: string; width: number };

const key = (label: string, width = 1, id = label): Key => ({ label, id, width });
const run = (chars: string) => chars.split('').map((char) => key(char));

// Five rows, fifteen units wide each.
const LAYOUT: Key[][] = [
  [...run('`1234567890-='), key('del', 2, 'backspace')],
  [key('tab', 1.5), ...run('qwertyuiop[]'), key('\\', 1.5)],
  [key('caps', 2, 'capslock'), ...run("asdfghjkl;'"), key('enter', 2)],
  [key('shift', 2.5), ...run('zxcvbnm,./'), key('shift', 2.5)],
  [key('ctrl', 1.5, 'control'), key('alt', 1.5), key('cmd', 1.5, 'meta'), key('', 6, ' '), key('cmd', 1.5, 'meta'), key('alt', 1.5), key('ctrl', 1.5, 'control')],
];

function rgbOf(hex: string): AsciiRgb {
  const value = hex.replace('#', '');
  const n = parseInt(value.length === 3 ? value.replace(/./g, '$&$&') : value, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A keyboard built from tiles. Keys light up as you type, and it types by itself when left alone. */
export default function AsciiKeyboard({
  cellSize = 11,
  listen = true,
  text = 'ascii anything, built from characters.',
  speed = 1,
  keys = '#30333b',
  accent = '#f0b03f',
  output = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiKeyboardProps) {
  const state = useRef({ held: new Set<string>(), heat: new Map<string, number>(), line: '', lastReal: -10, next: 0, index: 0, clicked: '', now: 0 });

  useEffect(() => {
    if (!listen) return;
    const s = state.current;
    const type = (id: string) => {
      s.heat.set(id, 1);
      if (id === 'backspace') s.line = s.line.slice(0, -1);
      else if (id === 'enter') s.line = '';
      else if (id.length === 1) s.line += id;
    };
    const down = (event: KeyboardEvent) => {
      const id = event.key.toLowerCase();
      if (s.lastReal < s.now - 3) s.line = '';
      s.lastReal = s.now;
      s.held.add(id);
      type(id);
    };
    const up = (event: KeyboardEvent) => s.held.delete(event.key.toLowerCase());
    const clear = () => s.held.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, [listen]);

  const ref = useAsciiCanvas(
    ({ cols, rows, time, delta, pointer, tile, put }) => {
      const s = state.current;
      s.now = time;
      // One unit of key width in cells. The keyboard shrinks to fit narrow canvases.
      const pitch = Math.max(2, Math.min(6, Math.floor((cols - 1) / 15)));
      const tall = pitch >= 4 ? 2 : 1;
      const wide = pitch * 15 - 1;
      const left = Math.floor((cols - wide) / 2);
      const height = LAYOUT.length * (tall + 1) - 1;
      const top = Math.max(output ? 2 : 0, Math.floor((rows - height) / 2) + (output ? 1 : 0));

      // Type the demo text while the visitor is idle.
      if (text && time - s.lastReal > 3 && time > s.next) {
        if (s.index >= text.length) {
          s.index = 0;
          s.line = '';
          s.next = time + 0.6;
        } else {
          const char = text[s.index++].toLowerCase();
          s.heat.set(char, 1);
          s.line += char;
          s.next = time + (s.index === text.length ? 2.2 : (0.07 + Math.random() * 0.09) / Math.max(0.1, speed));
        }
      }

      const base = rgbOf(keys);
      const lit = rgbOf(accent);
      let hit = '';
      LAYOUT.forEach((line, r) => {
        let unit = 0;
        line.forEach((item) => {
          const from = left + Math.round(unit * pitch);
          unit += item.width;
          const to = left + Math.round(unit * pitch) - 2;
          const row = top + r * (tall + 1);
          const over = interactive && pointer.active && pointer.col >= from && pointer.col <= to && pointer.row >= row && pointer.row < row + tall;
          if (over && pointer.down) hit = item.id;

          const pressed = s.held.has(item.id) || (over && pointer.down);
          const heat = pressed ? 1 : Math.max(0, (s.heat.get(item.id) ?? 0) - delta * 3.2);
          s.heat.set(item.id, heat);
          const k = heat * heat;
          const tone: AsciiRgb = [base[0] + (lit[0] - base[0]) * k, base[1] + (lit[1] - base[1]) * k, base[2] + (lit[2] - base[2]) * k];
          const label = item.label.length <= to - from + 1 ? item.label : '';
          const start = from + Math.floor((to - from + 1 - label.length) / 2);
          for (let y = 0; y < tall; y++) {
            for (let x = from; x <= to; x++) {
              const char = y === tall - 1 ? (label[x - start] ?? ' ') : ' ';
              tile(x, row + y, tone, over && !pressed ? 1.3 : 1, char, k > 0.4 ? '#0a0a0b' : '#e4e4e8');
            }
          }
        });
      });

      // A click types the key once.
      if (hit && hit !== s.clicked) {
        s.lastReal = time;
        if (hit === 'backspace') s.line = s.line.slice(0, -1);
        else if (hit === 'enter') s.line = '';
        else if (hit.length === 1) s.line += hit;
      }
      s.clicked = hit;

      if (output) {
        const room = wide - 3;
        const shown = s.line.length > room ? s.line.slice(-room) : s.line;
        const line = `> ${shown}${Math.floor(time * 2) % 2 ? '_' : ' '}`;
        for (let i = 0; i < line.length; i++) put(left + i, top - 2, line[i], i < 2 ? 0.45 : 0.95, i < 2 ? accent : undefined);
      }
    },
    { cellSize, tiles: true },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
