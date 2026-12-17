'use client';

import { useEffect, useState, type ButtonHTMLAttributes, type CSSProperties } from 'react';

export type AsciiButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  /** The label. */
  children: string;
  /** Characters the frame is drawn with. */
  frame?: 'single' | 'double' | 'round';
  /** Empty columns on each side of the label. */
  padding?: number;
  /** Draw a shadow the button sinks into when it is pressed. */
  shadow?: boolean;
  /** Let the frame march around the label on hover and focus. */
  animate?: boolean;
  /** Color of the frame while it marches. */
  accent?: string;
};

const FRAMES = {
  single: { corners: '++++', across: '-', down: '|', march: '=' },
  double: { corners: '####', across: '=', down: 'H', march: '#' },
  round: { corners: "..''", across: '-', down: '|', march: '~' },
};

const line: CSSProperties = { display: 'block', whiteSpace: 'pre' };

/** A button with a frame drawn in characters. The frame marches on hover and the button sinks when pressed. */
export default function AsciiButton({
  children,
  frame = 'single',
  padding = 2,
  shadow = true,
  animate = true,
  accent = '#f0b03f',
  style,
  onPointerEnter,
  onPointerLeave,
  onPointerDown,
  onPointerUp,
  onFocus,
  onBlur,
  ...rest
}: AsciiButtonProps) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [down, setDown] = useState(false);
  const [tick, setTick] = useState(0);
  const live = animate && (hover || focus);

  useEffect(() => {
    if (!live || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setTick((value) => value + 1), 70);
    return () => clearInterval(timer);
  }, [live]);

  const set = FRAMES[frame];
  const inner = children.length + padding * 2;
  // Every fourth character of the frame is the marching one. The two rows run opposite ways.
  const run = (offset: number) => Array.from({ length: inner }, (_, i) => (live && (((i + offset) % 4) + 4) % 4 === 0 ? set.march : set.across)).join('');
  const side = live && tick % 2 ? ':' : set.down;
  const pad = ' '.repeat(padding);
  const sunk = down && shadow;
  // The shadow sits one column right and one row down. Pressing moves the button onto it.
  const lead = sunk ? ' ' : '';
  const tail = shadow && !sunk ? ':' : shadow ? '' : '';
  const tone = live ? accent : undefined;

  return (
    <button
      type="button"
      {...rest}
      onPointerEnter={(event) => {
        setHover(true);
        onPointerEnter?.(event);
      }}
      onPointerLeave={(event) => {
        setHover(false);
        setDown(false);
        onPointerLeave?.(event);
      }}
      onPointerDown={(event) => {
        setDown(true);
        onPointerDown?.(event);
      }}
      onPointerUp={(event) => {
        setDown(false);
        onPointerUp?.(event);
      }}
      onFocus={(event) => {
        setFocus(event.target.matches(':focus-visible'));
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocus(false);
        onBlur?.(event);
      }}
      style={{
        display: 'inline-block',
        padding: 0,
        border: 0,
        background: 'none',
        color: 'inherit',
        font: 'inherit',
        lineHeight: 1.15,
        textAlign: 'left',
        cursor: 'pointer',
        ...style,
      }}
    >
      {sunk && <span aria-hidden style={line}>{' '}</span>}
      <span aria-hidden style={{ ...line, color: tone }}>
        {lead}
        {set.corners[0]}
        {run(-tick)}
        {set.corners[1]}
        {sunk ? '' : ' '}
      </span>
      <span style={line}>
        <span aria-hidden style={{ color: tone }}>
          {lead}
          {side}
        </span>
        {pad}
        {children}
        {pad}
        <span aria-hidden style={{ color: tone }}>{side}</span>
        <span aria-hidden style={{ opacity: 0.45 }}>{tail}</span>
      </span>
      <span aria-hidden style={{ ...line, color: tone }}>
        {lead}
        {set.corners[2]}
        {run(tick)}
        {set.corners[3]}
        <span style={{ opacity: 0.45, color: 'inherit' }}>{tail}</span>
      </span>
      {!sunk && (
        <span aria-hidden style={{ ...line, opacity: 0.45 }}>
          {shadow ? ` ${':'.repeat(inner + 2)}` : ''}
        </span>
      )}
    </button>
  );
}
