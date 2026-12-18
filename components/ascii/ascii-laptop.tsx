'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, hash, orbit, shadow, tone } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiLaptopProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** How far the lid is open, in degrees. */
  open?: number;
  /** What the screen shows. */
  screen?: 'code' | 'bars' | 'off';
  /** Color of the body. */
  tint?: string;
  /** Color of the screen content. */
  accent?: string;
  colored?: boolean;
  /** Turn the laptop with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const GLASS = [14, 16, 22] as const;

/** A laptop that opens its lid and turns in space, with code scrolling up its screen. */
export default function AsciiLaptop({
  cellSize = 8,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  open = 105,
  screen = 'code',
  tint = '#b9bec9',
  accent = '#7ee0a1',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiLaptopProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: -0.5, pitch: 0.4, lid: 0 });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, time, delta } = frame;
      const v = view.current;
      if (interactive && frame.pointer.active) orbit(v, frame, speed, true, 0.42);
      else {
        // Left alone it rocks slowly from side to side, so the screen never turns away.
        const k = Math.min(1, delta * 3);
        v.yaw += (Math.sin(time * speed * 0.4) * 0.55 - v.yaw) * k;
        v.pitch += (0.42 - v.pitch) * k;
      }
      v.lid += ((open * Math.PI) / 180 - v.lid) * Math.min(1, delta * 2.2);
      const unit = Math.min(width / 3.2, height / 2.5) * size;
      s.begin(frame, unit, 7);
      s.shine = 0.2;
      s.ambient = 0.4;
      s.pose(v.yaw, v.pitch, 0, 0, -0.42);
      const metal = tone(tint);
      const glow = tone(accent);
      const t = time * speed;

      s.box(0, 0, 0, 1, 0.035, 0.68, metal, (u, w, face) => {
        if (face !== 2) return 0.8;
        // The top of the base: rows of keys toward the hinge and a trackpad in front of them.
        if (u > 0.06 && u < 0.94 && w > 0.4 && w < 0.92) return (u * 15) % 1 > 0.2 && ((w - 0.4) * 9.6) % 1 > 0.25 ? 0.45 : 0.85;
        if (u > 0.36 && u < 0.64 && w > 0.07 && w < 0.32) return u < 0.37 || u > 0.63 || w < 0.085 || w > 0.305 ? 0.6 : 0.92;
        return 1;
      });

      // The lid swings on the back edge of the base.
      const ly = Math.sin(v.lid) * 1.3;
      const lz = Math.cos(v.lid) * 1.3;
      const ny = -Math.cos(v.lid) * 0.035;
      const nz = Math.sin(v.lid) * 0.035;
      s.quad(-1, 0.04, -0.68, 2, 0, 0, 0, ly, lz, metal, (u, w) => {
        if (u < 0.035 || u > 0.965 || w < 0.05 || w > 0.95) return 0.8;
        s.emit = true;
        s.ink[0] = GLASS[0];
        s.ink[1] = GLASS[1];
        s.ink[2] = GLASS[2];
        if (screen === 'off') return 0.5;
        const x = (u - 0.035) / 0.93;
        const y = 1 - (w - 0.05) / 0.9;
        let lit = false;
        if (screen === 'bars') {
          const bar = Math.floor(x * 12);
          lit = x * 12 - bar > 0.25 && 1 - y < 0.15 + 0.7 * (0.5 + 0.5 * Math.sin(bar * 1.3 + t * 2 + Math.sin(bar * 0.7 + t)));
        } else {
          // Lines of code of different lengths, typed one after another and pushed up the screen.
          const typed = t * 2.2;
          const line = Math.floor(y * 11 + Math.max(0, Math.floor(typed) - 9));
          const within = (y * 11) % 1;
          const indent = 0.05 + Math.floor(hash(line, 1) * 3) * 0.07;
          const length = 0.18 + hash(line, 2) * 0.6;
          const shown = line < Math.floor(typed) ? 1 : line === Math.floor(typed) ? typed % 1 : 0;
          lit = within > 0.3 && within < 0.75 && x > indent && x < indent + length * shown && hash(Math.floor(x * 46), line) > 0.14;
        }
        if (!lit) return 0.42;
        s.ink[0] = glow[0];
        s.ink[1] = glow[1];
        s.ink[2] = glow[2];
        return 1.05;
      });
      s.quad(-1, 0.04 + ny, -0.68 - nz, 2, 0, 0, 0, ly, lz, metal, (u, w) => {
        if (Math.hypot((u - 0.5) * 2, (w - 0.5) * 1.3) < 0.09) {
          s.emit = true;
          return 1.1;
        }
        return 1;
      });
      s.flush(frame, charset, colored, 0.65, 0.5);
      shadow(frame, width / 2, height / 2 + unit * 0.78, unit * 1.2, 0.35);
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label="A laptop" className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
