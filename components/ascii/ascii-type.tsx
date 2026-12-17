'use client';

import { useEffect, useState, type CSSProperties } from 'react';

export type AsciiTypeProps = {
  /** One line, several in an array, or several in one string split by `separator`. */
  text: string | string[];
  /** Lines in one string are split on this. */
  separator?: string;
  /** Character the letters are built from. */
  char?: string;
  /** Characters a letter flickers through while it is being struck. */
  noise?: string;
  speed?: number;
  /** Show a block cursor after the last letter. */
  cursor?: boolean;
  /** Delete the line and type the next one. */
  loop?: boolean;
  /** Seconds a finished line stays before it is deleted. */
  pause?: number;
  className?: string;
  style?: CSSProperties;
};

// 5 by 5 pixel letters, one number per row, one bit per pixel.
const FONT: Record<string, number[]> = {
  A: [14, 17, 31, 17, 17], B: [30, 17, 30, 17, 30], C: [15, 16, 16, 16, 15], D: [30, 17, 17, 17, 30],
  E: [31, 16, 30, 16, 31], F: [31, 16, 30, 16, 16], G: [15, 16, 19, 17, 15], H: [17, 17, 31, 17, 17],
  I: [31, 4, 4, 4, 31], J: [7, 2, 2, 18, 12], K: [17, 18, 28, 18, 17], L: [16, 16, 16, 16, 31],
  M: [17, 27, 21, 17, 17], N: [17, 25, 21, 19, 17], O: [14, 17, 17, 17, 14], P: [30, 17, 30, 16, 16],
  Q: [14, 17, 21, 18, 13], R: [30, 17, 30, 18, 17], S: [15, 16, 14, 1, 30], T: [31, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 14], V: [17, 17, 17, 10, 4], W: [17, 17, 21, 27, 17], X: [17, 10, 4, 10, 17],
  Y: [17, 10, 4, 4, 4], Z: [31, 2, 4, 8, 31],
  0: [14, 19, 21, 25, 14], 1: [4, 12, 4, 4, 14], 2: [30, 1, 14, 16, 31], 3: [30, 1, 14, 1, 30],
  4: [18, 18, 31, 2, 2], 5: [31, 16, 30, 1, 30], 6: [14, 16, 30, 17, 14], 7: [31, 1, 2, 4, 4],
  8: [14, 17, 14, 17, 14], 9: [14, 17, 15, 1, 14],
  '!': [4, 4, 4, 0, 4], '?': [14, 1, 6, 0, 4], '.': [0, 0, 0, 0, 4], ',': [0, 0, 0, 4, 8], ':': [0, 4, 0, 4, 0],
  '-': [0, 0, 14, 0, 0], '/': [1, 2, 4, 8, 16], "'": [4, 4, 0, 0, 0], ' ': [0, 0, 0, 0, 0],
};

// Every font pixel is two characters wide so letters look square. A letter takes 10 columns plus a gap of 2.
const LETTER = 12;

/** A typewriter that strikes large block letters, each one built from characters. */
export default function AsciiType({
  text,
  separator = ' / ',
  char = '#',
  noise = ':+*%@',
  speed = 1,
  cursor = true,
  loop = true,
  pause = 1.6,
  className,
  style,
}: AsciiTypeProps) {
  const lines = (Array.isArray(text) ? text : text.split(separator)).map((line) => line.toUpperCase());
  const key = lines.join('\n');
  const [view, setView] = useState({ line: 0, count: 0, struck: -1 });
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    const all = key.split('\n');
    let timer: ReturnType<typeof setTimeout>;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      timer = setTimeout(() => setView({ line: 0, count: all[0].length, struck: -1 }), 0);
      return () => clearTimeout(timer);
    }

    const pace = Math.max(0.1, speed);
    let line = 0;
    let count = 0;
    let deleting = false;
    const step = () => {
      const full = all[line % all.length];
      if (!deleting) {
        count++;
        // The newest letter flickers for a moment before it settles.
        setView({ line, count, struck: count - 1 });
        if (count < full.length) timer = setTimeout(step, (90 + Math.random() * 90) / pace);
        else if (loop && all.length > 0) {
          deleting = true;
          timer = setTimeout(step, pause * 1000);
        }
        return;
      }
      count--;
      setView({ line, count, struck: -1 });
      if (count > 0) timer = setTimeout(step, 45 / pace);
      else {
        deleting = false;
        line++;
        timer = setTimeout(step, 320 / pace);
      }
    };
    timer = setTimeout(step, 320);
    return () => clearTimeout(timer);
  }, [key, speed, loop, pause]);

  useEffect(() => {
    const timer = setInterval(() => setFrame((value) => value + 1), 60);
    return () => clearInterval(timer);
  }, []);

  // A struck letter settles after two frames of noise.
  const [settledAt, setSettledAt] = useState({ id: '', frame: 0 });
  const id = `${view.line}:${view.struck}`;
  if (settledAt.id !== id) setSettledAt({ id, frame });
  const flicker = view.struck >= 0 && frame - settledAt.frame < 3;

  const current = lines[view.line % lines.length] ?? '';
  // The box is as wide as the longest line plus the cursor, so nothing jumps while typing.
  const width = (Math.max(1, ...lines.map((line) => line.length)) + 1) * LETTER;
  const fill = char[0] ?? '#';
  const blink = Math.floor(frame / 8) % 2 === 0;
  const rows = Array.from({ length: 5 }, (_, row) => {
    let out = '';
    for (let i = 0; i < view.count; i++) {
      const bits = FONT[current[i]] ?? FONT['?'];
      const loose = flicker && i === view.struck;
      for (let bit = 4; bit >= 0; bit--) {
        const on = (bits[row] >> bit) & 1;
        if (!on) out += '  ';
        else if (loose) out += (noise[(row * 3 + bit * 5 + frame * 7) % noise.length] ?? fill) + (noise[(row * 5 + bit * 3 + frame * 11) % noise.length] ?? fill);
        else out += fill + fill;
      }
      out += '  ';
    }
    if (cursor && blink) out += fill.repeat(4);
    return out.padEnd(width);
  });

  return (
    <pre role="img" aria-label={lines.join('. ')} className={className} style={{ margin: 0, lineHeight: 1.05, fontFamily: 'inherit', whiteSpace: 'pre', ...style }}>
      {rows.join('\n')}
    </pre>
  );
}
