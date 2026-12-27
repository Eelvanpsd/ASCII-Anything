'use client';

import { useRef, type CSSProperties } from 'react';
import { Glow, TAU, clamp, hash, mix, prefersStill, random, rgb, smooth, type Rgb } from './ascii-glow';
import { asciiCanvasStyle, useAsciiCanvas, type AsciiFrame } from './use-ascii-canvas';

export type AsciiBlossomProps = {
  cellSize?: number;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** A different number grows a different tree. */
  seed?: number;
  /** Strength of the wind. */
  wind?: number;
  /** How many petals fall. */
  fall?: number;
  /** Color of the blossom. */
  tint?: string;
  /** Color of the trunk and the branches. */
  bark?: string;
  /** Draw the stars behind the tree. */
  stars?: boolean;
  /** Strength of the light around the characters. */
  glow?: number;
  /** Stir the wind by moving the pointer, and shake petals loose with a click. */
  interactive?: boolean;
  className?: string;
  style?: CSSProperties;
};

const AIR = 900;
const CARPET = 3400;

type Point = { x: number; y: number; z: number };

/** Nine numbers a point: position, normal, r g b. The last number says how much it gives in the wind. */
function plant(seed: number, tint: Rgb, bark: Rgb) {
  const rand = random(seed);
  const spread = (amount: number) => (rand() + rand() - 1) * amount;
  const data: number[] = [];
  const tips: Point[] = [];
  const shadow = mix(tint, [40, 28, 78], 0.86);

  const branch = (from: Point, dir: Point, length: number, thick: number, level: number) => {
    const steps = 7;
    let { x, y, z } = from;
    let { x: dx, y: dy, z: dz } = dir;
    const joints: Point[] = [];
    for (let i = 0; i < steps; i++) {
      const u = i / steps;
      const wide = thick * (1 - 0.42 * u) * (level === 0 ? 1 + 1.1 * Math.exp(-u * 9) : 1);
      const count = Math.round(20 + 5200 * wide * (length / steps));
      const nx = x + (dx * length) / steps;
      const ny = y + (dy * length) / steps;
      const nz = z + (dz * length) / steps;
      for (let k = 0; k < count; k++) {
        const q = rand();
        const a = rand() * TAU;
        // Two directions across the branch.
        const flat = Math.hypot(dx, dz) || 1;
        const ax = flat < 0.05 ? 1 : dz / flat;
        const az = flat < 0.05 ? 0 : -dx / flat;
        const bx = -az * dy;
        const by = az * dx - ax * dz;
        const bz = ax * dy;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const px = ax * cos + bx * sin;
        const py = by * sin;
        const pz = az * cos + bz * sin;
        const grain = 0.55 + 0.45 * Math.abs(Math.sin(a * 5 + (u + q / steps) * 9)) + 0.2 * rand();
        data.push(x + (nx - x) * q + px * wide, y + (ny - y) * q + py * wide, z + (nz - z) * q + pz * wide, px, py, pz, bark[0] * grain, bark[1] * grain, bark[2] * grain, 0);
      }
      x = nx;
      y = ny;
      z = nz;
      joints.push({ x, y, z });
      dx += level === 0 ? 0.17 * Math.sin(i * 1.1) : spread(0.24);
      dz += spread(level === 0 ? 0.08 : 0.24);
      dy += level === 0 ? 0 : spread(0.16) + 0.02;
      const n = Math.hypot(dx, dy, dz);
      dx /= n;
      dy /= n;
      dz /= n;
    }
    if (level === 3) {
      tips.push(joints[2], joints[steps - 1]);
      return;
    }
    const forks = level === 0 ? 6 : level === 1 ? 4 : 3;
    const turn = rand() * TAU;
    for (let k = 0; k < forks; k++) {
      const start = joints[level === 0 ? steps - 1 - (k % 3) : Math.min(steps - 1, 2 + Math.round(((k + 1) / forks) * (steps - 3)))];
      const a = turn + (k * TAU) / forks + spread(0.5);
      const out = level === 0 ? 1.25 : 0.95;
      const way = { x: dx * 0.7 + Math.cos(a) * out, y: dy * 0.62 + (level === 0 ? 0.12 + 0.75 * (k % 2) : 0.12) + spread(0.2), z: dz * 0.7 + Math.sin(a) * out };
      const n = Math.hypot(way.x, way.y, way.z);
      branch(start, { x: way.x / n, y: way.y / n, z: way.z / n }, length * (level === 0 ? 0.95 : 0.64) * (0.85 + rand() * 0.3), thick * 0.5, level + 1);
    }
  };
  branch({ x: 0.12, y: 0, z: 0 }, { x: -0.12, y: 0.99, z: 0.02 }, 0.9, 0.12, 0);

  // Clouds of blossom around the tips. Each one is lit like a ball, so the crown keeps its shape.
  const homes: number[] = [];
  let top = 0;
  for (const tip of tips) top = Math.max(top, tip.y);
  for (const tip of tips) {
    const size = 0.085 + rand() * 0.09;
    const count = Math.round(55 + 50 * rand());
    for (let i = 0; i < count; i++) {
      const ny = rand() * 2 - 1;
      const a = rand() * TAU;
      const flat = Math.sqrt(1 - ny * ny);
      const nx = Math.cos(a) * flat;
      const nz = Math.sin(a) * flat;
      const r = size * (0.55 + 0.6 * rand());
      const x = tip.x + nx * r;
      const y = tip.y + ny * r * 0.8;
      const z = tip.z + nz * r;
      const inner = clamp(Math.hypot(x, (y - 1.5) * 1.2, z) / 1.15);
      const c = mix(shadow, tint, clamp(0.34 * (ny + 1) * inner + 0.75 * rand() ** 2.4 + 0.12 * inner));
      data.push(x, y, z, nx, ny + 0.4, nz, c[0], c[1], c[2], 1);
      if (i % 9 === 0) homes.push(x, y, z);
    }
  }
  return { data: new Float32Array(data), homes: new Float32Array(homes), top };
}

/** A cherry tree in bloom. The wind takes its petals, and every petal that falls stays on the ground. */
export default function AsciiBlossom({
  cellSize = 5,
  speed = 1,
  size = 1,
  seed = 5,
  wind = 1,
  fall = 1,
  tint = '#ffeaf2',
  bark = '#9a8fb5',
  stars = true,
  glow = 1,
  interactive = true,
  className,
  style,
}: AsciiBlossomProps) {
  const state = useRef({
    grid: null as Glow | null,
    key: '',
    tree: null as ReturnType<typeof plant> | null,
    /** Position, velocity and age of the petals in the air. An age below 0 means the place is free. */
    air: new Float32Array(AIR * 7).fill(-1),
    carpet: new Float32Array(CARPET * 3),
    lying: 0,
    next: 0,
    owed: 0,
    gust: 0,
    burst: 0,
    lastX: 0,
    inside: false,
    yaw: 0.3,
  });

  const draw = (frame: AsciiFrame) => {
    const s = state.current;
    const grid = (s.grid ??= new Glow());
    const { cols, rows, width, height, pointer } = frame;
    const delta = Math.min(frame.delta, 0.1);
    const dt = delta * speed;
    const t = frame.time * speed;

    const lay = (x: number, z: number) => {
      const o = (s.lying++ % CARPET) * 3;
      s.carpet[o] = x;
      s.carpet[o + 1] = 0.01 + 0.03 * hash(x * 91, z * 57);
      s.carpet[o + 2] = z;
    };
    const key = [seed, tint, bark].join();
    if (!s.tree || s.key !== key) {
      s.key = key;
      s.tree = plant(seed, rgb(tint), rgb(bark));
      s.air.fill(-1);
      s.lying = 0;
      const rand = random(seed + 50);
      for (let i = 0; i < (prefersStill() ? 1600 : 500); i++) {
        const a = rand() * TAU;
        const r = 1.5 * Math.sqrt(rand());
        lay(Math.cos(a) * r, Math.sin(a) * r);
      }
    }
    const { tree, air } = s;

    // Moving the pointer pushes the air along.
    const inside = interactive && pointer.active;
    if (inside && s.inside && delta > 0) s.gust += ((pointer.x - s.lastX) / width) * 3.2;
    s.lastX = pointer.x;
    s.inside = inside;
    s.gust = Math.max(-2.2, Math.min(2.2, s.gust * Math.exp(-delta * 1.4)));
    s.yaw += dt * 0.05;

    grid.begin(frame);
    grid.ambient = 0.26;
    grid.gap = 0.025;
    const unit = Math.min(height / 2.75, width / 3) * size;
    grid.camera(s.yaw, 0.16, unit, 9, width / 2, height / 2 + unit * 1.24);
    // The wind blows across the screen, whichever way the tree has turned.
    const ax = Math.cos(s.yaw);
    const az = Math.sin(s.yaw);

    /** Slow swells, quicker gusts that travel through the crown, and a flutter on top. */
    const blow = (x: number, y: number, z: number) => {
      const along = x * ax + z * az;
      const swell = 0.5 + 0.5 * Math.sin(0.55 * t - 0.8 * along);
      const quick = Math.sin(1.45 * t - 1.7 * along + 0.5 * y) * (0.4 + 0.6 * swell);
      return wind * (0.35 + 0.5 * swell + 0.3 * quick) + s.gust;
    };

    const { data } = tree;
    for (let d = 0; d < data.length; d += 10) {
      const x = data[d];
      const y = data[d + 1];
      const z = data[d + 2];
      const far = Math.hypot(x, z);
      const force = blow(x, y, z);
      const give = 0.022 * y * y + 0.05 * far * smooth(0.6, 1.4, y);
      const shake = data[d + 9] ? 0.012 * Math.sin(t * 6 + d) * Math.min(2, Math.abs(force)) : 0;
      const push = force * give + shake;
      grid.lit(x + push * ax, y - Math.abs(push) * 0.18 + shake, z + push * az, data[d + 3], data[d + 4], data[d + 5], data[d + 6] * 1.4, data[d + 7] * 1.4, data[d + 8] * 1.4);
    }

    // New petals leave when the wind is strong. A click shakes many loose at once.
    s.owed += dt * fall * 46 * (0.35 + Math.min(2.4, Math.abs(blow(0, 1.6, 0)))) + s.burst * fall;
    s.burst = 0;
    const sources = tree.homes.length / 3;
    while (s.owed >= 1) {
      s.owed--;
      const o = (s.next++ % AIR) * 7;
      if (air[o + 6] >= 0) continue;
      const home = Math.floor(hash(s.next, 3) * sources) * 3;
      for (let k = 0; k < 3; k++) {
        air[o + k] = tree.homes[home + k];
        air[o + 3 + k] = 0;
      }
      air[o + 6] = 0;
    }

    const petal = rgb(tint);
    for (let i = 0; i < AIR; i++) {
      const o = i * 7;
      if (air[o + 6] < 0) continue;
      const age = (air[o + 6] += dt);
      const force = blow(air[o], air[o + 1], air[o + 2]);
      const flutter = Math.sin(age * 3.1 + i);
      const aimX = force * 0.42 * ax + 0.14 * flutter;
      const aimZ = force * 0.42 * az + 0.14 * Math.cos(age * 2.6 + i * 2);
      const aimY = -0.36 - 0.12 * Math.abs(flutter) + 0.12 * Math.max(0, force - 0.8);
      const catchUp = Math.min(1, dt * 3.6);
      air[o + 3] += (aimX - air[o + 3]) * catchUp;
      air[o + 4] += (aimY - air[o + 4]) * catchUp;
      air[o + 5] += (aimZ - air[o + 5]) * catchUp;
      air[o] += air[o + 3] * dt;
      air[o + 1] += air[o + 4] * dt;
      air[o + 2] += air[o + 5] * dt;
      if (air[o + 1] <= 0.02) {
        air[o + 6] = -1;
        if (Math.hypot(air[o], air[o + 2]) < 3) lay(air[o], air[o + 2]);
        continue;
      }
      const q = 0.62 + 0.38 * Math.abs(flutter);
      grid.point(air[o], air[o + 1], air[o + 2], petal[0] * q, petal[1] * q, petal[2] * q, age % 0.9 < 0.45 ? 42 : 39);
    }

    const lying = Math.min(CARPET, s.lying);
    for (let i = 0; i < lying; i++) {
      const o = i * 3;
      const x = s.carpet[o];
      const z = s.carpet[o + 2];
      // The crown keeps the middle in the shade.
      const q = (0.34 + 0.4 * hash(i, 8)) * (0.72 + 0.28 * smooth(0.2, 1.3, Math.hypot(x, z)));
      grid.point(x, s.carpet[o + 1], z, petal[0] * q, petal[1] * q, petal[2] * q * 1.08);
    }

    const spot = [0, 0];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const h = hash(col, row);
        if (grid.floor(col, row, spot)) {
          const far = Math.hypot(spot[0], spot[1]);
          const q = 40 * Math.exp(-far * far * 0.22);
          if (h < 0.7 && q > 9) grid.behind(col, row, q * 0.85, q * 0.8, q * 1.15, h < 0.35 ? 46 : 45);
        } else if (stars && h > 0.991) {
          const q = 70 + 120 * Math.abs(Math.sin(t * 0.6 + h * 5000));
          grid.behind(col, row, q, q, q * 1.12, h > 0.9975 ? 43 : 46);
        }
      }
    }
    grid.flush(frame, { glow, ramp: '.,:;~=ocxs%&8@' });
  };

  const ref = useAsciiCanvas(draw, { cellSize });

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label="A cherry tree in bloom, losing petals in the wind"
      onPointerDown={() => {
        if (interactive) state.current.burst = 160;
      }}
      className={className}
      style={{ ...asciiCanvasStyle, ...style }}
    />
  );
}
