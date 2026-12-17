'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';

export type AsciiCounterProps = {
  /** Number to count up to. */
  to: number;
  from?: number;
  /** Seconds the count takes. */
  duration?: number;
  decimals?: number;
  /** Thousands separator. Pass an empty string for none. */
  separator?: string;
  prefix?: string;
  suffix?: string;
  /** Character settled digits are built from. */
  char?: string;
  /** Characters a digit flickers through while it is still counting. */
  noise?: string;
  /** Build unsettled digits from the noise characters. */
  scramble?: boolean;
  className?: string;
  style?: CSSProperties;
};

// 5 by 5 pixel glyphs, one number per row, one bit per pixel.
const FONT: Record<string, number[]> = {
  0: [14, 19, 21, 25, 14], 1: [4, 12, 4, 4, 14], 2: [30, 1, 14, 16, 31], 3: [30, 1, 14, 1, 30],
  4: [18, 18, 31, 2, 2], 5: [31, 16, 30, 1, 30], 6: [14, 16, 30, 17, 14], 7: [31, 1, 2, 4, 4],
  8: [14, 17, 14, 17, 14], 9: [14, 17, 15, 1, 14],
  A: [14, 17, 31, 17, 17], B: [30, 17, 30, 17, 30], C: [15, 16, 16, 16, 15], D: [30, 17, 17, 17, 30],
  E: [31, 16, 30, 16, 31], F: [31, 16, 30, 16, 16], G: [15, 16, 19, 17, 15], H: [17, 17, 31, 17, 17],
  I: [31, 4, 4, 4, 31], J: [7, 2, 2, 18, 12], K: [17, 18, 28, 18, 17], L: [16, 16, 16, 16, 31],
  M: [17, 27, 21, 17, 17], N: [17, 25, 21, 19, 17], O: [14, 17, 17, 17, 14], P: [30, 17, 30, 16, 16],
  Q: [14, 17, 21, 18, 13], R: [30, 17, 30, 18, 17], S: [15, 16, 14, 1, 30], T: [31, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 14], V: [17, 17, 17, 10, 4], W: [17, 17, 21, 27, 17], X: [17, 10, 4, 10, 17],
  Y: [17, 10, 4, 4, 4], Z: [31, 2, 4, 8, 31],
  ',': [0, 0, 0, 4, 8], '.': [0, 0, 0, 0, 4], '-': [0, 0, 14, 0, 0], '+': [0, 4, 14, 4, 0],
  $: [15, 20, 14, 5, 30], '%': [25, 26, 4, 11, 19], ':': [0, 4, 0, 4, 0], ' ': [0, 0, 0, 0, 0],
};
// Punctuation takes half the width of a digit.
const NARROW = new Set([',', '.', ':', ' ']);

function format(value: number, decimals: number, separator: string) {
  const [whole, fraction] = Math.abs(value).toFixed(decimals).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
  return `${value < 0 ? '-' : ''}${grouped}${fraction ? `.${fraction}` : ''}`;
}

/** Five rows of text. A glyph in `loose` is drawn with noise characters instead of the solid one. */
function build(text: string, char: string, noise: string, loose: (index: number) => boolean, tick: number) {
  const rows = ['', '', '', '', ''];
  [...text.toUpperCase()].forEach((letter, index) => {
    const bits = FONT[letter] ?? FONT['-'];
    const from = NARROW.has(letter) ? 3 : 4;
    const to = NARROW.has(letter) ? 1 : 0;
    for (let row = 0; row < 5; row++) {
      for (let bit = from; bit >= to; bit--) {
        if (!((bits[row] >> bit) & 1)) rows[row] += '  ';
        else if (loose(index) && noise) {
          // A cheap hash keeps the flicker different in every cell and every frame.
          const pick = (k: number) => noise[Math.abs(Math.floor(Math.sin(index * 91 + row * 17 + bit * 7 + k + tick * 13) * 9973)) % noise.length];
          rows[row] += pick(0) + pick(1);
        } else rows[row] += char + char;
      }
      rows[row] += '  ';
    }
  });
  return rows.map((row) => row.slice(0, -2));
}

/** A number in large block digits built from characters. It counts up when it scrolls into view. */
export default function AsciiCounter({
  to,
  from = 0,
  duration = 1.8,
  decimals = 0,
  separator = ',',
  prefix = '',
  suffix = '',
  char = '#',
  noise = ':+*%@',
  scramble = true,
  className,
  style,
}: AsciiCounterProps) {
  const final = format(to, decimals, separator);
  // `settled` counts the glyphs of the number that have stopped. null means the count has finished.
  const [state, setState] = useState<{ text: string; settled: number; tick: number } | null>({
    text: format(from, decimals, separator).padStart(final.length, ' '),
    settled: 0,
    tick: 0,
  });
  const root = useRef<HTMLPreElement>(null);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let frame = 0;
    let painted = 0;
    let tick = 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const target = format(to, decimals, separator);

    const run = () => {
      const started = performance.now();
      const step = (now: number) => {
        const progress = reduced ? 1 : Math.min(1, (now - started) / (duration * 1000));
        if (progress === 1) {
          setState(null);
          return;
        }
        frame = requestAnimationFrame(step);
        if (now - painted < 50) return;
        painted = now;
        const eased = 1 - Math.pow(1 - progress, 3);
        const settled = Math.floor(progress * target.length);
        const counting = format(from + (to - from) * eased, decimals, separator).padStart(target.length, ' ');
        // Places settle from the left. The rest keep counting.
        setState({ text: target.slice(0, settled) + counting.slice(settled), settled, tick: ++tick });
      };
      frame = requestAnimationFrame(step);
    };

    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watcher.disconnect();
      run();
    });
    watcher.observe(element);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [to, from, duration, decimals, separator]);

  const solid = char[0] ?? '#';
  const number = state?.text ?? final;
  const rows = build(
    `${prefix}${number}${suffix}`,
    solid,
    scramble ? noise : '',
    (index) => state !== null && index >= prefix.length + state.settled && index < prefix.length + number.length,
    state?.tick ?? 0,
  );

  return (
    <pre
      ref={root}
      role="img"
      aria-label={`${prefix}${final}${suffix}`}
      className={className}
      style={{ margin: 0, display: 'inline-block', lineHeight: 1, fontFamily: 'inherit', textAlign: 'left', ...style }}
    >
      {rows.join('\n')}
    </pre>
  );
}
