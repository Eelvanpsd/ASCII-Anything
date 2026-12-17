'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiCoinToken = 'avax' | 'hook' | 'btc' | 'eth' | 'sol' | 'bnb';

export type AsciiCoinProps = {
  cellSize?: number;
  /** Which coin to show. 'avalanche' turns between AVAX and HOOK, 'all' goes through every coin. */
  token?: AsciiCoinToken | 'avalanche' | 'all';
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Paint the coin in the token's colors. Turn it off for a one color coin. */
  colored?: boolean;
  /** Turn the coin with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Rgb = [number, number, number];
type Mark = (x: number, y: number) => boolean;

function polygon(points: number[][]): Mark {
  return (x, y) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
}

const any = (...marks: Mark[]): Mark => (x, y) => marks.some((mark) => mark(x, y));

/** A thick stroke from one point to another, with round ends. */
function stroke(ax: number, ay: number, bx: number, by: number, half: number): Mark {
  return (x, y) => {
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - ax - dx * t, y - ay - dy * t) < half;
  };
}

/** Part of a ring, between two angles measured clockwise from the right. */
function arc(cx: number, cy: number, radius: number, half: number, from: number, to: number): Mark {
  return (x, y) => {
    if (Math.abs(Math.hypot(x - cx, y - cy) - radius) > half) return false;
    const angle = (Math.atan2(y - cy, x - cx) + Math.PI * 2) % (Math.PI * 2);
    return angle >= from && angle <= to;
  };
}

// Marks in a -1 to 1 box, y pointing down.
const HOOK: Mark = any(
  // The eye, the shank, the bend, the point and its barb.
  arc(0.3, -0.68, 0.2, 0.11, 0, Math.PI * 2),
  stroke(0.3, -0.44, 0.3, 0.34, 0.15),
  arc(-0.06, 0.34, 0.36, 0.16, 0, Math.PI),
  stroke(-0.42, 0.34, -0.42, 0.04, 0.15),
  polygon([[-0.68, 0.14], [-0.46, -0.4], [-0.1, 0.2]]),
);

const AVAX: Mark = any(
  polygon([[-0.95, 0.78], [0, -0.88], [0.34, -0.28], [-0.24, 0.78]]),
  polygon([[0.2, 0.78], [0.95, 0.78], [0.575, 0.14]]),
);

type Coin = { mark: Mark; face: Rgb; ink: Rgb; rim: Rgb; leds?: boolean };

const COINS: Record<AsciiCoinToken, Coin> = {
  avax: { mark: AVAX, face: [232, 65, 66], ink: [255, 246, 244], rim: [236, 80, 82] },
  // The HOOK coin: a white hook on a dark face lit like an LED panel, inside a red rim.
  hook: { mark: HOOK, face: [92, 16, 20], ink: [255, 246, 244], rim: [236, 80, 82], leds: true },
  btc: {
    face: [247, 147, 26],
    ink: [255, 248, 236],
    rim: [247, 147, 26],
    mark: (x, y) => {
      const bump = (cy: number, rx: number) => {
        const outer = ((x - 0.05) / rx) ** 2 + ((y - cy) / 0.4) ** 2;
        const inner = ((x - 0.05) / (rx - 0.3)) ** 2 + ((y - cy) / 0.2) ** 2;
        return x > 0.05 && outer < 1 && inner > 1;
      };
      const stem = x > -0.55 && x < -0.22 && Math.abs(y) < 0.8;
      const bars = x > -0.72 && x < 0.1 && (Math.abs(Math.abs(y) - 0.69) < 0.11 || Math.abs(y) < 0.1);
      const ticks = Math.abs(Math.abs(y) - 0.9) < 0.12 && (Math.abs(x + 0.3) < 0.08 || Math.abs(x) < 0.08);
      return stem || bars || ticks || bump(-0.4, 0.55) || bump(0.4, 0.62);
    },
  },
  eth: {
    face: [58, 66, 120],
    ink: [214, 222, 255],
    rim: [140, 158, 255],
    mark: any(polygon([[0, -1], [0.62, 0.03], [0, 0.38], [-0.62, 0.03]]), polygon([[-0.62, 0.17], [0, 0.53], [0.62, 0.17], [0, 1]])),
  },
  sol: {
    face: [22, 28, 34],
    ink: [20, 241, 149],
    rim: [153, 69, 255],
    mark: (x, y) => {
      for (const [center, lean] of [[-0.56, 1], [0, -1], [0.56, 1]]) {
        if (Math.abs(y - center) < 0.17 && Math.abs(x + lean * (y - center)) < 0.72) return true;
      }
      return false;
    },
  },
  bnb: {
    face: [40, 34, 16],
    ink: [243, 186, 47],
    rim: [243, 186, 47],
    mark: (x, y) => {
      const ax = Math.abs(x);
      const ay = Math.abs(y);
      const sum = ax + ay;
      return sum < 0.24 || (sum > 0.5 && sum < 0.8 && ax < 0.52 && ay > 0.13) || Math.abs(ax - 0.8) + ay < 0.2;
    },
  },
};

const AVALANCHE: AsciiCoinToken[] = ['avax', 'hook'];
const ORDER: AsciiCoinToken[] = ['avax', 'hook', 'btc', 'eth', 'sol', 'bnb'];
const RAMP = '.:-=+*#%@';
const THICK = 0.12;

/** A coin with real thickness, ray cast one character cell at a time: a token face, a reeded rim and light from the top left. */
export default function AsciiCoin({
  cellSize = 10,
  token = 'avalanche',
  speed = 1,
  size = 1,
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiCoinProps) {
  const state = useRef({ yaw: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer, put, fill }) => {
      const s = state.current;
      const follow = interactive && pointer.active;
      // The pointer turns the coin by hand. Left alone it spins on its own.
      if (follow) s.yaw += ((pointer.x / width - 0.5) * Math.PI * 2.4 - s.yaw) * Math.min(1, delta * 10);
      else s.yaw += Math.min(delta, 0.05) * speed * 1.3;
      const yaw = s.yaw;
      const radius = Math.min(width, height) * 0.42 * size;
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      // The coin tips back a little, so the rim shows as it turns.
      const tilt = 0.16 + 0.05 * Math.sin(time * speed * 0.7);
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);

      // Every half turn shows the next coin, switching while the coin is edge on.
      const list = token === 'all' ? ORDER : token === 'avalanche' ? AVALANCHE : [token];
      const turn = Math.floor((yaw + Math.PI / 2) / Math.PI);
      const coin = COINS[list[((turn % list.length) + list.length) % list.length]] ?? COINS.avax;

      for (let row = 0; row < rows; row++) {
        const vy = (height / 2 - (row + 0.5) * cellHeight) / radius;
        if (Math.abs(vy) > 1.15) continue;
        for (let col = 0; col < cols; col++) {
          const vx = ((col + 0.5) * cellWidth - width / 2) / radius;
          if (vx * vx + vy * vy > 1.3) continue;

          // A ray straight into the screen, moved into the coin's own space: a slab between two faces inside a cylinder.
          const oy = vy * ct + 5 * st;
          const oz1 = -vy * st + 5 * ct;
          const dy = -st;
          const dz1 = -ct;
          const ox = vx * cy - oz1 * sy;
          const oz = vx * sy + oz1 * cy;
          const dx = -dz1 * sy;
          const dz = dz1 * cy;
          let near = -1e9;
          let far = 1e9;
          let facing = 0;
          if (Math.abs(dz) > 1e-6) {
            let a = (-THICK - oz) / dz;
            let b = (THICK - oz) / dz;
            if (a > b) [a, b] = [b, a];
            near = a;
            far = b;
            facing = dz < 0 ? 1 : -1;
          } else if (Math.abs(oz) > THICK) continue;
          const A = dx * dx + dy * dy;
          const B = 2 * (ox * dx + oy * dy);
          const C = ox * ox + oy * oy - 1;
          let wallNear = -1e9;
          let wallFar = 1e9;
          if (A > 1e-9) {
            const disc = B * B - 4 * A * C;
            if (disc < 0) continue;
            const root = Math.sqrt(disc);
            wallNear = (-B - root) / (2 * A);
            wallFar = (-B + root) / (2 * A);
          } else if (C > 0) continue;
          const hit = Math.max(near, wallNear);
          if (hit >= Math.min(far, wallFar)) continue;

          const hx = ox + dx * hit;
          const hy = oy + dy * hit;
          let nx = 0;
          let ny = 0;
          let nz = 0;
          let tone: Rgb;
          let lum: number;
          if (near >= wallNear) {
            // A face. The back face is mirrored, so the mark reads the right way round from both sides.
            nz = facing;
            const u = facing > 0 ? hx : -hx;
            const d = Math.hypot(u, hy);
            if (d > 0.86) [tone, lum] = [coin.rim, d > 0.94 ? 0.85 : 0.6];
            else if (d > 0.8) [tone, lum] = [coin.face, 0.25];
            else if (coin.mark(u / 0.68, -hy / 0.68)) [tone, lum] = [coin.ink, 1];
            else if (coin.leds) [tone, lum] = [coin.rim, (col + row) % 2 ? 0.34 : 0.2];
            else [tone, lum] = [coin.face, 0.55 + ((col + row) % 2 ? 0.08 : 0)];
          } else {
            // The rim, with reeds like a real coin.
            nx = hx;
            ny = hy;
            const reed = Math.floor((Math.atan2(hy, hx) / (Math.PI * 2)) * 120) % 2 === 0;
            tone = coin.rim;
            lum = reed ? 0.6 : 0.3;
          }

          // Light from the top left.
          const lx = nx * cy + nz * sy;
          const lz1 = -nx * sy + nz * cy;
          const ly = ny * ct - lz1 * st;
          const lz = ny * st + lz1 * ct;
          const shade = 0.6 + 0.5 * Math.max(0, lx * -0.3 + ly * 0.45 + lz * 0.84);
          const level = Math.min(1, lum * shade);
          const char = RAMP[Math.max(0, Math.min(RAMP.length - 1, Math.round(level * (RAMP.length - 1))))];
          if (!colored) {
            put(col, row, char, 0.25 + level * 0.75);
            continue;
          }
          const ink = `rgb(${tone.map((part) => Math.min(255, Math.round(part * (0.55 + shade * 0.6)))).join(',')})`;
          // The cell is tinted in its own color first, so the coin reads as a solid body, then the character goes on top.
          fill(col, row, ink, 0.1 + 0.5 * level * level);
          put(col, row, char, 0.35 + level * 0.65, ink);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
