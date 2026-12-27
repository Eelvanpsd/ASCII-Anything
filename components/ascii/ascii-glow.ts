import type { AsciiFrame } from './use-ascii-canvas';

export type Rgb = [number, number, number];

export const TAU = Math.PI * 2;

/** Characters from faint to bright. */
export const LETTERS = '.,:;i1tfLCG08@';

export function rgb(hex: string): Rgb {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.replace(/./g, '$&$&') : value;
  const n = parseInt(full, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const clamp = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** 0 before `from`, 1 after `to`, and a soft ramp in between. */
export function smooth(from: number, to: number, value: number) {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** Rises past 1 and settles on it. */
export function spring(t: number) {
  return t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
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

/** A random number generator that repeats for the same seed. */
export function random(seed: number) {
  let a = Math.imul(seed + 11, 0x9e3779b1);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** True when the visitor asked for less motion, so a story can start at its end. */
export const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const FRONT = 1e6;

/** The fill that marks a shape with a word in `Glow.draw`. */
export const wordInk = (index: number) => `rgb(${index * 16 + 8} 0 0)`;

/**
 * A character grid that glows. Points in space, single cells and flat drawings are written into it,
 * the nearest one wins, and `flush` paints the characters over a soft copy of their own light.
 * Space has x to the right, y up and z toward the viewer.
 */
export class Glow {
  cols = 0;
  rows = 0;
  cw = 1;
  ch = 1;
  /** Where the grid starts, in pixels. */
  left = 0;
  top = 0;
  /** The cell and depth found by the last call to `project`. */
  col = 0;
  row = 0;
  z = 0;
  /** Points closer together than this share a cell and are averaged, which keeps it calm. */
  gap = 0.05;
  ambient = 0.25;

  private depth = new Float32Array(0);
  private tone = new Float32Array(0);
  private count = new Uint16Array(0);
  private chars = new Uint16Array(0);
  private light = new Float32Array(0);
  private inks = new Map<number, string>();
  private cy = 1;
  private sy = 0;
  private cp = 1;
  private sp = 0;
  private unit = 1;
  private distance = 8;
  private midX = 0;
  private midY = 0;
  private near: CanvasRenderingContext2D | null = null;
  private wide: CanvasRenderingContext2D | null = null;
  private sheet: CanvasRenderingContext2D | null = null;
  private image: ImageData | null = null;
  private soft: ImageData | null = null;

  begin(frame: AsciiFrame) {
    const { cols, rows } = frame;
    if (this.cols !== cols || this.rows !== rows) {
      const size = cols * rows;
      this.depth = new Float32Array(size);
      this.tone = new Float32Array(size * 3);
      this.count = new Uint16Array(size);
      this.chars = new Uint16Array(size);
      this.light = new Float32Array(size * 3);
      const layer = (width: number, height: number, read = false) => {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        return canvas.getContext('2d', { willReadFrequently: read });
      };
      this.near = layer(cols, rows);
      this.wide = layer(cols >> 3, rows >> 2);
      this.sheet = layer(cols, rows, true);
      this.image = new ImageData(cols, rows);
      this.soft = new ImageData(Math.max(1, cols >> 3), Math.max(1, rows >> 2));
    }
    this.cols = cols;
    this.rows = rows;
    this.cw = frame.cellWidth;
    this.ch = frame.cellHeight;
    this.left = (frame.width - cols * frame.cellWidth) / 2;
    this.top = (frame.height - rows * frame.cellHeight) / 2;
    this.depth.fill(-Infinity);
    this.tone.fill(0);
    this.count.fill(0);
    this.chars.fill(0);
    this.light.fill(0);
  }

  /** Look at the origin from `distance` units away. A positive pitch looks down on it. `x` and `y` are its place in pixels. */
  camera(yaw: number, pitch: number, unit: number, distance: number, x: number, y: number) {
    this.cy = Math.cos(yaw);
    this.sy = Math.sin(yaw);
    this.cp = Math.cos(pitch);
    this.sp = Math.sin(pitch);
    this.unit = unit;
    this.distance = distance;
    this.midX = x - this.left;
    this.midY = y - this.top;
  }

  /** Find the cell of a point. False when it falls outside the grid. */
  project(x: number, y: number, z: number) {
    const wx = x * this.cy + z * this.sy;
    const wz = z * this.cy - x * this.sy;
    const vz = y * this.sp + wz * this.cp;
    if (vz > this.distance - 0.3) return false;
    const p = (this.unit * this.distance) / (this.distance - vz);
    this.col = Math.floor((this.midX + wx * p) / this.cw);
    this.row = Math.floor((this.midY - (y * this.cp - wz * this.sp) * p) / this.ch);
    this.z = vz;
    return this.col >= 0 && this.row >= 0 && this.col < this.cols && this.row < this.rows;
  }

  /** Where the ray through a cell meets the floor at y = 0. Writes x and z, and returns false above the horizon. */
  floor(col: number, row: number, out: number[]) {
    const { distance: d, cp, sp, cy, sy } = this;
    const across = ((col + 0.5) * this.cw - this.midX) / this.unit;
    const up = (this.midY - (row + 0.5) * this.ch) / this.unit;
    const below = d * sp - up * cp;
    if (below <= 1e-4) return false;
    const k = (d * sp) / below;
    const wz = -up * k * sp + d * (1 - k) * cp;
    const wx = across * k;
    out[0] = wx * cy - wz * sy;
    out[1] = wx * sy + wz * cy;
    return true;
  }

  /** A point that shows its color as it is. */
  point(x: number, y: number, z: number, r: number, g: number, b: number, char = 0) {
    if (!this.project(x, y, z)) return;
    const index = this.row * this.cols + this.col;
    const front = this.depth[index];
    const o = index * 3;
    if (this.z > front + this.gap) {
      this.depth[index] = this.z;
      this.count[index] = 1;
      this.tone[o] = r;
      this.tone[o + 1] = g;
      this.tone[o + 2] = b;
      this.chars[index] = char;
    } else if (this.z > front - this.gap) {
      if (this.z > front) this.depth[index] = this.z;
      this.count[index]++;
      this.tone[o] += r;
      this.tone[o + 1] += g;
      this.tone[o + 2] += b;
    }
  }

  /** A point on a surface with a normal, lit from the upper left. Both sides of the surface catch light. */
  lit(x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number, shine = 0) {
    const wz = nz * this.cy - nx * this.sy;
    let vx = nx * this.cy + nz * this.sy;
    let vy = ny * this.cp - wz * this.sp;
    let vz = ny * this.sp + wz * this.cp;
    if (vz < 0) {
      vx = -vx;
      vy = -vy;
      vz = -vz;
    }
    const facing = vx * -0.45 + vy * 0.6 + vz * 0.66;
    const level = this.ambient + (1 - this.ambient) * (facing > 0 ? facing : 0);
    let spark = 0;
    if (shine > 0) {
      const half = vx * -0.247 + vy * 0.329 + vz * 0.911;
      if (half > 0) spark = half ** 24 * shine * 255;
    }
    this.point(x, y, z, r * level + spark, g * level + spark, b * level + spark);
  }

  /** Fill a cell that nothing stands in yet. */
  behind(col: number, row: number, r: number, g: number, b: number, char = 0) {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return;
    const index = row * this.cols + col;
    if (this.count[index]) return;
    this.set(index, r, g, b, char);
  }

  /** Write a cell in front of everything. */
  over(col: number, row: number, r: number, g: number, b: number, char = 0) {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return;
    const index = row * this.cols + col;
    this.depth[index] = FRONT;
    this.set(index, r, g, b, char);
  }

  /** Add color to a cell, for things made of light. */
  add(col: number, row: number, r: number, g: number, b: number) {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return;
    const index = row * this.cols + col;
    this.count[index] = 1;
    this.tone[index * 3] += r;
    this.tone[index * 3 + 1] += g;
    this.tone[index * 3 + 2] += b;
  }

  /** Light that spreads around a cell without a character of its own. */
  shine(col: number, row: number, r: number, g: number, b: number, k: number) {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return;
    const o = (row * this.cols + col) * 3;
    this.light[o] += r * k;
    this.light[o + 1] += g * k;
    this.light[o + 2] += b * k;
  }

  /** A round pool of light around a place in pixels. */
  halo(x: number, y: number, radius: number, color: Rgb, k: number) {
    const { cw, ch } = this;
    const px = x - this.left;
    const py = y - this.top;
    for (let row = Math.floor((py - radius) / ch); row <= (py + radius) / ch; row++) {
      for (let col = Math.floor((px - radius) / cw); col <= (px + radius) / cw; col++) {
        const m = Math.hypot((col + 0.5) * cw - px, (row + 0.5) * ch - py) / radius;
        if (m < 1) this.shine(col, row, color[0], color[1], color[2], k * (1 - m) ** 2);
      }
    }
  }

  empty(col: number, row: number) {
    return this.count[row * this.cols + col] === 0;
  }

  /**
   * Draw flat shapes with the normal canvas commands, in pixels. They land in front of everything.
   * With `words`, `paint` runs a second time with `ids` set. Fill each shape with `wordInk(n)` then, and its
   * cells spell out word n. `shade` dims a cell, or leaves it out when it returns a negative number.
   */
  draw(
    paint: (ctx: CanvasRenderingContext2D, ids: boolean) => void,
    { words, shift = 0, shade }: { words?: readonly string[]; shift?: number; shade?: (col: number, row: number) => number } = {},
  ) {
    const { sheet, cols, rows } = this;
    if (!sheet) return;
    const pass = (ids: boolean) => {
      sheet.setTransform(1, 0, 0, 1, 0, 0);
      sheet.clearRect(0, 0, cols, rows);
      sheet.setTransform(1 / this.cw, 0, 0, 1 / this.ch, -this.left / this.cw, -this.top / this.ch);
      sheet.save();
      paint(sheet, ids);
      sheet.restore();
      return sheet.getImageData(0, 0, cols, rows).data;
    };
    const data = pass(false);
    const marks = words ? pass(true) : null;
    for (let i = 0; i < cols * rows; i++) {
      const alpha = data[i * 4 + 3];
      if (alpha < 110) continue;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const k = (alpha / 255) * (shade ? shade(col, row) : 1);
      if (k < 0) continue;
      let char = 0;
      if (words && marks) {
        const word = words[Math.round((marks[i * 4] - 8) / 16)] ?? '';
        if (word) char = word.charCodeAt((((col - shift + row * 5) % word.length) + word.length) % word.length);
      }
      this.depth[i] = FRONT;
      this.set(i, data[i * 4] * k, data[i * 4 + 1] * k, data[i * 4 + 2] * k, char);
    }
  }

  /** Paint the light, then the characters. */
  flush(frame: AsciiFrame, { glow = 1, ramp = LETTERS, gain = 1 }: { glow?: number; ramp?: string; gain?: number } = {}) {
    const { cols, rows, tone, count, light, chars, near, wide, image, soft } = this;
    if (!near || !wide || !image || !soft) return;
    const { ctx } = frame;
    const pixels = image.data;
    // The wide layer holds the average of every block of cells, so one star does not light up a whole block.
    const blocks = new Float32Array(soft.width * soft.height * 4);
    for (let i = 0; i < cols * rows; i++) {
      const o = i * 3;
      const n = count[i];
      if (n > 1) {
        tone[o] /= n;
        tone[o + 1] /= n;
        tone[o + 2] /= n;
      }
      const r = light[o] + tone[o] * 0.34;
      const g = light[o + 1] + tone[o + 1] * 0.34;
      const b = light[o + 2] + tone[o + 2] * 0.34;
      const peak = Math.max(r, g, b);
      const k = peak > 0 ? 255 / peak : 0;
      pixels[i * 4] = r * k;
      pixels[i * 4 + 1] = g * k;
      pixels[i * 4 + 2] = b * k;
      pixels[i * 4 + 3] = peak;
      const bx = Math.min(soft.width - 1, Math.floor(((i % cols) * soft.width) / cols));
      const by = Math.min(soft.height - 1, Math.floor((Math.floor(i / cols) * soft.height) / rows));
      const block = (by * soft.width + bx) * 4;
      blocks[block] += r;
      blocks[block + 1] += g;
      blocks[block + 2] += b;
      blocks[block + 3]++;
    }
    for (let i = 0; i < blocks.length; i += 4) {
      const peak = Math.max(blocks[i], blocks[i + 1], blocks[i + 2]);
      const k = peak > 0 ? 255 / peak : 0;
      soft.data[i] = blocks[i] * k;
      soft.data[i + 1] = blocks[i + 1] * k;
      soft.data[i + 2] = blocks[i + 2] * k;
      soft.data[i + 3] = peak / (blocks[i + 3] || 1);
    }
    if (glow > 0) {
      near.putImageData(image, 0, 0);
      wide.putImageData(soft, 0, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.globalAlpha = Math.min(1, 0.6 * glow);
      ctx.drawImage(near.canvas, this.left, this.top, cols * this.cw, rows * this.ch);
      ctx.globalAlpha = Math.min(1, 0.7 * glow);
      ctx.drawImage(wide.canvas, this.left, this.top, cols * this.cw, rows * this.ch);
      ctx.restore();
    }
    ctx.save();
    ctx.font = ctx.font.replace(/^.*?(?=[\d.]+px)/, '700 ');
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const index = row * cols + col;
        if (!count[index]) continue;
        const o = index * 3;
        const peak = Math.max(tone[o], tone[o + 1], tone[o + 2]) * gain;
        if (peak < 9) continue;
        const level = Math.min(1.4, peak / 255);
        const at = Math.floor((level ** 0.8 + (hash(col, row) - 0.5) * 0.16) * ramp.length);
        const char = chars[index] ? String.fromCharCode(chars[index]) : ramp[at < 0 ? 0 : at >= ramp.length ? ramp.length - 1 : at];
        // Faint characters are already thin, so their color is lifted to stay readable.
        const k = ((0.24 + 0.86 * level) / level) * gain;
        frame.put(col, row, char, 1, this.ink(tone[o] * k, tone[o + 1] * k, tone[o + 2] * k));
      }
    }
    ctx.restore();
  }

  private set(index: number, r: number, g: number, b: number, char: number) {
    this.count[index] = 1;
    this.tone[index * 3] = r;
    this.tone[index * 3 + 1] = g;
    this.tone[index * 3 + 2] = b;
    this.chars[index] = char;
  }

  private ink(r: number, g: number, b: number) {
    const code = ((r > 255 ? 255 : r) >> 3 << 10) | ((g > 255 ? 255 : g) >> 3 << 5) | ((b > 255 ? 255 : b) >> 3);
    let value = this.inks.get(code);
    if (!value) {
      value = `rgb(${((code >> 10) & 31) * 8 + 4} ${((code >> 5) & 31) * 8 + 4} ${(code & 31) * 8 + 4})`;
      this.inks.set(code, value);
    }
    return value;
  }
}
