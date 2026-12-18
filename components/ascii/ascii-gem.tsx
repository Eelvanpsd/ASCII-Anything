'use client';

import { useRef, type CSSProperties } from 'react';
import { Stage, blend, hash, orbit, rainbow, shadow, tone, type Ink } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiGemCut = 'diamond' | 'crystal' | 'octahedron';

export type AsciiGemProps = {
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Shape of the stone. */
  cut?: AsciiGemCut;
  /** Color of the stone. */
  tint?: string;
  /** How much each facet splits the light into its own color. */
  fire?: number;
  colored?: boolean;
  /** Turn the stone with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Cut = { positions: number[]; indices: number[] };

function ring(points: number[], count: number, radius: number, y: number, offset = 0) {
  const first = points.length / 3;
  for (let i = 0; i < count; i++) {
    const a = ((i + offset) / count) * Math.PI * 2;
    points.push(radius * Math.cos(a), y, radius * Math.sin(a));
  }
  return first;
}

function build(cut: AsciiGemCut): Cut {
  const positions: number[] = [];
  const indices: number[] = [];
  if (cut === 'diamond') {
    // A round brilliant: a flat table, a crown of kites and stars, and a pavilion down to the point.
    const table = ring(positions, 8, 0.5, 0.42);
    const girdle = ring(positions, 16, 0.92, 0.1);
    const point = positions.push(0, -0.85, 0) / 3 - 1;
    const top = positions.push(0, 0.42, 0) / 3 - 1;
    for (let i = 0; i < 8; i++) {
      const next = (i + 1) % 8;
      indices.push(top, table + i, table + next);
      indices.push(table + i, girdle + ((2 * i + 15) % 16), girdle + 2 * i);
      indices.push(table + i, girdle + 2 * i, girdle + 2 * i + 1);
      indices.push(table + i, girdle + 2 * i + 1, table + next);
    }
    for (let i = 0; i < 16; i++) indices.push(girdle + i, girdle + ((i + 1) % 16), point);
  } else if (cut === 'crystal') {
    const upper = ring(positions, 6, 0.42, 0.5);
    const lower = ring(positions, 6, 0.42, -0.5);
    const top = positions.push(0, 1, 0) / 3 - 1;
    const bottom = positions.push(0, -1, 0) / 3 - 1;
    for (let i = 0; i < 6; i++) {
      const next = (i + 1) % 6;
      indices.push(upper + i, upper + next, top, lower + i, lower + next, bottom);
      indices.push(upper + i, upper + next, lower + i, upper + next, lower + next, lower + i);
    }
  } else {
    const middle = ring(positions, 4, 0.78, 0);
    const top = positions.push(0, 0.95, 0) / 3 - 1;
    const bottom = positions.push(0, -0.95, 0) / 3 - 1;
    for (let i = 0; i < 4; i++) indices.push(middle + i, middle + ((i + 1) % 4), top, middle + i, middle + ((i + 1) % 4), bottom);
  }
  return { positions, indices };
}

const cuts = new Map<string, Cut>();

/** A cut gemstone. Every facet is flat, so each one flashes as it turns into the light. */
export default function AsciiGem({
  cellSize = 10,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  cut = 'diamond',
  tint = '#7fd4ff',
  fire = 0.35,
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiGemProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0.3 });
  const tones = useRef<{ key: string; data: Uint8Array }>({ key: '', data: new Uint8Array(0) });

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, time, cellWidth, cellHeight, put } = frame;
      let shape = cuts.get(cut);
      if (!shape) cuts.set(cut, (shape = build(cut)));
      const key = `${cut}|${tint}|${fire}`;
      if (tones.current.key !== key) {
        const base = tone(tint);
        const data = new Uint8Array(shape.indices.length);
        const ink: Ink = [0, 0, 0];
        const hue: Ink = [0, 0, 0];
        for (let f = 0; f < shape.indices.length; f += 3) {
          blend(base, rainbow(hash(f, 9), hue), fire * (0.4 + 0.6 * hash(f, 4)), ink);
          data.set(ink, f);
        }
        tones.current = { key, data };
      }
      orbit(view.current, frame, speed, interactive, 0.34, 0.7);
      const unit = Math.min(width, height) * 0.42 * size;
      const bob = Math.sin(time * speed * 1.3) * 0.04;
      s.begin(frame, unit, 6);
      s.ambient = 0.42;
      s.shine = 0;
      s.pose(view.current.yaw, view.current.pitch, 0.12, 0, bob + 0.08);
      s.mesh(shape.positions, shape.indices, null, tone(tint), tones.current.data, 1.5);
      s.flush(frame, charset, colored, 0.55, 0);
      shadow(frame, width / 2, height / 2 + unit * 1.08, unit * 0.6, 0.4);
      // Glints that come and go around the stone.
      for (let i = 0; i < 4; i++) {
        const life = (time * speed * 0.6 + hash(i, 1)) % 1;
        const turn = Math.floor(time * speed * 0.6 + hash(i, 1));
        const col = Math.round((width / 2 + (hash(i, turn) - 0.5) * unit * 1.5) / cellWidth);
        const row = Math.round((height / 2 - bob * unit - hash(turn, i) * unit * 0.6) / cellHeight);
        const alpha = Math.sin(life * Math.PI) ** 2;
        put(col, row, alpha > 0.6 ? '+' : '.', alpha);
        if (alpha > 0.8) {
          put(col - 1, row, '-', alpha * 0.7);
          put(col + 1, row, '-', alpha * 0.7);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label="A gemstone" className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
