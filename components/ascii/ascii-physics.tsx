'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, hash, rgb, skin, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiPhysicsProps = {
  cellSize?: number;
  /** Number of shapes. */
  count?: number;
  /** Size of the shapes. */
  size?: number;
  /** Pull of gravity. 0 lets the shapes float. */
  gravity?: number;
  /** How much speed a shape keeps after a hit, from 0 to 1. */
  bounce?: number;
  /** Colors the shapes are picked from. */
  palette?: string[];
  /** Give every shape a pair of eyes. */
  faces?: boolean;
  /** Draw a faint cell grid behind the shapes. */
  grid?: boolean;
  /** Drag a shape to throw it. The pointer also nudges shapes aside. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Body = { x: number; y: number; vx: number; vy: number; r: number; rot: number; spin: number; shape: number; tone: Rgb };

const PALETTE = ['#f26b21', '#e8384f', '#7c5cff', '#2f80ed', '#2bb673', '#f5a623', '#8a5a3c', '#ec4899'];
const WHITE: Rgb = [255, 255, 255];

/** Outline of a shape: how far the edge is from the center at an angle, 1 being the collision radius. */
function outline(shape: number, angle: number) {
  if (shape === 1) return 0.86 + 0.14 * Math.cos(angle * 6);
  if (shape === 2) return 0.84 / Math.pow(Math.pow(Math.abs(Math.cos(angle)), 4) + Math.pow(Math.abs(Math.sin(angle)), 4), 0.25);
  if (shape === 3) return 0.8 + 0.2 * Math.cos(angle * 3 - Math.PI / 2);
  if (shape === 4) return 0.84 + 0.22 * Math.pow(Math.max(0, Math.cos(angle + Math.PI / 2)), 3);
  return 1;
}

/** Soft shapes with faces that fall, pile up and can be thrown around. */
export default function AsciiPhysics({
  cellSize = 9,
  count = 26,
  size = 1,
  gravity = 1,
  bounce = 0.3,
  palette = PALETTE,
  faces = true,
  grid = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiPhysicsProps) {
  const state = useRef({ bodies: [] as Body[], cells: new Cells(), held: -1, px: 0, py: 0, key: '' });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, delta, pointer } = frame;
      const s = state.current;
      const base = Math.min(width, height) * 0.11 * size;
      const key = `${count}|${size}|${palette.join()}`;
      if (s.key !== key) {
        s.key = key;
        s.bodies = Array.from({ length: count }, (_, i) => ({
          x: width * (0.1 + 0.8 * hash(i, 1)),
          y: -hash(i, 2) * height * 1.2 - base,
          vx: (hash(i, 3) - 0.5) * 80,
          vy: 0,
          r: base * (0.7 + hash(i, 4) * 0.6),
          rot: hash(i, 5) * 6,
          spin: (hash(i, 6) - 0.5) * 2,
          shape: Math.floor(hash(i, 7) * 5),
          tone: rgb(palette[i % palette.length]),
        }));
      }

      const dt = Math.min(delta, 0.033) / 2;
      const pvx = (pointer.x - s.px) / Math.max(delta, 0.001);
      const pvy = (pointer.y - s.py) / Math.max(delta, 0.001);
      s.px = pointer.x;
      s.py = pointer.y;
      if (!interactive || !pointer.down) s.held = -1;
      else if (s.held < 0) s.held = s.bodies.findIndex((body) => Math.hypot(body.x - pointer.x, body.y - pointer.y) < body.r);

      for (let step = 0; step < 2; step++) {
        s.bodies.forEach((body, i) => {
          if (i === s.held) {
            // A held shape follows the pointer and keeps its speed when let go.
            body.vx = (pointer.x - body.x) * 14;
            body.vy = (pointer.y - body.y) * 14;
          } else {
            body.vy += 1100 * gravity * dt;
            if (interactive && pointer.active && !pointer.down) {
              const dx = body.x - pointer.x;
              const dy = body.y - pointer.y;
              const distance = Math.hypot(dx, dy) || 1;
              if (distance < body.r + 18) {
                body.vx += (dx / distance) * 900 * dt + pvx * dt * 3;
                body.vy += (dy / distance) * 900 * dt + pvy * dt * 3;
              }
            }
          }
          body.x += body.vx * dt;
          body.y += body.vy * dt;
          body.rot += body.spin * dt;
          body.spin += ((body.vx / body.r) * 0.9 - body.spin) * Math.min(1, dt * (body.y > height - body.r - 2 ? 8 : 0.4));
          if (body.x < body.r) {
            body.x = body.r;
            body.vx = Math.abs(body.vx) * bounce;
          } else if (body.x > width - body.r) {
            body.x = width - body.r;
            body.vx = -Math.abs(body.vx) * bounce;
          }
          if (body.y > height - body.r) {
            body.y = height - body.r;
            body.vy = -Math.abs(body.vy) * bounce;
            body.vx *= 1 - Math.min(1, dt * 3);
          }
        });
        for (let i = 0; i < s.bodies.length; i++) {
          for (let j = i + 1; j < s.bodies.length; j++) {
            const a = s.bodies[i];
            const b = s.bodies[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const reach = (a.r + b.r) * 0.94;
            if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
            const distance = Math.hypot(dx, dy) || 0.01;
            if (distance >= reach) continue;
            const nx = dx / distance;
            const ny = dy / distance;
            const overlap = reach - distance;
            const wa = i === s.held ? 0 : b.r * b.r;
            const wb = j === s.held ? 0 : a.r * a.r;
            const total = wa + wb || 1;
            a.x -= nx * overlap * (wa / total);
            a.y -= ny * overlap * (wa / total);
            b.x += nx * overlap * (wb / total);
            b.y += ny * overlap * (wb / total);
            const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (closing < 0) {
              const impulse = -(1 + bounce) * closing;
              a.vx -= nx * impulse * (wa / total);
              a.vy -= ny * impulse * (wa / total);
              b.vx += nx * impulse * (wb / total);
              b.vy += ny * impulse * (wb / total);
            }
          }
        }
      }

      const cells = s.cells;
      cells.begin(cols, rows);
      for (const body of s.bodies) {
        const reach = body.r * 1.12;
        const fromRow = Math.max(0, Math.floor((body.y - reach) / cellHeight));
        const toRow = Math.min(rows - 1, Math.floor((body.y + reach) / cellHeight));
        const fromCol = Math.max(0, Math.floor((body.x - reach) / cellWidth));
        const toCol = Math.min(cols - 1, Math.floor((body.x + reach) / cellWidth));
        for (let row = fromRow; row <= toRow; row++) {
          for (let col = fromCol; col <= toCol; col++) {
            const dx = (col + 0.5) * cellWidth - body.x;
            const dy = (row + 0.5) * cellHeight - body.y;
            const edge = body.r * outline(body.shape, Math.atan2(dy, dx) - body.rot);
            const m = Math.hypot(dx, dy) / edge;
            if (m >= 1) {
              if (m < 1 + (cellWidth * 0.6) / edge) cells.ghost(col, row, body.tone, 0.6, ':');
              continue;
            }
            // Lit from the upper left, darker toward the rim.
            const level = 0.62 + 0.3 * (1 - m * m) - ((dx + dy) / body.r) * 0.16;
            cells.solid(col, row, body.tone, level, skin(Math.min(1, level)));
          }
        }
        if (faces) {
          for (const side of [-1, 1]) {
            const ex = side * body.r * 0.26;
            const ey = -body.r * 0.12;
            const x = body.x + ex * Math.cos(body.rot) - ey * Math.sin(body.rot);
            const y = body.y + ex * Math.sin(body.rot) + ey * Math.cos(body.rot);
            cells.solid(Math.floor(x / cellWidth), Math.floor(y / cellHeight), WHITE, 1, "'");
          }
        }
      }
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) if (cells.empty(col, row) && hash(col, row) > 0.975) frame.put(col, row, '.', 0.12);
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, touchAction: 'none', color, ...style }} />;
}
