/**
 * AvaxHook: an octopus, now and then (one of the hero's rare visitors).
 *
 * It creeps in from the right, low in the frame, on curling arms, mantle up, swaying a
 * little with each step; it keeps to the open water right of the headline, and when it
 * gets there it inks and jets off on its own if nothing has scared it yet. Come near it with the pointer (or click, or let a shark get close) and it
 * squirts a cloud of ink and jets off mantle-first with its arms streamed out behind,
 * in a few strong pulses, until it is out of the frame. Rasterised by the renderer into
 * the sharks' cell buffers, so it shares their blocks and glyphs.
 */
import { TAU, angleDiff, clamp, rand } from "./math";

export interface Octopus {
  x: number;
  y: number;
  /** Mantle size, px; arms reach about 2.3× this. */
  r: number;
  mode: "crawl" | "jet";
  /** Crawl direction along the bottom: +1 right, -1 left. */
  dir: 1 | -1;
  /** Jet heading, rad. */
  heading: number;
  speed: number;
  /** Gait / swim clock. */
  phase: number;
  /** Seconds since it started jetting (for the ink trail and pulse timing). */
  jetT: number;
  lastInk: number;
  done: boolean;
}

export type OctoThreat = { x: number; y: number; r: number };

export function spawnOctopus(W: number, H: number): Octopus {
  const r = clamp(Math.min(W, H) * 0.045, 22, 40);
  const dir: 1 | -1 = -1;
  return {
    x: W + r * 3,
    y: H * rand(0.74, 0.8),
    r,
    mode: "crawl",
    dir,
    heading: 0,
    speed: 0,
    phase: rand(0, TAU),
    jetT: 0,
    lastInk: 0,
    done: false,
  };
}

/** Startles it: ink, and away from (fx, fy), mostly upward. Returns whether it inked now. */
export function startle(o: Octopus, fx: number, fy: number): boolean {
  if (o.mode === "jet") return false;
  let away = Math.atan2(o.y - fy, o.x - fx);
  // Bias the escape upward and to the side: an octopus doesn't bolt into the floor.
  if (Math.sin(away) > -0.2) away = Math.atan2(-0.8, Math.cos(away) >= 0 ? 1 : -1);
  o.mode = "jet";
  o.heading = away;
  o.speed = 300;
  o.jetT = 0;
  o.lastInk = -1;
  return true;
}

/**
 * Moves it one step. Returns ink puffs to lay down this step (renderer stamps them) as
 * [x, y, amount] triples, flattened.
 */
export function stepOctopus(o: Octopus, dt: number, W: number, H: number, threats: OctoThreat[]): number[] {
  const ink: number[] = [];
  if (o.mode === "crawl") {
    o.phase += dt * 2.2;
    // Step-and-glide: arms pull, then a pause.
    const pull = 0.45 + 0.55 * Math.max(0, Math.sin(o.phase));
    o.x += o.dir * 30 * pull * dt;
    // Only once it's in the frame: it can't take fright before anyone can see it.
    for (const t of o.x < W - o.r * 2 ? threats : []) {
      if (Math.hypot(o.x - t.x, o.y - o.r - t.y) < t.r + o.r * 3) {
        startle(o, t.x, t.y);
        break;
      }
    }
    // As far as the open water goes (the headline is left of it on a desktop): off it goes.
    if (o.mode === "crawl" && o.x < W * (W >= 1024 ? 0.55 : 0.2)) startle(o, o.x - o.r * 2, o.y + o.r);
  }
  if (o.mode === "jet") {
    o.jetT += dt;
    o.phase += dt * 6;
    // A strong first squirt, then weaker pulses each time it has coasted down.
    if (o.speed < 70) o.speed = 170;
    o.speed *= Math.exp(-dt * 1.7);
    // Drift toward the nearest side so it leaves the frame instead of loitering.
    const side = o.x < W / 2 ? Math.PI : 0;
    o.heading += clamp(angleDiff(o.heading, side + (side ? 0.5 : -0.5)), -0.25 * dt, 0.25 * dt);
    o.x += Math.cos(o.heading) * o.speed * dt;
    o.y += Math.sin(o.heading) * o.speed * dt;
    if (o.jetT < 0.7 && o.jetT - o.lastInk > 0.07) {
      o.lastInk = o.jetT;
      ink.push(o.x - Math.cos(o.heading) * o.r * 1.6, o.y - Math.sin(o.heading) * o.r * 1.6, o.jetT < 0.1 ? 1.5 : 0.7);
    }
    const m = o.r * 5;
    if (o.x < -m || o.x > W + m || o.y < -m || o.y > H + m) o.done = true;
  }
  return ink;
}

export const OCTO_NONE = 0;
export const OCTO_BODY = 1;
export const OCTO_ARM = 2;
export const OCTO_EYE = 3;
export const OCTO_SUCKER = 4;

export type OctoHit = { part: number; shade: number; along: number; across: number };

const ARMS = 8;
const SEGS = 6;

/** Samples the octopus at a screen point; `thin` is the least half-width an arm tip keeps (about half a cell). */
export function sampleOctopus(o: Octopus, px: number, py: number, thin: number, out: OctoHit): OctoHit {
  out.part = OCTO_NONE;
  out.shade = 0;
  const R = o.r;
  const jet = o.mode === "jet";
  // Mantle axis: up while crawling (swaying), along the heading while jetting.
  const axis = jet ? o.heading : -Math.PI / 2 + 0.12 * Math.sin(o.phase * 0.5);
  const ax = Math.cos(axis);
  const ay = Math.sin(axis);
  const mx = o.x + ax * R * (jet ? 0.7 : 0.95);
  const my = o.y + ay * R * (jet ? 0.7 : 0.95);
  const dx = px - mx;
  const dy = py - my;
  const along = dx * ax + dy * ay;
  const across = -dx * ay + dy * ax;
  out.along = along;
  out.across = across;

  // Mantle: an egg, rounder at the far end, longer and slimmer when jetting.
  const ra = R * (jet ? 1.2 : 1.0) * (along > 0 ? 1 : 0.8);
  const rc = R * (jet ? 0.62 : 0.78);
  const e = (along / ra) ** 2 + (across / rc) ** 2;
  if (e <= 1) {
    // Eyes sit low on the mantle, either side.
    const ex = along + R * 0.45;
    if (Math.abs(Math.abs(across) - rc * 0.72) < R * 0.17 && Math.abs(ex) < R * 0.17) {
      out.part = OCTO_EYE;
      return out;
    }
    out.part = OCTO_BODY;
    out.shade = 0.35 + 0.4 * clamp(along / ra, 0, 1) + 0.15 * (1 - Math.abs(across) / rc);
    return out;
  }

  // Arms from the base, as polylines.
  const len = R * (jet ? 2.6 : 2.3);
  for (let i = 0; i < ARMS; i++) {
    const spread = (i - (ARMS - 1) / 2) / ((ARMS - 1) / 2); // -1..1
    let a: number;
    let curl: number;
    if (jet) {
      a = axis + Math.PI + spread * 0.12;
      curl = 0.22 * Math.sin(o.phase + i * 0.9);
    } else {
      // Fanned out and down along the floor, curling in a travelling gait.
      a = Math.PI / 2 - spread * 1.35;
      curl = 0.9 * Math.sin(o.phase + i * 0.8) * (spread >= 0 ? 1 : -1);
    }
    let x0 = o.x;
    let y0 = o.y;
    for (let k = 0; k < SEGS; k++) {
      const t0 = k / SEGS;
      const t1 = (k + 1) / SEGS;
      const ang = a + curl * t1 * t1;
      const x1 = x0 + Math.cos(ang) * (len / SEGS);
      const y1 = y0 + Math.sin(ang) * (len / SEGS);
      const sx = x1 - x0;
      const sy = y1 - y0;
      const l2 = sx * sx + sy * sy || 1;
      const u = clamp(((px - x0) * sx + (py - y0) * sy) / l2, 0, 1);
      const d = Math.hypot(px - x0 - sx * u, py - y0 - sy * u);
      const t = t0 + (t1 - t0) * u;
      const w = Math.max(thin, R * (jet ? 0.2 : 0.27) * (1 - t));
      if (d <= w) {
        out.part = !jet && t > 0.2 && d < w * 0.35 && (k + i) % 2 === 0 ? OCTO_SUCKER : OCTO_ARM;
        out.shade = 0.5 - 0.25 * t;
        return out;
      }
      x0 = x1;
      y0 = y1;
    }
  }
  return out;
}

/** Rough reach from (x, y) for culling. */
export const octopusReach = (o: Octopus) => o.r * 3.4;
