'use client';

import { useRef, type CSSProperties } from 'react';
import { Glow, TAU, clamp, hash, lerp, mix, noise, prefersStill, rgb, smooth, wordInk, type Rgb } from './ascii-glow';
import { asciiCanvasStyle, useAsciiCanvas, type AsciiFrame } from './use-ascii-canvas';

export type AsciiSleighProps = {
  cellSize?: number;
  speed?: number;
  /** Words that are typed into the snow. Leave it empty for none. */
  message?: string;
  /** Amount of falling snow. */
  snow?: number;
  /** Color of the tree. */
  needles?: string;
  /** Color of the sleigh and the coat. */
  coat?: string;
  /** Color of the dust, the star and the message. */
  dust?: string;
  /** Strength of the light around the characters. */
  glow?: number;
  /** Tell the story again when it ends. Turn it off to stay on the last scene. */
  loop?: boolean;
  /** Turn the tree with the pointer and start the story again on a click. */
  interactive?: boolean;
  className?: string;
  style?: CSSProperties;
};

/** The running order, in seconds. */
const OUT = [0.6, 5.6];
const TREE_AT = 4.4;
const GARLAND_AT = 7.6;
const BACK = [9, 13.4];
const SANTA_AT = 13.4;
const LAUGH_AT = 14.7;
const WORDS_AT = 15.6;
const REST = 21;
const MELT = 23.5;
const END = 26.5;

const WHITE: Rgb = [246, 246, 255];
const BULBS: Rgb[] = [[255, 92, 92], [255, 206, 84], [104, 176, 255], [255, 130, 216], [255, 244, 214]];

/** Everything is woven out of its own word. The order is the number a shape is marked with. */
const WORDS = ['', 'DASHERDANCERPRANCERVIXENCOMETCUPID', 'YyYY', 'HOHOHO', 'MERRYCHRISTMAS', 'GIFT', '=', '&%@', '#', 'o'] as const;
const PLAIN = 0;
const DEER = 1;
const ANTLER = 2;
const COAT = 3;
const FUR = 4;
const GIFT = 5;
const GOLD = 6;
const FLUFF = 7;
const DARK = 8;
const SNOW = 'SNOW*~.SNO-W.:*~';
const TREE = 'MERRYCHRISTMAS';

/** The skirts of the tree from the ground up: height of the hem and half the width there. */
const SKIRTS = [[0.085, 0.5], [0.335, 0.385], [0.565, 0.275], [0.765, 0.175]];
const TIP = 1.03;

/** Half the width of one skirt at a height. */
function width(skirt: number, y: number) {
  const [hem, wide] = SKIRTS[skirt];
  const next = SKIRTS[skirt + 1];
  if (!next) return wide * (1 - (y - hem) / (TIP - hem));
  return lerp(wide, next[1] * 0.6, (y - hem) / (next[0] + 0.05 - hem));
}

/** The outer surface at a height, for things that hang on the tree. */
function outside(y: number) {
  let skirt = 0;
  while (skirt < 3 && y > SKIRTS[skirt + 1][0]) skirt++;
  return width(skirt, y);
}

/** Draws in color, or in word numbers on the second pass. Shapes can be shaded from light to dark. */
class Pen {
  constructor(private c: CanvasRenderingContext2D, private ids: boolean) {}

  private ink(color: string, word: number, box?: [number, number, number, number]) {
    if (this.ids) return wordInk(word);
    if (!box) return color;
    const [x, y, rx, ry] = box;
    const base = rgb(color);
    const tone = (value: Rgb) => `rgb(${value.map(Math.round).join(' ')})`;
    const r = Math.max(rx, ry);
    const fade = this.c.createRadialGradient(x - rx * 0.35, y - ry * 0.45, r * 0.1, x, y, r * 1.25);
    fade.addColorStop(0, tone(mix(base, [255, 255, 255], 0.22)));
    fade.addColorStop(0.45, color);
    fade.addColorStop(1, tone(mix(base, [20, 0, 24], 0.55)));
    return fade;
  }

  blob(color: string, word: number, x: number, y: number, rx: number, ry: number, turn = 0) {
    this.c.fillStyle = this.ink(color, word, [x, y, rx, ry]);
    this.c.beginPath();
    this.c.ellipse(x, y, rx, ry, turn, 0, TAU);
    this.c.fill();
  }

  line(color: string, word: number, wide: number, ...points: number[]) {
    this.c.strokeStyle = this.ink(color, word);
    this.c.lineWidth = wide;
    this.c.lineCap = 'round';
    this.c.lineJoin = 'round';
    this.c.beginPath();
    this.c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) this.c.lineTo(points[i], points[i + 1]);
    this.c.stroke();
  }

  box(color: string, word: number, x: number, y: number, wide: number, tall: number) {
    this.c.fillStyle = this.ink(color, word, [x + wide / 2, y + tall / 2, wide * 0.6, tall * 0.6]);
    this.c.fillRect(x, y, wide, tall);
  }

  /** A closed curve. Six numbers a step: two control points and the end. */
  shape(color: string, word: number, box: [number, number, number, number], x: number, y: number, ...curves: number[]) {
    this.c.fillStyle = this.ink(color, word, box);
    this.c.beginPath();
    this.c.moveTo(x, y);
    for (let i = 0; i < curves.length; i += 6) {
      this.c.bezierCurveTo(curves[i], curves[i + 1], curves[i + 2], curves[i + 3], curves[i + 4], curves[i + 5]);
    }
    this.c.fill();
  }

  at(x: number, y: number, scaleX: number, scaleY: number, turn: number, fill: () => void) {
    this.c.save();
    this.c.translate(x, y);
    this.c.rotate(turn);
    this.c.scale(scaleX, scaleY);
    fill();
    this.c.restore();
  }
}

/** A galloping reindeer that faces right. */
function reindeer(p: Pen, phase: number, lead: boolean) {
  const fur = '#e09a52';
  const far = '#8f5a2c';
  const horn = '#fff0c8';
  const kick = Math.sin(phase);
  const swing = Math.cos(phase);
  // The two legs on the far side are darker.
  p.line(far, DEER, 0.11, -0.34, 0.08, -0.44 - 0.12 * swing, 0.32, -0.6 - 0.16 * swing, 0.54);
  p.line(far, DEER, 0.11, 0.32, 0.08, 0.48 + 0.12 * swing, 0.26, 0.52 + 0.2 * swing, 0.5);
  p.line(fur, DEER, 0.12, -0.32, 0.08, -0.38 + 0.14 * kick, 0.34, -0.54 + 0.24 * kick, 0.58);
  p.line(fur, DEER, 0.12, 0.3, 0.08, 0.42 - 0.14 * kick, 0.3, 0.6 - 0.22 * kick, 0.5);
  p.blob(fur, DEER, 0, -0.03, 0.5, 0.215, -0.06);
  p.blob('#fff3dc', FLUFF, -0.5, -0.14, 0.1, 0.085);
  p.shape(fur, DEER, [0.5, -0.3, 0.3, 0.4], 0.24, -0.12, 0.34, -0.3, 0.4, -0.5, 0.46, -0.62, 0.56, -0.66, 0.66, -0.56, 0.66, -0.46, 0.6, -0.26, 0.56, -0.04, 0.4, 0.12);
  p.shape(fur, DEER, [0.66, -0.54, 0.24, 0.14], 0.46, -0.64, 0.6, -0.76, 0.76, -0.62, 0.92, -0.52, 0.96, -0.4, 0.8, -0.38, 0.58, -0.44);
  p.line(fur, DEER, 0.07, 0.48, -0.64, 0.34, -0.7);
  p.line(horn, ANTLER, 0.065, 0.55, -0.68, 0.48, -0.92, 0.58, -1.16);
  p.line(horn, ANTLER, 0.065, 0.49, -0.9, 0.32, -1.08);
  p.line(horn, ANTLER, 0.065, 0.5, -0.82, 0.68, -0.96, 0.74, -1.12);
  p.line('#ff4a4a', COAT, 0.09, 0.34, -0.3, 0.6, -0.2);
  p.line('#ffd75e', GOLD, 0.07, -0.06, -0.24, 0.02, 0.17);
  p.blob(lead ? '#ff2a5a' : '#3a2214', lead ? DARK : PLAIN, 0.92, -0.47, lead ? 0.1 : 0.055, lead ? 0.1 : 0.055);
}

/** The sleigh with its driver and a full sack, facing right. */
function sleigh(p: Pen, coat: string, wave: number) {
  // Presents look out of the sack.
  p.box('#5b9dff', GIFT, -0.88, -1.2, 0.3, 0.34);
  p.box('#ffcf4a', GIFT, -0.6, -1.3, 0.28, 0.36);
  p.shape('#2fc46d', GIFT, [-0.55, -0.6, 0.45, 0.5], -0.95, -0.28, -1.12, -0.7, -0.98, -0.98, -0.7, -0.98, -0.4, -1.04, -0.16, -0.86, -0.14, -0.28);
  p.line('#ffe08a', GOLD, 0.07, -0.86, -0.94, -0.34, -0.96);
  // The driver.
  p.shape(coat, COAT, [0.14, -0.5, 0.32, 0.4], -0.16, -0.2, -0.2, -0.6, -0.08, -0.82, 0.14, -0.82, 0.38, -0.8, 0.5, -0.5, 0.44, -0.2);
  p.line(coat, COAT, 0.17, 0.26, -0.66, 0.5, -0.64, 0.66, -0.84 - 0.12 * wave);
  p.blob('#ffffff', FLUFF, 0.68, -0.92 - 0.12 * wave, 0.09, 0.09);
  p.blob('#ffc79c', PLAIN, 0.22, -0.98, 0.16, 0.15);
  p.shape('#ffffff', FLUFF, [0.26, -0.8, 0.24, 0.24], 0.04, -1, 0.06, -0.7, 0.16, -0.52, 0.34, -0.54, 0.52, -0.6, 0.48, -0.86, 0.4, -0.94);
  p.shape(coat, COAT, [0.08, -1.2, 0.26, 0.2], 0.04, -1.1, -0.02, -1.42, -0.24, -1.44, -0.4, -1.26, -0.2, -1.3, -0.12, -1.2, 0.04, -1.1);
  p.shape(coat, COAT, [0.16, -1.2, 0.24, 0.2], 0.02, -1.08, -0.02, -1.4, 0.3, -1.42, 0.4, -1.1);
  p.line('#ffffff', FLUFF, 0.1, 0.03, -1.1, 0.4, -1.12);
  p.blob('#ffffff', FLUFF, -0.42, -1.24, 0.09, 0.09);
  // The body curls up at both ends.
  p.shape(coat, COAT, [-0.1, -0.1, 0.95, 0.42], -1.1, -0.62, -1, -0.34, -0.7, -0.32, -0.3, -0.32, 0.2, -0.32, 0.5, -0.34, 0.62, -0.62, 0.72, -0.8, 0.98, -0.72, 0.9, -0.5, 0.86, -0.1, 0.72, 0.18, 0.36, 0.2, 0, 0.22, -0.4, 0.22, -0.66, 0.2, -1.04, 0.14, -1.12, -0.24, -1.1, -0.62);
  p.line('#ffd75e', GOLD, 0.075, -1.05, -0.5, -0.86, -0.3, -0.3, -0.27, 0.3, -0.28, 0.56, -0.44, 0.7, -0.66);
  p.line('#ffd75e', GOLD, 0.06, -0.78, 0.04, -0.2, 0.08, 0.5, 0.02);
  p.line('#ffd75e', GOLD, 0.08, -1.05, 0.44, 0.7, 0.44, 0.96, 0.32, 1.02, 0.12);
  p.line('#e0a83c', GOLD, 0.075, -0.6, 0.2, -0.66, 0.42);
  p.line('#e0a83c', GOLD, 0.075, 0.34, 0.2, 0.4, 0.42);
}

/** Santa in the snow. One unit is his height and his feet are at the origin. */
function santa(p: Pen, coat: string, wave: number, laugh: number) {
  const fur = '#fff6ea';
  const shadow = '#6e0f22';
  const boot = '#7a4a34';
  for (const side of [-1, 1]) {
    p.blob(boot, FUR, side * 0.115, -0.035, 0.1, 0.045);
    p.box(boot, FUR, side * 0.1 - 0.058, -0.15, 0.116, 0.12);
    p.box(coat, COAT, side * 0.095 - 0.068, -0.29, 0.136, 0.13);
    p.line(fur, FUR, 0.045, side * 0.1 - 0.06, -0.158, side * 0.1 + 0.06, -0.158);
  }
  const lift = 0.012 * laugh;
  // The far arm waves.
  const handX = 0.37 + 0.05 * wave;
  p.line(coat, COAT, 0.13, 0.17, -0.6 - lift, 0.32, -0.56 - lift, handX - 0.01, -0.7 - lift);
  p.line(fur, FUR, 0.055, handX - 0.065, -0.735 - lift, handX + 0.065, -0.725 - lift);
  p.blob(coat, COAT, handX + 0.005, -0.815 - lift, 0.062, 0.07);
  p.line(coat, COAT, 0.04, handX - 0.03, -0.79 - lift, handX - 0.085, -0.83 - lift);
  // The coat is wide at the hem and round over the belly.
  p.shape(coat, COAT, [-0.02, -0.46, 0.31, 0.27], -0.13, -0.69 - lift, -0.26, -0.62 - lift, -0.31, -0.42, -0.29, -0.25, -0.1, -0.21, 0.1, -0.21, 0.29, -0.25, 0.31, -0.42, 0.26, -0.62 - lift, 0.13, -0.69 - lift);
  p.line(fur, FUR, 0.062, 0.035, -0.56, 0.05, -0.42, 0.045, -0.26);
  p.line('#7a4526', DARK, 0.06, -0.283, -0.395, -0.1, -0.366, 0.1, -0.366, 0.283, -0.395);
  p.box('#ffd24a', GOLD, -0.025, -0.41, 0.13, 0.088);
  p.box('#3a2018', DARK, 0.012, -0.385, 0.055, 0.038);
  p.line(fur, FUR, 0.07, -0.285, -0.255, -0.1, -0.225, 0.1, -0.225, 0.285, -0.255);
  // The near arm rests on the belly, with a dark line that keeps it apart from the coat.
  p.line(shadow, COAT, 0.155, -0.2, -0.59 - lift, -0.285, -0.47, -0.17, -0.435);
  p.line(coat, COAT, 0.12, -0.205, -0.595 - lift, -0.29, -0.475, -0.18, -0.445);
  p.line(fur, FUR, 0.052, -0.165, -0.5, -0.145, -0.4);
  p.blob(coat, COAT, -0.095, -0.45, 0.056, 0.05);
  // The head: beard first, then the face in it.
  p.shape(fur, FUR, [-0.01, -0.68, 0.17, 0.19], -0.145, -0.8 - lift, -0.2, -0.62, -0.1, -0.5, 0.015, -0.485, 0.13, -0.5, 0.2, -0.62, 0.145, -0.8 - lift);
  p.blob('#ffbf92', PLAIN, 0, -0.785 - lift, 0.108, 0.068);
  p.blob('#ff8d78', PLAIN, -0.066, -0.757 - lift, 0.03, 0.022);
  p.blob('#ff8d78', PLAIN, 0.066, -0.757 - lift, 0.03, 0.022);
  p.line('#180c14', PLAIN, 0.036, -0.045, -0.808 - lift, -0.045, -0.785 - lift);
  p.line('#180c14', PLAIN, 0.036, 0.045, -0.808 - lift, 0.045, -0.785 - lift);
  p.blob('#a02535', PLAIN, 0.004, -0.672 - lift, 0.036, 0.012 + 0.024 * laugh);
  p.blob('#ffffff', FUR, -0.05, -0.715 - lift, 0.062, 0.028, 0.25);
  p.blob('#ffffff', FUR, 0.058, -0.715 - lift, 0.062, 0.028, -0.25);
  p.blob('#ff6a58', PLAIN, 0.003, -0.752 - lift, 0.028, 0.024);
  // The hat falls to one side.
  p.shape(coat, COAT, [-0.01, -0.95, 0.19, 0.12], -0.128, -0.86 - lift, -0.12, -1 - lift, -0.02, -1.045 - lift, 0.07, -1.02 - lift, 0.17, -0.99 - lift, 0.22, -0.92 - lift, 0.222, -0.83 - lift, 0.18, -0.9 - lift, 0.15, -0.9 - lift, 0.128, -0.86 - lift);
  p.line(fur, FUR, 0.062, -0.125, -0.862 - lift, 0, -0.876 - lift, 0.125, -0.862 - lift);
  p.blob(fur, FLUFF, 0.225, -0.815 - lift, 0.045, 0.042);
}

/** Santa crosses the moon, his dust becomes a tree, and on the way back he brings the presents. */
export default function AsciiSleigh({
  cellSize = 5,
  speed = 1,
  message = 'MERRY CHRISTMAS',
  snow = 1,
  needles = '#2fd17c',
  coat = '#e5283a',
  dust = '#ffdc8a',
  glow = 1,
  loop = true,
  interactive = true,
  className,
  style,
}: AsciiSleighProps) {
  const state = useRef({ grid: null as Glow | null, clock: null as number | null, still: false, spin: 0, turn: 0 });

  const draw = (frame: AsciiFrame) => {
    const s = state.current;
    const grid = (s.grid ??= new Glow());
    const { ctx, cols, rows, cellWidth: cw, cellHeight: ch, width: wide, height, pointer, time } = frame;
    const delta = Math.min(frame.delta, 0.1);
    if (s.clock === null) {
      s.still = prefersStill();
      s.clock = s.still ? REST - 1 : 0;
    }
    if (!s.still) s.clock += delta * speed;
    s.clock = loop ? s.clock % END : Math.min(s.clock, REST);
    const t = s.clock;
    s.spin += delta * speed * 0.55;
    s.turn += ((interactive && pointer.active ? (pointer.x / wide - 0.5) * 3 : 0) - s.turn) * Math.min(1, delta * 4);
    const yaw = s.spin + s.turn;

    const gold = rgb(dust);
    const green = rgb(needles);
    const words = message.trim();
    // One unit is the height of the tree.
    const unit = Math.min(height * 0.61, wide * 0.54);
    const ground = height * (words ? 0.84 : 0.9);
    const midX = wide / 2 - unit * 0.36;
    const moonR = unit * 0.25;
    const moonX = Math.min(wide - moonR * 1.25, midX + unit * 1.3);
    const moonY = Math.max(moonR * 1.12, ground - unit * 1.32);
    const santaX = midX + unit * 0.88;
    const seen = smooth(0, 1, t) * (1 - smooth(END - 0.7, END, t));
    const melt = smooth(MELT, END - 0.8, t);
    const kept = (col: number, row: number) => (melt > 0 && hash(col, row * 3 + 1) < melt * 1.05 ? -1 : 1);

    grid.begin(frame);
    const colOf = (x: number) => Math.floor((x - grid.left) / cw);
    const rowOf = (y: number) => Math.floor((y - grid.top) / ch);

    /** The sleigh flies in a shallow arc, first from left to right and later back again. */
    const span = wide / 2 + unit * 1.05;
    const flight = (k: number, back: boolean) => {
      const x = wide / 2 + (back ? 1 : -1) * lerp(span, -span, k);
      const bow = ((x - wide / 2) / span) ** 2;
      return [x, Math.max(unit * 0.3, moonY + unit * (back ? -0.07 : 0.02)) + bow * unit * 0.13 + unit * 0.012 * Math.sin(k * 26)];
    };

    // The sky and the moon.
    const starAt = lerp(BACK[0], BACK[1], (span + wide / 2 - midX) / (2 * span));
    const landed = smooth(starAt + 0.6, starAt + 1.6, t) * (1 - melt);
    for (let row = 0; row < rows; row++) {
      const y = grid.top + (row + 0.5) * ch;
      for (let col = 0; col < cols; col++) {
        const x = grid.left + (col + 0.5) * cw;
        const h = hash(col, row);
        const ux = (x - midX) / unit;
        const crest = ground - unit * (0.015 + 0.05 * noise(ux * 2.1 + 20, 1) + 0.025 * noise(ux * 7 + 50, 4));
        if (y > crest) {
          // Snow, with a bright edge and warm light around the tree.
          const deep = (y - crest) / unit;
          const edge = Math.exp(-deep * 30);
          const warm = landed * Math.exp(-ux * ux * 2.4 - (((y - ground) / unit) * 7) ** 2);
          const grain = noise(ux * 26 + 30, row * 0.8);
          const q = (0.2 + 0.22 * grain + 0.62 * edge) * seen * (h < 0.12 ? 0.45 : 1);
          grid.over(col, row, 128 * q + gold[0] * 0.4 * warm, 158 * q + gold[1] * 0.34 * warm, 255 * q + gold[2] * 0.16 * warm, SNOW.charCodeAt((col + row * 7 + Math.floor(h * 3)) % SNOW.length));
          continue;
        }
        const mx = (x - moonX) / moonR;
        const my = (y - moonY) / moonR;
        const d = Math.hypot(mx, my);
        if (d < 1) {
          const seas = smooth(0.44, 0.62, noise(mx * 1.9 + 12.4, my * 1.9 + 31.2));
          const pits = smooth(0.66, 0.8, noise(mx * 6 + 3, my * 6 + 9));
          const q = (0.94 - 0.36 * seas - 0.18 * pits) * (0.78 + 0.22 * Math.sqrt(1 - d * d)) * seen;
          grid.over(col, row, 255 * q, 240 * q, 202 * q, '.:=+*##'.charCodeAt(Math.min(6, Math.floor(q * 7))));
        } else if (h > 0.982) {
          const q = (0.3 + 0.7 * Math.abs(Math.sin(time * 0.9 + h * 4000)) ** 2) * (h > 0.994 ? 250 : 170) * seen;
          grid.over(col, row, q * 0.94, q * 0.96, q, h > 0.994 ? 43 : 46);
        }
      }
    }
    grid.halo(moonX, moonY, moonR * 2.3, [255, 236, 190], 0.2 * seen);

    // The tree is one solid surface. Its letters are pinned to it, so they travel around as it turns.
    const built = (t - TREE_AT) / 3.2;
    if (built > 0) {
      const fromRow = Math.max(0, rowOf(ground - unit * TIP) - 1);
      for (let row = fromRow; row <= Math.min(rows - 1, rowOf(ground + unit * 0.02)); row++) {
        const y = (ground - (grid.top + (row + 0.5) * ch)) / unit;
        for (let col = Math.max(0, colOf(midX - unit * 0.55)); col <= Math.min(cols - 1, colOf(midX + unit * 0.55)); col++) {
          const x = (grid.left + (col + 0.5) * cw - midX) / unit;
          if (kept(col, row) < 0) continue;
          const h = hash(col, row);
          let skirt = 3;
          let across = 2;
          let hang = 0;
          for (; skirt >= 0; skirt--) {
            const [hem, broad] = SKIRTS[skirt];
            // A skirt ends a little above the hem of the next one.
            if (skirt < 3 && y > SKIRTS[skirt + 1][0] + 0.03) continue;
            const v = x / broad;
            if (Math.abs(v) >= 1.04) continue;
            // The hem is a ring seen from a little above, with a ragged edge.
            const a = Math.asin(Math.max(-1, Math.min(1, v))) - yaw;
            hang = hem - 0.032 * Math.sqrt(Math.max(0, 1 - v * v)) + 0.014 * Math.sin(a * 11 + skirt * 2);
            const half = width(skirt, Math.max(y, hem)) * (1 + 0.05 * (hash(row, skirt) - 0.5));
            across = x / half;
            if (y >= hang && y < TIP && Math.abs(across) < 1) break;
          }
          if (skirt < 0) {
            if (Math.abs(x) < 0.052 && y < 0.12 && y > -0.02 && built > 0.02) {
              const q = 0.5 + 0.5 * Math.sqrt(1 - (x / 0.053) ** 2);
              grid.over(col, row, 176 * q, 96 * q, 56 * q, '|H'.charCodeAt((col + row) % 2));
            }
            continue;
          }
          const age = built - y * 0.82;
          if (age < 0 || h > age * 7) continue;
          const a = Math.asin(across);
          const spin = a - yaw;
          const facing = Math.cos(a);
          const above = SKIRTS[skirt + 1];
          const boughs = 0.5 + 0.5 * Math.sin(spin * 13 + y * 46 + 2 * noise(spin * 3 + 40, y * 9));
          // Light from the upper left, dark under the skirt above and toward the rim.
          let q = (0.36 + 0.62 * Math.max(0, facing * 0.72 - across * 0.42)) * (0.74 + 0.34 * boughs);
          if (above) q *= 1 - 0.55 * smooth(0.1, 0, above[0] - y);
          const low = y - hang;
          const frost = low < 0.04 + 0.024 * noise(spin * 7 + 30, skirt * 5) ? 0.86 : low < 0.075 && h < 0.25 ? 0.5 : 0;
          let r = green[0] * q * 1.1;
          let g = green[1] * q * 1.1;
          let b = green[2] * q * 1.1;
          const cold = 0.62 + 0.4 * facing;
          r = lerp(r, 214 * cold, frost);
          g = lerp(g, 236 * cold, frost);
          b = lerp(b, 238 * cold, frost);
          // New parts are still bright from the dust they are made of.
          const fresh = Math.exp(-age * 9);
          r = lerp(r, 255, fresh);
          g = lerp(g, 250, fresh);
          b = lerp(b, 225, fresh);
          const letter = Math.floor(((spin % TAU) + TAU) * 22 + row * 5) % TREE.length;
          grid.over(col, row, r, g, b, TREE.charCodeAt(letter));
        }
      }
    }

    /** A place on the tree in cells. The last number is how much it faces the viewer. */
    const hangAt = (y: number, angle: number) => {
      const a = angle + yaw;
      const r = outside(y) * 0.99;
      return [colOf(midX + Math.sin(a) * r * unit), rowOf(ground - (y - 0.026 * Math.cos(a)) * unit), Math.cos(a)];
    };
    const bulb = (col: number, row: number, c: Rgb, q: number) => {
      // A white core with colored brackets, and light on the needles around it.
      grid.over(col, row, lerp(c[0], 255, 0.6) * q, lerp(c[1], 255, 0.6) * q, lerp(c[2], 255, 0.6) * q, 64);
      grid.over(col - 1, row, c[0] * q, c[1] * q, c[2] * q, 40);
      grid.over(col + 1, row, c[0] * q, c[1] * q, c[2] * q, 41);
      for (let y = -1; y <= 1; y++) for (let x = -3; x <= 3; x++) grid.shine(col + x, row + y, c[0], c[1], c[2], (0.62 * q) / (1 + Math.abs(x) * 0.7 + Math.abs(y) * 1.4));
    };
    const wound = smooth(GARLAND_AT, GARLAND_AT + 2, t);
    if (wound > 0 && melt < 0.55) {
      const beads = 1100;
      for (let i = 0; i < beads * wound; i++) {
        const u = i / beads;
        const [col, row, facing] = hangAt(0.14 + 0.85 * u, u * TAU * 4.6);
        if (facing > 0.06) grid.over(col, row, 255 * (0.5 + 0.4 * facing), 150 * (0.5 + 0.4 * facing), 70 * (0.5 + 0.4 * facing), i % 3 ? 45 : 126);
      }
      for (let i = 0; i < 58; i++) {
        const u = (i + 0.5) / 58;
        if (u > wound) break;
        const [col, row, facing] = hangAt(0.14 + 0.85 * u, u * TAU * 4.6);
        if (facing < 0.1) continue;
        const flash = 2 * Math.exp(-(wound - u) * 14);
        bulb(col, row, BULBS[i % 5], 0.72 + 0.34 * Math.sin(time * 2.6 + i * 1.7) + flash * 0.3);
      }
      // Glass balls between the turns of the garland.
      for (let i = 0; i < 20; i++) {
        const pop = clamp((t - GARLAND_AT - 1 - i * 0.07) / 0.3);
        if (pop <= 0) continue;
        const y = 0.17 + 0.68 * ((i * 0.618) % 1);
        const [col, row, facing] = hangAt(y, i * 2.4);
        if (facing < 0.2) continue;
        const c = BULBS[(i * 3) % 4];
        const rx = Math.max(1, Math.round((unit * 0.021 * pop) / cw));
        const ry = Math.max(1, Math.round((unit * 0.019 * pop) / ch));
        for (let dy = -ry; dy <= ry; dy++) {
          for (let dx = -rx; dx <= rx; dx++) {
            const m = Math.hypot(dx / (rx + 0.4), dy / (ry + 0.4));
            if (m > 1) continue;
            const q = 0.55 + 0.5 * (1 - m) - 0.16 * (dx / rx + dy / ry);
            const spark = dx < 0 && dy < 0 ? 70 : 0;
            grid.over(col + dx, row + dy, c[0] * q + spark, c[1] * q + spark, c[2] * q + spark, 79);
          }
        }
      }
    }

    // Presents and Santa stand in the snow in front of the tree.
    const starAge = t - starAt;
    grid.draw((c, ids) => {
      const p = new Pen(c, ids);
      const gifts: [number, number, number, string, string][] = [
        [-0.42, 0.19, 0.17, '#f0383f', '#ffe07a'], [-0.22, 0.15, 0.115, '#5a94ff', '#ffffff'], [-0.03, 0.16, 0.1, '#ff6f91', '#fff0c0'],
        [0.17, 0.155, 0.145, '#b266ff', '#ffe07a'], [0.37, 0.18, 0.185, '#ffb52e', '#ff4a4a'],
      ];
      for (const [x, broad, tall, paper, ribbon] of gifts) {
        // Each one leaves the sleigh as it passes overhead.
        const from = lerp(BACK[0], BACK[1], (span + wide / 2 - midX - x * unit) / (2 * span)) + 0.15;
        const age = t - from;
        if (age < 0) continue;
        const fall = clamp(age / 0.85);
        const after = age - 0.85;
        const hop = after > 0 ? 0.06 * Math.abs(Math.sin(after * 8)) * Math.exp(-after * 4.5) : 0;
        const squash = after > 0 ? 1 - 0.22 * Math.exp(-after * 9) : 1;
        p.at(midX + x * unit, lerp(flight(0.5, true)[1], ground + unit * 0.055, fall ** 2) - hop * unit, unit / squash, unit * squash, (1 - fall) * (x > 0 ? 1.4 : -1.4), () => {
          p.box(paper, GIFT, -broad / 2, -tall, broad, tall);
          p.line(ribbon, GOLD, 0.017, -broad / 2, -tall * 0.5, broad / 2, -tall * 0.5);
          p.line(ribbon, GOLD, 0.02, 0, -tall, 0, 0);
          p.blob(ribbon, PLAIN, -0.03, -tall - 0.014, 0.032, 0.018, 0.45);
          p.blob(ribbon, PLAIN, 0.03, -tall - 0.014, 0.032, 0.018, -0.45);
        });
      }
    }, { words: WORDS, shift: colOf(midX), shade: kept });

    // Santa builds up from his boots, out of the snow that swirls around him.
    const risen = clamp((t - SANTA_AT) / 1.3);
    if (risen > 0) {
      const tall = unit * 0.8;
      const floor = ground + unit * 0.05;
      const laugh = t > LAUGH_AT ? Math.abs(Math.sin(t * 7.5)) * (t < LAUGH_AT + 2.4 ? 1 : 0.2) : 0;
      const line = rowOf(floor - tall * 1.08 * risen);
      grid.draw((c, ids) => {
        const p = new Pen(c, ids);
        p.at(santaX, floor, tall, tall, 0, () => santa(p, coat, Math.sin(t * 5) * smooth(LAUGH_AT - 0.4, LAUGH_AT, t), laugh));
      }, { words: WORDS, shift: colOf(santaX), shade: (col, row) => (row < line || kept(col, row) < 0 ? -1 : risen < 1 ? 1 + 1.6 * Math.exp((line - row) * 0.5) : 1) });
      if (risen < 1) {
        for (let i = 0; i < 90; i++) {
          const a = i * 2.4 + t * 7;
          const r = tall * (0.12 + 0.26 * hash(i, 3));
          const q = 160 + 95 * hash(i, 4);
          grid.over(colOf(santaX + Math.cos(a) * r), line - Math.floor(hash(i, 5) * 5) + 1, q, q, q, i % 3 ? 46 : 42);
        }
      }
    }

    // The star drops from the sleigh and sends out rays that turn slowly.
    if (starAge > 0 && melt < 0.5) {
      const fall = clamp(starAge / 0.6);
      const x = midX;
      const y = lerp(flight(0.5, true)[1], ground - unit * 1.05, fall ** 2);
      const flash = starAge > 0.6 ? Math.exp(-(starAge - 0.6) * 2.2) : 0;
      if (fall === 1) {
        for (let arm = 0; arm < 14; arm++) {
          const a = (arm * TAU) / 14 + time * 0.12;
          const long = unit * (0.05 + 0.1 * noise(arm * 3.1, time * 1.3) + 0.22 * flash);
          const sx = Math.cos(a);
          const sy = Math.sin(a);
          const char = Math.abs(sx) > 0.85 ? 45 : Math.abs(sy) > 0.85 ? 124 : sx * sy > 0 ? 92 : 47;
          for (let r = unit * 0.06; r < unit * 0.06 + long; r += cw) {
            const q = 0.85 * (1 - (r - unit * 0.06) / long);
            grid.behind(colOf(x + sx * r), rowOf(y + sy * r), gold[0] * q, gold[1] * q, gold[2] * q, char);
          }
        }
      }
      grid.halo(x, y, unit * (0.2 + 0.25 * flash), gold, 0.5 + 0.9 * flash);
      grid.draw((c) => {
        c.translate(x, y);
        c.rotate((1 - fall) * 5);
        c.fillStyle = '#ffe98f';
        c.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = unit * (i % 2 ? 0.03 : 0.068);
          c.lineTo(Math.sin((i * TAU) / 10) * r, -Math.cos((i * TAU) / 10) * r);
        }
        c.fill();
      });
    }

    // The trail of dust stays in the air for a while. On the first flight it rains down into the tree.
    const sprinkle = (x: number, y: number, q: number, luck: number) => {
      const col = colOf(x);
      const row = rowOf(y);
      const k = Math.min(1.1, q);
      grid.over(col, row, lerp(gold[0], 255, 0.35) * k, lerp(gold[1], 255, 0.35) * k, lerp(gold[2], 255, 0.35) * k, '.o*+'.charCodeAt(Math.floor(luck * 4)));
      grid.shine(col, row, gold[0], gold[1], gold[2], 0.3 * k);
    };
    // Nothing leaves the sleigh before its back end has passed that spot.
    const tail = (unit * 0.2) / (2 * span);
    for (const back of [false, true]) {
      const [from, to] = back ? BACK : OUT;
      const count = back ? 620 : 1300;
      for (let i = 0; i < count; i++) {
        const k = i / count;
        const age = t - lerp(from, to, k + tail);
        const life = (back ? 0.8 : 1.5) + 1.7 * hash(i, 5);
        if (age < 0 || age > life) continue;
        const [x, y] = flight(k, back);
        const loose = 0.03 + 0.05 * Math.min(1, age);
        const px = x + (hash(i, 6) - 0.5) * unit * 0.06;
        const py = y + unit * (0.075 + (hash(i, 7) + hash(i, 8) - 1) * loose + 0.012 * age * age);
        sprinkle(px, py, (1 - (age / life) ** 2) * (0.55 + 0.5 * Math.abs(Math.sin(i * 3 + t * 6))), hash(i, 9));
      }
    }
    for (let i = 0; i < 1000; i++) {
      // Every grain has a place on the tree and arrives when that place is built. It is let go
      // once the sleigh has flown over its starting point, never earlier.
      const start = midX + (hash(i, 14) - 0.5) * unit * 0.9;
      const over = clamp((start - wide / 2 + span) / (2 * span));
      const y = 1 - Math.sqrt(1 - i / 1000);
      const arrive = TREE_AT + 3.2 * 0.82 * y + 0.25 * hash(i, 11);
      const leave = Math.max(lerp(OUT[0], OUT[1], over + tail), arrive - 1.2 - 0.9 * hash(i, 12));
      const k = (t - leave) / (arrive - leave);
      if (k < 0 || k > 1) continue;
      const goal = midX + (hash(i, 13) * 2 - 1) * outside(Math.min(0.98, y + 0.09)) * unit * 0.9;
      const fromY = flight(over, false)[1] + unit * 0.09;
      const e = k * k * (3 - 2 * k);
      const px = lerp(start, goal, e) + Math.sin(k * 7 + i) * unit * 0.035 * (1 - k);
      sprinkle(px, lerp(fromY, ground - unit * Math.max(0.05, y), k ** 1.4), 0.55 + 0.6 * k, hash(i, 9));
    }

    // The sleigh. In front of the moon it turns into a black silhouette.
    for (const back of [false, true]) {
      const [from, to] = back ? BACK : OUT;
      if (t < from || t > to) continue;
      const k = (t - from) / (to - from);
      const [x, y] = flight(k, back);
      const [nx, ny] = flight(k + 0.01, back);
      const scale = unit * 0.172;
      grid.draw((c, ids) => {
        const p = new Pen(c, ids);
        p.at(x, y, back ? -scale : scale, scale, Math.atan2(ny - y, Math.abs(nx - x)) * (back ? -0.7 : 0.7), () => {
          p.line('#ffcf6a', GOLD, 0.05, 0.8, -0.3, 1.8, -0.1, 3.6, -0.12);
          for (let deer = 0; deer < 2; deer++) {
            p.at(1.98 + deer * 1.56, 0.04 + 0.06 * Math.sin(t * 8 + deer * 1.5), 1, 1, 0.05 * Math.sin(t * 8 + deer), () => reindeer(p, t * 11 + deer * 1.7, deer === 1));
          }
          sleigh(p, coat, Math.sin(t * 7));
        });
      }, {
        words: WORDS,
        shift: colOf(x),
        shade: (col, row) => (Math.hypot(grid.left + (col + 0.5) * cw - moonX, grid.top + (row + 0.5) * ch - moonY) < moonR ? 0.02 : 1.12),
      });
    }

    // Falling snow, and much more of it while everything comes apart.
    const flakes = Math.round(cols * rows * (0.0035 * snow + 0.03 * melt * (1 - smooth(END - 0.8, END, t))));
    for (let i = 0; i < flakes; i++) {
      const near = hash(i, 3);
      const row = Math.floor((hash(i, 5) * rows + time * speed * (1.6 + near * 4)) % rows);
      const col = Math.floor((((hash(i, 7) * cols + Math.sin(time * 0.7 + i) * 2) % cols) + cols) % cols);
      const q = (90 + 165 * near) * seen;
      if (near > 0.55) grid.over(col, row, q * 0.95, q * 0.97, q, near > 0.8 ? 42 : 43);
      else grid.behind(col, row, q * 0.92, q * 0.96, q, 46);
    }

    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#04050f');
    sky.addColorStop(clamp(ground / height - 0.04), '#0c1440');
    sky.addColorStop(1, '#0a1233');
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, wide, height);
    ctx.restore();
    grid.flush(frame, { glow: glow * 1.15, ramp: '.,:;=+xoXO08#@' });

    // The two lines of text use letters that are large enough to read.
    const write = (value: string, x: number, y: number, type: number, c: Rgb, alpha: number) => {
      const tone = `rgb(${c.map(Math.round).join(' ')})`;
      ctx.save();
      ctx.font = ctx.font.replace(/^.*?[\d.]+px/, `700 ${type}px`);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = alpha;
      ctx.fillStyle = tone;
      ctx.shadowColor = tone;
      ctx.shadowBlur = type * 0.7 * glow;
      ctx.fillText(value, x, y);
      ctx.restore();
    };
    const text = 1 - smooth(0.1, 0.7, melt);
    if (t > LAUGH_AT && text > 0) {
      ['HO', 'HO', 'HO!'].forEach((ho, i) => {
        const age = t - LAUGH_AT - i * 0.38;
        if (age < 0) return;
        const type = Math.max(12, unit * 0.075) * (1 + 0.5 * Math.exp(-age * 7));
        write(ho, santaX + (i - 1) * unit * 0.15, ground - unit * 0.87 - unit * 0.012 * Math.abs(Math.sin(t * 7.5 + i)), type, [255, 122, 110], text);
      });
    }
    if (words && t > WORDS_AT && text > 0) {
      const type = Math.min(unit * 0.1, (wide * 0.92) / words.length / 0.95);
      [...words].forEach((char, i) => {
        const age = t - WORDS_AT - i * 0.1;
        if (age < 0) return;
        const c = mix(gold, WHITE, clamp(Math.exp(-age * 3) + 0.12 + 0.12 * Math.sin(time * 2 - i * 0.6)));
        write(char, (midX + santaX) / 2 + (i - (words.length - 1) / 2) * type * 0.95, (ground + unit * 0.06 + height) / 2, type, c, text);
      });
    }
  };

  const ref = useAsciiCanvas(draw, { cellSize });

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={`Santa flies past the moon and leaves a decorated tree in the snow${message.trim() ? `, with the words ${message.trim()}` : ''}`}
      onPointerDown={() => {
        if (interactive && !state.current.still) state.current.clock = 0;
      }}
      className={className}
      style={{ ...asciiCanvasStyle, ...style }}
    />
  );
}
