/**
 * AvaxHook: manta rays, gliding among the sharks.
 *
 * Seen from above: broad swept wings that beat slowly (the span narrows and
 * the tips sweep back on each stroke), two cephalic fins curling forward from
 * the head, and a long whip of a tail. They are rasterised into the sharks'
 * cell buffers by the renderer, so they share the sharks' blocks and glyphs.
 * They wander and keep out of the headline's zone and each other's way; like
 * the sharks, they ignore the pointer (only the small fish scatter from it).
 */
import { TAU, angleDiff, clamp, hash3, rand } from "./math";

export interface Manta {
  id: number;
  x: number;
  y: number;
  heading: number;
  aim: number;
  speed: number;
  /** Nose to tail root, px. The span is about twice this. */
  length: number;
  /** Wing-beat phase, rad. */
  phase: number;
  turn: number;
}

type Zone = { x: number; y: number; rx: number; ry: number };

const CRUISE = 30; // px/s

export function seedMantas(W: number, H: number): Manta[] {
  // One manta, on every screen.
  const count = 1;
  const base = clamp(Math.min(W * 0.13, Math.min(W, H) * 0.4), 140, 260);
  const out: Manta[] = [];
  for (let i = 0; i < count; i++) {
    const heading = rand(0, TAU);
    out.push({
      id: 900 + i,
      // Start on the right half, away from the headline, one high and one low.
      x: rand(0.55, 0.92) * W,
      y: (count === 1 ? rand(0.3, 0.7) : i === 0 ? rand(0.2, 0.4) : rand(0.6, 0.8)) * H,
      heading,
      aim: heading,
      speed: CRUISE,
      length: base * (i === 0 ? 1 : 0.78),
      phase: rand(0, TAU),
      turn: 0,
    });
  }
  return out;
}

export function stepMantas(list: Manta[], dt: number, W: number, H: number, zone: Zone, time: number) {
  for (const m of list) {
    m.aim += (hash3(Math.floor(time * 0.3 + m.id), m.id, 5) - 0.5) * 0.8 * dt;
    let sx = Math.cos(m.aim);
    let sy = Math.sin(m.aim);

    // Walls: wingtips may cross the edge, the body turns back before it.
    const mx = m.length * 0.6;
    const my = m.length * 0.5;
    if (m.x < mx) sx += ((mx - m.x) / mx) * 3;
    if (m.x > W - mx) sx -= ((m.x - (W - mx)) / mx) * 3;
    if (m.y < my) sy += ((my - m.y) / my) * 3;
    if (m.y > H - my) sy -= ((m.y - (H - my)) / my) * 3;

    // The headline's zone.
    const ex = (m.x - W * zone.x) / (W * zone.rx);
    const ey = (m.y - H * zone.y) / (H * zone.ry);
    const e2 = ex * ex + ey * ey;
    if (e2 < 1.5) {
      const e = Math.sqrt(e2) || 1e-3;
      const w = (1.5 - e) * 4;
      sx += (ex / e) * w;
      sy += (ey / e) * w;
    }

    for (const o of list) {
      if (o === m) continue;
      const dx = m.x - o.x;
      const dy = m.y - o.y;
      const d = Math.hypot(dx, dy);
      const r = (m.length + o.length) * 1.3;
      if (d < r && d > 1e-3) {
        sx += (dx / d) * (1 - d / r) * 3;
        sy += (dy / d) * (1 - d / r) * 3;
      }
    }

    const want = Math.atan2(sy, sx);
    m.aim += angleDiff(m.aim, want) * Math.min(1, dt * 1.2);
    const maxTurn = 0.7;
    const turn = clamp(angleDiff(m.heading, m.aim), -maxTurn * dt, maxTurn * dt);
    m.heading += turn;
    m.turn += (turn / Math.max(dt, 1e-3) - m.turn) * Math.min(1, dt * 3);

    m.speed += (CRUISE - m.speed) * Math.min(1, dt);
    // Wing beats speed up with the swim.
    m.phase += dt * (1.6 + m.speed / 40);
    m.x = clamp(m.x + Math.cos(m.heading) * m.speed * dt, -m.length * 0.3, W + m.length * 0.3);
    m.y = clamp(m.y + Math.sin(m.heading) * m.speed * dt, -m.length * 0.3, H + m.length * 0.3);
  }
}

/** What a point hits on a manta: 0 nothing, else a body part. */
export const MANTA_NONE = 0;
export const MANTA_BODY = 1;
export const MANTA_FIN = 2;
export const MANTA_EYE = 3;

export type MantaHit = { part: number; shade: number; along: number; across: number; dist: number };

/**
 * Samples one manta at a screen point. `along` and `across` are body-anchored
 * coordinates (px) for glyph keys; `dist` is a rough distance to the outline.
 */
export function sampleManta(m: Manta, px: number, py: number, out: MantaHit): MantaHit {
  const L = m.length;
  const cos = Math.cos(m.heading);
  const sin = Math.sin(m.heading);
  const dx = px - m.x;
  const dy = py - m.y;
  // x forward (nose at +0.42L), y across.
  const x = dx * cos + dy * sin;
  const y = -dx * sin + dy * cos;
  const ay = Math.abs(y);

  // Wing stroke: 0 = wings spread flat, 1 = top of the beat (tips raised, so
  // from above the span narrows and the tips sweep back).
  const beat = 0.5 + 0.5 * Math.sin(m.phase);
  // Banking into turns: the inside wing foreshortens.
  const bank = clamp(m.turn * 0.35, -0.25, 0.25);
  const side = y >= 0 ? 1 : -1;
  const half = L * 1.0 * (1 - 0.2 * beat) * (1 - bank * side);
  const nose = L * 0.42;
  const rear = -L * 0.4;
  const tipX = -L * (0.06 + 0.12 * beat);

  out.part = MANTA_NONE;
  out.along = x;
  out.across = y;
  out.shade = 0;
  out.dist = Infinity;

  // Wings and body.
  if (ay < half) {
    const k = ay / half;
    // A broad, blunt head between the cephalic fins, then the leading edge
    // bows out to the tip; the trailing edge is concave toward the tip.
    const head = L * 0.17;
    const front = ay < head ? nose : nose + (tipX - nose) * Math.pow((ay - head) / (half - head), 0.75);
    const back = rear + (tipX - rear) * Math.pow(k, 2.2) + (k < 0.12 ? L * 0.04 * (1 - k / 0.12) : 0);
    if (x < front && x > back) {
      out.part = MANTA_BODY;
      out.dist = 0;
      // Lit along the spine and the wing's raised leading edge; the stroke rolls
      // light across the wings.
      const spine = 1 - Math.min(1, ay / (L * 0.22));
      const edge = clamp((x - back) / Math.max(1, front - back), 0, 1);
      out.shade = clamp(0.3 + 0.35 * spine + 0.25 * edge - 0.25 * k * beat + 0.04 * side * Math.sin(m.phase), 0, 1);
      // Eyes on the sides of the head, at the cephalic fins' roots.
      if (Math.hypot(x - L * 0.36, ay - L * 0.15) < L * 0.035) out.part = MANTA_EYE;
      return out;
    }
    out.dist = Math.min(Math.abs(x - front), Math.abs(x - back));
  }

  // Cephalic fins: two lobes curling forward from the head, waving a little.
  const curl = 0.02 * Math.sin(m.phase * 1.7);
  const lx = (x - L * (0.46 + curl)) / (L * 0.1);
  const ly = (ay - L * 0.13) / (L * 0.04);
  if (lx * lx + ly * ly < 1) {
    out.part = MANTA_FIN;
    out.shade = 0.45;
    out.dist = 0;
    return out;
  }

  // Whip tail, waving behind.
  const t = -(x - rear - L * 0.06) / (L * 0.9);
  if (t > 0 && t < 1) {
    const wave = L * 0.05 * t * Math.sin(m.phase * 0.8 - t * 5);
    // At least half a cell wide, so the whip survives the grid.
    const w = Math.max(L * 0.016 * (1 - t * 0.6), 4.5);
    const off = Math.abs(y - wave);
    if (off < w) {
      out.part = MANTA_FIN;
      out.shade = 0.35;
      out.dist = 0;
      return out;
    }
    out.dist = Math.min(out.dist, off - w);
  }
  return out;
}
