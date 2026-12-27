'use client';

import { useRef, type CSSProperties } from 'react';
import { Glow, clamp, hash, mix, noise, rgb, smooth, type Rgb } from './ascii-glow';
import { asciiCanvasStyle, useAsciiCanvas, type AsciiFrame } from './use-ascii-canvas';

export type AsciiNorthernLightsProps = {
  cellSize?: number;
  speed?: number;
  /** Brightness of the curtains. */
  intensity?: number;
  /** Color of the wide curtain. */
  first?: string;
  /** Color of the folded curtain. */
  second?: string;
  /** Color the folded curtain turns to at its lower edge. */
  third?: string;
  /** Strength of the light around the characters. */
  glow?: number;
  /** Draw the mountains and the lake that mirrors the sky. */
  lake?: boolean;
  /** Pull the curtains toward the pointer. */
  interactive?: boolean;
  className?: string;
  style?: CSSProperties;
};

/** Height of the mountains above the water, as a part of the canvas height. */
const ridge = (x: number) => 0.035 + 0.1 * noise(x * 3.1 + 7, 2) + 0.05 * noise(x * 9 + 3, 5) + 0.015 * noise(x * 31, 9);

/** Folded curtains of light over a mountain lake. */
export default function AsciiNorthernLights({
  cellSize = 8,
  speed = 1,
  intensity = 1,
  first = '#2ff5a8',
  second = '#6f7bff',
  third = '#ff4fa3',
  glow = 1,
  lake = true,
  interactive = true,
  className,
  style,
}: AsciiNorthernLightsProps) {
  const state = useRef({ grid: null as Glow | null, sky: new Float32Array(0), pull: 0, at: 0.5 });

  const draw = (frame: AsciiFrame) => {
    const s = state.current;
    const grid = (s.grid ??= new Glow());
    const { cols, rows, width, height, pointer } = frame;
    const t = frame.time * speed;
    const ease = Math.min(1, frame.delta * 3);
    const near = interactive && pointer.active;
    s.pull += ((near ? 1 : 0) - s.pull) * ease;
    if (near) s.at += (pointer.x / width - s.at) * ease;

    grid.begin(frame);
    if (s.sky.length !== cols * rows * 3) s.sky = new Float32Array(cols * rows * 3);
    const { sky } = s;
    sky.fill(0);
    const shore = lake ? Math.floor(rows * 0.76) : rows;
    const aspect = width / height;

    const one = rgb(first);
    const two = rgb(second);
    const three = rgb(third);
    const teal = mix(one, [60, 190, 255], 0.55);
    const ember: Rgb = [255, 190, 90];

    /**
     * One curtain hangs from a curve. Every step along it sends a ray upward, and where the curve
     * folds back the rays pile up, which gives the bright seams.
     */
    const curtain = (
      curve: (u: number, out: number[]) => void,
      tall: number,
      power: number,
      seed: number,
      low: (u: number) => Rgb,
      high: Rgb,
    ) => {
      const steps = Math.round(cols * 2.6);
      const spot = [0, 0];
      const weight = (power * intensity) / 2.6;
      let before = 0;
      for (let i = 0; i < steps; i++) {
        const u = i / steps;
        curve(u, spot);
        // Where the curve runs straight up, many rays share a column, so each one gets weaker.
        const pace = i ? Math.abs(spot[0] - before) * steps : 0.6;
        before = spot[0];
        const thin = Math.min(1, 0.14 + pace * 1.1);
        const bend = s.pull * 0.09 * Math.exp(-(((spot[0] - s.at) / 0.18) ** 2));
        const col = Math.floor((spot[0] + bend * Math.sign(s.at - spot[0] || 1)) * cols);
        if (col < 0 || col >= cols) continue;
        const foot = (spot[1] - bend * 0.6) * rows;
        // Rays of different length and strength wander along the curtain.
        const ray = noise(u * 46 * aspect + t * 0.5, seed) * 0.6 + noise(u * 130 * aspect - t * 0.9, seed + 4) * 0.4;
        const slow = 0.55 + 0.45 * noise(u * 5 - t * 0.22, seed + 9);
        const length = tall * rows * (0.45 + 0.9 * ray) * slow;
        const force = weight * thin * (0.25 + 1.2 * ray * ray) * slow * smooth(0, 0.06, u) * smooth(1, 0.94, u);
        const base = low(u);
        const from = Math.max(0, Math.floor(foot - length * 1.6));
        const to = Math.min(shore - 1, Math.floor(foot + 2));
        for (let row = from; row <= to; row++) {
          const up = (foot - row) / length;
          const value = force * (up < 0 ? Math.exp(-((up * length) ** 2) * 0.8) : Math.exp(-up * 2.1) * smooth(1.6, 0.9, up));
          if (value < 0.004) continue;
          const q = clamp(up * 1.15);
          const o = (row * cols + col) * 3;
          sky[o] += (base[0] + (high[0] - base[0]) * q) * value;
          sky[o + 1] += (base[1] + (high[1] - base[1]) * q) * value;
          sky[o + 2] += (base[2] + (high[2] - base[2]) * q) * value;
        }
      }
    };

    curtain((u, out) => {
      out[0] = -0.08 + 0.72 * u + 0.05 * Math.sin(u * 7 + t * 0.21);
      out[1] = 0.26 + 0.46 * u ** 1.25 + 0.05 * Math.sin(u * 9 - t * 0.33) + 0.02 * Math.sin(u * 23 + t * 0.6);
    }, 0.42, 0.95, 1, () => one, teal);
    curtain((u, out) => {
      out[0] = 0.74 - 0.2 * Math.sin(u * 4.4 + 0.1 + 0.14 * Math.sin(t * 0.23)) + 0.22 * u;
      out[1] = 0.12 + 0.5 * Math.sin(Math.min(1, u * 1.18) * Math.PI * 0.56) + 0.04 * Math.sin(u * 8 + t * 0.41);
    }, 0.36, 0.9, 17, (u) => mix(two, three, smooth(0.25 + 0.2 * Math.sin(t * 0.17), 0.8, u)), two);
    curtain((u, out) => {
      out[0] = 0.5 + 0.62 * u;
      out[1] = 0.66 - 0.2 * u + 0.05 * Math.sin(u * 11 + t * 0.37);
    }, 0.2, 0.6, 31, () => mix(one, two, 0.25), three);
    curtain((u, out) => {
      out[0] = -0.05 + 1.1 * u;
      out[1] = 0.705 + 0.025 * Math.sin(u * 6 + t * 0.2);
    }, 0.07, 0.3, 47, () => mix(one, ember, 0.65), one);

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = ((col + 0.5) / cols) * aspect;
        const h = hash(col, row);
        if (row < shore) {
          if (lake && shore - row < ridge(x) * rows) {
            // The slopes catch a little of the light above them.
            const top = Math.max(0, Math.floor(shore - ridge(x) * rows) - 2);
            const o = (top * cols + col) * 3;
            const edge = clamp(1 - (row - top - 2) / (rows * 0.05));
            const k = 0.08 + 0.3 * edge;
            if (h < 0.8) grid.behind(col, row, 8 + 20 * edge + sky[o] * k, 12 + 26 * edge + sky[o + 1] * k, 22 + 40 * edge + sky[o + 2] * k);
            continue;
          }
          const o = (row * cols + col) * 3;
          const light = Math.max(sky[o], sky[o + 1], sky[o + 2]);
          if (h > 0.986 && light < 130) {
            const q = (0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + h * 3000))) * 210;
            grid.behind(col, row, q, q, q * 1.1, h > 0.996 ? 43 : 46);
          } else if (light > 7) grid.behind(col, row, Math.min(255, sky[o]), Math.min(255, sky[o + 1]), Math.min(255, sky[o + 2]));
          continue;
        }
        // The water repeats the sky upside down, broken up by ripples that widen toward the viewer.
        const deep = (row - shore + 0.5) / (rows - shore);
        const wave = noise(x * 9 + t * 0.2, row * 0.9 - t * 0.7) - 0.5;
        const from = Math.floor(shore - 1 - deep * shore * 0.92);
        const side = Math.max(0, Math.min(cols - 1, Math.round(col + wave * (2 + deep * 16))));
        const mirrored = shore - from < ridge(((side + 0.5) / cols) * aspect) * rows;
        const o = (Math.max(0, from) * cols + side) * 3;
        const k = mirrored ? 0 : (0.5 - 0.22 * deep) * (0.65 + 0.9 * noise(x * 5, row * 1.7 - t * 0.9));
        const r = 5 + sky[o] * k;
        const g = 10 + sky[o + 1] * k;
        const b = 19 + sky[o + 2] * k;
        if (h < 0.86) grid.behind(col, row, Math.min(255, r), Math.min(255, g), Math.min(255, b), Math.max(r, g, b) < 34 ? 45 : 0);
      }
    }
    grid.flush(frame, { glow, ramp: ' .:!1liftYXZ08B@'.trim() });
  };

  const ref = useAsciiCanvas(draw, { cellSize });

  return <canvas ref={ref} role="img" aria-label="Northern lights over a lake" className={className} style={{ ...asciiCanvasStyle, ...style }} />;
}
