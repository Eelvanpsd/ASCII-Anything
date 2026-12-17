'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas, type AsciiRgb } from './use-ascii-canvas';

export type AsciiSplitFlapProps = {
  /** One phrase, several in an array, or several in one string split by `separator`. */
  text: string | string[];
  /** Phrases in one string are split on this. */
  separator?: string;
  cellSize?: number;
  /** Characters a flap runs through, in order. */
  charset?: string;
  /** Flaps turned per second. */
  speed?: number;
  /** Seconds a finished phrase stays on the board. */
  hold?: number;
  /** Seconds between one flap starting and the next. */
  stagger?: number;
  /** Color of the flaps. */
  tile?: string;
  /** Color of the letters. */
  ink?: string;
  className?: string;
  style?: CSSProperties;
};

const FLAPS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,:!?-/&+';

function rgbOf(hex: string): AsciiRgb {
  const value = hex.replace('#', '');
  const n = parseInt(value.length === 3 ? value.replace(/./g, '$&$&') : value, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A departure board. Every flap runs through the alphabet until it lands on its letter. */
export default function AsciiSplitFlap({
  text,
  separator = ' / ',
  cellSize = 26,
  charset = FLAPS,
  speed = 22,
  hold = 2.4,
  stagger = 0.03,
  tile = '#1b1d23',
  ink = '#ededed',
  className,
  style,
}: AsciiSplitFlapProps) {
  const state = useRef({ at: new Float32Array(0), phrase: -1, since: 0, landed: 0, key: '' });
  const phrases = (Array.isArray(text) ? text : text.split(separator)).map((phrase) => phrase.toUpperCase());

  const ref = useAsciiCanvas(
    ({ cols, rows, time, delta, tile: paint }) => {
      const s = state.current;
      // The whole canvas is the board. Phrases wrap by word and sit in the middle.
      const wide = cols;
      const tall = rows;
      const room = Math.max(1, wide - 2);
      const lines = phrases.map((phrase) => {
        const out: string[] = [];
        for (const part of phrase.split('\n')) {
          let line = '';
          for (const word of part.split(' ')) {
            if (line && line.length + 1 + word.length > room) {
              out.push(line);
              line = word;
            } else line = line ? `${line} ${word}` : word;
          }
          out.push(line.slice(0, room));
        }
        return out;
      });
      const key = `${phrases.join('|')}|${wide}|${tall}|${charset}`;
      if (s.key !== key) {
        s.key = key;
        s.at = new Float32Array(wide * tall);
        s.phrase = 0;
        s.since = time;
        s.landed = 0;
      }
      if (wide < 1 || tall < 1) return;

      const current = lines[s.phrase % lines.length];
      // Leave a blank row of flaps between lines when there is room for it.
      const gap = current.length * 2 - 1 <= tall ? 2 : 1;
      const first = Math.floor((tall - ((current.length - 1) * gap + 1)) / 2);
      const metal = rgbOf(tile);
      let moving = false;

      for (let row = 0; row < tall; row++) {
        const index = (row - first) / gap;
        const line = (Number.isInteger(index) && current[index]) || '';
        const pad = Math.floor((wide - line.length) / 2);
        for (let col = 0; col < wide; col++) {
          const i = row * wide + col;
          const target = Math.max(0, charset.indexOf(line[col - pad] ?? ' '));
          const started = time - s.since > (col + Math.abs(row - tall / 2) * 2) * stagger;
          let at = s.at[i];
          if (started && Math.floor(at) !== target) {
            // Flaps only turn forward, like the real thing.
            at = (at + Math.min(delta, 0.05) * speed) % charset.length;
            if (Math.floor(at) === target) at = target;
            s.at[i] = at;
          }
          const turning = Math.floor(at) !== target;
          if (turning || !started) moving = true;
          const part = at - Math.floor(at);
          // A turning flap catches the light halfway through.
          paint(col, row, metal, turning ? 1 + 0.5 * Math.sin(part * Math.PI) : 1, charset[Math.floor(at)], ink);
        }
      }

      if (moving) s.landed = time;
      else if (phrases.length > 1 && time - s.landed > hold) {
        s.phrase = (s.phrase + 1) % phrases.length;
        s.since = time;
        s.landed = time;
      }
    },
    { cellSize, tiles: true },
  );

  return <canvas ref={ref} role="img" aria-label={phrases.join('. ')} className={className} style={{ ...asciiCanvasStyle, ...style }} />;
}
