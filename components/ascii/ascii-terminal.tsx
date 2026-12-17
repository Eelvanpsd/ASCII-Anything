'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

export type AsciiTerminalProps = {
  /**
   * The session, one entry per line. A prefix sets the kind of line:
   * `$ ` a typed command, `~ ` a progress bar, `+ ` a success, `! ` an error. Anything else is plain output.
   */
  lines?: string[];
  /** Text in the title bar. */
  title?: string;
  /** Width of the window, in characters. */
  columns?: number;
  /** Lines visible inside the window. Older lines scroll away. */
  rows?: number;
  speed?: number;
  /** Start over after the last line. */
  loop?: boolean;
  /** Color of the prompt, the progress bars and the cursor. */
  accent?: string;
  className?: string;
  style?: CSSProperties;
};

type Line = { kind: 'command' | 'progress' | 'ok' | 'error' | 'output'; text: string };
type View = { done: number; typed: number; percent: number };

const SESSION = [
  '$ npm create ascii-anything',
  'Reading the registry',
  '~ Copying components',
  '+ All components copied',
  '$ npm run dev',
  'Local: http://localhost:3000',
  '+ Compiled in 212ms',
];

const KINDS: Record<string, Line['kind']> = { '$ ': 'command', '~ ': 'progress', '+ ': 'ok', '! ': 'error' };
const TONES = { ok: '#3fb950', error: '#f85149' };

function parse(raw: string): Line {
  const kind = KINDS[raw.slice(0, 2)];
  return kind ? { kind, text: raw.slice(2) } : { kind: 'output', text: raw };
}

/** A terminal window drawn in characters. Commands are typed out, progress bars fill and output scrolls. */
export default function AsciiTerminal({
  lines = SESSION,
  title = 'zsh',
  columns = 52,
  rows = 9,
  speed = 1,
  loop = true,
  accent = '#f0b03f',
  className,
  style,
}: AsciiTerminalProps) {
  const key = lines.join('\n');
  const [view, setView] = useState<View>({ done: 0, typed: 0, percent: 0 });
  const [blink, setBlink] = useState(true);

  useEffect(() => {
    const all = key.split('\n').map(parse);
    let timer: ReturnType<typeof setTimeout>;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      timer = setTimeout(() => setView({ done: all.length, typed: 0, percent: 0 }), 0);
      return () => clearTimeout(timer);
    }
    const pace = Math.max(0.1, speed);
    let done = 0;
    let typed = 0;
    let percent = 0;
    const step = () => {
      if (done >= all.length) {
        if (!loop) return;
        done = typed = percent = 0;
        setView({ done, typed, percent });
        timer = setTimeout(step, 500 / pace);
        return;
      }
      const line = all[done];
      let wait = 260;
      if (line.kind === 'command' && typed < line.text.length) {
        typed++;
        wait = 35 + Math.random() * 70;
      } else if (line.kind === 'progress' && percent < 100) {
        percent = Math.min(100, percent + 3 + Math.random() * 9);
        wait = 70;
      } else {
        done++;
        typed = percent = 0;
        wait = done >= all.length ? 2600 : line.kind === 'command' ? 420 : 240;
      }
      setView({ done, typed, percent });
      timer = setTimeout(step, wait / pace);
    };
    timer = setTimeout(step, 500);
    return () => clearTimeout(timer);
  }, [key, speed, loop]);

  useEffect(() => {
    const timer = setInterval(() => setBlink((value) => !value), 520);
    return () => clearInterval(timer);
  }, []);

  const all = lines.map(parse);
  const inner = Math.max(12, columns - 4);
  const cut = (value: string, room: number) => (value.length > room ? `${value.slice(0, Math.max(0, room - 1))}~` : value);
  const cursor = blink ? '_' : ' ';

  const render = (line: Line, live: boolean, index: number): ReactNode => {
    let used = 0;
    let body: ReactNode;
    if (line.kind === 'command') {
      const shown = cut(live ? line.text.slice(0, view.typed) : line.text, inner - 3);
      used = 2 + shown.length + (live ? 1 : 0);
      body = (
        <>
          <span style={{ color: accent }}>$ </span>
          {shown}
          {live && <span style={{ color: accent }}>{cursor}</span>}
        </>
      );
    } else if (line.kind === 'progress') {
      const percent = live ? view.percent : 100;
      const width = Math.max(6, Math.min(20, inner - line.text.length - 9));
      const filled = Math.round((percent / 100) * width);
      const label = cut(line.text, inner - width - 9);
      const tail = ` ${String(Math.round(percent)).padStart(3)}%`;
      used = label.length + 2 + width + 1 + tail.length;
      body = (
        <>
          <span style={{ opacity: 0.7 }}>{label} [</span>
          <span style={{ color: accent }}>{'#'.repeat(filled)}</span>
          <span style={{ opacity: 0.35 }}>{'.'.repeat(width - filled)}</span>
          <span style={{ opacity: 0.7 }}>]{tail}</span>
        </>
      );
    } else {
      const mark = line.kind === 'ok' ? '+ ' : line.kind === 'error' ? '! ' : '';
      const shown = cut(mark + line.text, inner);
      used = shown.length;
      body = <span style={line.kind === 'output' ? { opacity: 0.6 } : { color: TONES[line.kind] }}>{shown}</span>;
    }
    return (
      <span key={index} style={{ display: 'block' }}>
        <span style={{ opacity: 0.4 }}>| </span>
        {body}
        {' '.repeat(Math.max(0, inner - used))}
        <span style={{ opacity: 0.4 }}> |</span>
      </span>
    );
  };

  const visible: ReactNode[] = [];
  const last = Math.min(view.done, all.length - 1);
  for (let i = Math.max(0, last - rows + 1); i <= last && all.length; i++) visible.push(render(all[i], i === view.done, i));
  if (view.done >= all.length && visible.length < rows) {
    visible.push(render({ kind: 'command', text: '' }, true, all.length));
  }
  while (visible.length < rows) visible.push(render({ kind: 'output', text: '' }, false, 1000 + visible.length));

  const name = ` ${cut(title, inner - 8)} `;
  const head = `+--[${name}]${'-'.repeat(Math.max(0, inner - name.length - 2))}+`;

  return (
    <pre
      role="img"
      aria-label={`Terminal session: ${all.filter((line) => line.kind === 'command').map((line) => line.text).join(', then ')}`}
      className={className}
      style={{ margin: 0, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', lineHeight: 1.3, whiteSpace: 'pre', ...style }}
    >
      <span aria-hidden>
        <span style={{ display: 'block', opacity: 0.4 }}>{head}</span>
        {visible.slice(-rows)}
        <span style={{ display: 'block', opacity: 0.4 }}>{`+${'-'.repeat(inner + 2)}+`}</span>
      </span>
    </pre>
  );
}
