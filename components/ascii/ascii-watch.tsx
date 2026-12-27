'use client';

import { useRef, type CSSProperties } from 'react';
import { Glow, TAU, lerp, mix, prefersStill, random, rgb, smooth, type Rgb } from './ascii-glow';
import { asciiCanvasStyle, useAsciiCanvas, type AsciiFrame } from './use-ascii-canvas';

export type AsciiWatchProps = {
  cellSize?: number;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Color of the case and the gears. */
  metal?: string;
  /** Color of the dial and the hands. */
  dial?: string;
  /** Color of the strap. */
  strap?: string;
  /** Show the visitor's local time. Turn it off to hold the hands at ten past ten. */
  live?: boolean;
  /** Strength of the light around the characters. */
  glow?: number;
  /** Put the watch together part by part. Turn it off to start with the finished watch. */
  intro?: boolean;
  /** Tilt the watch with the pointer and build it again on a click. */
  interactive?: boolean;
  className?: string;
  style?: CSSProperties;
};

/** The running order, in seconds. */
const CLOSE_AT = 6;
const CLOSED = 9;
const FINISHED = 60;

const STEEL: Rgb = [226, 230, 240];
const MODULE = 0.031;
const BEATS = 4;

/** Where a part turns: with a gear, with the balance wheel, with a hand, or not at all. */
type Part = {
  data: Float32Array;
  born: number;
  /** How far in front of its place it floats before the watch closes. */
  lift: number;
  x: number;
  y: number;
  turn?: 'a' | 'b' | 'c' | 'balance' | 'hour' | 'minute' | 'second';
};

/** Each gear touches the one before it: teeth, then the direction and distance follow from the tooth counts. */
const A = { teeth: 26, x: -0.27, y: -0.2 };
const reach = (one: number, two: number) => ((one + two) * MODULE) / 2;
const AB = -0.12;
const B = { teeth: 14, x: A.x + Math.cos(AB) * reach(26, 14), y: A.y + Math.sin(AB) * reach(26, 14) };
const BC = 1.85;
const C = { teeth: 18, x: B.x + Math.cos(BC) * reach(14, 18), y: B.y + Math.sin(BC) * reach(14, 18) };

/** The angle that puts a gap of the second gear where the first has a tooth. */
function mesh(turn: number, teeth: number, other: number, direction: number) {
  return direction + Math.PI + (teeth * (direction - turn) - Math.PI) / other;
}

function build(metal: Rgb, dial: Rgb, strap: Rgb) {
  const rand = random(21);
  const parts: Part[] = [];
  const bright = mix(metal, [255, 236, 170], 0.45);
  const brown = mix(metal, [40, 18, 8], 0.55);
  let data: number[] = [];
  // Ten numbers a point: x y z, normal, r g b, shine.
  const add = (x: number, y: number, z: number, nx: number, ny: number, nz: number, color: Rgb, shade = 1, shine = 0) => {
    const n = Math.hypot(nx, ny, nz) || 1;
    data.push(x, y, z, nx / n, ny / n, nz / n, color[0] * shade, color[1] * shade, color[2] * shade, shine);
  };
  const part = (born: number, lift: number, fill: () => void, at: Partial<Part> = {}) => {
    data = [];
    fill();
    parts.push({ x: 0, y: 0, ...at, born, lift, data: new Float32Array(data) });
  };
  /** A flat ring that faces the viewer. */
  const ring = (inner: number, outer: number, z: number, count: number, color: Rgb, shade: (r: number, a: number) => number, shine = 0) => {
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(lerp(inner * inner, outer * outer, rand()));
      const a = rand() * TAU;
      add(Math.cos(a) * r, Math.sin(a) * r, z, 0, 0, 1, color, shade(r, a), shine);
    }
  };
  /** A round bar bent into a circle. */
  const hoop = (radius: number, thick: number, z: number, count: number, color: Rgb, shine: number) => {
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU;
      const b = rand() * TAU;
      const r = radius + Math.cos(b) * thick;
      add(Math.cos(a) * r, Math.sin(a) * r, z + Math.sin(b) * thick, Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b), color, 0.9 + 0.2 * rand(), shine);
    }
  };
  const gear = (teeth: number, color: Rgb, z: number) => {
    const pitch = (teeth * MODULE) / 2;
    const rim = (a: number) => pitch + MODULE * (0.75 * Math.max(-1, Math.min(1, 2.2 * Math.cos(teeth * a))) - 0.1);
    for (let i = 0; i < teeth * 170; i++) {
      const a = rand() * TAU;
      const edge = rim(a);
      const r = Math.sqrt(rand()) * edge;
      const web = pitch * 0.72;
      const spoke = Math.abs(Math.sin(a * 2.5)) * r < 0.032;
      if (r < web && r > 0.075 && !spoke) continue;
      add(Math.cos(a) * r, Math.sin(a) * r, z + 0.02, 0, 0, 1, r < 0.05 ? STEEL : color, r > web && r < web + 0.018 ? 0.55 : 1, 0.25);
    }
    for (let i = 0; i < teeth * 50; i++) {
      const a = rand() * TAU;
      const r = rim(a);
      add(Math.cos(a) * r, Math.sin(a) * r, z + (rand() - 0.5) * 0.04, Math.cos(a), Math.sin(a), 0.2, color, 0.7);
    }
  };

  part(0, 0.25, () => gear(A.teeth, metal, -0.06), { x: A.x, y: A.y, turn: 'a' });
  part(1, 0.45, () => gear(B.teeth, bright, -0.06), { x: B.x, y: B.y, turn: 'b' });
  part(1.7, 0.65, () => gear(C.teeth, bright, -0.06), { x: C.x, y: C.y, turn: 'c' });

  // The balance wheel swings back and forth on its spring.
  part(2.4, 0.9, () => {
    hoop(0.17, 0.018, -0.01, 1400, bright, 0.5);
    for (let i = 0; i < 1000; i++) {
      const u = rand();
      const a = u * 4.5 * TAU;
      const r = 0.02 + 0.115 * u;
      add(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(a), Math.sin(a), 1, STEEL, 0.9);
    }
    for (let i = 0; i < 260; i++) {
      const x = (rand() * 2 - 1) * 0.16;
      add(x, (rand() - 0.5) * 0.02, -0.02, 0, 0, 1, bright);
    }
  }, { x: -0.19, y: 0.37, turn: 'balance' });

  // The back of the case, its wall, the lugs and the crown.
  part(3, 0, () => {
    ring(0, 1, -0.2, 9000, brown, (r, a) => 0.36 + 0.2 * Math.abs(Math.sin(r * 38 + Math.sin(a * 3))));
    for (let i = 0; i < 6000; i++) {
      const a = rand() * TAU;
      const u = rand();
      const r = 1.0 + 0.06 * Math.sin(Math.PI * u);
      add(Math.cos(a) * r, Math.sin(a) * r, -0.2 + 0.3 * u, Math.cos(a), Math.sin(a), 0.3 * (u - 0.5), metal, 0.85 + 0.3 * rand(), 0.4);
    }
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (let i = 0; i < 700; i++) {
          const u = rand();
          const a = rand() * TAU;
          const thick = 0.06 * (1 - 0.35 * u);
          add(sx * (0.47 - 0.03 * u) + Math.cos(a) * thick, sy * (0.88 + 0.36 * u), -0.06 - 0.14 * u * u + Math.sin(a) * thick, Math.cos(a), sy * 0.2, Math.sin(a), metal, 1, 0.4);
        }
      }
    }
    for (let i = 0; i < 900; i++) {
      const u = rand();
      const a = rand() * TAU;
      add(1.05 + 0.13 * u, Math.cos(a) * 0.075, -0.04 + Math.sin(a) * 0.075, u > 0.9 ? 1 : 0.1, Math.cos(a), Math.sin(a), metal, Math.sin(a * 9) > 0 ? 1.1 : 0.55, 0.3);
    }
  });

  // An open dial, so the movement stays in view.
  part(3.9, 1.05, () => {
    ring(0.63, 0.98, 0.08, 9000, dial, (r) => (r < 0.65 || r > 0.955 ? 0.55 : 0.62 + 0.1 * Math.sin(r * 130)));
    for (let hour = 0; hour < 12; hour++) {
      const a = (hour * TAU) / 12;
      const wide = hour % 3 === 0 ? 0.032 : 0.017;
      for (let i = 0; i < (hour % 3 === 0 ? 420 : 200); i++) {
        const r = lerp(0.72, 0.9, rand());
        const side = (rand() * 2 - 1) * wide;
        add(Math.sin(a) * r + Math.cos(a) * side, Math.cos(a) * r - Math.sin(a) * side, 0.14, 0, 0, 1, metal, 1.3, 0.4);
      }
    }
    for (let minute = 0; minute < 60; minute++) {
      const a = (minute * TAU) / 60;
      for (let i = 0; i < 14; i++) {
        const r = lerp(0.92, 0.95, rand());
        add(Math.sin(a) * r, Math.cos(a) * r, 0.14, 0, 0, 1, brown, 0.8);
      }
    }
  });
  part(4.7, 1.5, () => hoop(1.03, 0.065, 0.13, 9000, metal, 0.8));

  /** A hand that narrows toward its tip. */
  const hand = (tail: number, tip: number, wide: number, z: number, count: number, color: Rgb) => {
    for (let i = 0; i < count; i++) {
      const u = rand();
      const v = rand() * 2 - 1;
      const w = wide * (u < 0.25 ? 0.7 : 1.15 - u);
      add(v * w, lerp(-tail, tip, u), z, v * 0.7, 0, 1, color, 1.15, 0.5);
    }
    for (let i = 0; i < 90; i++) {
      const a = rand() * TAU;
      const r = Math.sqrt(rand()) * 0.055;
      add(Math.cos(a) * r, Math.sin(a) * r, z + 0.01, 0, 0, 1, color, 1.1, 0.5);
    }
  };
  const pale = mix(dial, [255, 255, 255], 0.6);
  part(5.2, 1.3, () => hand(0.12, 0.52, 0.05, 0.24, 900, pale), { turn: 'hour' });
  part(5.4, 1.36, () => hand(0.14, 0.82, 0.038, 0.3, 1100, pale), { turn: 'minute' });
  part(5.6, 1.42, () => hand(0.24, 0.88, 0.013, 0.36, 700, mix(metal, [255, 90, 60], 0.5)), { turn: 'second' });

  // The strap comes last and bends away from the viewer.
  for (const side of [1, -1]) {
    part(CLOSED - 0.6, 0, () => {
      for (let i = 0; i < 8000; i++) {
        const u = rand();
        const x = rand() * 2 - 1;
        const wide = 0.4 - 0.05 * u;
        const stitch = Math.abs(Math.abs(x) - 0.84) < 0.04;
        const weave = 0.62 + 0.25 * Math.sin(x * 40) * Math.sin(u * 90) + 0.15 * rand();
        add(x * wide, side * (1.03 + 0.98 * u), -0.05 - 0.55 * u * u, x * 0.35, side * 0.9 * u, 1, stitch ? mix(strap, dial, 0.6) : strap, stitch ? 1 : weave);
      }
    });
  }
  return parts;
}

/** A watch that is put together out of loose letters, gear by gear, and then keeps the time. */
export default function AsciiWatch({
  cellSize = 5,
  speed = 1,
  size = 1,
  metal = '#f0a03c',
  dial = '#e8dcc0',
  strap = '#a5846c',
  live = true,
  glow = 1,
  intro = true,
  interactive = true,
  className,
  style,
}: AsciiWatchProps) {
  const state = useRef({
    grid: null as Glow | null,
    key: '',
    parts: [] as Part[],
    clock: 0,
    intro: null as boolean | null,
    still: false,
    turn: 0,
    tilt: 0,
  });

  const draw = (frame: AsciiFrame) => {
    const s = state.current;
    const grid = (s.grid ??= new Glow());
    const { width, height, pointer } = frame;
    const delta = Math.min(frame.delta, 0.1);
    const key = metal + dial + strap;
    if (s.key !== key) {
      s.key = key;
      s.parts = build(rgb(metal), rgb(dial), rgb(strap));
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
    s.turn += ((steer ? (pointer.x / width - 0.5) * 1.3 : 0) - s.turn) * ease;
    s.tilt += ((steer ? (pointer.y / height - 0.5) * 0.9 : 0) - s.tilt) * ease;

    // It lies on its back while the parts come in, then turns to the viewer as it closes.
    const shut = smooth(CLOSE_AT, CLOSED, t);
    const unit = Math.min(height / 2.75, width / 2.6) * size * lerp(0.78, 1, shut);
    const pitch = lerp(-1, -0.1, shut) + s.tilt * lerp(0.4, 1, shut);
    const yaw = lerp(-0.5, 0, shut) * Math.cos(t * 0.25) + 0.1 * Math.sin(t * 0.5) * shut + s.turn;
    grid.begin(frame);
    grid.gap = 0.03;
    grid.ambient = 0.3;
    grid.camera(yaw, pitch, unit, 7, width / 2, height / 2 + unit * lerp(0.55, 0, shut));

    // The movement advances in small steps, four a second.
    const beat = t * BEATS;
    const step = (Math.floor(beat) + smooth(0, 0.45, beat % 1)) / BEATS;
    const a = step * 0.35;
    const b = mesh(a, A.teeth, B.teeth, AB);
    const c = mesh(b, B.teeth, C.teeth, BC);

    let clock = 10 * 3600 + 10 * 60 + (t % 60);
    if (live) {
      const now = new Date();
      clock = (now.getHours() % 12) * 3600 + now.getMinutes() * 60 + now.getSeconds() + smooth(0, 180, now.getMilliseconds()) - 1;
    }
    // The hands race to the right time while the case closes.
    const race = (1 - smooth(CLOSE_AT, CLOSED + 1.5, t)) * 5400;
    const seconds = clock - race;
    const angles = {
      a, b, c,
      balance: 2.3 * Math.sin(t * Math.PI * 2),
      hour: (-seconds / 43200) * TAU,
      minute: (-seconds / 3600) * TAU,
      second: (-(clock % 60) / 60) * TAU - race * 0.002,
    };

    for (const part of s.parts) {
      const age = t - part.born;
      if (age < 0) continue;
      const { data } = part;
      const spin = part.turn ? angles[part.turn] : 0;
      const cos = Math.cos(spin);
      const sin = Math.sin(spin);
      const lift = part.lift * (1 - shut) * smooth(-0.2, 1.2, age) + 0.015 * Math.sin(t * 1.4 + part.lift * 6) * (1 - shut);
      const count = data.length / 10;
      for (let i = 0, d = 0; i < count; i++, d += 10) {
        // The points of a part are in random order, so it fills in evenly.
        const own = age - (i / count) * 0.7;
        if (own < 0) continue;
        let x = part.x + data[d] * cos - data[d + 1] * sin;
        let y = part.y + data[d] * sin + data[d + 1] * cos;
        let z = data[d + 2] + lift;
        const loose = 1 - smooth(0, 0.75, own);
        if (loose > 0) {
          const q = i * 2.4 + own * 4;
          x += Math.cos(q) * loose * 0.8;
          y += Math.sin(q) * loose * 0.8;
          z -= loose * (0.4 + 0.5 * ((i * 0.618) % 1));
        }
        const k = 1 - 0.5 * loose;
        grid.lit(x, y, z, data[d + 3] * cos - data[d + 4] * sin, data[d + 3] * sin + data[d + 4] * cos, data[d + 5], data[d + 6] * k, data[d + 7] * k, data[d + 8] * k, data[d + 9]);
      }
    }
    grid.flush(frame, { glow, gain: 1.1 });
  };

  const ref = useAsciiCanvas(draw, { cellSize });

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label="A wrist watch with an open dial and turning gears"
      onPointerDown={() => {
        if (interactive && !state.current.still) state.current.clock = 0;
      }}
      className={className}
      style={{ ...asciiCanvasStyle, ...style }}
    />
  );
}
