'use client';

import { useEffect, useState, type CSSProperties } from 'react';

export type AsciiHashProps = {
  /** Hex digits after the prefix. */
  length?: number;
  /** Leading zeros a winning hash must have. */
  zeros?: number;
  prefix?: string;
  /** How fast hashes are tried. */
  speed?: number;
  /** Seconds a found hash stays before mining starts again. */
  hold?: number;
  /** Color of the leading zeros once a hash is found. */
  accent?: string;
  className?: string;
  style?: CSSProperties;
};

const HEX = '0123456789abcdef';
const hex = (length: number) => Array.from({ length }, () => HEX[Math.floor(Math.random() * 16)]).join('');

const srOnly: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
};

/** A hash that keeps being guessed until one starts with enough zeros, like a miner at work. */
export default function AsciiHash({
  length = 32,
  zeros = 5,
  prefix = '0x',
  speed = 1,
  hold = 1.6,
  accent = '#f0b03f',
  className,
  style,
}: AsciiHashProps) {
  const lead = Math.max(0, Math.min(length, Math.round(zeros)));
  const [value, setValue] = useState('0'.repeat(Math.max(0, length)));
  const [found, setFound] = useState(true);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer: ReturnType<typeof setTimeout>;
    let tries = 0;
    const tick = () => {
      tries++;
      // Each try has a small chance to win, so the wait feels like real mining.
      if (tries > 12 && Math.random() < 0.06) {
        tries = 0;
        setValue('0'.repeat(lead) + hex(length - lead));
        setFound(true);
        timer = setTimeout(tick, hold * 1000);
        return;
      }
      setValue(hex(length));
      setFound(false);
      timer = setTimeout(tick, 55 / speed);
    };
    timer = setTimeout(tick, hold * 500);
    return () => clearTimeout(timer);
  }, [length, lead, speed, hold]);

  return (
    <span className={className} style={{ position: 'relative', whiteSpace: 'pre', fontVariantNumeric: 'tabular-nums', ...style }}>
      <span style={srOnly}>Mining a block hash</span>
      <span aria-hidden>
        {prefix}
        <span style={found ? { color: accent } : undefined}>{value.slice(0, lead)}</span>
        {value.slice(lead)}
      </span>
    </span>
  );
}
