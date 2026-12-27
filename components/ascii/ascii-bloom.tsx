'use client';

import { useRef, type CSSProperties } from 'react';
import { Glow, TAU, clamp, lerp, mix, prefersStill, random, rgb, smooth, type Rgb } from './ascii-glow';
import { asciiCanvasStyle, useAsciiCanvas, type AsciiFrame } from './use-ascii-canvas';

export type AsciiBloomProps = {
  cellSize?: number;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Number of petals. */
  petals?: number;
  /** Color of the petals. */
  tint?: string;
  /** Color of the stem and leaves. */
  leaf?: string;
  /** Strength of the light around the characters. */
  glow?: number;
  /** Letters that come loose from the open flower. */
  drift?: boolean;
  /** Grow the flower step by step. Turn it off to start in full bloom. */
  intro?: boolean;
  /** Turn the flower with the pointer and grow it again on a click. */
  interactive?: boolean;
  className?: string;
  style?: CSSProperties;
};

/** The running order, in seconds. */
const LEAVES_AT = 1.1;
const PETALS_AT = 2.3;
const OPEN_AT = 4.6;
const OPENED = 9;
const FINISHED = 60;

const GOLDEN = 2.39996;
const FOOT = -2;
const STEPS = 18;
const WHITE: Rgb = [255, 240, 246];

/** The stem leans a little, so it is not a ruler. */
const lean = (y: number) => 0.13 * Math.sin(1.3 * y);

type Dot = { x: number; y: number; z: number; nx: number; ny: number; nz: number; color: Rgb; born: number; seed: number };

/** Everything green: position, normal, color and the moment it shows up. */
function grow(green: Rgb) {
  const rand = random(4);
  const dots: Dot[] = [];
  const dark = mix(green, [0, 20, 24], 0.6);
  for (let i = 0; i < 3200; i++) {
    const u = rand();
    const a = rand() * TAU;
    const y = FOOT * (1 - u);
    const r = 0.045 + 0.05 * smooth(-0.2, 0, y);
    dots.push({ x: lean(y) + Math.cos(a) * r, y, z: Math.sin(a) * r, nx: Math.cos(a), ny: 0, nz: Math.sin(a), color: mix(dark, green, 0.5 + 0.5 * rand()), born: u * 1.5, seed: rand() });
  }
  // Height on the stem, direction, length and width of every leaf.
  const blades = [[-1.3, 0.35, 0.95, 0.2], [-0.95, 3.3, 1.0, 0.21], [-1.62, 5.2, 0.62, 0.15]];
  blades.forEach(([at, angle, length, width], k) => {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (let i = 0; i < 2600; i++) {
      const u = Math.sqrt(rand());
      const v = rand() * 2 - 1;
      const teeth = 1 - 0.12 * ((u * 13) % 1);
      const half = width * Math.sin(Math.PI * Math.pow(u, 0.75)) * teeth;
      const out = 0.04 + u * length * 0.92;
      const side = v * half;
      const y = at + length * (0.75 * u - 0.8 * u * u) + Math.abs(v) * half * 0.45;
      const slope = 0.75 - 1.6 * u;
      const vein = Math.abs(v) < 0.09 || Math.abs((u * 7 - Math.abs(v) * 1.1) % 1) < 0.12;
      dots.push({
        x: lean(at) + cos * out - sin * side, y, z: sin * out + cos * side,
        nx: -cos * slope - sin * v * -0.45, ny: 1, nz: -sin * slope + cos * v * -0.45,
        color: vein ? mix(green, WHITE, 0.3) : mix(dark, green, 0.45 + 0.4 * rand() + 0.2 * Math.abs(v)),
        born: LEAVES_AT + k * 0.28 + u * 0.7, seed: rand(),
      });
    }
  });
  // Five sepals hold the flower.
  for (let i = 0; i < 1800; i++) {
    const k = i % 5;
    const u = Math.sqrt(rand());
    const v = rand() * 2 - 1;
    const a = (k * TAU) / 5 + v * 0.55 * (1 - u) * (0.5 + u);
    const r = 0.06 + u * 0.44;
    dots.push({ x: Math.cos(a) * r, y: 0.02 - 0.16 * u * u + 0.05 * u, z: Math.sin(a) * r, nx: Math.cos(a) * 0.3, ny: 1, nz: Math.sin(a) * 0.3, color: mix(dark, green, 0.6 + 0.4 * rand()), born: LEAVES_AT + 0.5 + u * 0.6, seed: rand() });
  }
  return dots;
}

/** Characters pinned to the petals: petal, place across, place along, moment of arrival and a random number. */
function scatter(petals: number) {
  const rand = random(9);
  const data: number[] = [];
  for (let i = 0; i < petals; i++) {
    const k = i / Math.max(1, petals - 1);
    const count = Math.round(520 + 760 * k);
    for (let n = 0; n < count; n++) {
      // A tenth of them outline the rim.
      const v = n % 10 === 0 ? 0.985 + rand() * 0.015 : Math.sqrt(rand());
      data.push(i, rand() * 2 - 1, v, PETALS_AT + 0.7 * k + rand() * 1.5, rand());
    }
  }
  return new Float32Array(data);
}

/** A rose that grows from its stem, gathers its petals out of loose letters and opens. */
export default function AsciiBloom({
  cellSize = 5,
  speed = 1,
  size = 1,
  petals = 34,
  tint = '#ff4f93',
  leaf = '#3fcf8e',
  glow = 1,
  drift = true,
  intro = true,
  interactive = true,
  className,
  style,
}: AsciiBloomProps) {
  const state = useRef({
    grid: null as Glow | null,
    greenKey: '',
    green: [] as Dot[],
    count: 0,
    marks: new Float32Array(0),
    clock: 0,
    intro: null as boolean | null,
    still: false,
    yaw: 0,
    turn: 0,
    tilt: 0,
  });

  const draw = (frame: AsciiFrame) => {
    const s = state.current;
    const grid = (s.grid ??= new Glow());
    const { width, height, pointer } = frame;
    const delta = Math.min(frame.delta, 0.1);
    const total = Math.max(6, Math.round(petals));
    if (s.greenKey !== leaf) {
      s.greenKey = leaf;
      s.green = grow(rgb(leaf));
    }
    if (s.count !== total) {
      s.count = total;
      s.marks = scatter(total);
    }
    if (s.intro !== intro) {
      s.intro = intro;
      s.still = prefersStill();
      s.clock = intro && !s.still ? 0 : FINISHED;
    }
    s.clock += delta * speed;
    const t = s.clock;

    const steer = interactive && pointer.active;
    const ease = Math.min(1, delta * 4);
    s.yaw += delta * speed * 0.22;
    s.turn += ((steer ? (pointer.x / width - 0.5) * 2.8 : 0) - s.turn) * ease;
    s.tilt += ((steer ? (pointer.y / height - 0.5) * 0.7 : 0) - s.tilt) * ease;

    grid.begin(frame);
    grid.ambient = 0.22;
    const unit = Math.min(height / 3.35, width / 2.5) * size;
    grid.camera(s.yaw + s.turn, 0.42 + s.tilt, unit, 8, width / 2, height / 2 - unit * 0.52);
    const sway = (y: number) => 0.035 * Math.sin(t * 0.9) * smooth(FOOT, 0.6, y);

    for (const dot of s.green) {
      const age = t - dot.born;
      if (age < 0) continue;
      // Letters arrive from just outside their place.
      const loose = (1 - smooth(0, 0.6, age)) * 0.5;
      const a = dot.seed * TAU * 3 + age * 5;
      const [r, g, b] = dot.color;
      grid.lit(dot.x + sway(dot.y) + Math.cos(a) * loose, dot.y + (dot.seed - 0.5) * loose, dot.z + Math.sin(a) * loose, dot.nx, dot.ny, dot.nz, r, g, b);
    }

    // The profile of each petal: walk up from its foot and add up the angle it leans at.
    const open = smooth(OPEN_AT, OPENED, t) * (0.985 + 0.015 * Math.sin(t * 1.1));
    const radius = new Float32Array(total * (STEPS + 1));
    const rise = new Float32Array(total * (STEPS + 1));
    const angle = new Float32Array(total * (STEPS + 1));
    for (let i = 0; i < total; i++) {
      const k = i / (total - 1);
      const length = lerp(0.84, 1.14, k);
      const spread = lerp(0.04, lerp(0.03, 1.22, k ** 1.35), open);
      let r = 0.02 + 0.07 * k;
      let y = 0.02;
      for (let j = 0; j <= STEPS; j++) {
        const v = j / STEPS;
        const cup = 1.25 * Math.exp(-v * lerp(9, 4.5, k)) * lerp(0.75, 1, k);
        const lip = smooth(0.62, 1, v) * lerp(0.1, 1.15, k) * open;
        const tuck = 0.38 * (1 - open) * smooth(0.3, 1, v) + 0.25 * (1 - k) * smooth(0.4, 1, v);
        const theta = spread + cup + lip - tuck;
        angle[i * (STEPS + 1) + j] = theta;
        radius[i * (STEPS + 1) + j] = Math.max(0.008, r);
        rise[i * (STEPS + 1) + j] = y;
        r += (Math.sin(theta) * length) / STEPS;
        y += (Math.cos(theta) * length) / STEPS;
      }
    }

    const petal = rgb(tint);
    const deep: Rgb = [petal[0] * 0.3, petal[1] * 0.12, petal[2] * 0.26];
    const pale = mix(petal, WHITE, 0.45);
    const { marks } = s;
    for (let n = 0, o = 0; o < marks.length; n++, o += 5) {
      const age = t - marks[o + 3];
      if (age < 0) continue;
      const i = marks[o];
      const across = marks[o + 1];
      const seed = marks[o + 4];
      const k = i / (total - 1);
      // The top of a petal is round, so its sides are shorter than its middle.
      const v = marks[o + 2] * (1 - 0.3 * Math.abs(across) ** 2.6);
      const at = v * STEPS;
      const j = Math.min(STEPS - 1, Math.floor(at));
      const f = at - j;
      const c = i * (STEPS + 1) + j;
      const r = lerp(radius[c], radius[c + 1], f);
      const theta = lerp(angle[c], angle[c + 1], f);
      const wave = 0.035 * k * v ** 4 * Math.sin(across * 8 + i * 2.3) * open;
      const az = i * GOLDEN + across * lerp(1.7, 0.78, k ** 0.7);
      const cos = Math.cos(az);
      const sin = Math.sin(az);
      let x = cos * r;
      let y = lerp(rise[c], rise[c + 1], f) + wave;
      let z = sin * r;

      const settle = smooth(0, 1.5, age);
      if (settle < 1) {
        // Before it lands a letter circles up around the stem.
        const a = seed * TAU + age * 3.4;
        const wide = 0.16 + 0.3 * seed;
        x = lerp(Math.cos(a) * wide, x, settle);
        y = lerp(-1.5 + 2 * seed + age * 0.5, y, settle);
        z = lerp(Math.sin(a) * wide, z, settle);
      } else if (drift && seed > 0.986 && t > OPENED) {
        // A few come loose, rise and fade, then return to their petal.
        const life = ((t - OPENED) * 0.22 + seed * 91) % 1;
        const away = life * life;
        x += cos * away * 1.9 + 0.18 * away * Math.sin(life * 9 + n);
        y += away * 0.55 + 0.1 * away * Math.sin(life * 7 + n * 2);
        z += sin * away * 1.9;
        const fade = 1 - life;
        grid.point(x + sway(y), y, z, petal[0] * fade, petal[1] * fade, petal[2] * fade);
        continue;
      }
      const rim = marks[o + 2] > 0.98;
      const shade = lerp(0.12, 1, v ** 1.8) * lerp(1.05, 0.98, k) * (0.85 + 0.3 * seed);
      const color = rim ? pale : mix(deep, petal, clamp(0.15 + v));
      const q = rim ? 1.25 : shade * 1.2;
      grid.lit(x + sway(y), y, z, cos * Math.cos(theta), -Math.sin(theta), sin * Math.cos(theta), color[0] * q, color[1] * q, color[2] * q);
    }

    grid.flush(frame, { glow, gain: 1.12 });
  };

  const ref = useAsciiCanvas(draw, { cellSize });

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label="A rose that grows and opens"
      onPointerDown={() => {
        if (interactive && !state.current.still) state.current.clock = 0;
      }}
      className={className}
      style={{ ...asciiCanvasStyle, ...style }}
    />
  );
}
