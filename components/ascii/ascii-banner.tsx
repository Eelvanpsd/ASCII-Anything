'use client';

import { useEffect, useState, type CSSProperties } from 'react';

export type AsciiBannerProps = {
  text: string;
  /** Character the letters are built from. */
  char?: string;
  /** Characters shown while a column is still appearing. */
  noise?: string;
  /** Reveal the banner column by column when it mounts. */
  animate?: boolean;
  speed?: number;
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
  '!': [4, 4, 4, 0, 4], '?': [14, 1, 6, 0, 4], '.': [0, 0, 0, 0, 4], '-': [0, 0, 14, 0, 0], ' ': [0, 0, 0, 0, 0],
};

/** Five rows of text. Every font pixel is two characters wide so letters look square. */
function build(text: string, char: string) {
  const rows = ['', '', '', '', ''];
  for (const letter of text.toUpperCase()) {
    const bits = FONT[letter] ?? FONT['?'];
    for (let row = 0; row < 5; row++) {
      for (let bit = 4; bit >= 0; bit--) rows[row] += (bits[row] >> bit) & 1 ? char + char : '  ';
      rows[row] += '  ';
    }
  }
  return rows.map((row) => row.slice(0, -2));
}

/** Large block letters set in plain text, like a terminal banner. */
export default function AsciiBanner({
  text,
  char = '█',
  noise = '░▒▓',
  animate = true,
  speed = 1,
  className,
  style,
}: AsciiBannerProps) {
  const rows = build(text, char[0] ?? '#');
  const width = rows[0].length;
  // null means the reveal has finished.
  const [edge, setEdge] = useState<number | null>(animate ? 0 : null);

  useEffect(() => {
    if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const timer = setTimeout(() => setEdge(null), 0);
      return () => clearTimeout(timer);
    }
    let frame = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const next = ((now - started) / 1000) * 70 * speed;
      if (next >= width + 6) {
        setEdge(null);
        return;
      }
      setEdge(next);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animate, speed, width, text]);

  const lines =
    edge === null
      ? rows
      : rows.map((row, line) =>
          [...row]
            .map((cell, col) => {
              if (col < edge - 6) return cell;
              if (col > edge || cell === ' ') return ' ';
              return noise[(col * 7 + line * 3 + Math.floor(edge) * 5) % noise.length] ?? cell;
            })
            .join(''),
        );

  return (
    <pre
      role="img"
      aria-label={text}
      className={className}
      style={{ margin: 0, lineHeight: 1.05, fontFamily: 'inherit', whiteSpace: 'pre', ...style }}
    >
      {lines.join('\n')}
    </pre>
  );
}
