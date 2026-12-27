'use client';

import { useRef, type CSSProperties } from 'react';
import { Glow, TAU, clamp, hash, lerp, mix, noise, prefersStill, random, rgb, smooth, type Rgb } from './ascii-glow';
import { asciiCanvasStyle, useAsciiCanvas, type AsciiFrame } from './use-ascii-canvas';

export type AsciiNightDriveProps = {
  cellSize?: number;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Color of the room. */
  room?: string;
  /** Color of the amplifier and the neon signs. */
  neon?: string;
  /** Second color of the neon signs. */
  second?: string;
  /** Color of the street lights and the windows. */
  lamps?: string;
  /** Strength of the light around the characters. */
  glow?: number;
  /** Lean over the record with the pointer, and drop the needle again on a click. */
  interactive?: boolean;
  className?: string;
  style?: CSSProperties;
};

/** The running order, in seconds. */
const LAND = 1.6;
const GO = 3.6;
const HOME = 25;
const SLEEP = 30;
const END = 37;

/** The road is one groove: it starts at the rim and winds to the house in the middle. */
const TURNS = 1.6;
const RIM = 0.82;
const YARD = 0.25;
const roadAngle = (k: number) => 0.4 - k * TURNS * TAU;
const roadRadius = (k: number) => lerp(RIM, YARD, k);

type Block = {
  /** Place along the road, from 0 at the rim to 1 at the house. */
  k: number;
  angle: number;
  radius: number;
  wide: number;
  deep: number;
  luck: number;
  points: Float32Array;
};

function town() {
  const rand = random(12);
  const blocks: Block[] = [];
  for (const side of [-1, 1]) {
    for (let k = 0.015; k < 0.94; ) {
      const radius = roadRadius(k) + side * 0.092;
      const wide = 0.028 + rand() * 0.02;
      if (radius < 0.95 && radius > 0.24) {
        const deep = 0.026 + rand() * 0.012;
        const points: number[] = [];
        // Five numbers a point: x and z on the outline, height, which side it is on, and the window it belongs to.
        for (let i = 0; i < 260; i++) {
          const face = Math.floor(rand() * 5);
          const u = rand() * 2 - 1;
          const up = face === 4 ? 1 : rand();
          const x = face === 0 ? 1 : face === 1 ? -1 : u;
          const z = face === 2 ? 1 : face === 3 ? -1 : face === 4 ? rand() * 2 - 1 : u;
          points.push(x * wide, z * deep, up, face, Math.floor((u + 1) * 2));
        }
        blocks.push({ k, angle: roadAngle(k), radius, wide, deep, luck: rand(), points: new Float32Array(points) });
      }
      k += (wide * 2 + 0.012) / (roadRadius(k) * TURNS * TAU);
    }
  }
  return blocks;
}

/** A record on a night shift: the needle drops, a small town grows out of the groove and one car drives home through it. */
export default function AsciiNightDrive({
  cellSize = 6,
  speed = 1,
  size = 1,
  room = '#6b45c9',
  neon = '#ff3fb4',
  second = '#37d6e6',
  lamps = '#ffae4a',
  glow = 1,
  interactive = true,
  className,
  style,
}: AsciiNightDriveProps) {
  const state = useRef({
    grid: null as Glow | null,
    blocks: null as Block[] | null,
    clock: null as number | null,
    still: false,
    turn: 0,
    tilt: 0,
  });

  const draw = (frame: AsciiFrame) => {
    const s = state.current;
    const grid = (s.grid ??= new Glow());
    const blocks = (s.blocks ??= town());
    const { cols, rows, cellWidth: cw, cellHeight: ch, width, height, pointer } = frame;
    const delta = Math.min(frame.delta, 0.1);
    if (s.clock === null) {
      s.still = prefersStill();
      s.clock = s.still ? HOME : 0;
    }
    s.clock = (s.clock + (s.still ? 0 : delta * speed)) % END;
    const t = s.clock;

    const steer = interactive && pointer.active;
    const ease = Math.min(1, delta * 4);
    s.turn += ((steer ? (pointer.x / width - 0.5) * 0.7 : 0) - s.turn) * ease;
    s.tilt += ((steer ? (pointer.y / height - 0.5) * -0.4 : 0) - s.tilt) * ease;

    const violet = rgb(room);
    const pink = rgb(neon);
    const cyan = rgb(second);
    const amber = rgb(lamps);
    const moon: Rgb = [238, 230, 205];

    grid.begin(frame);
    grid.gap = 0.012;
    const unit = Math.min(height / 2.24, width / 2.7) * size;
    const midX = width / 2;
    const midY = height * 0.675;
    const pitch = 0.66 + s.tilt;
    grid.camera(s.turn, pitch, unit, 6, midX, midY);

    // The town turns with the record. It starts slowly, once the needle is down.
    const spin = 0.24 * Math.max(0, t - LAND);
    const beat = Math.exp(-3.2 * ((t * 1.5) % 1)) * smooth(LAND, LAND + 0.5, t);
    // How far the car has come: it pulls away gently and brakes gently.
    const s01 = clamp((t - GO) / (HOME - GO));
    const car = lerp(s01, s01 * s01 * (3 - 2 * s01), 0.5);
    const lit = car + 0.02;
    const night = smooth(LAND + 0.4, GO, t) * (1 - smooth(END - 2.2, END - 0.6, t));
    /** Streets go dark again from the rim inward. */
    const bed = (k: number) => 1 - smooth(SLEEP + 2.6 * k, SLEEP + 2.6 * k + 0.7, t);
    const awake = (k: number) => smooth(k - 0.004, k + 0.02, lit) * (t > GO ? 1 : 0) * bed(k);

    const place = (x: number, z: number, out: number[]) => {
      const c = Math.cos(spin);
      const n = Math.sin(spin);
      out[0] = x * c - z * n;
      out[1] = x * n + z * c;
    };
    const spot = [0, 0];

    // Houses and towers rise behind the car with a small bounce.
    for (const block of blocks) {
      const up = clamp((lit - block.k) / 0.045);
      if (up <= 0 || t < GO) continue;
      const grown = (1 - Math.exp(-5 * up) * Math.cos(7 * up)) * smooth(0, 0.1, up) * (1 - smooth(SLEEP + 1.2 + 2.4 * (1 - block.k), SLEEP + 2.6 + 2.4 * (1 - block.k), t));
      if (grown < 0.02) continue;
      const cos = Math.cos(block.angle);
      const sin = Math.sin(block.angle);
      place(cos * block.radius, sin * block.radius, spot);
      const [bx, bz] = spot;
      // The skyline stands at the back, so it never hides the road in front.
      const back = smooth(0.15, -0.75, bz * Math.cos(s.turn) - bx * Math.sin(s.turn));
      const tall = (0.045 + back * (0.08 + 0.36 * block.luck ** 1.5)) * grown;
      const sign = block.luck > 0.66 ? pink : block.luck > 0.3 ? cyan : amber;
      const windowed = mix(amber, sign, back * 0.9);
      const on = bed(block.k);
      const floors = Math.max(1, Math.round(tall / 0.03));
      const { points } = block;
      for (let o = 0; o < points.length; o += 5) {
        const px = cos * (block.radius + points[o + 1]) - sin * points[o];
        const pz = sin * (block.radius + points[o + 1]) + cos * points[o];
        place(px, pz, spot);
        const face = points[o + 3];
        const y = points[o + 2] * tall;
        if (face === 4) {
          grid.point(spot[0], y + 0.002, spot[1], 24 + violet[0] * 0.4, 20 + violet[1] * 0.4, 30 + violet[2] * 0.45);
          continue;
        }
        const floor = Math.floor(points[o + 2] * floors);
        const id = hash(block.luck * 90 + face * 7 + points[o + 4], floor + Math.floor(t * 0.2 + block.luck * 9));
        if (id < 0.56 * on) {
          const q = 0.65 + 0.6 * hash(floor, block.luck * 40 + points[o + 4]);
          grid.point(spot[0], y, spot[1], windowed[0] * q, windowed[1] * q, windowed[2] * q);
        } else grid.point(spot[0], y, spot[1], 12 + violet[0] * 0.16, 10 + violet[1] * 0.16, 20 + violet[2] * 0.2);
      }
    }

    // The house at the end of the road, with a light on and smoke from its chimney.
    const homeUp = smooth(GO, GO + 1.2, t) * (1 - smooth(END - 3, END - 2, t));
    if (homeUp > 0.02) {
      for (let i = 0; i < 900; i++) {
        const u = hash(i, 1) * 2 - 1;
        const v = hash(i, 2);
        const face = i % 6;
        let x = u * 0.075;
        let y = v * 0.075;
        let z = 0.055;
        let c: Rgb = Math.abs(Math.abs(u) - 0.5) < 0.2 && v > 0.3 && v < 0.8 ? [255, 214, 120] : [120, 50, 40];
        if (face === 1) z = -z;
        else if (face === 2 || face === 3) {
          x = face === 2 ? 0.075 : -0.075;
          z = u * 0.055;
          y = v * (0.075 + 0.055 * (1 - Math.abs(u)));
          c = Math.abs(u) < 0.3 && v < 0.6 ? [255, 214, 120] : [130, 54, 42];
        } else if (face > 3) {
          const down = v;
          x = u * 0.09;
          y = 0.135 - down * 0.066;
          z = (face === 4 ? 1 : -1) * down * 0.07;
          c = [214, 74, 52];
        }
        place(x, z, spot);
        grid.point(spot[0], y * homeUp, spot[1], c[0], c[1], c[2]);
      }
      for (let i = 0; i < 14; i++) {
        const life = (t * 0.22 + i / 14) % 1;
        place(0.04, 0, spot);
        const q = (1 - life) * 90 * homeUp;
        grid.point(spot[0] + 0.05 * life * Math.sin(i + t), 0.15 + life * 0.3, spot[1], q, q * 0.95, q * 1.15);
      }
    }

    // The car, and the light it throws ahead.
    const carK = Math.min(0.985, car);
    const carA = roadAngle(carK);
    const carR = roadRadius(carK);
    const carOn = smooth(GO - 0.8, GO, t) * (1 - smooth(HOME + 0.8, HOME + 1.8, t));
    // Driving means the angle gets smaller, so ahead is this way.
    const aheadX = Math.sin(carA);
    const aheadZ = -Math.cos(carA);
    const atX = Math.cos(carA) * carR;
    const atZ = Math.sin(carA) * carR;
    if (carOn > 0.05) {
      for (let i = 0; i < 420; i++) {
        const u = hash(i, 11) * 2 - 1;
        const v = hash(i, 12) * 2 - 1;
        const cabin = i % 3 === 0;
        const long = u * (cabin ? 0.026 : 0.052);
        const side = v * 0.026;
        const y = cabin ? 0.05 : 0.03 * hash(i, 13) + 0.006;
        place(atX + aheadX * long - aheadZ * side, atZ + aheadZ * long + aheadX * side, spot);
        const c: Rgb = u > 0.8 && !cabin ? [255, 250, 220] : u < -0.8 && !cabin ? [255, 40, 40] : cabin ? [70, 60, 100] : [240, 190, 215];
        grid.point(spot[0], y, spot[1], c[0] * carOn, c[1] * carOn, c[2] * carOn);
      }
    }

    // The tone arm hangs above everything that turns.
    const drop = smooth(0.4, LAND, t) * (1 - smooth(END - 1.4, END - 0.5, t));
    const base = [1.2, 0.2, -0.62];
    const needle = [lerp(1.2, 0.74, drop), lerp(0.24, 0.1, drop), lerp(0.62, 0.42, drop)];
    for (let i = 0; i <= 240; i++) {
      const u = i / 240;
      const bow = 0.07 * Math.sin(u * Math.PI);
      const x = lerp(base[0], needle[0], u) + bow;
      const y = lerp(base[1], needle[1], u) + 0.08 * Math.sin(u * Math.PI);
      const z = lerp(base[2], needle[2], u);
      grid.point(x, y, z, violet[0] * 0.9 + 90, violet[1] * 0.9 + 90, violet[2] * 0.6 + 100);
      if (u > 0.94 || u < 0.05) {
        for (let k = 0; k < 6; k++) grid.point(x + (hash(i, k) - 0.5) * 0.11, y - hash(i, k + 9) * 0.04, z + (hash(i, k + 4) - 0.5) * 0.09, violet[0] * 0.8 + 50, violet[1] * 0.8 + 50, violet[2] * 0.7 + 60);
      }
    }

    // The record, cell by cell: grooves first, then the land that covers them and the road with its lights.
    const cosSpin = Math.cos(-spin);
    const sinSpin = Math.sin(-spin);
    const level = midY - 0.9 * unit * Math.cos(pitch) * 1.02;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (!grid.empty(col, row)) continue;
        const h = hash(col, row);
        const y = grid.top + (row + 0.5) * ch;
        const x = grid.left + (col + 0.5) * cw;
        const onFloor = grid.floor(col, row, spot);
        const r = onFloor ? Math.hypot(spot[0], spot[1]) : 9;
        if (r < 1.02) {
          if (r > 0.985) {
            // Dots on the edge of the platter show how fast it turns.
            const dot = Math.sin((Math.atan2(spot[1], spot[0]) - spin) * 70) > 0;
            const q = (dot ? 0.95 : 0.3) * (0.6 + 0.5 * beat);
            grid.behind(col, row, pink[0] * q, pink[1] * q, pink[2] * q);
            continue;
          }
          const lx = spot[0] * cosSpin - spot[1] * sinSpin;
          const lz = spot[0] * sinSpin + spot[1] * cosSpin;
          const a = Math.atan2(lz, lx);
          // Two streaks of light stay in place while the grooves run under them.
          const sheen = Math.abs(Math.cos(Math.atan2(spot[1], spot[0]) * 1 + 0.8)) ** 14;
          const groove = 0.5 + 0.5 * Math.sin(r * 150 + 0.6 * Math.sin(a * 3));
          let red = 12 + violet[0] * (0.07 + 0.2 * groove + 0.75 * sheen * groove);
          let green = 11 + violet[1] * (0.07 + 0.2 * groove + 0.75 * sheen * groove);
          let blue = 22 + violet[2] * (0.07 + 0.2 * groove + 0.75 * sheen * groove);
          if (r < 0.27) {
            const blade = Math.sin(a * 3 + r * 16) > 0.25 && r > 0.05;
            const c = blade ? pink : mix(violet, [0, 0, 0], 0.7);
            red = c[0] * 0.85;
            green = c[1] * 0.85;
            blue = c[2] * 0.85;
          }
          // The land creeps in from the needle with a glowing edge.
          const cover = night * 1.5 - 0.25 - (0.55 * r + 0.25 * noise(a * 2 + 9, r * 5));
          const land = smooth(0, 0.05, cover);
          if (land > 0) {
            const edge = night < 1 ? Math.exp(-((cover / 0.045) ** 2)) : 0;
            const grass = 11 + 20 * noise(lx * 14 + 30, lz * 14 + 30);
            red = lerp(red, grass * 0.8, land) + violet[0] * edge;
            green = lerp(green, grass * 0.95, land) + violet[1] * edge;
            blue = lerp(blue, grass * 1.7, land) + violet[2] * edge;
            // Find the lap of the road nearest to this place.
            const around = (((0.4 - a) / TAU) % 1 + 1) % 1;
            let gap = 9;
            let at = 0;
            for (let lap = 0; lap <= 2; lap++) {
              const k = (around + lap) / TURNS;
              if (k > 1.02) break;
              const d = Math.abs(r - roadRadius(k));
              if (d < gap) {
                gap = d;
                at = k;
              }
            }
            const wake = awake(at);
            if (gap < 0.04) {
              const pool = 0.45 + 0.55 * Math.max(0, Math.cos(at * TURNS * TAU * 18));
              const q = land * (0.1 + 0.85 * wake * pool);
              const line = gap < 0.005 && Math.sin(at * 420) > 0 ? 0.35 * land * (0.3 + wake) : 0;
              red += amber[0] * q * 0.85 + 255 * line;
              green += amber[1] * q * 0.7 + 230 * line;
              blue += amber[2] * q * 0.55 + 190 * line;
            } else {
              const spill = wake * Math.exp(-(gap - 0.04) * 26) * 0.4 * land;
              red += amber[0] * spill;
              green += amber[1] * spill * 0.75;
              blue += amber[2] * spill * 0.6;
            }
            const hearth = homeUp * Math.exp(-r * r * 26) * 0.7;
            red += amber[0] * hearth;
            green += amber[1] * hearth * 0.75;
            blue += amber[2] * hearth * 0.6;
            // Headlights.
            const dx = lx - atX;
            const dz = lz - atZ;
            const front = dx * aheadX + dz * aheadZ;
            const side = Math.abs(dz * aheadX - dx * aheadZ);
            if (carOn > 0 && front > 0.03 && side < 0.02 + front * 0.42) {
              const q = carOn * Math.exp(-front * 5.5) * (1 - side / (0.02 + front * 0.42));
              red += 255 * q;
              green += 238 * q;
              blue += 190 * q;
            }
          }
          grid.behind(col, row, Math.min(255, red), Math.min(255, green), Math.min(255, blue));
          continue;
        }

        // The room around it.
        const ux = (x - midX) / unit;
        const uy = (y - level) / unit;
        let q = 0.17 + 0.07 * hash(col >> 2, row >> 1) + 0.04 * beat;
        let c = violet;
        if (uy < -0.06) {
          const shelf = uy < -0.58;
          if (shelf) {
            // A row of sleeves on a shelf.
            const spine = Math.floor(ux * 34 + 0.3 * Math.sin(uy * 2));
            const tall = -0.98 - 0.06 * hash(spine, 4);
            const seam = (ux * 34 + 100) % 1 < 0.2;
            q = uy > -0.62 ? 0.06 : uy > tall && !seam ? 0.24 + 0.36 * hash(spine, 7) : 0.07;
            if (uy > tall && hash(spine, 9) > 0.9) c = mix(violet, pink, 0.5);
          }
          // The amplifier: valves on top, two meters below.
          const mx = ux + 0.44;
          const amp = Math.abs(mx) < 0.4 && uy > -0.33;
          if (amp) {
            q = 0.07;
            const meter = Math.abs(Math.abs(mx) - 0.17);
            if (meter < 0.13 && uy > -0.28 && uy < -0.12) {
              const swing = (0.35 + 0.5 * beat) * (mx > 0 ? 1 : 0.85);
              const hand = Math.abs((Math.abs(mx) - 0.17) * Math.sign(mx) - (swing - 0.5) * 0.24 * ((-0.12 - uy) / 0.16)) < 0.008;
              c = hand ? [40, 0, 30] : pink;
              q = hand ? 1 : 0.62 + 0.3 * beat;
            }
          }
          const valve = Math.abs((((mx + 0.225) % 0.15) + 0.15) % 0.15 - 0.075);
          if (Math.abs(mx) < 0.225 && uy > -0.5 && uy < -0.35 && valve < 0.036) {
            c = pink;
            q = 0.7 + 0.35 * beat;
          }
          // A plant in the corner.
          const gx = ux + 1.24;
          if (Math.abs(gx) < 0.13 && uy > -0.3) q = 0.36;
          else if (Math.hypot(gx, (uy + 0.45) * 0.9) < 0.2 + 0.08 * noise(Math.atan2(uy + 0.45, gx) * 5 + 20, 3)) q = 0.12 + 0.42 * noise(gx * 22 + 40, uy * 22 + 40);
          // The moon is the lamp.
          const d = Math.hypot(ux - 1.12, uy + 0.36) / 0.17;
          if (d < 1) {
            const crater = smooth(0.62, 0.72, noise(ux * 15 + 5, uy * 15 + 70));
            c = moon;
            q = (0.98 - 0.3 * crater) * (0.72 + 0.28 * Math.sqrt(1 - d * d));
          }
        } else {
          q = 0.19 + 0.07 * hash(col >> 3, row) + 0.2 * Math.exp(-Math.max(0, r - 1.02) * 5) * (0.4 + beat);
          // The plinth of the turntable, with a bright front edge.
          const px = Math.abs(spot[0]) - 1.38;
          const pz = Math.abs(spot[1]) - 1.12;
          if (onFloor && px < 0 && pz < 0) q = 0.32 + 0.05 * hash(col >> 3, row) + 0.3 * Math.exp(-Math.max(0, r - 1.02) * 6) * (0.4 + beat);
          else if (onFloor && Math.max(px, pz) < 0.03) q = 0.75;
          // The start light of the turntable.
          if (Math.hypot(ux + 1.06, uy - 1.05) < 0.032) {
            c = pink;
            q = 0.8;
          }
        }
        if (h < 0.93) grid.behind(col, row, Math.min(255, c[0] * q), Math.min(255, c[1] * q), Math.min(255, c[2] * q));
      }
    }
    grid.halo(midX - 0.44 * unit, level - 0.28 * unit, unit * 0.62, pink, 0.13 + 0.1 * beat);
    grid.halo(midX + 1.12 * unit, level - 0.36 * unit, unit * 0.5, moon, 0.2);
    grid.flush(frame, { glow, ramp: '.:;-~ir1sctoeauLG08@' });
  };

  const ref = useAsciiCanvas(draw, { cellSize });

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label="A turning record with a small town on it, and a car driving home at night"
      onPointerDown={() => {
        if (interactive && !state.current.still) state.current.clock = 0;
      }}
      className={className}
      style={{ ...asciiCanvasStyle, ...style }}
    />
  );
}
