'use client';

import { useEffect, useState, type CSSProperties } from 'react';

export type AsciiPriceProps = {
  /** Pair shown above the price. */
  pair?: string;
  /** Current price. When it changes, the digits that changed flicker. */
  price?: number;
  /** Let the price wander on its own. Turn it off when you feed real data. */
  simulate?: boolean;
  /** Digits after the decimal point. */
  decimals?: number;
  /** Character the digits are built from. */
  char?: string;
  /** Characters a digit flickers through while it changes. */
  noise?: string;
  /** Points in the chart under the price. */
  history?: number;
  /** Color of a rising price. */
  up?: string;
  /** Color of a falling price. */
  down?: string;
  className?: string;
  style?: CSSProperties;
};

// 5 by 5 pixel digits, one number per row, one bit per pixel.
const FONT: Record<string, number[]> = {
  0: [14, 19, 21, 25, 14], 1: [4, 12, 4, 4, 14], 2: [30, 1, 14, 16, 31], 3: [30, 1, 14, 1, 30], 4: [18, 18, 31, 2, 2],
  5: [31, 16, 30, 1, 30], 6: [14, 16, 30, 17, 14], 7: [31, 1, 2, 4, 4], 8: [14, 17, 14, 17, 14], 9: [14, 17, 15, 1, 14],
};
const NARROW: Record<string, number[]> = { ',': [0, 0, 0, 1, 2], '.': [0, 0, 0, 0, 1] };
const LEVELS = '_.-~^';

/** A large price built from characters, with its change and a small chart drawn in punctuation. */
export default function AsciiPrice({
  pair = 'BTC / USD',
  price = 64231.5,
  simulate = true,
  decimals = 2,
  char = '#',
  noise = ':+*%@',
  history = 48,
  up = '#3fb950',
  down = '#f85149',
  className,
  style,
}: AsciiPriceProps) {
  const [view, setView] = useState(() => ({ value: price, open: price, points: Array.from({ length: history }, (_, i) => price * (1 + 0.004 * Math.sin(i * 0.4) + 0.002 * Math.sin(i * 1.3))) }));
  const [frame, setFrame] = useState(0);
  const [changed, setChanged] = useState({ text: '', at: [] as number[] });

  useEffect(() => {
    // A new price from outside joins the chart.
    const timer = setTimeout(() => setView((current) => (current.value === price ? current : { ...current, value: price, points: [...current.points.slice(1), price] })), 0);
    return () => clearTimeout(timer);
  }, [price]);

  useEffect(() => {
    if (!simulate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => {
      setView((current) => {
        const value = current.value * (1 + (Math.random() - 0.48) * 0.0016);
        return { ...current, value, points: [...current.points.slice(-(history - 1)), value] };
      });
    }, 900);
    return () => clearInterval(timer);
  }, [simulate, history]);

  useEffect(() => {
    const timer = setInterval(() => setFrame((value) => value + 1), 60);
    return () => clearInterval(timer);
  }, []);

  const text = view.value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  // Remember when each digit last changed, so it can flicker for a few frames.
  let marks = changed.at;
  if (changed.text !== text) {
    marks = [...text].map((digit, i) => (changed.text && changed.text[i] !== digit ? frame : (changed.at[i] ?? -99)));
    setChanged({ text, at: marks });
  }
  const fill = char[0] ?? '#';
  const rows = Array.from({ length: 5 }, (_, row) =>
    [...text]
      .map((digit, i) => {
        const narrow = NARROW[digit];
        const bits = narrow ?? FONT[digit] ?? FONT[0];
        const loose = frame - (marks[i] ?? -99) < 4;
        let out = '';
        for (let bit = narrow ? 1 : 4; bit >= 0; bit--) {
          const on = (bits[row] >> bit) & 1;
          out += !on ? '  ' : loose ? (noise[(row * 3 + bit * 5 + frame * 7 + i) % noise.length] ?? fill).repeat(2) : fill + fill;
        }
        return out;
      })
      .join('  '),
  );
  const width = rows[0].length;

  const change = ((view.value - view.open) / view.open) * 100;
  const rising = change >= 0;
  const tone = rising ? up : down;
  const low = Math.min(...view.points);
  const span = Math.max(...view.points) - low || 1;
  // Three text rows give fifteen height steps for the chart.
  const points = Array.from({ length: width }, (_, col) => {
    const at = (col / Math.max(1, width - 1)) * (view.points.length - 1);
    const a = view.points[Math.floor(at)];
    const b = view.points[Math.ceil(at)] ?? a;
    return Math.min(14, Math.floor((((a + (b - a) * (at - Math.floor(at))) - low) / span) * 14.99));
  });
  const chart = [2, 1, 0].map((band) => points.map((level) => (Math.floor(level / 5) === band ? LEVELS[level % 5] : Math.floor(level / 5) > band ? ':' : ' ')).join(''));
  const head = `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`;

  return (
    <pre
      role="img"
      aria-label={`${pair} ${text}, ${head}`}
      className={className}
      style={{ margin: 0, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', lineHeight: 1.05, whiteSpace: 'pre', ...style }}
    >
      <span aria-hidden>
        <span style={{ opacity: 0.6 }}>{pair}</span>
        {' '.repeat(Math.max(1, width - pair.length - head.length))}
        <span style={{ color: tone }}>{head}</span>
        {'\n\n'}
        {rows.join('\n')}
        {'\n\n'}
        {chart.map((line, i) => (
          <span key={i} style={{ display: 'block', color: tone }}>
            {[...line].map((mark, col) => (
              <span key={col} style={mark === ':' ? { opacity: 0.3 } : undefined}>
                {mark}
              </span>
            ))}
          </span>
        ))}
      </span>
    </pre>
  );
}
