'use client';

import { useEffect, useState, type CSSProperties } from 'react';

export type AsciiStatusService = {
  name: string;
  /** One entry per day, oldest first: 0 operational, 1 degraded, 2 outage. Defaults to sample data. */
  days?: number[];
};

export type AsciiStatusProps = {
  services?: AsciiStatusService[];
  /** Days of history in every bar. */
  days?: number;
  /** Fill the bars in a sweep when the page appears. */
  animate?: boolean;
  /** Colors for operational, degraded and outage. */
  colors?: [string, string, string];
  className?: string;
  style?: CSSProperties;
};

const SERVICES: AsciiStatusService[] = [
  { name: 'API' },
  { name: 'Web app' },
  { name: 'Dashboard' },
  { name: 'Database' },
  { name: 'Auth' },
  { name: 'Webhooks' },
  { name: 'CDN' },
];
const COLORS: [string, string, string] = ['#3fb950', '#f0b03f', '#f85149'];
const MARKS = ['|', '!', 'X'];

function sample(name: string, days: number) {
  let seed = 0;
  for (const char of name) seed = (seed * 31 + char.charCodeAt(0)) % 9973;
  return Array.from({ length: days }, (_, i) => {
    const s = Math.sin((seed + 1) * 12.9898 + i * 78.233) * 43758.5453;
    const noise = s - Math.floor(s);
    return noise > 0.992 ? 2 : noise > 0.955 ? 1 : 0;
  });
}

/** A status page in plain characters: one bar of daily marks per service, with its uptime. */
export default function AsciiStatus({ services = SERVICES, days = 45, animate = true, colors = COLORS, className, style }: AsciiStatusProps) {
  const [shown, setShown] = useState(animate ? 0 : days);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const timer = setTimeout(() => setShown(days), 0);
      return () => clearTimeout(timer);
    }
    let count = 0;
    const timer = setInterval(() => {
      count += 2;
      setShown(Math.min(days, count));
      if (count >= days) clearInterval(timer);
    }, 30);
    return () => clearInterval(timer);
  }, [animate, days]);

  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => (value + 1) % 60), 1000);
    return () => clearInterval(timer);
  }, []);

  const rows = services.map((service) => {
    const history = (service.days ?? sample(service.name, days)).slice(-days);
    const up = history.reduce((sum, day) => sum + (day === 0 ? 1 : day === 1 ? 0.6 : 0), 0) / Math.max(1, history.length);
    return { name: service.name, history, up, state: history[history.length - 1] ?? 0 };
  });
  const worst = Math.max(0, ...rows.map((row) => row.state));
  const names = Math.max(7, ...rows.map((row) => row.name.length));
  const width = 2 + names + 2 + days + 2 + 7;
  const headline = ['All systems operational', 'Some systems are degraded', 'An outage is in progress'][worst];
  const updated = `updated ${seconds}s ago`;
  const rule = `+${'-'.repeat(width - 2)}+`;
  const dim: CSSProperties = { opacity: 0.4 };

  return (
    <pre
      role="img"
      aria-label={`${headline}. ${rows.map((row) => `${row.name} ${(row.up * 100).toFixed(2)} percent uptime`).join(', ')}`}
      className={className}
      style={{ margin: 0, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', lineHeight: 1.35, whiteSpace: 'pre', ...style }}
    >
      <span aria-hidden>
        <span style={dim}>{rule}</span>
        {'\n'}
        <span style={dim}>| </span>
        <span style={{ color: colors[worst] }}>{worst ? '!' : '*'} </span>
        {headline}
        {' '.repeat(Math.max(1, width - 6 - headline.length - updated.length))}
        <span style={{ opacity: 0.55 }}>{updated}</span>
        <span style={dim}> |</span>
        {'\n'}
        <span style={dim}>{rule}</span>
        {'\n\n'}
        <span style={{ opacity: 0.5 }}>
          {`  ${'Service'.padEnd(names)}  ${`${days} days ago`.padEnd(days - 5)}today   uptime`}
        </span>
        {'\n'}
        {rows.map((row) => (
          <span key={row.name}>
            <span style={{ color: colors[row.state] }}>{row.state ? '! ' : '+ '}</span>
            {row.name.padEnd(names)}
            {'  '}
            {row.history.map((day, i) => (
              <span key={i} style={i < shown ? { color: colors[day], opacity: day ? 1 : 0.8 } : { opacity: 0.18 }}>
                {i < shown ? MARKS[day] : '.'}
              </span>
            ))}
            {' '.repeat(Math.max(0, days - row.history.length))}
            <span style={{ opacity: shown >= days ? 0.85 : 0.25 }}>{`  ${(row.up * 100).toFixed(2).padStart(6)}%`}</span>
            {'\n'}
          </span>
        ))}
        {'\n'}
        <span style={{ opacity: 0.5 }}>
          {'  '}
          <span style={{ color: colors[0] }}>|</span> operational{'   '}
          <span style={{ color: colors[1] }}>!</span> degraded{'   '}
          <span style={{ color: colors[2] }}>X</span> outage
        </span>
      </span>
    </pre>
  );
}
