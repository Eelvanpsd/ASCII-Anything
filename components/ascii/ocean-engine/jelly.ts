/**
 * AvaxHook: jellyfish drifting through the water.
 *
 * Seen from the side: a bell that contracts in a quick pulse (narrower and taller) and
 * relaxes slowly, with frilly oral arms and long thin tentacles trailing under it. Each
 * contraction pushes it a little way along its axis; between pulses it coasts, slows and
 * sinks, and the current carries it sideways. They rise out of the top of the frame and,
 * a while later, a new one drifts in from the bottom. Drawn translucent by the renderer,
 * into the sharks' cell buffers, under the sharks.
 */
import { TAU, angleDiff, clamp, current, rand } from "./math";

export interface Jelly {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Bell radius at rest, px. */
  r: number;
  /** Pulse clock, 0..1 per beat. */
  pulse: number;
  /** Seconds per beat. */
  period: number;
  /** Axis tilt from straight up, rad (+ leans right). */
  tilt: number;
  tiltAim: number;
  /** Colour variant, index into the renderer's jelly colours. */
  hue: number;
  tentacles: number;
  /** Time it comes back after leaving the frame (0 while it's in the water). */
  returnAt: number;
  /** Tentacle wave clock. */
  wave: number;
}

export const JELLY_HUES = 3;

type Zone = { x: number; y: number; rx: number; ry: number };

/** How much the bell is squeezed (0 relaxed → 1 fully contracted) at a point of the beat. */
export function contraction(p: number) {
  if (p < 0.22) return Math.sin((p / 0.22) * (Math.PI / 2));
  const k = clamp((p - 0.22) / 0.5, 0, 1);
  return 1 - k * k * (3 - 2 * k);
}

/** Bell radius at rest for a frame: big enough that the bell spans several rows of cells. */
const jellySize = (W: number, H: number) => clamp(Math.min(W, H) * 0.055, 24, 48);

function place(j: Jelly, W: number, H: number, zone: Zone, fromBottom: boolean) {
  // Keep clear of the headline: pick an x outside the zone's span when it can.
  let x = rand(0.06, 0.94) * W;
  for (let i = 0; i < 6 && Math.abs(x - W * zone.x) < W * zone.rx * 0.8; i++) x = rand(0.06, 0.94) * W;
  j.x = x;
  j.y = fromBottom ? H + j.r * 4 : rand(0.2, 0.8) * H;
  j.vx = 0;
  j.vy = fromBottom ? -18 : 0;
  j.tilt = rand(-0.25, 0.25);
  j.tiltAim = j.tilt;
  j.pulse = rand(0, 1);
  j.returnAt = 0;
}

export function seedJellies(W: number, H: number, zone: Zone, count: number): Jelly[] {
  const out: Jelly[] = [];
  const base = jellySize(W, H);
  for (let i = 0; i < count; i++) {
    const j: Jelly = {
      id: 700 + i,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      r: base * rand(0.8, 1.25),
      pulse: 0,
      period: rand(2.4, 3.6),
      tilt: 0,
      tiltAim: 0,
      hue: Math.floor(rand(0, JELLY_HUES)),
      tentacles: 6 + Math.floor(rand(0, 4)),
      returnAt: 0,
      wave: rand(0, TAU),
    };
    place(j, W, H, zone, false);
    out.push(j);
  }
  return out;
}

const tmp = { x: 0, y: 0 };

export function stepJellies(list: Jelly[], dt: number, W: number, H: number, zone: Zone, time: number) {
  for (const j of list) {
    if (j.returnAt) {
      if (time < j.returnAt) continue;
      // A new one: new size, colour and beat, drifting up from below.
      j.r = jellySize(W, H) * rand(0.8, 1.25);
      j.hue = Math.floor(rand(0, JELLY_HUES));
      j.period = rand(2.4, 3.6);
      j.tentacles = 6 + Math.floor(rand(0, 4));
      place(j, W, H, zone, true);
      continue;
    }

    const before = j.pulse;
    j.pulse = (j.pulse + dt / j.period) % 1;
    if (j.pulse < before) {
      // A new beat: lean a little somewhere else, mostly upward, away from the headline.
      let aim = rand(-0.35, 0.35);
      const ex = (j.x - W * zone.x) / (W * zone.rx);
      const ey = (j.y - H * zone.y) / (H * zone.ry);
      if (ex * ex + ey * ey < 1.6) aim = clamp(Math.sign(ex || 1) * 0.55, -0.6, 0.6);
      if (j.x < W * 0.05) aim = 0.4;
      if (j.x > W * 0.95) aim = -0.4;
      j.tiltAim = aim;
    }
    j.tilt += angleDiff(j.tilt, j.tiltAim) * Math.min(1, dt * 0.8);
    j.wave += dt * 1.6;

    // Thrust only while the bell squeezes, along its axis (up, tilted).
    if (j.pulse < 0.22) {
      const push = 150 * Math.sin((j.pulse / 0.22) * Math.PI);
      j.vx += Math.sin(j.tilt) * push * dt;
      j.vy -= Math.cos(j.tilt) * push * dt;
    }
    const drag = Math.exp(-dt * 1.4);
    j.vx *= drag;
    j.vy = j.vy * drag + 5 * dt; // sinks slowly between beats
    current(j.x, j.y, time, tmp);
    j.x += (j.vx + tmp.x * 0.25) * dt;
    j.y += (j.vy + tmp.y * 0.25) * dt;

    // Out of the top (tentacles and all): gone for a while.
    if (j.y < -j.r * 5) j.returnAt = time + rand(6, 22);
    if (j.y > H + j.r * 6) j.vy = Math.min(j.vy, -10);
  }
}

/** What a point hits on a jelly: nothing, the bell (bright), its rim, or a tentacle / arm (faint). */
export const JELLY_NONE = 0;
export const JELLY_BELL = 1;
export const JELLY_RIM = 2;
export const JELLY_STRAND = 3;

export type JellyHit = { part: number; shade: number };

/** Samples one jelly at a screen point; `thin` is half a strand's width (about half a cell, so it draws). */
export function sampleJelly(j: Jelly, px: number, py: number, thin: number, out: JellyHit): JellyHit {
  out.part = JELLY_NONE;
  out.shade = 0;
  const c = contraction(j.pulse);
  const w = j.r * (1 - 0.22 * c);
  const h = j.r * (0.78 + 0.28 * c);
  const cos = Math.cos(j.tilt);
  const sin = Math.sin(j.tilt);
  const dx = px - j.x;
  const dy = py - j.y;
  // Body frame: up along the axis (bell top is +up), across to the right.
  const up = dx * sin - dy * cos;
  const across = dx * cos + dy * sin;

  // Bell: the top half of an ellipse, its underside cupped in a little.
  if (up >= -h * 0.12) {
    const e = (across / w) ** 2 + (Math.max(0, up) / h) ** 2;
    const cup = up < 0 ? (-up / (h * 0.12)) * 0.25 : 0;
    if (e <= 1 - cup) {
      const edge = e > 0.72 || up < h * 0.08;
      out.part = edge ? JELLY_RIM : JELLY_BELL;
      // Lit from above: brightest near the crown, dimmer into the bell.
      out.shade = edge ? 0.9 : 0.35 + 0.45 * clamp(up / h, 0, 1);
      return out;
    }
    if (up > 0) return out;
  }

  const down = -up; // below the rim, increasing
  const len = j.r * 3.2;
  if (down > len) return out;
  // Tentacles trail behind the motion and ripple; the deeper, the wider the swing.
  const k = down / len;
  const drift = -(j.vx * cos + j.vy * sin) * 0.02 * down;

  // Oral arms: two frilly ribbons under the middle, shorter and wider.
  if (k < 0.55) {
    for (let a = -1; a <= 1; a += 2) {
      const base = a * w * 0.18;
      const x = base + drift * 0.6 + Math.sin(j.wave * 1.3 + down * 0.11 + a) * (2 + down * 0.12);
      if (Math.abs(across - x) < thin * (1 + 0.6 * (1 - k))) {
        out.part = JELLY_STRAND;
        out.shade = 0.55 - 0.3 * k;
        return out;
      }
    }
  }
  for (let i = 0; i < j.tentacles; i++) {
    const base = (-1 + (2 * (i + 0.5)) / j.tentacles) * w * 0.92;
    const x = base + drift + Math.sin(j.wave + i * 1.7 - down * 0.06) * down * 0.14;
    if (Math.abs(across - x) < thin * 0.8) {
      out.part = JELLY_STRAND;
      out.shade = 0.45 * (1 - k) + 0.1;
      return out;
    }
  }
  return out;
}
