'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, picture, tone, type Ink } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiCardStackProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Number of cards in the stack. */
  cards?: number;
  /** Seconds each card stays in front. */
  delay?: number;
  /** Title of each card, front to back. */
  labels?: string[];
  /** The two colors the cards run between, front to back. */
  tint?: string;
  accent?: string;
  colored?: boolean;
  /** Hold the front card while the pointer is over the stack. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const LABELS = ['Reliable', 'Customizable', 'Smooth', 'Fast', 'Typed', 'Tiny'];
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** A stack of cards in perspective. The front card drops away, the rest step forward and it returns at the back. */
export default function AsciiCardStack({
  cellSize = 9,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  cards = 4,
  delay = 3,
  labels = LABELS,
  tint = '#f0b03f',
  accent = '#6aa7ff',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiCardStackProps) {
  const stage = useRef<Stage | null>(null);
  const clock = useRef(0);

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, delta, pointer } = frame;
      // The clock stops while the pointer rests on the stack, so the front card can be read.
      if (!(interactive && pointer.active)) clock.current += Math.min(delta, 0.05) * speed;
      const count = Math.max(2, Math.round(cards));
      const wait = Math.max(1.2, delay);
      const cycle = Math.floor(clock.current / wait);
      const move = smooth(((clock.current % wait) - (wait - 1.1)) / 1.1);
      s.begin(frame, Math.min(width / 3.4, height / 2.9) * size, 7);
      s.shine = 0;
      s.ambient = 0.55;
      s.pose(-0.42, 0.2, 0, 0.05, -0.12);
      const first = tone(tint);
      const last = tone(accent);
      const ink: Ink = [0, 0, 0];
      const w = 1.7;
      const h = 1.1;
      for (let i = 0; i < count; i++) {
        let slot = (((i - cycle) % count) + count) % count;
        let drop = 0;
        if (slot === 0) {
          // The front card falls out of the stack, then rises again behind the others.
          if (move < 0.5) drop = smooth(move * 2);
          else {
            slot = count - 1;
            drop = 1 - smooth(move * 2 - 1);
          }
        } else slot -= move;
        const x = 0.55 - slot * 0.36 - w / 2;
        const y = -0.5 + slot * 0.38 - drop * 2.8 - h / 2;
        const z = 0.6 - slot * 0.55;
        blend(first, last, count > 1 ? i / (count - 1) : 0, ink);
        s.quad(x, y, z, w, 0, 0, 0, h, 0, ink, (u, v) => {
          if (u < 0.02 || u > 0.98 || v < 0.05 || v > 0.95) return 1.5;
          // A title bar with two window buttons, then the picture.
          if (v > 0.78) return Math.abs(v - 0.865) < 0.045 && (Math.abs(u - 0.055) < 0.014 || Math.abs(u - 0.1) < 0.014) ? 1.4 : 0.3;
          return 0.4 + 0.6 * picture((u - 0.02) / 0.96, (v - 0.05) / 0.73, i + 3);
        });
        const label = labels[i % Math.max(1, labels.length)];
        if (label) s.text(x + w * 0.16, y + h * 0.865, z, label, [255, 255, 255], 1);
      }
      s.flush(frame, charset, colored, 0.65, 0.2);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
