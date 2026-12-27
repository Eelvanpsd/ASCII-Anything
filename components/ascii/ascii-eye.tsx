'use client';

import { useRef, type CSSProperties } from 'react';
import { Glow, TAU, clamp, hash, lerp, mix, noise, rgb, smooth, type Rgb } from './ascii-glow';
import { asciiCanvasStyle, useAsciiCanvas, type AsciiFrame } from './use-ascii-canvas';

export type AsciiEyeProps = {
  cellSize?: number;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Pattern of the iris to start with. A click moves on to the next one. */
  iris?: 'plain' | 'rings' | 'cog' | 'eclipse' | 'bloom';
  /** Color of the iris, the veins and the tears. */
  tint?: string;
  /** Color of the white of the eye. */
  white?: string;
  /** Drops that run down from the lower lid. */
  tears?: boolean;
  /** Strength of the light around the characters. */
  glow?: number;
  /** Follow the pointer, squint when it comes close, and change on a click. Fast clicks break the picture up. */
  interactive?: boolean;
  className?: string;
  style?: CSSProperties;
};

const STAGES = ['plain', 'rings', 'cog', 'eclipse', 'bloom'] as const;
const DROPS = [-0.52, -0.2, 0.02, 0.21, 0.55];

/** An eye that watches the pointer, narrows when it comes close and changes its iris on a click. */
export default function AsciiEye({
  cellSize = 5,
  speed = 1,
  size = 1,
  iris = 'plain',
  tint = '#ff3d2e',
  white = '#d9cfb4',
  tears = true,
  glow = 1,
  interactive = true,
  className,
  style,
}: AsciiEyeProps) {
  const state = useRef({
    grid: null as Glow | null,
    iris: '',
    stage: 0,
    before: 0,
    changed: -10,
    clicks: [] as number[],
    storm: -10,
    x: 0,
    y: 0,
    slit: 0,
    blink: 3,
    now: 0,
  });

  const draw = (frame: AsciiFrame) => {
    const s = state.current;
    const grid = (s.grid ??= new Glow());
    const { cols, rows, cellWidth: cw, cellHeight: ch, width, height, pointer, delta } = frame;
    const t = frame.time * speed;
    s.now = t;
    if (s.iris !== iris) {
      s.iris = iris;
      s.before = s.stage;
      s.stage = Math.max(0, STAGES.indexOf(iris));
      s.changed = t;
    }
    grid.begin(frame);

    // One unit is half the width of the eye.
    const unit = Math.min(width / 2.5, height / 1.75) * size;
    const midX = width / 2;
    const midY = height * 0.46;
    const px = (pointer.x - midX) / unit;
    const py = (pointer.y - midY) / unit;
    const watching = interactive && pointer.active;
    const close = watching && Math.hypot(px, py * 1.7) < 0.5;
    const ease = Math.min(1, delta * 7);
    // Without a pointer the eye looks around on its own and rests in between.
    const beat = Math.floor(t / 1.9);
    const goX = watching ? Math.tanh(px * 0.9) * 0.42 : (hash(beat, 1) - 0.5) * 0.66;
    const goY = watching ? Math.tanh(py * 0.9) * 0.2 : (hash(beat, 2) - 0.5) * 0.2;
    s.x += (goX - s.x) * ease;
    s.y += (goY - s.y) * ease;
    s.slit += ((close ? 1 : 0) - s.slit) * Math.min(1, delta * 6);
    if (t > s.blink + 0.3) s.blink = t + 2 + hash(t, 3) * 4;
    const blink = t > s.blink ? Math.sin(clamp((t - s.blink) / 0.3) * Math.PI) : 0;

    const stormAge = t - s.storm;
    const storm = stormAge < 2.2 ? smooth(2.2, 1.2, stormAge) : 0;
    const since = t - s.changed;
    const swap = smooth(0, 0.7, since);
    const open = (1 - 0.94 * blink) * (1 - 0.42 * s.slit) * (1 + 0.02 * Math.sin(t * 1.3)) * (1 + 0.1 * Math.exp(-since * 3) * (since < 5 ? 1 : 0));

    const red = rgb(tint);
    const cream = rgb(white);
    const ink: Rgb = [red[0] * 0.05, red[1] * 0.05, red[2] * 0.05];
    const hot = mix(red, [255, 225, 190], 0.4);
    const radius = 0.37;
    const spin = t * 0.5 + 3 * Math.exp(-since * 2.4) * (since < 6 ? 1 : 0);

    /** Darkness of an iris pattern, 0 to 1, at a radius from 0 to 1 and an angle. */
    const pattern = (stage: number, r: number, a: number) => {
      if (stage === 1) {
        // Broken rings that turn against each other.
        for (let k = 0; k < 3; k++) {
          const at = 0.46 + k * 0.17;
          const gap = Math.cos(a * (k + 2) + spin * (k % 2 ? -1.4 : 1.1) + k) > -0.55;
          if (Math.abs(r - at) < 0.028 && gap) return 1;
        }
        return 0;
      }
      if (stage === 2) {
        // A cog around the pupil.
        const teeth = 0.56 + 0.09 * clamp(Math.cos(a * 10 + spin) * 3 + 0.5);
        const spokes = Math.abs(Math.sin(a * 2.5 + spin * 0.5)) * r < 0.045;
        return r < teeth && (r > 0.44 || spokes) ? 1 : 0;
      }
      if (stage === 3) {
        // A moon that slides over the iris and leaves a bright corona.
        const ox = 0.16 * Math.cos(spin * 0.7);
        const oy = 0.16 * Math.sin(spin * 0.7);
        const d = Math.hypot(r * Math.cos(a) - ox, r * Math.sin(a) - oy);
        const flare = 0.62 + 0.09 * noise(a * 5 + 20, t * 1.6);
        return d < 0.5 ? 1 : d < flare ? -0.8 : 0.35;
      }
      if (stage === 4) {
        // Seven long petals, with a second row behind them.
        const leaf = Math.abs(Math.cos(a * 3.5 + spin * 0.6));
        const back = Math.abs(Math.sin(a * 3.5 + spin * 0.6));
        if (r < 0.3 + 0.55 * leaf ** 3) return r > 0.24 + 0.52 * leaf ** 3 ? 1 : -0.3;
        return r < 0.2 + 0.5 * back ** 6 ? 0.75 : 0.1;
      }
      return 0;
    };

    /** Color of the eye at a place in units. Empty where alpha is 0. */
    const out = [0, 0, 0, 0];
    const look = (x: number, y: number) => {
      out[0] = out[1] = out[2] = out[3] = 0;
      if (Math.abs(x) >= 1) {
        return;
      }
      const arc = 1 - Math.abs(x) ** 2.1;
      const upper = -(0.47 * open * arc ** 1.15 + 0.012) + 0.03 * x - s.y * 0.12 * arc;
      const lower = (0.33 * lerp(1, open, 0.75)) * arc ** 1.05 + 0.012 + 0.03 * x;
      if (y < upper || y > lower) {
        // Lashes and the fold of the upper lid.
        const fold = Math.abs(y - upper + 0.12 + 0.05 * arc);
        if (y < upper && fold < 0.035 && arc > 0.15) {
          out[0] = red[0] * 0.16 * arc;
          out[1] = red[1] * 0.16 * arc;
          out[2] = red[2] * 0.16 * arc;
          out[3] = 1;
        }
        return;
      }
      out[3] = 1;
      const edge = Math.min(y - upper, lower - y);
      // The ball is round: a shadow falls from the lid and toward the corners.
      const round = (0.4 + 0.6 * smooth(0, 0.16, y - upper)) * (0.5 + 0.5 * arc) * (0.75 + 0.25 * smooth(0, 0.06, edge));
      const dx = x - s.x;
      const dy = y - s.y + 0.03;
      const d = Math.hypot(dx / (1 - 0.22 * Math.abs(s.x)), dy) / radius;
      if (d < 1.07) {
        if (d > 0.95) {
          out[0] = ink[0];
          out[1] = ink[1];
          out[2] = ink[2];
          return;
        }
        const a = Math.atan2(dy, dx);
        const fibers = 0.72 + 0.4 * noise(a * 14 + 60, d * 3) + 0.18 * Math.sin(a * 60 + d * 4);
        const dark = lerp(pattern(s.before, d, a), pattern(s.stage, d, a), d < swap * 1.1 ? 1 : 0);
        // The pupil is round, and becomes a slit when something comes close.
        const base = s.stage === 3 ? 0 : 0.21 + 0.03 * Math.sin(t * 0.9);
        const pupil = Math.hypot((dx / radius) / lerp(1, 0.22, s.slit), (dy / radius) / lerp(1, 2.7, s.slit)) < base;
        const front = Math.abs(d - swap * 1.1) < 0.05 && swap < 1 ? 1 : 0;
        const c = pupil ? ink : dark < 0 ? mix(red, hot, -dark) : mix(red, ink, dark);
        const k = pupil ? 1 : fibers * (0.75 + 0.35 * d) * round * (1 - 0.35 * smooth(0.75, 0.95, d));
        out[0] = c[0] * k + hot[0] * front * 0.6;
        out[1] = c[1] * k + hot[1] * front * 0.6;
        out[2] = c[2] * k + hot[2] * front * 0.6;
        // A window reflected in the ball stays where the light is.
        if (Math.hypot((dx + 0.13) / 0.055, (dy + 0.15) / 0.05) < 1) {
          out[0] = 255;
          out[1] = 236;
          out[2] = 220;
        }
        return;
      }
      // Veins creep in from the corners.
      const reach = smooth(0.25, 1, Math.abs(x));
      const wander = Math.abs(noise(x * 9 + 40, y * 17 + 9) - 0.5) + 0.6 * Math.abs(noise(x * 21, y * 33 + 30) - 0.5);
      const vein = smooth(0.13, 0.03, wander) * (0.25 + 0.75 * reach) + 0.4 * reach * reach;
      const c = mix(cream, red, clamp(vein));
      out[0] = c[0] * round * 0.86;
      out[1] = c[1] * round * 0.86;
      out[2] = c[2] * round * 0.86;
    };

    const tick = Math.floor(t * 14);
    for (let row = 0; row < rows; row++) {
      const y = (grid.top + (row + 0.5) * ch - midY) / unit;
      let shift = 0;
      if (storm > 0) {
        const band = Math.floor(row / (1 + Math.floor(hash(tick, 5) * 4)));
        shift = hash(band, tick) < 0.55 * storm ? (hash(band, tick + 7) - 0.5) * 0.7 * storm : 0;
      }
      if (y < -0.85 || y > 0.6) continue;
      for (let col = 0; col < cols; col++) {
        const x = (grid.left + (col + 0.5) * cw - midX) / unit - shift;
        look(x, y);
        let [r, g, b] = out;
        let solid = out[3];
        if (storm > 0) {
          // The three colors drift apart.
          look(x + 0.035 * storm, y);
          g = lerp(g, out[1], 0.9);
          solid = Math.max(solid, out[3]);
          look(x - 0.035 * storm, y);
          b = lerp(b, out[2], 0.9);
          solid = Math.max(solid, out[3]);
        }
        if (storm > 0.2 && !solid && shift !== 0 && Math.abs(x) < 1.4 && hash(row, tick) < 0.3) {
          r = red[0] * 0.4 * storm;
          g = red[1] * 0.4 * storm;
          b = red[2] * 0.4 * storm;
          solid = 1;
        }
        if (solid) grid.over(col, row, Math.min(255, r), Math.min(255, g), Math.min(255, b));
      }
    }

    // The ring that runs outward when the iris changes.
    if (since < 1.3 && since < t) {
      const wide = 0.4 + since * 1.3;
      const force = (1 - since / 1.3) ** 2;
      const count = Math.round((wide * unit * TAU) / cw);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU;
        const col = Math.floor((midX + (s.x + Math.cos(a) * wide) * unit - grid.left) / cw);
        const row = Math.floor((midY + (s.y + Math.sin(a) * wide) * unit - grid.top) / ch);
        if (hash(i, tick) < 0.8) grid.behind(col, row, red[0] * force, red[1] * force, red[2] * force);
      }
    }

    if (tears) {
      DROPS.forEach((x, i) => {
        const life = (t * (0.07 + 0.03 * hash(i, 1)) + hash(i, 2)) % 1;
        const lower = 0.33 * lerp(1, open, 0.75) * (1 - Math.abs(x) ** 2.1) ** 1.05 + 0.02 + 0.03 * x;
        const length = (0.12 + 0.42 * hash(i, 4)) * smooth(0, 0.7, life);
        const fade = smooth(1, 0.82, life);
        const steps = Math.ceil((length * unit) / ch);
        for (let k = 0; k <= steps; k++) {
          const down = k / Math.max(1, steps);
          const wobble = 0.018 * Math.sin(down * 5 + i * 2);
          const col = Math.floor((midX + (x + wobble) * unit - grid.left) / cw);
          const row = Math.floor((midY + (lower + length * down) * unit - grid.top) / ch);
          const tip = k === steps;
          const q = fade * (tip ? 1 : 0.2 + 0.4 * down);
          grid.behind(col, row, red[0] * q, red[1] * q, red[2] * q, tip ? 64 : 0);
          if (tip) {
            grid.behind(col - 1, row, red[0] * q * 0.7, red[1] * q * 0.7, red[2] * q * 0.7, 40);
            grid.behind(col + 1, row, red[0] * q * 0.7, red[1] * q * 0.7, red[2] * q * 0.7, 41);
          }
        }
      });
    }
    grid.halo(midX + s.x * unit, midY + s.y * unit, unit * 0.62, red, 0.16 * open);
    grid.flush(frame, { glow, ramp: '.:-=+itfLCGX08#@' });
  };

  const ref = useAsciiCanvas(draw, { cellSize });

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label="An eye that follows the pointer"
      onPointerDown={() => {
        if (!interactive) return;
        const s = state.current;
        s.clicks = [...s.clicks.filter((at) => s.now - at < 1.2), s.now];
        s.before = s.stage;
        s.stage = (s.stage + 1) % STAGES.length;
        s.changed = s.now;
        if (s.clicks.length >= 4) {
          s.storm = s.now;
          s.clicks = [];
        }
      }}
      className={className}
      style={{ ...asciiCanvasStyle, ...style }}
    />
  );
}
