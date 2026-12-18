'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, hash, orbit, tone } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiBlobProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Number of drops that make up the blob. */
  drops?: number;
  /** How readily the drops melt into each other. */
  goo?: number;
  /** Colors at the top and bottom of the blob. */
  tint?: string;
  accent?: string;
  colored?: boolean;
  /** Turn the blob with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** A blob of liquid in zero gravity: drops that drift, touch and melt into one glossy body. */
export default function AsciiBlob({
  cellSize = 10,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  drops = 5,
  goo = 0.45,
  tint = '#7c6cff',
  accent = '#ff7ab8',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiBlobProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0.2 });
  const balls = useRef(new Float64Array(0));

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, time } = frame;
      orbit(view.current, frame, speed, interactive, 0.2, 0.3);
      s.begin(frame, Math.min(width, height) * 0.36 * size, 6);
      s.shine = 0.8;
      s.gloss = 30;
      s.pose(view.current.yaw, view.current.pitch);
      const count = Math.max(1, Math.round(drops));
      if (balls.current.length !== count * 4) balls.current = new Float64Array(count * 4);
      const b = balls.current;
      const t = time * speed;
      for (let i = 0; i < count; i++) {
        const spread = i === 0 ? 0 : 0.62;
        b[i * 4] = Math.sin(t * (0.5 + hash(i, 1) * 0.6) + hash(i, 2) * 9) * spread;
        b[i * 4 + 1] = Math.cos(t * (0.4 + hash(i, 3) * 0.6) + hash(i, 4) * 9) * spread;
        b[i * 4 + 2] = Math.sin(t * (0.45 + hash(i, 5) * 0.5) + hash(i, 6) * 9) * spread;
        b[i * 4 + 3] = i === 0 ? 0.52 : 0.26 + hash(i, 7) * 0.2;
      }
      const k = Math.max(0.02, goo);
      const top = tone(tint);
      const bottom = tone(accent);
      s.march(
        (x, y, z) => {
          let d = 9;
          for (let i = 0; i < count; i++) {
            const o = i * 4;
            const e = Math.hypot(x - b[o], y - b[o + 1], z - b[o + 2]) - b[o + 3];
            // A smooth minimum, so two drops grow a neck between them before they join.
            const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (e - d)) / k));
            d = e + (d - e) * h - k * h * (1 - h);
          }
          return d;
        },
        1.4,
        top,
        0,
        (x, y, z, ink) => blend(bottom, top, 0.5 + y * 0.7, ink),
      );
      s.flush(frame, charset, colored, 0.6, 0);
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
