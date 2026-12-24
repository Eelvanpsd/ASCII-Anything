'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas, type AsciiFrame } from './use-ascii-canvas';

export type AsciiChristmasTreeProps = {
  cellSize?: number;
  speed?: number;
  /** Words that light up in the snow. Leave it empty for none. */
  message?: string;
  /** A different number grows a different tree. */
  seed?: number;
  /** Number of fairy lights. */
  lights?: number;
  /** Amount of falling snow. */
  snow?: number;
  /** Color of the needles. */
  needles?: string;
  /** Color of the tinsel. */
  tinsel?: string;
  /** Color of the star, the fairy lights and the message. */
  glow?: string;
  /** Build the tree step by step. Turn it off to start with the finished tree. */
  intro?: boolean;
  /** Paint the night sky and the forest. Turn it off for a transparent background. */
  night?: boolean;
  /** Turn the tree with the pointer and play the intro again on a click. */
  interactive?: boolean;
  className?: string;
  style?: CSSProperties;
};

type Rgb = [number, number, number];
type Spot = { x: number; y: number; z: number };

const TAU = Math.PI * 2;
const WHITE: Rgb = [255, 255, 255];
const FROST: Rgb = [205, 220, 255];
const RED: Rgb = [226, 42, 58];
const BLUE: Rgb = [66, 104, 240];
const GREEN: Rgb = [24, 150, 98];
const SILVER: Rgb = [206, 216, 240];

/** What a point is made of decides its characters, from shadow to highlight. */
const GLYPHS = ['.,;<)x}vyX&W8', '~-=+*#$@', '.oO0@', '-=EFB8', '+xXHN', '+*%$@', '!|H', ':+*'];
const NEEDLE = 0;
const TINSEL = 1;
const BALL = 2;
const PAPER = 3;
const RIBBON = 4;
const STAR = 5;
const WOOD = 6;
const FLOCK = 7;

/** How a part comes into the scene. */
type Entrance = 'grow' | 'trace' | 'pop' | 'drop' | 'star';
type Part = Spot & { from: number; to: number; born: number; entrance: Entrance };

/** The running order, in seconds. */
const LANDING = 1.1;
const GROWTH = 2.8;
const TINSEL_AT = 3.6;
const BALLS_AT = 5.4;
const GIFTS_AT = 6.8;
const STAR_AT = 9.2;
const LIGHTS_AT = 9.5;
const MESSAGE_AT = 10.8;
const FINISHED = 60;
const FALL = 0.5;

const BASE = 0.34;
const TOP = 2.42;
const TIP = 2.66;
const TIERS = 11;
const EYE = 7.5;
const LOOK = 1.16;

function rgb(hex: string): Rgb {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.replace(/./g, '$&$&') : value;
  const n = parseInt(full, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const clamp = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function hash(a: number, b = 0) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Smooth value noise, 0 to 1. */
function noise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * sx;
  const bottom = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * sx;
  return top + (bottom - top) * sy;
}

/** Rises past 1 and settles on it. */
function spring(t: number) {
  return t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
}

function random(seed: number) {
  let a = Math.imul(seed + 11, 0x9e3779b1);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How far the branches reach at a height. */
const reach = (y: number) => 0.05 + 0.98 * Math.pow(clamp(1 - (y - BASE) / (TOP + 0.1 - BASE)), 0.88);

/** Height of the forest: a row of firs of different sizes that overlap. */
function treeline(x: number) {
  const step = 0.17;
  const near = Math.floor(x / step);
  let top = 0.14;
  for (let i = near - 1; i <= near + 2; i++) {
    const tall = 0.26 + 0.34 * hash(i, 21);
    const away = Math.abs(x - (i + (hash(i, 22) - 0.5) * 0.7) * step);
    top = Math.max(top, tall - away * 2.3);
  }
  return top;
}

/** Pick spots that keep their distance from each other. */
function spread(spots: Spot[], count: number, rand: () => number) {
  const picked: Spot[] = [];
  const gap = spots.map(() => Infinity);
  let next = Math.floor(rand() * spots.length);
  while (picked.length < Math.min(count, spots.length)) {
    const spot = spots[next];
    picked.push(spot);
    let best = -1;
    for (let i = 0; i < spots.length; i++) {
      gap[i] = Math.min(gap[i], (spots[i].x - spot.x) ** 2 + (spots[i].y - spot.y) ** 2 + (spots[i].z - spot.z) ** 2);
      if (gap[i] > best) {
        best = gap[i];
        next = i;
      }
    }
  }
  return picked;
}

/** The whole scene as a cloud of points: position, normal, color and shade, grouped into parts that appear one by one. */
function plant(seed: number, lights: number, needles: Rgb, tinsel: Rgb, glow: Rgb) {
  const rand = random(seed);
  const jitter = (amount: number) => (rand() + rand() - 1) * amount;
  // Nine numbers a point: x y z, normal, r g b.
  const data: number[] = [];
  const stuff: number[] = [];
  const parts: Part[] = [];

  const part = (born: number, entrance: Entrance, at: Spot, fill: () => void) => {
    const from = stuff.length;
    fill();
    parts.push({ ...at, from, to: stuff.length, born, entrance });
  };
  const add = (x: number, y: number, z: number, nx: number, ny: number, nz: number, color: Rgb, shade: number, material: number) => {
    const n = Math.hypot(nx, ny, nz) || 1;
    data.push(x, y, z, nx / n, ny / n, nz / n, color[0] * shade, color[1] * shade, color[2] * shade);
    stuff.push(material);
  };
  const ball = (at: Spot, radius: number, count: number, color: Rgb, material: number, squash = 1) => {
    for (let i = 0; i < count; i++) {
      const ny = 1 - (2 * (i + 0.5)) / count;
      const r = Math.sqrt(1 - ny * ny);
      const a = i * 2.39996;
      add(at.x + Math.cos(a) * r * radius, at.y + ny * radius * squash, at.z + Math.sin(a) * r * radius, Math.cos(a) * r, ny, Math.sin(a) * r, color, 1, material);
    }
  };

  // The trunk, and a dark core so nothing shows through the branches.
  part(LANDING, 'grow', { x: 0, y: 0, z: 0 }, () => {
    for (let i = 0; i < 900; i++) {
      const a = rand() * TAU;
      add(Math.cos(a) * 0.1, rand() * 0.5, Math.sin(a) * 0.1, Math.cos(a), 0, Math.sin(a), [132, 88, 58], 0.8, WOOD);
    }
  });
  const dark = mix([0, 6, 10], needles, 0.12);
  for (let tier = 0; tier < TIERS; tier++) {
    const y0 = BASE + ((TOP - BASE) * tier) / TIERS;
    part(LANDING + (GROWTH * tier) / TIERS + 0.1, 'grow', { x: 0, y: y0, z: 0 }, () => {
      for (let i = 0; i < 420; i++) {
        const a = rand() * TAU;
        const y = y0 + (rand() * (TOP - BASE)) / TIERS - 0.04;
        const r = reach(y) * 0.42;
        add(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a), 0.3, Math.sin(a), dark, 1, NEEDLE);
      }
    });
  }

  // Tiers of drooping branches. Needles get lighter toward the tips, and some carry snow.
  const tips: Spot[] = [];
  const perches: Spot[] = [];
  for (let tier = 0; tier < TIERS; tier++) {
    const u = tier / (TIERS - 1);
    const y0 = BASE + (TOP - BASE) * Math.pow(u, 0.95) + 0.1;
    const count = Math.round(14 - 8 * u);
    for (let b = 0; b < count; b++) {
      const angle = (TAU * (b + rand() * 0.45)) / count + tier * 1.13;
      const length = reach(y0 - 0.1) * (tier % 2 ? 0.9 : 1.04) * (0.93 + rand() * 0.15);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const place = (s: number, v: number) => {
        const out = 0.03 + length * (s - 0.1 * Math.abs(v) * s);
        const side = v * length * 0.36 * Math.sin(Math.PI * Math.min(1, s * 0.86 + 0.1));
        const y = y0 + length * (0.2 * s - 0.56 * s * s + 0.12 * s ** 6) - Math.abs(v) * 0.06 * length;
        return { x: cos * out - sin * side, y, z: sin * out + cos * side };
      };
      const root = { x: 0, y: y0, z: 0 };
      part(LANDING + GROWTH * u + rand() * 0.12, 'grow', root, () => {
        const n = Math.round(120 + 640 * length);
        for (let i = 0; i < n; i++) {
          const s = Math.pow(rand(), 0.7);
          const v = rand() * 2 - 1;
          const spot = place(s, v);
          const lift = jitter(0.035);
          const fresh = clamp(0.25 * s + 0.5 * Math.abs(v) * s + rand() * 0.25);
          const flocked = lift > 0.004 && rand() < 0.16 * s;
          add(
            spot.x + jitter(0.012), spot.y + lift, spot.z + jitter(0.012),
            cos * 0.55 + jitter(0.4), 0.7 + lift * 14, sin * 0.55 + jitter(0.4),
            flocked ? FROST : mix([needles[0] * 0.3, needles[1] * 0.45, needles[2] * 0.5], needles, fresh * 1.25),
            flocked ? 0.85 : (0.16 + 1.05 * s ** 1.3) * (lift < -0.01 ? 0.45 : 1),
            flocked ? FLOCK : NEEDLE,
          );
        }
      });
      tips.push(place(0.95, 0));
      perches.push(place(0.98, 0), place(0.72, 0.8), place(0.72, -0.8), place(0.5, 0.2));
    }
  }

  // Tinsel climbs in a spiral, one short piece after the other, and sags between the branches.
  const pieces = 72;
  for (let i = 0; i < pieces; i++) {
    const at = (t: number) => {
      const y = BASE + 0.1 + (TOP - BASE - 0.16) * Math.pow(t, 0.9);
      const a = t * TAU * 4.7;
      const r = reach(y) * 0.93 + 0.05;
      return { x: Math.cos(a) * r, y: y - 0.16 * reach(y) - 0.045 * Math.abs(Math.sin(a * 2.5)), z: Math.sin(a) * r };
    };
    part(TINSEL_AT + (2 * i) / pieces, 'trace', at(i / pieces), () => {
      for (let k = 0; k < 130; k++) {
        const spot = at((i + rand()) / pieces);
        const fx = jitter(1);
        const fy = jitter(1);
        const fz = jitter(1);
        add(spot.x + fx * 0.022, spot.y + fy * 0.026, spot.z + fz * 0.022, spot.x + fx, 0.3 + fy, spot.z + fz, tinsel, 0.75 + rand() * 0.4, TINSEL);
      }
    });
  }

  // Glass balls hang from the tips.
  const paints = [RED, tinsel, RED, BLUE, RED, SILVER];
  spread(tips.filter((spot) => spot.y < 2.05), 38, rand).forEach((spot, i) => {
    const radius = (0.056 + 0.034 * (1 - spot.y / TOP)) * (0.85 + rand() * 0.3);
    const at = { x: spot.x * 1.04, y: spot.y - radius, z: spot.z * 1.04 };
    part(BALLS_AT + i * 0.035, 'pop', at, () => ball(at, radius, 260, paints[i % paints.length], BALL));
  });

  // Presents: angle, distance, half width, half height, half depth, turn, paper, ribbon.
  const presents: [number, number, number, number, number, number, Rgb, Rgb][] = [
    [1.45, 1.12, 0.2, 0.17, 0.18, 0.2, RED, tinsel],
    [2.3, 1.14, 0.17, 0.22, 0.17, 0.7, GREEN, RED],
    [3.2, 1.08, 0.21, 0.14, 0.19, 0.1, BLUE, SILVER],
    [4.15, 1.12, 0.17, 0.19, 0.17, 0.5, tinsel, RED],
    [5.0, 1.1, 0.2, 0.16, 0.2, 1.1, SILVER, RED],
    [5.85, 1.12, 0.18, 0.21, 0.18, 0.4, RED, SILVER],
    [0.55, 1.14, 0.19, 0.15, 0.17, 0.8, BLUE, tinsel],
    [1.9, 1.42, 0.11, 0.1, 0.11, 0.4, tinsel, RED],
  ];
  const landings: number[] = [];
  presents.forEach(([angle, far, hx, hy, hz, turn, paper, ribbon], i) => {
    const at = { x: Math.cos(angle) * far, y: 0, z: Math.sin(angle) * far };
    const born = GIFTS_AT + i * 0.24;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, color: Rgb, shade: number, material: number) =>
      add(at.x + x * cos + z * sin, y, at.z - x * sin + z * cos, nx * cos + nz * sin, ny, -nx * sin + nz * cos, color, shade, material);
    landings.push(born + FALL);
    part(born, 'drop', at, () => {
      const half = [hx, hy, hz];
      for (let face = 0; face < 6; face++) {
        const axis = face >> 1;
        const side = face & 1 ? 1 : -1;
        if (axis === 1 && side < 0) continue;
        const [p, q] = [0, 1, 2].filter((k) => k !== axis);
        const n = Math.round(half[p] * half[q] * 15000);
        for (let k = 0; k < n; k++) {
          const spot = [0, 0, 0];
          const normal = [0, 0, 0];
          spot[axis] = side;
          normal[axis] = side;
          spot[p] = rand() * 2 - 1;
          spot[q] = rand() * 2 - 1;
          const tied = Math.min(axis === 0 ? 9 : Math.abs(spot[0]), axis === 2 ? 9 : Math.abs(spot[2])) < 0.17;
          const lid = spot[1] > 0.5 ? 1.06 : 1;
          const seam = axis !== 1 && spot[1] > 0.4 && spot[1] < 0.5;
          put(spot[0] * hx * lid, hy + spot[1] * hy, spot[2] * hz * lid, normal[0], normal[1], normal[2], tied ? ribbon : paper, seam && !tied ? 0.5 : 1, tied ? RIBBON : PAPER);
        }
      }
      for (const side of [-1, 1]) {
        for (let k = 0; k < 160; k++) {
          const a = rand() * TAU;
          const w = rand() * 2 - 1;
          put(side * (0.05 + Math.cos(a) * 0.05), hy * 2 + 0.045 + Math.sin(a) * 0.035, w * 0.03, Math.cos(a), Math.sin(a), w, ribbon, 1, RIBBON);
        }
      }
    });
  });

  // A folded star with five points.
  part(STAR_AT, 'star', { x: 0, y: TIP, z: 0 }, () => {
    for (let i = 0; i < 10; i++) {
      const corner = (k: number) => {
        const a = (k * TAU) / 10 + Math.PI / 2;
        const r = k % 2 ? 0.125 : 0.3;
        return [Math.cos(a) * r, Math.sin(a) * r];
      };
      const [ax, ay] = corner(i);
      const [bx, by] = corner(i + 1);
      const mid = (Math.atan2(ay, ax) + (i % 2 ? 0.5 : -0.5)) || 0;
      for (const side of [-1, 1]) {
        for (let k = 0; k < 260; k++) {
          let p = rand();
          let q = rand();
          if (p + q > 1) {
            p = 1 - p;
            q = 1 - q;
          }
          add(ax * p + bx * q, TIP + ay * p + by * q, side * 0.08 * (1 - p - q), Math.cos(mid) * 0.7, Math.sin(mid) * 0.7, side, glow, 1, STAR);
        }
      }
    }
  });

  const colors: Rgb[] = [glow, mix(glow, WHITE, 0.45), glow, [255, 120, 140], mix(glow, WHITE, 0.25), [140, 180, 255]];
  const bulbs = spread(perches, lights, rand).map((spot, i) => ({
    x: spot.x * 1.05,
    y: spot.y + 0.02,
    z: spot.z * 1.05,
    // They wake up from the star down to the snow.
    born: LIGHTS_AT + 1.1 * clamp((TIP - spot.y) / TIP) + rand() * 0.12,
    phase: rand() * TAU,
    color: colors[i % colors.length],
  }));

  const sparks = Array.from({ length: 190 }, () => {
    const y = rand() * 2 - 1;
    const a = rand() * TAU;
    const r = Math.sqrt(1 - y * y);
    return { x: Math.cos(a) * r, y, z: Math.sin(a) * r, pace: 0.5 + rand() * 1.5, life: 0.8 + rand() * 1.5 };
  });

  return { data: new Float32Array(data), stuff: new Uint8Array(stuff), parts, bulbs, sparks, landings };
}

/** Per cell buffers, and the small canvas the light is painted on. */
function makeGrid(cols: number, rows: number) {
  const size = cols * rows;
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const wide = document.createElement('canvas');
  wide.width = Math.max(1, cols >> 3);
  wide.height = Math.max(1, rows >> 2);
  const ctx = canvas.getContext('2d')!;
  const back = document.createElement('canvas');
  return {
    /** The characters of the sky, the forest and the ground, and the light the ground gives off. */
    back,
    backCtx: back.getContext('2d')!,
    ground: new Float32Array(size * 3),
    turn: 0,
    cols,
    rows,
    depth: new Float32Array(size),
    /** Red, green, blue, brightness and number of points that share the front of a cell. */
    sum: new Float32Array(size * 5),
    material: new Uint8Array(size),
    light: new Float32Array(size * 3),
    canvas,
    ctx,
    image: ctx.createImageData(cols, rows),
    wide,
    wideCtx: wide.getContext('2d')!,
  };
}

/** A Christmas tree in three dimensions that grows, gets dressed and lights up on a snowy night. */
export default function AsciiChristmasTree({
  cellSize = 6,
  speed = 1,
  message = 'MERRY CHRISTMAS',
  seed = 7,
  lights = 170,
  snow = 1,
  needles = '#35c463',
  tinsel = '#f2b63c',
  glow = '#ffcf70',
  intro = true,
  night = true,
  interactive = true,
  className,
  style,
}: AsciiChristmasTreeProps) {
  const state = useRef({
    key: '',
    scene: null as ReturnType<typeof plant> | null,
    grid: null as ReturnType<typeof makeGrid> | null,
    cells: new Int32Array(0),
    zs: new Float32Array(0),
    colors: new Map<number, string>(),
    clock: 0,
    intro: null as boolean | null,
    yaw: 0.4,
    turn: 0,
    tilt: 0,
    still: false,
  });

  const draw = (frame: AsciiFrame) => {
    const s = state.current;
    const { ctx, cols, rows, cellWidth: cw, cellHeight: ch, width, height, pointer, put } = frame;
    const delta = Math.min(frame.delta, 0.1);

    const key = [seed, lights, needles, tinsel, glow].join();
    if (s.key !== key || !s.scene) {
      s.key = key;
      s.scene = plant(seed, Math.round(lights), rgb(needles), rgb(tinsel), rgb(glow));
      s.cells = new Int32Array(s.scene.stuff.length);
      s.zs = new Float32Array(s.scene.stuff.length);
    }
    const { canvas } = ctx;
    if (!s.grid || s.grid.cols !== cols || s.grid.rows !== rows || s.grid.back.width !== canvas.width || s.grid.back.height !== canvas.height) {
      s.grid = makeGrid(cols, rows);
      s.grid.back.width = canvas.width;
      s.grid.back.height = canvas.height;
    }
    const { scene, grid, cells, zs } = s;
    const { data, stuff } = scene;
    const { depth, sum, material, light, ground, backCtx } = grid;

    if (s.intro !== intro) {
      s.intro = intro;
      // With reduced motion there is one still frame, so it shows the finished tree.
      s.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      s.clock = intro && !s.still ? 0 : FINISHED;
    }
    s.clock += delta * speed;
    const t = s.clock;

    const steer = interactive && pointer.active;
    const ease = Math.min(1, delta * 4);
    s.yaw += delta * speed * 0.35;
    s.turn += ((steer ? (pointer.x / width - 0.5) * 2.6 : 0) - s.turn) * ease;
    s.tilt += ((steer ? (pointer.y / height - 0.5) * 0.22 : 0) - s.tilt) * ease;
    const yaw = s.yaw + s.turn;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(0.065 + s.tilt);
    const sp = Math.sin(0.065 + s.tilt);

    const words = message.trim();
    const unit = Math.min(height / (words ? 4.2 : 3.7), width / 3.3);
    const midX = cols / 2;
    const midY = (height * (words ? 0.49 : 0.53)) / ch;
    const perCol = unit / cw;
    const perRow = unit / ch;
    const lit = clamp((t - LIGHTS_AT) / 1.4);
    const tip = rgb(glow);

    depth.fill(-Infinity);
    sum.fill(0);
    light.fill(0);

    const color = (r: number, g: number, b: number) => {
      const code = ((r > 255 ? 255 : r) >> 3 << 10) | ((g > 255 ? 255 : g) >> 3 << 5) | ((b > 255 ? 255 : b) >> 3);
      let value = s.colors.get(code);
      if (!value) {
        value = `rgb(${((code >> 10) & 31) * 8 + 4} ${((code >> 5) & 31) * 8 + 4} ${(code & 31) * 8 + 4})`;
        s.colors.set(code, value);
      }
      return value;
    };
    const shine = (index: number, r: number, g: number, b: number, k: number) => {
      light[index * 3] += r * k;
      light[index * 3 + 1] += g * k;
      light[index * 3 + 2] += b * k;
    };
    /** World to cell. The result is col, row and depth. */
    const spot = [0, 0, 0];
    const project = (x: number, y: number, z: number) => {
      const wx = x * cy + z * sy;
      const wz = z * cy - x * sy;
      const wy = y - LOOK;
      const vz = wy * sp + wz * cp;
      const p = EYE / (EYE - vz);
      spot[0] = Math.floor(midX + wx * p * perCol);
      spot[1] = Math.floor(midY - (wy * cp - wz * sp) * p * perRow);
      spot[2] = vz;
      return spot[0] >= 0 && spot[1] >= 0 && spot[0] < cols && spot[1] < rows;
    };

    // First pass: move every point, project it and keep the nearest depth of each cell.
    for (const item of scene.parts) {
      const age = t - item.born;
      if (age < 0) continue;
      let scale = 1;
      let rise = 0;
      let pc = cy;
      let ps = sy;
      if (item.entrance === 'grow') scale = spring(age / 0.7);
      else if (item.entrance === 'pop') scale = spring(age / 0.45);
      else if (item.entrance === 'drop') {
        const bounce = (age - FALL) / 0.28;
        rise = age < FALL ? 3 * (1 - (age / FALL) ** 2) : bounce < 1 ? 0.36 * bounce * (1 - bounce) : 0;
      } else if (item.entrance === 'star') {
        // The star keeps its face to the viewer and sways a little.
        const face = Math.sin(t * 0.9) * 0.45 + 6 * Math.exp(-age * 3);
        scale = spring(age / 0.6);
        pc = Math.cos(face);
        ps = Math.sin(face);
      }
      const { x: ax, y: ay, z: az } = item;
      for (let i = item.from, d = item.from * 9; i < item.to; i++, d += 9) {
        const x = ax + (data[d] - ax) * scale;
        const y = ay + (data[d + 1] - ay) * scale + rise - LOOK;
        const z = az + (data[d + 2] - az) * scale;
        const wx = x * pc + z * ps;
        const wz = z * pc - x * ps;
        const vz = y * sp + wz * cp;
        const p = EYE / (EYE - vz);
        const col = Math.floor(midX + wx * p * perCol);
        const row = Math.floor(midY - (y * cp - wz * sp) * p * perRow);
        if (col < 0 || row < 0 || col >= cols || row >= rows) {
          cells[i] = -1;
          continue;
        }
        const index = row * cols + col;
        cells[i] = index;
        zs[i] = vz;
        if (vz > depth[index]) {
          depth[index] = vz;
          material[index] = stuff[i];
        }
      }
    }

    // Second pass: average the points near the front, so a cell stays calm while the tree turns.
    for (const item of scene.parts) {
      const age = t - item.born;
      if (age < 0) continue;
      const flash = item.entrance === 'drop' ? 0 : Math.exp(-age * 4.5);
      const flat = item.entrance === 'star';
      for (let i = item.from, d = item.from * 9; i < item.to; i++, d += 9) {
        const index = cells[i];
        if (index < 0 || zs[i] < depth[index] - 0.07 || stuff[i] !== material[index]) continue;
        const nx = flat ? data[d + 3] : data[d + 3] * cy + data[d + 5] * sy;
        const nz = flat ? Math.abs(data[d + 5]) : data[d + 5] * cy - data[d + 3] * sy;
        // Moonlight from the upper left, with a little from the front.
        const facing = nx * -0.45 + data[d + 4] * 0.55 + nz * 0.7;
        const level = 0.34 + 0.72 * (facing > 0 ? facing : 0) + flash;
        const o = index * 5;
        sum[o] += data[d + 6] + (255 - data[d + 6]) * flash;
        sum[o + 1] += data[d + 7] + (255 - data[d + 7]) * flash;
        sum[o + 2] += data[d + 8] + (255 - data[d + 8]) * flash;
        sum[o + 3] += level;
        sum[o + 4]++;
      }
    }

    // The row where the snow meets the sky.
    const horizon = midY - ((EYE * sp) / cp) * perRow;

    ctx.save();
    if (night) {
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      const edge = clamp((horizon * ch) / height);
      sky.addColorStop(0, '#050a1f');
      sky.addColorStop(edge, '#122259');
      sky.addColorStop(edge, '#121a35');
      sky.addColorStop(Math.min(1, edge + 0.3), '#0a0f20');
      sky.addColorStop(1, '#0a0e1b');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();

    const left = (width - cols * cw) / 2;
    const top = (height - rows * ch) / 2;
    if (night) {
      const shade = ctx.createLinearGradient(0, (horizon - perRow * 0.6) * ch, 0, horizon * ch);
      shade.addColorStop(0, 'rgb(6 11 30 / 0.6)');
      shade.addColorStop(1, 'rgb(5 9 20 / 0.95)');
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(0, horizon * ch);
      for (let x = 0; x <= width + 2; x += 2) ctx.lineTo(x, (horizon - perRow * treeline((x - left) / unit)) * ch);
      ctx.lineTo(width + 2, horizon * ch);
      ctx.fill();
      ctx.restore();
    }

    // What lies behind the tree changes slowly. On a large canvas only every second or fourth row is painted
    // again in a frame, the rest is kept from the frames before.
    const every = grid.turn === 0 ? 1 : cols * rows > 24000 ? 4 : cols * rows > 12000 ? 2 : 1;
    const phase = grid.turn++ % every;
    backCtx.setTransform(ctx.getTransform());
    backCtx.font = ctx.font;
    backCtx.textBaseline = 'top';
    const write = (col: number, row: number, char: string, alpha: number, fill: string) => {
      backCtx.fillStyle = fill;
      backCtx.globalAlpha = alpha;
      backCtx.fillText(char, left + col * cw, top + row * ch);
    };
    for (let row = phase; row < rows; row += every) {
      backCtx.clearRect(0, top + row * ch, width, ch);
      ground.fill(0, row * cols * 3, (row + 1) * cols * 3);
    }

    // Stars and a dark forest.
    if (night) {
      const ridges = Array.from({ length: cols }, (_, col) => horizon - perRow * treeline((col + 0.5) / perCol));
      for (let row = phase; row < Math.min(rows, horizon - 0.4); row += every) {
        for (let col = 0; col < cols; col++) {
          const h = hash(col, row);
          const ridge = ridges[col];
          if (row > ridge) {
            const lift = clamp(1 - (row - ridge) / (perRow * 0.5));
            if (h < 0.8) write(col, row, h < 0.4 ? '|' : h < 0.62 ? ':' : '!', 0.1 + 0.4 * lift, '#6f8fd8');
          } else if (h > 0.985) {
            write(col, row, h > 0.996 ? '+' : '.', 0.35 + 0.5 * Math.abs(Math.sin(t * 0.9 + h * 900)), '#dfe8ff');
          } else if (h > 0.62 && noise(col * 0.045 + row * 0.03, row * 0.13) > 0.6) {
            write(col, row, h > 0.8 ? ':' : '.', 0.22, '#9fb4ee');
          }
        }
      }
    }

    // Snow on the ground, with a ring for everything that lands and a pool of light under the tree.
    const rings = [LANDING, ...scene.landings, STAR_AT + 0.1]
      .map((at) => t - at)
      .filter((age) => age > 0 && age < 3)
      .map((age) => ({ radius: 0.5 + age * 1.5, power: Math.exp(-age * 1.5) }));
    for (let row = phase; row < rows; row += every) {
      if (row < horizon + 0.5) continue;
      const up = (midY - row - 0.5) / perRow;
      const k = (EYE * sp + LOOK) / (EYE * sp - up * cp);
      const depthZ = -up * k * sp + EYE * (1 - k) * cp;
      const haze = clamp(1.25 - (EYE - depthZ) / 22);
      for (let col = 0; col < cols; col++) {
        const wx = ((col + 0.5 - midX) / perCol) * k;
        const r = Math.hypot(wx, depthZ);
        const x = wx * cy - depthZ * sy;
        const z = wx * sy + depthZ * cy;
        let ring = 0;
        for (const wave of rings) ring += wave.power * Math.exp(-(((r - wave.radius) / 0.13) ** 2));
        const pool = lit * Math.exp(-r * r * 0.32);
        const value = (0.16 + 0.3 * noise(x * 2.4 + 40, z * 2.4 + 40)) * haze + 0.75 * pool + 0.8 * ring;
        const h = hash(col, row);
        if (h > value * 1.5 + 0.06) continue;
        const warm = clamp(pool * 1.6 - ring);
        const q = clamp(value);
        write(col, row, '.-~=+#%'[Math.min(6, Math.floor(q * 7))], 0.26 + 0.7 * q, color(150 + 105 * warm, 175 + 10 * warm, 235 - 120 * warm));
        if (value > 0.3) {
          const o = (row * cols + col) * 3;
          const glare = (value - 0.3) * 0.3;
          ground[o] = (150 + 105 * warm) * glare;
          ground[o + 1] = (175 + 10 * warm) * glare;
          ground[o + 2] = (235 - 120 * warm) * glare;
        }
      }
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(grid.back, 0, 0);
    ctx.restore();

    // Fairy lights sit on the front of the needles.
    const lamps = new Map<number, { color: Rgb; level: number }>();
    for (const bulb of scene.bulbs) {
      const age = t - bulb.born;
      if (age < 0 || !project(bulb.x, bulb.y, bulb.z)) continue;
      const index = spot[1] * cols + spot[0];
      if (spot[2] < depth[index] - 0.12) continue;
      const level = 0.72 + 0.28 * Math.sin(t * 2.2 + bulb.phase) + 1.4 * Math.exp(-age * 5);
      lamps.set(index, { color: bulb.color, level });
      // Cells are taller than wide, so the light covers a few of them side by side to look round.
      for (let c = -2; c <= 2; c++) {
        if (spot[0] + c >= 0 && spot[0] + c < cols) shine(index + c, bulb.color[0], bulb.color[1], bulb.color[2], level * (c ? 0.5 / Math.abs(c) : 0.8));
      }
    }

    // Light the cells of the tree before anything is drawn, so the glow lies under the characters.
    for (let index = 0; index < cols * rows; index++) {
      const n = sum[index * 5 + 4];
      if (!n) {
        const o = index * 3;
        if (ground[o + 1]) shine(index, ground[o], ground[o + 1], ground[o + 2], 1);
        continue;
      }
      const level = sum[index * 5 + 3] / n;
      const kind = material[index];
      const own = kind === STAR ? 0.7 : kind === TINSEL ? 0.2 + 0.3 * lit : kind === NEEDLE ? 0.24 : 0.2;
      shine(index, sum[index * 5] / n, sum[index * 5 + 1] / n, sum[index * 5 + 2] / n, own + Math.max(0, level - 1) * 0.6);
    }

    // The comet that starts it all, then the sparks and rays of the star.
    const extras: [number, number, string, number, Rgb][] = [];
    const extra = (col: number, row: number, char: string, alpha: number, tone: Rgb, power: number) => {
      if (col < 0 || row < 0 || col >= cols || row >= rows || alpha < 0.03) return;
      extras.push([col, row, char, alpha, tone]);
      shine(row * cols + col, tone[0], tone[1], tone[2], power * alpha);
    };
    if (t < LANDING + 0.7) {
      const groundRow = midY + LOOK * cp * perRow;
      for (let i = 0; i < 150; i++) {
        const late = (i / 150) ** 1.5 * 0.65;
        const k = (t - late) / LANDING;
        if (k < 0 || k > 1) continue;
        const left = 1 - k ** 1.3;
        const loose = late * 2.4;
        const col = Math.floor(midX - left * midX * 0.8 + (hash(i, 1) - 0.5) * loose * perRow * 0.6);
        const row = Math.floor(groundRow - left * (groundRow + 1) + (hash(i, 2) - 0.5) * loose * perRow * 0.4);
        const fade = Math.exp(-late * 4);
        extra(col, row, '.+*%#'[Math.min(4, Math.floor(fade * 5))], fade, late < 0.05 ? WHITE : FROST, 0.7);
      }
    }
    const burst = t - STAR_AT - 0.1;
    if (burst > 0) {
      if (burst < 2.4) {
        const push = (1 - Math.exp(-burst * 2.6)) * 0.9;
        for (const spark of scene.sparks) {
          const left = 1 - burst / spark.life;
          if (left <= 0) continue;
          if (project(spark.x * spark.pace * push, TIP + spark.y * spark.pace * push - 0.22 * burst * burst, spark.z * spark.pace * push)) {
            extra(spot[0], spot[1], left > 0.7 ? '*' : left > 0.4 ? '^' : '.', left, tip, 0.5);
          }
        }
      }
      project(0, TIP, 0);
      const [col, row] = [spot[0], spot[1]];
      const pulse = 0.34 + 0.08 * Math.sin(t * 2) + 1.1 * Math.exp(-burst * 2);
      const arms: [number, number, string][] = [[1, 0, '-'], [-1, 0, '-'], [0, -1, '|'], [0.62, -0.62, '/'], [-0.62, -0.62, '\\'], [0.62, 0.62, '\\'], [-0.62, 0.62, '/']];
      for (const [dx, dy, char] of arms) {
        for (let r = 0.3; r < 0.3 + pulse; r += 0.5 / perCol) {
          extra(col + Math.round(dx * r * perCol), row + Math.round(dy * r * perRow), char, 0.75 * (1 - (r - 0.3) / pulse), tip, 0.25);
        }
      }
    }

    // The message: each letter hops in, looks for itself, then stays lit.
    const letters: { char: string; x: number; y: number; level: number }[] = [];
    const type = Math.min(unit * 0.235, (width * 0.9) / Math.max(1, words.length) / 0.66);
    if (words && t > MESSAGE_AT) {
      const line = midY * ch + unit * 1.88;
      [...words].forEach((char, i) => {
        const age = t - MESSAGE_AT - i * 0.07;
        if (age < 0 || char === ' ') return;
        const x = width / 2 + (i - (words.length - 1) / 2) * type * 0.66;
        const y = Math.min(line, height - type * 0.75) - type * 0.7 * Math.exp(-5 * age) * Math.abs(Math.sin(10 * age));
        const level = 0.85 + 0.15 * Math.sin(t * 2 - i * 0.6) + Math.exp(-age * 4);
        letters.push({ char: age > 0.35 ? char : String.fromCharCode(33 + Math.floor(hash(i, Math.floor(t * 18)) * 93)), x, y, level });
        const reachCol = Math.max(1, Math.round((type * 0.22) / cw));
        for (let c = -reachCol; c <= reachCol; c++) {
          const col = Math.floor(x / cw) + c;
          const row = Math.floor(y / ch);
          if (col >= 0 && col < cols && row >= 0 && row < rows) shine(row * cols + col, tip[0], tip[1], tip[2], 0.32 * level);
        }
      });
    }

    // Paint the light: one pixel per cell, scaled up twice so it spreads softly.
    const pixels = grid.image.data;
    for (let i = 0, o = 0; i < light.length; i += 3, o += 4) {
      const peak = Math.max(light[i], light[i + 1], light[i + 2]);
      const k = peak > 255 ? 255 / peak : 1;
      pixels[o] = light[i] * k;
      pixels[o + 1] = light[i + 1] * k;
      pixels[o + 2] = light[i + 2] * k;
      pixels[o + 3] = peak > 0 ? 255 : 0;
    }
    grid.ctx.putImageData(grid.image, 0, 0);
    grid.wideCtx.clearRect(0, 0, grid.wide.width, grid.wide.height);
    grid.wideCtx.drawImage(grid.canvas, 0, 0, grid.wide.width, grid.wide.height);

    ctx.save();
    // The tree hides what is behind it.
    ctx.fillStyle = 'rgb(4 9 16 / 0.9)';
    for (let row = 0; row < rows; row++) {
      for (let col = 0, start = -1; col <= cols; col++) {
        const solid = col < cols && depth[row * cols + col] > -Infinity;
        if (solid && start < 0) start = col;
        if (!solid && start >= 0) {
          ctx.fillRect(left + start * cw, top + row * ch, (col - start) * cw, ch);
          start = -1;
        }
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 0.5;
    ctx.drawImage(grid.canvas, left, top, cols * cw, rows * ch);
    ctx.globalAlpha = 0.75;
    ctx.drawImage(grid.wide, left, top, cols * cw, rows * ch);
    ctx.restore();

    // The characters of the tree.
    const gain = 1.05 + 0.25 * lit;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const index = row * cols + col;
        const o = index * 5;
        const n = sum[o + 4];
        if (!n) continue;
        const lamp = lamps.get(index);
        if (lamp) {
          const k = 0.35 + 0.4 * lamp.level;
          put(col, row, lamp.level > 0.75 ? '@' : 'o', 1, color(lamp.color[0] + (255 - lamp.color[0]) * k, lamp.color[1] + (255 - lamp.color[1]) * k, lamp.color[2] + (255 - lamp.color[2]) * k));
          continue;
        }
        let level = sum[o + 3] / n;
        // A nearer neighbor throws a thin shadow, which keeps the parts apart.
        const z = depth[index];
        if ((col > 0 && depth[index - 1] - z > 0.14) || (row > 0 && depth[index - cols] - z > 0.14)) level *= 0.66;
        const ramp = GLYPHS[material[index]];
        const char = ramp[Math.min(ramp.length - 1, Math.floor(clamp(level * 0.86 + (hash(col, row) - 0.5) * 0.22) * ramp.length))];
        const k = (0.3 + 0.95 * level) * gain;
        put(col, row, char, 1, color((sum[o] / n) * k + 6, (sum[o + 1] / n) * k + 6, (sum[o + 2] / n) * k + 6));
      }
    }
    for (const [col, row, char, alpha, tone] of extras) put(col, row, char, alpha, color(tone[0], tone[1], tone[2]));

    // Flakes in three depths fall in front of everything.
    const flakes = Math.round(cols * rows * 0.011 * snow);
    for (let i = 0; i < flakes; i++) {
      const near = hash(i, 3);
      const fall = hash(i, 5) * rows + frame.time * speed * (1.2 + near * 3.4);
      const drift = Math.sin(frame.time * 0.8 + i) * 1.6 + s.turn * near * 6;
      const col = Math.floor((((hash(i, 7) * cols + drift) % cols) + cols) % cols);
      put(col, Math.floor(fall % rows), near > 0.86 ? '*' : near > 0.55 ? '+' : '.', 0.22 + 0.6 * near, '#e8efff');
    }

    if (letters.length) {
      ctx.save();
      ctx.font = ctx.font.replace(/^.*?[\d.]+px/, `600 ${type}px`);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = 1;
      for (const letter of letters) {
        const k = clamp(0.3 + 0.4 * (letter.level - 0.7));
        ctx.fillStyle = color(tip[0] + (255 - tip[0]) * k, tip[1] + (255 - tip[1]) * k, tip[2] + (255 - tip[2]) * k);
        ctx.fillText(letter.char, letter.x, letter.y);
      }
      ctx.restore();
    }
  };

  const ref = useAsciiCanvas(draw, { cellSize });

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={`A decorated Christmas tree in the snow${message.trim() ? `, with the words ${message.trim()}` : ''}`}
      onPointerDown={() => {
        if (interactive && !state.current.still) state.current.clock = 0;
      }}
      className={className}
      style={{ ...asciiCanvasStyle, ...style }}
    />
  );
}
