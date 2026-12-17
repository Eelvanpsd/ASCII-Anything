'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';

export type AsciiGlitchTextProps = {
  text: string;
  /** Characters that replace letters during a glitch. */
  charset?: string;
  /** Share of letters replaced in each glitch frame. 0 to 1. */
  intensity?: number;
  /** How often a glitch starts. */
  speed?: number;
  /** Glitch for as long as the pointer is over the text. */
  hover?: boolean;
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

/** Text that stays readable and now and then breaks into noise for a few frames. */
export default function AsciiGlitchText({
  text,
  charset = '!<>-_\\/[]{}=+*^?#░▒▓',
  intensity = 0.25,
  speed = 1,
  hover = true,
  className,
  style,
}: AsciiGlitchTextProps) {
  // null means the text is at rest.
  const [output, setOutput] = useState<string | null>(null);
  const hovered = useRef(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let burst = 0;
    const timer = setInterval(() => {
      if (hovered.current) burst = Math.max(burst, 1);
      else if (burst === 0 && Math.random() < 0.05 * speed) burst = 3 + Math.floor(Math.random() * 5);

      if (burst === 0) {
        setOutput(null);
        return;
      }
      burst--;
      let next = '';
      for (const char of text) {
        next += char !== ' ' && Math.random() < intensity ? charset[Math.floor(Math.random() * charset.length)] : char;
      }
      setOutput(next);
    }, 70);
    return () => clearInterval(timer);
  }, [text, charset, intensity, speed]);

  return (
    <span
      className={className}
      style={{ position: 'relative', whiteSpace: 'pre-wrap', ...style }}
      onPointerEnter={hover ? () => (hovered.current = true) : undefined}
      onPointerLeave={hover ? () => (hovered.current = false) : undefined}
    >
      <span style={srOnly}>{text}</span>
      <span aria-hidden>{output ?? text}</span>
    </span>
  );
}
