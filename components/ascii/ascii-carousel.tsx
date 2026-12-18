'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, picture, tone, type Ink } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiCarouselProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Number of cards on the ring. */
  cards?: number;
  /** Caption under each card. */
  labels?: string[];
  /** The two colors the cards are mixed from. */
  tint?: string;
  accent?: string;
  colored?: boolean;
  /** Spin the ring by moving the pointer left or right. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const LABELS = ['Sunset', 'Rings', 'Stripes', 'Portrait', 'Waves', 'Dots', 'Dunes', 'Echo', 'Lines', 'Self'];
const TAU = Math.PI * 2;

/** A ring of picture cards turning in space. Cards at the front are bright, the ones behind fade back. */
export default function AsciiCarousel({
  cellSize = 9,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  cards = 8,
  labels = LABELS,
  tint = '#ededed',
  accent = '#f0b03f',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiCarouselProps) {
  const stage = useRef<Stage | null>(null);
  const spin = useRef({ angle: 0, rate: 0.3 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, delta, pointer } = frame;
      const sp = spin.current;
      const dt = Math.min(delta, 0.05);
      // The further the pointer is from the middle, the faster the ring turns that way.
      const want = interactive && pointer.active ? (pointer.x / width - 0.5) * 3 : 0.3 * speed;
      sp.rate += (want - sp.rate) * Math.min(1, dt * 4);
      sp.angle += sp.rate * dt;
      s.begin(frame, Math.min(width / 4.6, height / 2.3) * size, 5.5);
      s.shine = 0;
      s.ambient = 0.6;
      s.pose(0, 0.16, 0, 0, 0.1, -0.6);
      const count = Math.max(3, Math.round(cards));
      const radius = Math.max(1.1, (count * 0.95) / TAU);
      const base = tone(tint);
      const warm = tone(accent);
      const ink: Ink = [0, 0, 0];
      const w = 0.82;
      const h = 1.15;
      for (let i = 0; i < count; i++) {
        const a = sp.angle + (i / count) * TAU;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const facing = 0.4 + 0.6 * Math.max(0, cos);
        blend(base, warm, i % 3 === 0 ? 0.85 : 0.1, ink);
        s.quad(radius * sin - (cos * w) / 2, -h / 2, radius * cos + (sin * w) / 2, cos * w, 0, -sin * w, 0, h, 0, ink, (u, v) =>
          u < 0.035 || u > 0.965 || v < 0.035 || v > 0.965 ? 1.5 * facing : (0.35 + 0.65 * picture(u, v, i)) * facing,
        );
        const label = labels[i % Math.max(1, labels.length)];
        if (label && cos > 0.75) s.text(radius * sin, -h / 2 - 0.17, radius * cos, label, [255, 255, 255], 0.9, true);
      }
      s.flush(frame, charset, colored, 0.65, 0.3);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
