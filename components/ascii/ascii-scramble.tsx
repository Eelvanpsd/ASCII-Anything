'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';

export type AsciiScrambleProps = {
  text: string;
  /** Characters shown while a letter is still unresolved. */
  charset?: string;
  speed?: number;
  /** When the effect plays. */
  trigger?: 'mount' | 'hover' | 'both';
  className?: string;
  style?: CSSProperties;
};

const srOnly: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
};

/** Text that resolves left to right out of random characters. */
export default function AsciiScramble({
  text,
  charset = '!<>-_\\/[]{}=+*^?#',
  speed = 1,
  trigger = 'mount',
  className,
  style,
}: AsciiScrambleProps) {
  // null means the effect is at rest and the real text shows.
  const [output, setOutput] = useState<string | null>(null);
  const frame = useRef(0);

  const play = useCallback(() => {
    cancelAnimationFrame(frame.current);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const started = performance.now();
    const duration = (400 + text.length * 45) / speed;
    let painted = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      if (now - painted > 40 || progress === 1) {
        painted = now;
        const resolved = Math.floor(progress * text.length);
        let next = '';
        for (let i = 0; i < text.length; i++) {
          next += i < resolved || text[i] === ' ' ? text[i] : charset[Math.floor(Math.random() * charset.length)];
        }
        setOutput(progress === 1 ? null : next);
      }
      if (progress < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [text, charset, speed]);

  useEffect(() => {
    if (trigger !== 'hover') play();
    return () => cancelAnimationFrame(frame.current);
  }, [play, trigger]);

  return (
    <span
      className={className}
      style={{ position: 'relative', whiteSpace: 'pre-wrap', ...style }}
      onPointerEnter={trigger === 'mount' ? undefined : play}
    >
      <span style={srOnly}>{text}</span>
      <span aria-hidden>{output ?? text}</span>
    </span>
  );
}
