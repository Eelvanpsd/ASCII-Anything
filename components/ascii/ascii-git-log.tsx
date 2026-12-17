'use client';

import { useEffect, useState, type CSSProperties } from 'react';

export type AsciiGitCommit = {
  /** The graph column of this row, drawn with `*`, `|`, `/` and `\`. A row with only a graph and no message is a connector. */
  graph: string;
  hash?: string;
  message?: string;
  author?: string;
  /** A branch or tag name shown before the message. */
  ref?: string;
};

export type AsciiGitLogProps = {
  /** Newest first, like `git log --graph`. Defaults to a sample history. */
  commits?: AsciiGitCommit[];
  /** Rows visible at once. */
  rows?: number;
  /** Seconds between two new rows. 0 shows the whole log without motion. */
  interval?: number;
  /** Colors of the graph lanes, from left to right. */
  lanes?: string[];
  /** Color of commit hashes. */
  accent?: string;
  className?: string;
  style?: CSSProperties;
};

const LOG: AsciiGitCommit[] = [
  { graph: '*', hash: '27f111f', message: 'feat: add usage meter', author: 'maya', ref: 'main' },
  { graph: '*', hash: '8ac9d2a', message: 'feat: wire webhook stub', author: 'omar' },
  { graph: '|\\' },
  { graph: '| *', hash: 'c65ae06', message: 'fix: null check in session refresh', author: 'lena', ref: 'fix/session' },
  { graph: '| *', hash: '2af438f', message: 'perf: cache tenant lookups', author: 'dev' },
  { graph: '|/' },
  { graph: '*', hash: 'd65236b', message: 'docs: update API reference', author: 'ana', ref: 'v1.48.0' },
  { graph: '*', hash: '1a646f1', message: 'merge feat/billing', author: 'kai' },
  { graph: '|\\' },
  { graph: '| *', hash: '61b5bb5', message: 'feat: add invoice export', author: 'lena', ref: 'feat/billing' },
  { graph: '| |\\' },
  { graph: '| | *', hash: 'ecc593f', message: 'test: cover proration edge cases', author: 'omar' },
  { graph: '| |/' },
  { graph: '| *', hash: '0ed3d70', message: 'feat: add invoice endpoint', author: 'lena' },
  { graph: '|/' },
  { graph: '*', hash: '2d7e1df', message: 'fix: retry idempotent requests', author: 'maya' },
  { graph: '*', hash: 'adea2cf', message: 'chore: bump runtime to 22', author: 'dev' },
  { graph: '*', hash: '25a97c4', message: 'feat: add refresh token rotation', author: 'kai' },
  { graph: '*', hash: 'f83a755', message: 'feat: expire idle sessions', author: 'maya' },
];
const LANES = ['#ededed', '#5b7cfa', '#2bb673', '#ec4899'];
const NOISE = '0123456789abcdef';

/** A commit hash that settles from random hex digits. */
function Hash({ value, fresh }: { value: string; fresh: boolean }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!fresh) return;
    let frame = 0;
    const timer = setInterval(() => {
      frame++;
      const settled = Math.floor((frame / 8) * value.length);
      setShown(value.slice(0, settled) + Array.from(value.slice(settled), () => NOISE[Math.floor(Math.random() * NOISE.length)]).join(''));
      if (frame >= 8) clearInterval(timer);
    }, 40);
    return () => clearInterval(timer);
  }, [value, fresh]);
  return <>{fresh ? shown : value}</>;
}

/** A commit history with its branch graph. New commits arrive at the top and older ones scroll away. */
export default function AsciiGitLog({ commits = LOG, rows = 12, interval = 1.1, lanes = LANES, accent = '#f0b03f', className, style }: AsciiGitLogProps) {
  // Number of rows that have arrived so far. The log is read from the bottom up and starts over at the end.
  const [arrived, setArrived] = useState(rows);

  useEffect(() => {
    if (interval <= 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setArrived((value) => value + 1), interval * 1000);
    return () => clearInterval(timer);
  }, [interval]);

  const total = commits.length;
  const moving = interval > 0 && total > 0;
  const visible = Array.from({ length: Math.min(rows, total) }, (_, i) => {
    // Row 0 is the newest one on screen.
    const index = moving ? (((total - arrived + i) % total) + total) % total : i;
    return { commit: commits[index], id: moving ? arrived - i : i, newest: moving && i === 0 };
  });
  const graphWidth = Math.max(1, ...commits.map((commit) => commit.graph.length)) + 1;
  const messageWidth = Math.max(8, ...commits.map((commit) => (commit.message?.length ?? 0) + (commit.ref ? commit.ref.length + 3 : 0)));

  return (
    <pre
      role="img"
      aria-label={`Commit history: ${commits.filter((commit) => commit.message).map((commit) => commit.message).join(', ')}`}
      className={className}
      style={{ margin: 0, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', lineHeight: 1.35, whiteSpace: 'pre', ...style }}
    >
      <span aria-hidden>
        {visible.map(({ commit, id, newest }) => (
          <span key={id} style={{ display: 'block' }}>
            {commit.graph.padEnd(graphWidth).split('').map((char, column) => (
              <span key={column} style={{ color: lanes[Math.floor(column / 2) % lanes.length], opacity: char === '*' ? 1 : 0.6 }}>
                {char}
              </span>
            ))}
            {commit.hash ? (
              <>
                <span style={{ color: accent }}>
                  <Hash value={commit.hash} fresh={newest} />
                </span>{' '}
                {commit.ref && <span style={{ color: lanes[Math.floor(commit.graph.indexOf('*') / 2) % lanes.length] }}>({commit.ref}) </span>}
                <span style={{ opacity: newest ? 1 : 0.85 }}>{commit.message}</span>
                {' '.repeat(Math.max(1, messageWidth - (commit.message?.length ?? 0) - (commit.ref ? commit.ref.length + 3 : 0) + 2))}
                <span style={{ opacity: 0.45 }}>{commit.author}</span>
              </>
            ) : (
              ' '
            )}
          </span>
        ))}
      </span>
    </pre>
  );
}
