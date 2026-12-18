import type { AsciiFrame } from './use-ascii-canvas';

/** Sparse characters for bright skin, dense ones for shadow, so texture follows the shading. */
export const SKIN = ':;t%SX8#@';

export type Rgb = [number, number, number];

export function rgb(hex: string): Rgb {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.replace(/./g, '$&$&') : value;
  const n = parseInt(full, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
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

export function skin(level: number) {
  const index = Math.floor((1 - level) * SKIN.length);
  return SKIN[index < 0 ? 0 : index >= SKIN.length ? SKIN.length - 1 : index];
}

/**
 * A cell buffer for scenes. Shapes are written into it first and drawn in one pass,
 * so a solid tile always wins over a loose character and nothing is drawn twice.
 */
export class Cells {
  cols = 0;
  rows = 0;
  private kind = new Uint8Array(0);
  private level = new Float32Array(0);
  private char = new Uint16Array(0);
  private tint = new Uint8Array(0);
  private inks = new Map<number, string>();
  private scratch: Rgb = [0, 0, 0];

  begin(cols: number, rows: number) {
    const size = cols * rows;
    if (this.kind.length !== size) {
      this.kind = new Uint8Array(size);
      this.level = new Float32Array(size);
      this.char = new Uint16Array(size);
      this.tint = new Uint8Array(size * 3);
    } else {
      this.kind.fill(0);
    }
    this.cols = cols;
    this.rows = rows;
  }

  private write(index: number, kind: number, color: Rgb, level: number, char: string) {
    this.kind[index] = kind;
    this.level[index] = level;
    this.char[index] = char.charCodeAt(0);
    this.tint[index * 3] = color[0];
    this.tint[index * 3 + 1] = color[1];
    this.tint[index * 3 + 2] = color[2];
  }

  /** A filled tile. Level 1 is the plain color, above 1 blends toward white. */
  solid(col: number, row: number, color: Rgb, level: number, char = ' ') {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return;
    this.write(row * this.cols + col, 2, color, level, char);
  }

  /** A character with no tile behind it. It never covers a tile, and a stronger one wins. */
  ghost(col: number, row: number, color: Rgb, alpha: number, char: string) {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows || alpha <= 0.02) return;
    const index = row * this.cols + col;
    if (this.kind[index] === 2 || (this.kind[index] === 1 && this.level[index] >= alpha)) return;
    this.write(index, 1, color, alpha, char);
  }

  empty(col: number, row: number) {
    return this.kind[row * this.cols + col] === 0;
  }

  flush(frame: AsciiFrame) {
    const { cols, rows, kind, level, char, tint, scratch } = this;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const index = row * cols + col;
        if (kind[index] === 0) continue;
        const glyph = String.fromCharCode(char[index]);
        if (kind[index] === 2) {
          scratch[0] = tint[index * 3];
          scratch[1] = tint[index * 3 + 1];
          scratch[2] = tint[index * 3 + 2];
          frame.tile(col, row, scratch, level[index], glyph);
        } else {
          const key = (tint[index * 3] << 16) | (tint[index * 3 + 1] << 8) | tint[index * 3 + 2];
          let ink = this.inks.get(key);
          if (!ink) {
            if (this.inks.size > 4000) this.inks.clear();
            ink = `rgb(${key >> 16} ${(key >> 8) & 255} ${key & 255})`;
            this.inks.set(key, ink);
          }
          frame.put(col, row, glyph, level[index], ink);
        }
      }
    }
  }
}

type Grid = { cols: number; rows: number; cellWidth: number; cellHeight: number };

/**
 * Visit every cell covered by a chain of round joints, such as a spine.
 * `u` is the position along the chain (joint index plus fraction), `v` runs from -1 to 1
 * across the body, and `edge` is the distance to the outline in pixels, negative inside.
 */
export function chain(
  grid: Grid,
  xs: ArrayLike<number>,
  ys: ArrayLike<number>,
  radius: ArrayLike<number>,
  pad: number,
  visit: (col: number, row: number, u: number, v: number, edge: number) => void,
) {
  const { cols, rows, cellWidth, cellHeight } = grid;
  const count = xs.length;
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (let k = 0; k < count; k++) {
    const reach = radius[k] + pad;
    left = Math.min(left, xs[k] - reach);
    right = Math.max(right, xs[k] + reach);
    top = Math.min(top, ys[k] - reach);
    bottom = Math.max(bottom, ys[k] + reach);
  }
  const fromCol = Math.max(0, Math.floor(left / cellWidth));
  const toCol = Math.min(cols - 1, Math.floor(right / cellWidth));
  const fromRow = Math.max(0, Math.floor(top / cellHeight));
  const toRow = Math.min(rows - 1, Math.floor(bottom / cellHeight));
  for (let row = fromRow; row <= toRow; row++) {
    const py = (row + 0.5) * cellHeight;
    for (let col = fromCol; col <= toCol; col++) {
      const px = (col + 0.5) * cellWidth;
      let best = Infinity;
      let u = 0;
      let v = 0;
      for (let k = 0; k < count - 1; k++) {
        const dx = xs[k + 1] - xs[k];
        const dy = ys[k + 1] - ys[k];
        const length = dx * dx + dy * dy || 1;
        let t = ((px - xs[k]) * dx + (py - ys[k]) * dy) / length;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const distance = Math.hypot(px - xs[k] - dx * t, py - ys[k] - dy * t);
        const r = radius[k] + (radius[k + 1] - radius[k]) * t;
        if (distance - r < best) {
          best = distance - r;
          u = k + t;
          v = ((dx * (py - ys[k]) - dy * (px - xs[k]) >= 0 ? 1 : -1) * distance) / (r || 1);
        }
      }
      if (best < pad) visit(col, row, u, v, best);
    }
  }
}

/** Visit every cell inside a circle. `m` is 0 at the center and 1 at the rim. */
export function disk(grid: Grid, x: number, y: number, r: number, visit: (col: number, row: number, m: number, dx: number, dy: number) => void) {
  const { cols, rows, cellWidth, cellHeight } = grid;
  const fromCol = Math.max(0, Math.floor((x - r) / cellWidth));
  const toCol = Math.min(cols - 1, Math.floor((x + r) / cellWidth));
  const fromRow = Math.max(0, Math.floor((y - r) / cellHeight));
  const toRow = Math.min(rows - 1, Math.floor((y + r) / cellHeight));
  for (let row = fromRow; row <= toRow; row++) {
    for (let col = fromCol; col <= toCol; col++) {
      const dx = (col + 0.5) * cellWidth - x;
      const dy = (row + 0.5) * cellHeight - y;
      const m = Math.hypot(dx, dy) / r;
      if (m < 1) visit(col, row, m, dx, dy);
    }
  }
}

/** Shortest signed turn from one angle to another. */
export function turn(from: number, to: number) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Visit every cell inside a leaf: a blade that starts at a point, widens and closes again at its tip.
 * Good for fins, wings and petals. `t` runs from root to tip, `v` from -1 to 1 across the blade.
 */
export function leaf(
  grid: Grid,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  visit: (col: number, row: number, t: number, v: number) => void,
  bend = 0,
) {
  const { cols, rows, cellWidth, cellHeight } = grid;
  const reach = length + width + Math.abs(bend) * length;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const fromCol = Math.max(0, Math.floor((x - reach) / cellWidth));
  const toCol = Math.min(cols - 1, Math.floor((x + reach) / cellWidth));
  const fromRow = Math.max(0, Math.floor((y - reach) / cellHeight));
  const toRow = Math.min(rows - 1, Math.floor((y + reach) / cellHeight));
  for (let row = fromRow; row <= toRow; row++) {
    for (let col = fromCol; col <= toCol; col++) {
      const dx = (col + 0.5) * cellWidth - x;
      const dy = (row + 0.5) * cellHeight - y;
      const t = (dx * cos + dy * sin) / length;
      if (t < 0 || t > 1) continue;
      const across = -dx * sin + dy * cos - bend * length * t * t;
      const half = width * Math.sin(Math.PI * Math.pow(t, 0.7));
      if (Math.abs(across) < half) visit(col, row, t, across / half);
    }
  }
}
