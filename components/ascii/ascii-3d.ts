import type { AsciiFrame } from './use-ascii-canvas';

export type Tone = readonly [number, number, number];
export type Ink = [number, number, number];

/** Characters from shadow to highlight. */
export const SHADE = '.:-=+*#%@';

export function tone(hex: string): Ink {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.replace(/./g, '$&$&') : value;
  const n = parseInt(full, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function blend(a: Tone, b: Tone, t: number, out: Ink): Ink {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  out[0] = a[0] + (b[0] - a[0]) * k;
  out[1] = a[1] + (b[1] - a[1]) * k;
  out[2] = a[2] + (b[2] - a[2]) * k;
  return out;
}

/** A color from the rainbow, for a hue from 0 to 1. */
export function rainbow(h: number, out: Ink): Ink {
  const a = h * Math.PI * 2;
  out[0] = 128 + 127 * Math.cos(a);
  out[1] = 128 + 127 * Math.cos(a - 2.094);
  out[2] = 128 + 127 * Math.cos(a + 2.094);
  return out;
}

export function hash(a: number, b = 0) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Smooth value noise, 0 to 1. */
export function noise(x: number, y: number) {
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

export type Orbit = { yaw: number; pitch: number };

/** Turn an object on its own, or toward the pointer while it is over the canvas. */
export function orbit(o: Orbit, frame: AsciiFrame, speed: number, interactive: boolean, tilt = 0.35, spin = 0.6) {
  const { pointer, width, height } = frame;
  const dt = Math.min(frame.delta, 0.05);
  const k = Math.min(1, dt * 7);
  if (interactive && pointer.active) {
    const target = (pointer.x / width - 0.5) * Math.PI * 1.6;
    o.yaw += Math.atan2(Math.sin(target - o.yaw), Math.cos(target - o.yaw)) * k;
    o.pitch += (tilt + (pointer.y / height - 0.5) * 1.4 - o.pitch) * k;
  } else {
    o.yaw += dt * speed * spin;
    o.pitch += (tilt - o.pitch) * k;
  }
}

type Surface = (u: number, v: number, out: Float64Array) => void;
type Paint = (u: number, v: number, ink: Ink) => void;

/**
 * A small 3D renderer for character grids. Shapes are written into a depth buffer one cell at a time,
 * lit from the top left, and drawn in one pass. Model space has x to the right, y up and z toward the viewer.
 */
export class Stage {
  cols = 0;
  rows = 0;
  /** Screen position of the origin in pixels. */
  cx = 0;
  cy = 0;
  /** Pixels per unit. */
  unit = 1;
  /** Camera distance in units. Zero gives a flat, orthographic view. */
  distance = 0;
  ambient = 0.2;
  /** Strength and tightness of the highlight. */
  shine = 0.3;
  gloss = 20;
  /** Color of the texel being written. A texel callback may change it. */
  ink: Ink = [255, 255, 255];
  /** Set by a texel callback to draw one specific character, as a char code. */
  char = 0;
  /** Set by a texel callback to skip lighting, for screens and lamps. */
  emit = false;

  private cw = 1;
  private ch = 1;
  private ox = 0;
  private oy = 0;
  private depth = new Float32Array(0);
  private level = new Float32Array(0);
  private tint = new Uint8Array(0);
  private glyphs = new Uint16Array(0);
  private m = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  private tx = 0;
  private ty = 0;
  private tz = 0;
  private scale = 1;
  private lx = -0.42;
  private ly = 0.6;
  private lz = 0.68;
  private hx = 0;
  private hy = 0;
  private hz = 1;
  private grid = new Float32Array(0);
  private verts = new Float32Array(0);
  private out = new Float64Array(3);
  private ray = new Float64Array(6);
  private inks = new Map<number, string>();

  begin(frame: AsciiFrame, unit: number, distance = 6) {
    const { cols, rows } = frame;
    const size = cols * rows;
    if (this.depth.length !== size) {
      this.depth = new Float32Array(size);
      this.level = new Float32Array(size);
      this.tint = new Uint8Array(size * 3);
      this.glyphs = new Uint16Array(size);
    }
    this.depth.fill(-Infinity);
    this.cols = cols;
    this.rows = rows;
    this.cw = frame.cellWidth;
    this.ch = frame.cellHeight;
    this.ox = (frame.width - cols * frame.cellWidth) / 2;
    this.oy = (frame.height - rows * frame.cellHeight) / 2;
    this.cx = frame.width / 2;
    this.cy = frame.height / 2;
    this.unit = unit;
    this.distance = distance;
    this.pose();
    this.light(-0.42, 0.6, 0.68);
  }

  /** Direction the light comes from, in view space. */
  light(x: number, y: number, z: number) {
    const length = Math.hypot(x, y, z) || 1;
    this.lx = x / length;
    this.ly = y / length;
    this.lz = z / length;
    const half = Math.hypot(this.lx, this.ly, this.lz + 1) || 1;
    this.hx = this.lx / half;
    this.hy = this.ly / half;
    this.hz = (this.lz + 1) / half;
  }

  /** Place what is drawn next: roll around z, then yaw around y, then pitch around x, then scale and move. */
  pose(yaw = 0, pitch = 0, roll = 0, x = 0, y = 0, z = 0, scale = 1) {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const m = this.m;
    m[0] = cy * cr;
    m[1] = -cy * sr;
    m[2] = sy;
    m[3] = cp * sr + sp * sy * cr;
    m[4] = cp * cr - sp * sy * sr;
    m[5] = -sp * cy;
    m[6] = sp * sr - cp * sy * cr;
    m[7] = sp * cr + cp * sy * sr;
    m[8] = cp * cy;
    this.tx = x;
    this.ty = y;
    this.tz = z;
    this.scale = scale;
  }

  private lit(nx: number, ny: number, nz: number) {
    if (nz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const diffuse = nx * this.lx + ny * this.ly + nz * this.lz;
    let value = this.ambient + (1 - this.ambient) * (diffuse > 0 ? diffuse : 0);
    if (this.shine > 0) {
      const spec = nx * this.hx + ny * this.hy + nz * this.hz;
      if (spec > 0) value += Math.pow(spec, this.gloss) * this.shine;
    }
    return value;
  }

  private store(col: number, row: number, z: number, level: number, r: number, g: number, b: number, char = 0) {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return;
    const index = row * this.cols + col;
    if (z <= this.depth[index]) return;
    this.depth[index] = z;
    this.level[index] = level;
    this.tint[index * 3] = r;
    this.tint[index * 3 + 1] = g;
    this.tint[index * 3 + 2] = b;
    this.glyphs[index] = char;
  }

  /** Write one cell directly, for effects that work out their own shading. */
  cell(col: number, row: number, z: number, level: number, color: Tone, char = '') {
    this.store(col, row, z, level, color[0], color[1], color[2], char ? char.charCodeAt(0) : 0);
  }

  /** A lit point on a surface, with its normal. */
  point(x: number, y: number, z: number, nx: number, ny: number, nz: number, color: Tone) {
    const m = this.m;
    const s = this.scale;
    const vx = (m[0] * x + m[1] * y + m[2] * z) * s + this.tx;
    const vy = (m[3] * x + m[4] * y + m[5] * z) * s + this.ty;
    const vz = (m[6] * x + m[7] * y + m[8] * z) * s + this.tz;
    let p = this.unit;
    if (this.distance > 0) {
      if (vz > this.distance - 0.3) return;
      p *= this.distance / (this.distance - vz);
    }
    const col = Math.floor((this.cx + vx * p - this.ox) / this.cw);
    const row = Math.floor((this.cy - vy * p - this.oy) / this.ch);
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return;
    if (vz <= this.depth[row * this.cols + col]) return;
    const level = this.lit(m[0] * nx + m[1] * ny + m[2] * nz, m[3] * nx + m[4] * ny + m[5] * nz, m[6] * nx + m[7] * ny + m[8] * nz);
    this.store(col, row, vz, level, color[0], color[1], color[2]);
  }

  /** A point that gives its own light. Pass a character to draw that one instead of a shade. */
  glow(x: number, y: number, z: number, color: Tone, level: number, char = '') {
    const m = this.m;
    const s = this.scale;
    const vx = (m[0] * x + m[1] * y + m[2] * z) * s + this.tx;
    const vy = (m[3] * x + m[4] * y + m[5] * z) * s + this.ty;
    const vz = (m[6] * x + m[7] * y + m[8] * z) * s + this.tz;
    let p = this.unit;
    if (this.distance > 0) {
      if (vz > this.distance - 0.3) return;
      p *= this.distance / (this.distance - vz);
    }
    const col = Math.floor((this.cx + vx * p - this.ox) / this.cw);
    const row = Math.floor((this.cy - vy * p - this.oy) / this.ch);
    this.store(col, row, vz, level, color[0], color[1], color[2], char ? char.charCodeAt(0) : 0);
  }

  /** A straight run of glowing points. */
  line(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: Tone, level: number, char = '') {
    const steps = Math.max(1, Math.ceil((Math.hypot(x1 - x0, y1 - y0, z1 - z0) * this.scale * this.unit * 1.5) / this.cw));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.glow(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, color, level, char);
    }
  }

  /**
   * Flat text that starts at a point in space and runs to the right. At level 1 or more it is drawn
   * as dark letters on a plate of its color, below that as plain letters. It sits a little in front
   * of its point, so a panel right behind it never covers it.
   */
  text(x: number, y: number, z: number, value: string, color: Tone, level = 1, center = false) {
    const m = this.m;
    const s = this.scale;
    const vx = (m[0] * x + m[1] * y + m[2] * z) * s + this.tx;
    const vy = (m[3] * x + m[4] * y + m[5] * z) * s + this.ty;
    const vz = (m[6] * x + m[7] * y + m[8] * z) * s + this.tz;
    const p = this.distance > 0 ? (this.unit * this.distance) / (this.distance - vz) : this.unit;
    let col = Math.floor((this.cx + vx * p - this.ox) / this.cw);
    const row = Math.floor((this.cy - vy * p - this.oy) / this.ch);
    if (center) col -= value.length >> 1;
    for (let i = 0; i < value.length; i++) {
      this.store(col + i, row, vz + 0.4, level, color[0], color[1], color[2], value.charCodeAt(i));
    }
  }

  /** How many samples a length in units needs so the surface has no holes. */
  steps(length: number) {
    return Math.max(2, Math.ceil((length * this.scale * this.unit * (this.distance > 0 ? 1.9 : 1.5)) / this.cw));
  }

  /**
   * A surface given as a function of u and v, both from 0 to 1. Normals come from the neighbors,
   * so the function can change every frame. `paint` may recolor each point.
   */
  surface(fn: Surface, nu: number, nv: number, color: Tone, paint?: Paint) {
    const w = nu + 1;
    const h = nv + 1;
    if (this.grid.length < w * h * 3) this.grid = new Float32Array(w * h * 3);
    const { grid, out, ink } = this;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        fn(i / nu, j / nv, out);
        const k = (j * w + i) * 3;
        grid[k] = out[0];
        grid[k + 1] = out[1];
        grid[k + 2] = out[2];
      }
    }
    for (let j = 0; j < h; j++) {
      const up = (j > 0 ? j - 1 : j) * w;
      const down = (j < nv ? j + 1 : j) * w;
      for (let i = 0; i < w; i++) {
        const k = (j * w + i) * 3;
        const a = (j * w + (i > 0 ? i - 1 : i)) * 3;
        const b = (j * w + (i < nu ? i + 1 : i)) * 3;
        const c = (up + i) * 3;
        const d = (down + i) * 3;
        const ax = grid[b] - grid[a];
        const ay = grid[b + 1] - grid[a + 1];
        const az = grid[b + 2] - grid[a + 2];
        const bx = grid[d] - grid[c];
        const by = grid[d + 1] - grid[c + 1];
        const bz = grid[d + 2] - grid[c + 2];
        let nx = ay * bz - az * by;
        let ny = az * bx - ax * bz;
        let nz = ax * by - ay * bx;
        const length = Math.hypot(nx, ny, nz);
        if (length > 1e-12) {
          nx /= length;
          ny /= length;
          nz /= length;
        } else {
          nx = 0;
          ny = 1;
          nz = 0;
        }
        if (paint) {
          ink[0] = color[0];
          ink[1] = color[1];
          ink[2] = color[2];
          paint(i / nu, j / nv, ink);
          this.point(grid[k], grid[k + 1], grid[k + 2], nx, ny, nz, ink);
        } else this.point(grid[k], grid[k + 1], grid[k + 2], nx, ny, nz, color);
      }
    }
  }

  /**
   * A shaded ball. `shader` gets the surface normal in the ball's own space and returns a brightness
   * multiplier, or a negative number to leave the cell empty. It may also change `ink`.
   */
  sphere(x: number, y: number, z: number, radius: number, color: Tone, shader?: (nx: number, ny: number, nz: number) => number) {
    const m = this.m;
    const s = this.scale;
    const vx = (m[0] * x + m[1] * y + m[2] * z) * s + this.tx;
    const vy = (m[3] * x + m[4] * y + m[5] * z) * s + this.ty;
    const vz = (m[6] * x + m[7] * y + m[8] * z) * s + this.tz;
    if (this.distance > 0 && vz > this.distance - 0.3 - radius * s) return;
    const p = this.distance > 0 ? (this.unit * this.distance) / (this.distance - vz) : this.unit;
    const px = this.cx + vx * p;
    const py = this.cy - vy * p;
    const reach = radius * s * p;
    const fromCol = Math.max(0, Math.floor((px - reach - this.ox) / this.cw));
    const toCol = Math.min(this.cols - 1, Math.floor((px + reach - this.ox) / this.cw));
    const fromRow = Math.max(0, Math.floor((py - reach - this.oy) / this.ch));
    const toRow = Math.min(this.rows - 1, Math.floor((py + reach - this.oy) / this.ch));
    const ink = this.ink;
    for (let row = fromRow; row <= toRow; row++) {
      const dy = -(this.oy + (row + 0.5) * this.ch - py) / reach;
      for (let col = fromCol; col <= toCol; col++) {
        const dx = (this.ox + (col + 0.5) * this.cw - px) / reach;
        const d = dx * dx + dy * dy;
        if (d >= 1) continue;
        const dz = Math.sqrt(1 - d);
        const depth = vz + dz * radius * s;
        if (depth <= this.depth[row * this.cols + col]) continue;
        let level = this.lit(dx, dy, dz);
        ink[0] = color[0];
        ink[1] = color[1];
        ink[2] = color[2];
        this.char = 0;
        if (shader) {
          this.emit = false;
          const k = shader(m[0] * dx + m[3] * dy + m[6] * dz, m[1] * dx + m[4] * dy + m[7] * dz, m[2] * dx + m[5] * dy + m[8] * dz);
          if (k < 0) continue;
          level = this.emit ? k : level * k;
        }
        this.store(col, row, depth, level, ink[0], ink[1], ink[2], this.char);
      }
    }
  }

  /** Fills `ray` with the origin and direction, in the current pose's space, of the ray through a pixel. */
  private aim(px: number, py: number) {
    const m = this.m;
    const s = this.scale;
    const X = (px - this.cx) / this.unit;
    const Y = (this.cy - py) / this.unit;
    let ox = X;
    let oy = Y;
    let oz = 1000;
    let dx = 0;
    let dy = 0;
    let dz = -1;
    if (this.distance > 0) {
      const length = Math.hypot(X, Y, this.distance);
      ox = 0;
      oy = 0;
      oz = this.distance;
      dx = X / length;
      dy = Y / length;
      dz = -this.distance / length;
    }
    ox -= this.tx;
    oy -= this.ty;
    oz -= this.tz;
    const ray = this.ray;
    ray[0] = (m[0] * ox + m[3] * oy + m[6] * oz) / s;
    ray[1] = (m[1] * ox + m[4] * oy + m[7] * oz) / s;
    ray[2] = (m[2] * ox + m[5] * oy + m[8] * oz) / s;
    ray[3] = m[0] * dx + m[3] * dy + m[6] * dz;
    ray[4] = m[1] * dx + m[4] * dy + m[7] * dz;
    ray[5] = m[2] * dx + m[5] * dy + m[8] * dz;
    return ray;
  }

  /** Where the ray through a pixel meets the plane at height `y`. Writes x and z into `out`. */
  ground(px: number, py: number, y: number, out: number[]) {
    const ray = this.aim(px, py);
    if (Math.abs(ray[4]) < 1e-6) return false;
    const t = (y - ray[1]) / ray[4];
    if (t < 0) return false;
    out[0] = ray[0] + ray[3] * t;
    out[1] = ray[2] + ray[5] * t;
    return true;
  }

  /**
   * A flat panel from a corner and two edges. `texel` gets u and v from 0 to 1 and returns a brightness
   * multiplier, or a negative number for a hole. It may change `ink`, `char` and `emit`. `half` draws a triangle.
   */
  quad(
    ox: number, oy: number, oz: number,
    ux: number, uy: number, uz: number,
    vx: number, vy: number, vz: number,
    color: Tone,
    texel?: (u: number, v: number) => number,
    half = false,
  ) {
    const m = this.m;
    const s = this.scale;
    const D = this.distance;
    const Px = (m[0] * ox + m[1] * oy + m[2] * oz) * s + this.tx;
    const Py = (m[3] * ox + m[4] * oy + m[5] * oz) * s + this.ty;
    const Pz = (m[6] * ox + m[7] * oy + m[8] * oz) * s + this.tz;
    const Ux = (m[0] * ux + m[1] * uy + m[2] * uz) * s;
    const Uy = (m[3] * ux + m[4] * uy + m[5] * uz) * s;
    const Uz = (m[6] * ux + m[7] * uy + m[8] * uz) * s;
    const Vx = (m[0] * vx + m[1] * vy + m[2] * vz) * s;
    const Vy = (m[3] * vx + m[4] * vy + m[5] * vz) * s;
    const Vz = (m[6] * vx + m[7] * vy + m[8] * vz) * s;
    const nx = Uy * Vz - Uz * Vy;
    const ny = Uz * Vx - Ux * Vz;
    const nz = Ux * Vy - Uy * Vx;
    const n2 = nx * nx + ny * ny + nz * nz;
    if (n2 < 1e-12) return;
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    for (let k = 0; k < 4; k++) {
      const a = k & 1;
      const b = k >> 1;
      const z = Pz + Ux * 0 + Uz * a + Vz * b;
      if (D > 0 && z > D - 0.3) return;
      const p = D > 0 ? (this.unit * D) / (D - z) : this.unit;
      const sx = this.cx + (Px + Ux * a + Vx * b) * p;
      const sy = this.cy - (Py + Uy * a + Vy * b) * p;
      if (sx < left) left = sx;
      if (sx > right) right = sx;
      if (sy < top) top = sy;
      if (sy > bottom) bottom = sy;
    }
    const fromCol = Math.max(0, Math.floor((left - this.ox) / this.cw));
    const toCol = Math.min(this.cols - 1, Math.floor((right - this.ox) / this.cw));
    const fromRow = Math.max(0, Math.floor((top - this.oy) / this.ch));
    const toRow = Math.min(this.rows - 1, Math.floor((bottom - this.oy) / this.ch));
    const length = Math.sqrt(n2);
    const lit = this.lit(nx / length, ny / length, nz / length);
    const ink = this.ink;
    for (let row = fromRow; row <= toRow; row++) {
      const Y = (this.cy - (this.oy + (row + 0.5) * this.ch)) / this.unit;
      for (let col = fromCol; col <= toCol; col++) {
        const X = (this.ox + (col + 0.5) * this.cw - this.cx) / this.unit;
        let hx = X;
        let hy = Y;
        let hz: number;
        if (D > 0) {
          const along = nx * X + ny * Y - nz * D;
          if (Math.abs(along) < 1e-9) continue;
          const t = (nx * Px + ny * Py + nz * (Pz - D)) / along;
          hx = X * t;
          hy = Y * t;
          hz = D - D * t;
        } else {
          if (Math.abs(nz) < 1e-9) continue;
          hz = Pz - (nx * (X - Px) + ny * (Y - Py)) / nz;
        }
        const rx = hx - Px;
        const ry = hy - Py;
        const rz = hz - Pz;
        const u = ((ry * Vz - rz * Vy) * nx + (rz * Vx - rx * Vz) * ny + (rx * Vy - ry * Vx) * nz) / n2;
        if (u < 0 || u > 1) continue;
        const v = ((Uy * rz - Uz * ry) * nx + (Uz * rx - Ux * rz) * ny + (Ux * ry - Uy * rx) * nz) / n2;
        if (v < 0 || v > 1 || (half && u + v > 1)) continue;
        if (hz <= this.depth[row * this.cols + col]) continue;
        let level = lit;
        ink[0] = color[0];
        ink[1] = color[1];
        ink[2] = color[2];
        this.char = 0;
        if (texel) {
          this.emit = false;
          const k = texel(u, v);
          if (k < 0) continue;
          level = this.emit ? k : lit * k;
        }
        this.store(col, row, hz, level, ink[0], ink[1], ink[2], this.char);
      }
    }
  }

  /** A box around a center, from its half sizes. `texel` also gets the face: 0 right, 1 left, 2 top, 3 bottom, 4 front, 5 back. */
  box(x: number, y: number, z: number, hx: number, hy: number, hz: number, color: Tone, texel?: (u: number, v: number, face: number) => number) {
    const t = (face: number) => (texel ? (u: number, v: number) => texel(u, v, face) : undefined);
    this.quad(x + hx, y - hy, z + hz, 0, 0, -2 * hz, 0, 2 * hy, 0, color, t(0));
    this.quad(x - hx, y - hy, z - hz, 0, 0, 2 * hz, 0, 2 * hy, 0, color, t(1));
    this.quad(x - hx, y + hy, z + hz, 2 * hx, 0, 0, 0, 0, -2 * hz, color, t(2));
    this.quad(x - hx, y - hy, z - hz, 2 * hx, 0, 0, 0, 0, 2 * hz, color, t(3));
    this.quad(x - hx, y - hy, z + hz, 2 * hx, 0, 0, 0, 2 * hy, 0, color, t(4));
    this.quad(x + hx, y - hy, z - hz, -2 * hx, 0, 0, 0, 2 * hy, 0, color, t(5));
  }

  /**
   * A triangle mesh. Without normals every face is flat. `tones` holds one color per triangle.
   * `flash` adds a hard glint to flat faces that catch the light, for cut stones.
   */
  mesh(positions: ArrayLike<number>, indices: ArrayLike<number>, normals: ArrayLike<number> | null, color: Tone, tones?: ArrayLike<number>, flash = 0) {
    const count = positions.length / 3;
    if (this.verts.length < count * 8) this.verts = new Float32Array(count * 8);
    const { verts, m } = this;
    const s = this.scale;
    const D = this.distance;
    for (let i = 0; i < count; i++) {
      const x = positions[i * 3];
      const y = positions[i * 3 + 1];
      const z = positions[i * 3 + 2];
      const vx = (m[0] * x + m[1] * y + m[2] * z) * s + this.tx;
      const vy = (m[3] * x + m[4] * y + m[5] * z) * s + this.ty;
      const vz = (m[6] * x + m[7] * y + m[8] * z) * s + this.tz;
      const p = D > 0 ? (this.unit * D) / Math.max(0.3, D - vz) : this.unit;
      const k = i * 8;
      verts[k] = (this.cx + vx * p - this.ox) / this.cw;
      verts[k + 1] = (this.cy - vy * p - this.oy) / this.ch;
      verts[k + 2] = vz;
      verts[k + 3] = vx;
      verts[k + 4] = vy;
      if (normals) {
        const nx = normals[i * 3];
        const ny = normals[i * 3 + 1];
        const nz = normals[i * 3 + 2];
        verts[k + 5] = m[0] * nx + m[1] * ny + m[2] * nz;
        verts[k + 6] = m[3] * nx + m[4] * ny + m[5] * nz;
        verts[k + 7] = m[6] * nx + m[7] * ny + m[8] * nz;
      }
    }
    for (let f = 0; f < indices.length; f += 3) {
      const a = indices[f] * 8;
      const b = indices[f + 1] * 8;
      const c = indices[f + 2] * 8;
      const ax = verts[a];
      const ay = verts[a + 1];
      const bx = verts[b];
      const by = verts[b + 1];
      const cx = verts[c];
      const cy = verts[c + 1];
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-9) continue;
      const fromCol = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5));
      const toCol = Math.min(this.cols - 1, Math.ceil(Math.max(ax, bx, cx)));
      const fromRow = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5));
      const toRow = Math.min(this.rows - 1, Math.ceil(Math.max(ay, by, cy)));
      if (fromCol > toCol || fromRow > toRow) continue;
      let r = color[0];
      let g = color[1];
      let bl = color[2];
      if (tones) {
        r = tones[f];
        g = tones[f + 1];
        bl = tones[f + 2];
      }
      let flat = 0;
      if (!normals) {
        const e1x = verts[b + 3] - verts[a + 3];
        const e1y = verts[b + 4] - verts[a + 4];
        const e1z = verts[b + 2] - verts[a + 2];
        const e2x = verts[c + 3] - verts[a + 3];
        const e2y = verts[c + 4] - verts[a + 4];
        const e2z = verts[c + 2] - verts[a + 2];
        let nx = e1y * e2z - e1z * e2y;
        let ny = e1z * e2x - e1x * e2z;
        let nz = e1x * e2y - e1y * e2x;
        const length = Math.hypot(nx, ny, nz) || 1;
        nx /= length;
        ny /= length;
        nz /= length;
        flat = this.lit(nx, ny, nz);
        if (flash > 0) {
          const spec = Math.abs(nx * this.hx + ny * this.hy + nz * this.hz);
          flat += Math.pow(spec, 60) * flash;
        }
      }
      const inverse = 1 / area;
      for (let row = fromRow; row <= toRow; row++) {
        const py = row + 0.5;
        for (let col = fromCol; col <= toCol; col++) {
          const px = col + 0.5;
          const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * inverse;
          const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * inverse;
          const w2 = 1 - w0 - w1;
          if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;
          const z = verts[a + 2] * w0 + verts[b + 2] * w1 + verts[c + 2] * w2;
          if (z <= this.depth[row * this.cols + col]) continue;
          let level = flat;
          if (normals) {
            const nx = verts[a + 5] * w0 + verts[b + 5] * w1 + verts[c + 5] * w2;
            const ny = verts[a + 6] * w0 + verts[b + 6] * w1 + verts[c + 6] * w2;
            const nz = verts[a + 7] * w0 + verts[b + 7] * w1 + verts[c + 7] * w2;
            const length = Math.hypot(nx, ny, nz) || 1;
            level = this.lit(nx / length, ny / length, nz / length);
          }
          this.store(col, row, z, level, r, g, bl);
        }
      }
    }
  }

  /**
   * A solid given as a distance function, found by walking a ray through every cell.
   * `bound` is the radius of a ball around the origin that holds the shape. Pass `step` for
   * functions that are not true distances: the ray then moves in fixed steps and looks for a sign change.
   */
  march(map: (x: number, y: number, z: number) => number, bound: number, color: Tone, step = 0, paint?: (x: number, y: number, z: number, ink: Ink) => void) {
    const m = this.m;
    const s = this.scale;
    const D = this.distance;
    const p = D > 0 ? (this.unit * D) / Math.max(0.3, D - this.tz - bound * s) : this.unit;
    const px = this.cx + this.tx * (D > 0 ? (this.unit * D) / (D - this.tz) : this.unit);
    const py = this.cy - this.ty * (D > 0 ? (this.unit * D) / (D - this.tz) : this.unit);
    const reach = bound * s * p;
    const fromCol = Math.max(0, Math.floor((px - reach - this.ox) / this.cw));
    const toCol = Math.min(this.cols - 1, Math.floor((px + reach - this.ox) / this.cw));
    const fromRow = Math.max(0, Math.floor((py - reach - this.oy) / this.ch));
    const toRow = Math.min(this.rows - 1, Math.floor((py + reach - this.oy) / this.ch));
    const ink = this.ink;
    const e = 0.012;
    for (let row = fromRow; row <= toRow; row++) {
      for (let col = fromCol; col <= toCol; col++) {
        const ray = this.aim(this.ox + (col + 0.5) * this.cw, this.oy + (row + 0.5) * this.ch);
        const ax = ray[0];
        const ay = ray[1];
        const az = ray[2];
        const dx = ray[3];
        const dy = ray[4];
        const dz = ray[5];
        const b = ax * dx + ay * dy + az * dz;
        const disc = b * b - (ax * ax + ay * ay + az * az - bound * bound);
        if (disc < 0) continue;
        const root = Math.sqrt(disc);
        const end = -b + root;
        let t = Math.max(0, -b - root);
        let hit = false;
        if (step > 0) {
          let before = t;
          for (; t <= end; t += step) {
            if (map(ax + dx * t, ay + dy * t, az + dz * t) < 0) {
              let low = before;
              let high = t;
              for (let i = 0; i < 6; i++) {
                const mid = (low + high) / 2;
                if (map(ax + dx * mid, ay + dy * mid, az + dz * mid) < 0) high = mid;
                else low = mid;
              }
              t = high;
              hit = true;
              break;
            }
            before = t;
          }
        } else {
          for (let i = 0; i < 56 && t <= end; i++) {
            const d = map(ax + dx * t, ay + dy * t, az + dz * t);
            if (d < 0.006) {
              hit = true;
              break;
            }
            t += d * 0.92;
          }
        }
        if (!hit) continue;
        const x = ax + dx * t;
        const y = ay + dy * t;
        const z = az + dz * t;
        // View depth of the hit: the model point moved back into view space.
        const depth = (m[6] * x + m[7] * y + m[8] * z) * s + this.tz;
        if (depth <= this.depth[row * this.cols + col]) continue;
        let nx = map(x + e, y, z) - map(x - e, y, z);
        let ny = map(x, y + e, z) - map(x, y - e, z);
        let nz = map(x, y, z + e) - map(x, y, z - e);
        const length = Math.hypot(nx, ny, nz) || 1;
        nx /= length;
        ny /= length;
        nz /= length;
        const level = this.lit(m[0] * nx + m[1] * ny + m[2] * nz, m[3] * nx + m[4] * ny + m[5] * nz, m[6] * nx + m[7] * ny + m[8] * nz);
        ink[0] = color[0];
        ink[1] = color[1];
        ink[2] = color[2];
        if (paint) paint(x, y, z, ink);
        this.store(col, row, depth, level, ink[0], ink[1], ink[2]);
      }
    }
  }

  /**
   * Draw everything written since `begin`. With `colored` off, the canvas text color is used.
   * `body` tints each cell behind its character so shapes read as solid. `edge` is the depth step,
   * in units, past which a surface casts a thin shadow on what lies behind it.
   */
  flush(frame: AsciiFrame, charset = SHADE, colored = true, body = 0.5, edge = 0.12) {
    const { cols, rows, depth, level, tint, glyphs, inks } = this;
    const first = charset[0] === ' ' && charset.length > 1 ? 1 : 0;
    const span = charset.length - first;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const index = row * cols + col;
        const z = depth[index];
        if (z === -Infinity) continue;
        let value = level[index];
        if (edge > 0 && !glyphs[index]) {
          if (col > 0 && depth[index - 1] - z > edge) value *= 0.62;
          else if (row > 0 && depth[index - cols] - z > edge) value *= 0.72;
        }
        const k = value < 0 ? 0 : value > 1 ? 1 : value;
        const char = glyphs[index] ? String.fromCharCode(glyphs[index]) : charset[first + Math.min(span - 1, Math.floor(k * span))];
        if (!colored) {
          frame.put(col, row, char, glyphs[index] ? 1 : 0.22 + k * 0.78);
          continue;
        }
        if (glyphs[index] && value >= 1) {
          // A label: dark letters on a bright plate.
          frame.fill(col, row, `rgb(${tint[index * 3]} ${tint[index * 3 + 1]} ${tint[index * 3 + 2]})`, 0.92);
          frame.put(col, row, char, 1, '#0b0b0c');
          continue;
        }
        const lift = value > 1 ? Math.min(1, (value - 1) * 0.9) : 0;
        const gain = 0.34 + 0.72 * k;
        const r = Math.min(255, tint[index * 3] * gain);
        const g = Math.min(255, tint[index * 3 + 1] * gain);
        const b = Math.min(255, tint[index * 3 + 2] * gain);
        const key = (((r + (255 - r) * lift) >> 3) << 10) | (((g + (255 - g) * lift) >> 3) << 5) | ((b + (255 - b) * lift) >> 3);
        let color = inks.get(key);
        if (!color) {
          color = `rgb(${((key >> 10) & 31) * 8 + 4} ${((key >> 5) & 31) * 8 + 4} ${(key & 31) * 8 + 4})`;
          inks.set(key, color);
        }
        if (body > 0 && !glyphs[index]) frame.fill(col, row, color, body * (0.12 + 0.5 * k * k));
        frame.put(col, row, char, 0.45 + 0.55 * k, color);
      }
    }
  }
}

/** A soft shadow on the floor under an object: one row of dashes that fades toward its ends. */
export function shadow(frame: AsciiFrame, x: number, y: number, half: number, alpha = 0.5) {
  const row = Math.round(y / frame.cellHeight);
  if (row < 0 || row >= frame.rows || half <= 0) return;
  for (let col = 0; col < frame.cols; col++) {
    const away = Math.abs((col + 0.5) * frame.cellWidth - x) / half;
    if (away < 1) frame.put(col, row, away < 0.45 ? '=' : '-', (1 - away) * alpha);
  }
}

/**
 * A stand-in picture for cards and tiles, as a brightness from 0 to about 1.3 for a point with u and v from 0 to 1.
 * The seed picks one of six: a sunset, rings, stripes, a portrait, waves or dots.
 */
export function picture(u: number, v: number, seed: number) {
  const kind = Math.floor(hash(seed, 3) * 6);
  const shift = hash(seed, 8);
  if (kind === 0) {
    if (v < 0.34 + 0.1 * Math.sin(u * 7 + shift * 9) + 0.05 * Math.sin(u * 17)) return 0.3 + v * 0.5;
    if (Math.hypot(u - 0.3 - shift * 0.4, (v - 0.66) * 0.8) < 0.11) return 1.3;
    return 0.55 + 0.3 * v;
  }
  if (kind === 1) return 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(Math.hypot(u - 0.5, v - 0.5) * 34), 2);
  if (kind === 2) return Math.floor((u + v + shift) * 7) % 2 ? 1 : 0.5;
  if (kind === 3) {
    if (Math.hypot(u - 0.5, (v - 0.62) * 0.9) < 0.15) return 1.2;
    if (((u - 0.5) / 0.3) ** 2 + ((v - 0.12) / 0.34) ** 2 < 1) return 1;
    return 0.42;
  }
  if (kind === 4) return 0.5 + 0.5 * Math.sin(v * 22 + Math.sin(u * 6 + shift * 6) * 2.4);
  return Math.hypot(((u * 6) % 1) - 0.5, ((v * 6) % 1) - 0.5) < 0.3 ? 1.1 : 0.45;
}
