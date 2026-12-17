/**
 * Artificial-life sim for the hero: tiny fish schools and the sharks that hunt them.
 *
 * Fish: Reynolds boids (separation / alignment / cohesion) in Couzin-style
 * zones, with a blind spot behind each fish. Alarm spreads from fish to fish
 * through the school (a "wave of agitation"), so a whole school bolts even
 * when only its edge can see the shark. Fleeing fish break sideways around the
 * shark's path, which gives the fountain effect seen in real bait balls.
 *
 * Sharks: Reynolds steering (wander + pursuit + separation) on a
 * follow-the-leader spine. Hunger builds over time and drops when they eat.
 * They prefer fish in sparse spots, since dense schools confuse predators,
 * so stragglers get picked off. Eaten fish come back later as new schools
 * swimming in from the edges, which keeps the population steady.
 */
import { angleDiff, clamp, current, rand, randInt, TAU } from "./math";
import { seedMantas, stepMantas, type Manta } from "./manta";
import { seedJellies, stepJellies, type Jelly } from "./jelly";
import { spawnOctopus, startle, stepOctopus, type Octopus } from "./octopus";
import { pickSpecies, SPECIES } from "./species";

export const SHARK_NODES = 20;

export type SharkKind =
  | "classic" | "hammerhead" | "zebra" | "tiger" | "greathammer" | "mako" | "thresher" | "nurse"
  // AvaxHook: rare visitors that cross the frame once (see World.events).
  | "whaleshark" | "swordfish";

/** AvaxHook: the sharks a random cast draws from (the visitors only come as events). */
export const SHARK_POOL: SharkKind[] = ["classic", "hammerhead", "zebra", "tiger", "greathammer", "mako", "thresher", "nurse"];

/** AvaxHook: what the hero's ocean holds and how it changes over time. */
export type OceanOptions = {
  /** Sharks leave after a while and new random ones swim in from the edges. */
  cycle?: boolean;
  /** Jellyfish drifting through. */
  jellies?: number;
  /** Rare visitors now and then: a whale shark, a swordfish, an octopus. */
  visitors?: boolean;
};

/** Which sharks to put in the water; size is relative to the biggest. */
export type SharkSpec = { kind: SharkKind; size: number };

// The landing hero: four of the same shark at different depths.
const DEFAULT_SHARKS: SharkSpec[] = [
  { kind: "classic", size: 1 },
  { kind: "classic", size: 0.7 },
  { kind: "classic", size: 0.84 },
  { kind: "classic", size: 0.77 },
];

export interface Fish {
  x: number;
  y: number;
  vx: number;
  vy: number;
  species: number;
  /** 0 calm → 1 panicking. Spreads to neighbours. */
  alarm: number;
  alive: boolean;
  respawnAt: number;
  /** Tail-beat phase. */
  phase: number;
  /** Smoothed angular velocity (rad/s); hard turns flash silver. */
  turn: number;
  /** 0.55 far → 1 near. */
  depth: number;
  /** Rotation sense shared by a school when it mills into a bait ball. */
  millDir: 1 | -1;
  /** AvaxHook: which way the glyphs face; flips only once the fish clearly swims the other way. */
  facing: 1 | -1;
  /** AvaxHook: slowly drifting restlessness (an Ornstein-Uhlenbeck walk), in place of a fresh kick every step. */
  wx: number;
  wy: number;
}

export interface Shark {
  id: number;
  kind: SharkKind;
  length: number;
  /** Spine positions, snout first: [x0, y0, x1, y1, ...]. */
  nodes: Float32Array;
  heading: number;
  speed: number;
  /** Tail-beat phase; drives the body wave in the renderer. */
  phase: number;
  /** Smoothed angular velocity (rad/s); the shark banks its fins into turns. */
  turn: number;
  hunger: number;
  wander: number;
  orbitDir: 1 | -1;
  orbitRadius: number;
  target: Fish | null;
  retargetAt: number;
  /** 0 far / dim → 1 near / bright. */
  depth: number;
  /** AvaxHook: when it heads off (cycling casts), and whether it is on its way out. */
  leaveAt: number;
  leaving: boolean;
  exitX: number;
  exitY: number;
  /** AvaxHook: a visitor crossing the frame once on a set course (rad), then removed. */
  transit: boolean;
  course: number;
  /** AvaxHook: out of the frame for good this step (left or crossed). */
  done: boolean;
  /** AvaxHook: a visitor has been in the frame (it starts outside, so "off screen" means gone only after). */
  crossed: boolean;
}

export interface WorldEvent {
  kind: "eat" | "splash";
  x: number;
  y: number;
}

const FISH_SEPARATION_K = 420;
const FISH_ALIGN_K = 1.4;
const FISH_COHESION_K = 1;
const FISH_FLEE_K = 1100;
const BLIND_COS = -0.6; // ~127° either side of the heading is visible
/**
 * AvaxHook: how fast a fish can swing its heading (rad/s), calm and panicking. Real fish
 * bank through a turn instead of snapping round, and only a startle is quick.
 */
const FISH_TURN_CALM = 2.4;
const FISH_TURN_PANIC = 9;
/** AvaxHook: the separation push is capped so two fish that end up nose to nose don't fling apart. */
const FISH_SEP_MAX = 3;

/**
 * AvaxHook: random kicks are applied once per step, so their strength scales
 * with sqrt(step) to keep the same wobble whatever the step rate (tuned at 60 Hz).
 */
function noiseScale(dt: number) {
  return Math.sqrt(1 / (60 * dt));
}

export class World {
  width = 0;
  height = 0;
  time = 0;
  fish: Fish[] = [];
  sharks: Shark[] = [];
  events: WorldEvent[] = [];
  pointer = { x: 0, y: 0, active: false };
  /**
   * Oddsy: the headline's no-swim zone, as fractions of the canvas (centre and
   * radii). Upstream hard-codes the centre; our headline sits on the left.
   */
  clearZone = { x: 0.5, y: 0.5, rx: 0.3, ry: 0.16 };
  /** AvaxHook: manta rays gliding among the sharks. */
  mantas: Manta[] = [];
  /** AvaxHook: jellyfish, and the occasional octopus. */
  jellies: Jelly[] = [];
  octopus: Octopus | null = null;
  /** AvaxHook: ink puffs laid this step, [x, y, amount] flattened; the renderer stamps them. */
  ink: number[] = [];
  private baseLength = 300;
  private nextId = 100;
  private nextVisitAt = 0;
  private lastVisitor = "";

  /** Fish neighbourhood radius; the spatial hash bucket size matches it. */
  private perception = 60;
  /** Per-species personal space in px (x, y). */
  private sepX: number[] = [];
  private sepY: number[] = [];
  private foreignSep = 40;
  private bucketCols = 0;
  private bucketRows = 0;
  private bucketHead = new Int32Array(0);
  private bucketCount = new Uint16Array(0);
  private bucketNext = new Int32Array(0);
  private lastSpawn = 0;
  private tmp = { x: 0, y: 0 };

  /** fishCount overrides the area-based population (the sidebar wants a single small school). */
  constructor(
    private sharkSpecs: SharkSpec[] = DEFAULT_SHARKS,
    private fishCount?: number,
    private options: OceanOptions = {},
  ) {}

  resize(width: number, height: number, cellW: number, cellH: number) {
    const first = this.width === 0;
    this.width = width;
    this.height = height;
    // Spacing is set in grid cells so every fish lands in its own cell.
    this.sepX = SPECIES.map((sp) => sp.spacing[0] * cellW);
    this.sepY = SPECIES.map((sp) => sp.spacing[1] * cellH);
    this.perception = Math.max(cellH * 3, cellW * 5.5);
    this.foreignSep = cellW * 3;

    if (first || this.mantas.length === 0) this.mantas = seedMantas(width, height);
    if (first) this.jellies = seedJellies(width, height, this.clearZone, this.options.jellies ?? 0);

    if (first || this.fish.length === 0) {
      this.seed();
      return;
    }
    for (const f of this.fish) {
      f.x = clamp(f.x, 0, width);
      f.y = clamp(f.y, 0, height);
    }
  }

  seed() {
    const { width: W, height: H } = this;
    const minSide = Math.min(W, H);
    // Oddsy: bigger sharks than upstream (minSide × 0.44, 170–430). The hero is short,
    // so sizing off the height alone left them small; take the width into account too.
    const baseLength = clamp(Math.max(minSide * 0.62, W * 0.24), 240, 520);
    this.baseLength = baseLength;
    // AvaxHook: the first visitor comes soon enough to be seen, the rest every couple of minutes.
    this.nextVisitAt = this.time + rand(20, 40);
    const sharkCount = this.sharkSpecs.length;

    this.sharks = [];
    for (let i = 0; i < sharkCount; i++) {
      const { kind, size } = this.sharkSpecs[i];
      const length = baseLength * size;
      const orbitRadius = minSide * rand(0.28, 0.4);
      const a = (i / sharkCount) * TAU + rand(-0.4, 0.4);
      const orbitDir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const x = W / 2 + Math.cos(a) * orbitRadius * (W / minSide) * 0.9;
      const y = H / 2 + Math.sin(a) * orbitRadius;
      const heading = a + (orbitDir * Math.PI) / 2;
      const nodes = new Float32Array(SHARK_NODES * 2);
      const seg = length / (SHARK_NODES - 1);
      for (let n = 0; n < SHARK_NODES; n++) {
        nodes[n * 2] = x - Math.cos(heading) * seg * n;
        nodes[n * 2 + 1] = y - Math.sin(heading) * seg * n;
      }
      this.sharks.push({
        id: i + 1,
        kind,
        length,
        nodes,
        heading,
        speed: 30,
        phase: rand(0, TAU),
        turn: 0,
        hunger: rand(0.25, 0.75),
        wander: 0,
        orbitDir,
        orbitRadius,
        target: null,
        retargetAt: 0,
        depth: size,
        leaveAt: this.time + rand(35, 100),
        leaving: false,
        exitX: 0,
        exitY: 0,
        transit: false,
        course: 0,
        done: false,
        crossed: true,
      });
    }
    // Smaller (farther) sharks draw first so the big one swims over them.
    this.sharks.sort((a, b) => a.length - b.length);

    // Oddsy: fewer fish than upstream (4400), since each one is three glyphs wide.
    const total = this.fishCount ?? clamp(Math.round((W * H) / 7000), 60, 220);
    this.fish = [];
    while (this.fish.length < total) {
      const species = pickSpecies();
      const sp = SPECIES[species];
      const size = Math.min(randInt(sp.schoolSize[0], sp.schoolSize[1]), total - this.fish.length);
      const millDir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
      const cx = rand(W * 0.06, W * 0.94);
      const cy = rand(H * 0.08, H * 0.92);
      // Mostly level headings: fish cruise sideways far more than up or down.
      const dir = (Math.random() < 0.5 ? 0 : Math.PI) + rand(-0.5, 0.5);
      for (let k = 0; k < size; k++) {
        this.fish.push({
          x: cx + rand(-1, 1) * this.sepX[species] * Math.sqrt(size),
          y: cy + rand(-1, 1) * this.sepY[species] * Math.sqrt(size) * 0.6,
          vx: Math.cos(dir) * sp.cruise,
          vy: Math.sin(dir) * sp.cruise,
          species,
          alarm: 0,
          alive: true,
          respawnAt: 0,
          phase: rand(0, TAU),
          turn: 0,
          depth: rand(0.55, 1),
          millDir,
          facing: Math.cos(dir) >= 0 ? 1 : -1,
          wx: 0,
          wy: 0,
        });
      }
    }
    this.bucketNext = new Int32Array(this.fish.length);
  }

  splash(x: number, y: number) {
    this.events.push({ kind: "splash", x, y });
    const o = this.octopus;
    if (o && Math.hypot(o.x - x, o.y - y) < 260) startle(o, x, y);
    const r = 240;
    for (const f of this.fish) {
      if (!f.alive) continue;
      const dx = f.x - x;
      const dy = f.y - y;
      const d = Math.hypot(dx, dy);
      if (d > r || d < 1e-3) continue;
      // Flash expansion: everybody nearby bolts straight out.
      const k = (1 - d / r) * 260;
      f.vx += (dx / d) * k;
      f.vy += (dy / d) * k;
      f.alarm = 1;
    }
  }

  step(dt: number) {
    this.time += dt;
    this.rebuildHash();
    this.stepFish(dt);
    this.stepSharks(dt);
    stepMantas(this.mantas, dt, this.width, this.height, this.clearZone, this.time);
    stepJellies(this.jellies, dt, this.width, this.height, this.clearZone, this.time);
    this.stepVisitors(dt);
    this.respawn();
  }

  private rebuildHash() {
    const size = this.perception;
    const pad = 2;
    this.bucketCols = Math.ceil(this.width / size) + pad * 2;
    this.bucketRows = Math.ceil(this.height / size) + pad * 2;
    const n = this.bucketCols * this.bucketRows;
    if (this.bucketHead.length !== n) {
      this.bucketHead = new Int32Array(n);
      this.bucketCount = new Uint16Array(n);
    }
    this.bucketHead.fill(-1);
    this.bucketCount.fill(0);
    if (this.bucketNext.length !== this.fish.length) {
      this.bucketNext = new Int32Array(this.fish.length);
    }
    for (let i = 0; i < this.fish.length; i++) {
      const f = this.fish[i];
      if (!f.alive) continue;
      const b = this.bucketOf(f.x, f.y);
      this.bucketNext[i] = this.bucketHead[b];
      this.bucketHead[b] = i;
      this.bucketCount[b]++;
    }
  }

  private bucketOf(x: number, y: number) {
    const size = this.perception;
    const c = clamp(Math.floor(x / size) + 2, 0, this.bucketCols - 1);
    const r = clamp(Math.floor(y / size) + 2, 0, this.bucketRows - 1);
    return r * this.bucketCols + c;
  }

  private stepFish(dt: number) {
    const { fish, sharks, pointer, width: W, height: H, time } = this;
    // Kick size for the restlessness walk: settles at a spread of about ±0.5 whatever the step.
    const wanderKick = 2.7 * Math.sqrt(dt);
    const R = this.perception;
    const R2 = R * R;
    const foreignSep = this.foreignSep;
    const size = this.perception;
    const cols = this.bucketCols;
    const rows = this.bucketRows;
    const head = this.bucketHead;
    const next = this.bucketNext;
    const cur = this.tmp;
    const calmDecay = Math.exp(-dt * 0.7);
    const contagion = Math.min(1, dt * 6);

    for (let i = 0; i < fish.length; i++) {
      const f = fish[i];
      if (!f.alive) continue;
      const sp = SPECIES[f.species];
      // Alarmed fish want more room: the school flashes apart around a
      // shark and closes back up once the threat fades.
      const spread = 1 + 1.8 * f.alarm;
      const sepX = this.sepX[f.species] * spread;
      const sepY = this.sepY[f.species] * spread;

      const speed = Math.hypot(f.vx, f.vy) || 1;
      const hx = f.vx / speed;
      const hy = f.vy / speed;

      let ax = 0;
      let ay = 0;
      let sx = 0;
      let sy = 0;
      let avx = 0;
      let avy = 0;
      let cx = 0;
      let cy = 0;
      let n = 0;
      let neighbourAlarm = 0;

      const bc = clamp(Math.floor(f.x / size) + 2, 0, cols - 1);
      const br = clamp(Math.floor(f.y / size) + 2, 0, rows - 1);
      for (let r = Math.max(0, br - 1); r <= Math.min(rows - 1, br + 1); r++) {
        for (let c = Math.max(0, bc - 1); c <= Math.min(cols - 1, bc + 1); c++) {
          let j = head[r * cols + c];
          while (j !== -1) {
            if (j !== i) {
              const o = fish[j];
              const dx = o.x - f.x;
              const dy = o.y - f.y;
              const d2 = dx * dx + dy * dy;
              if (d2 < R2 && d2 > 1e-6) {
                const d = Math.sqrt(d2);
                // Blind zone directly behind the fish.
                if ((dx * hx + dy * hy) / d > BLIND_COS) {
                  // Elliptical personal space: wide along x, tight along y.
                  const qx = dx / sepX;
                  const qy = dy / sepY;
                  const q2 = qx * qx + qy * qy;
                  if (q2 < 1) {
                    const q = Math.sqrt(q2) || 1e-3;
                    const k = Math.min(FISH_SEP_MAX, (1 - q) / q);
                    sx -= qx * k;
                    sy -= qy * k;
                  }
                  if (o.species === f.species) {
                    avx += o.vx;
                    avy += o.vy;
                    cx += dx;
                    cy += dy;
                    n++;
                  } else if (d < foreignSep) {
                    // Different species keep their own schools.
                    const k = ((1 - d / foreignSep) / d) * 0.6;
                    sx -= dx * k;
                    sy -= dy * k;
                  }
                  if (o.alarm > neighbourAlarm) neighbourAlarm = o.alarm;
                }
              }
            }
            j = next[j];
          }
        }
      }

      ax += sx * FISH_SEPARATION_K;
      ay += sy * FISH_SEPARATION_K;
      if (n > 0) {
        const alignK = FISH_ALIGN_K * sp.align;
        const cohesionK = FISH_COHESION_K * sp.cohesion * (1 - 0.8 * f.alarm);
        ax += (avx / n - f.vx) * alignK + (cx / n) * cohesionK;
        ay += (avy / n - f.vy) * alignK + (cy / n) * cohesionK;
        if (sp.mill > 0) {
          // Circle the local centre: the school spins into a bait ball.
          const cl = Math.hypot(cx, cy) || 1;
          ax += (-cy / cl) * f.millDir * sp.mill * (1 - f.alarm);
          ay += (cx / cl) * f.millDir * sp.mill * (1 - f.alarm);
        }
      }

      // Predators. Distance is measured to the nearest point along the front
      // half of the shark, so fish also give the flanks a wide berth.
      let fear = 0;
      for (const sh of sharks) {
        const fearR = sh.length * 0.6 + 60;
        let best = Infinity;
        let bx = 0;
        let by = 0;
        for (let k = 0; k <= 12; k += 3) {
          const nx = sh.nodes[k * 2];
          const ny = sh.nodes[k * 2 + 1];
          const d2 = (f.x - nx) ** 2 + (f.y - ny) ** 2;
          if (d2 < best) {
            best = d2;
            bx = nx;
            by = ny;
          }
        }
        const d = Math.sqrt(best);
        if (d >= fearR || d < 1e-3) continue;
        let w = 1 - d / fearR;
        w *= w;
        const awayX = (f.x - bx) / d;
        const awayY = (f.y - by) / d;
        // Fountain effect: break to whichever side of the shark's path you're on.
        const shx = Math.cos(sh.heading);
        const shy = Math.sin(sh.heading);
        const side = shx * (f.y - sh.nodes[1]) - shy * (f.x - sh.nodes[0]) >= 0 ? 1 : -1;
        ax += (awayX * 0.7 - shy * side * 0.9) * FISH_FLEE_K * w;
        ay += (awayY * 0.7 + shx * side * 0.9) * FISH_FLEE_K * w;
        fear = Math.max(fear, Math.sqrt(w));
      }
      // AvaxHook: fish keep off jellyfish tentacles and the octopus too, less urgently.
      for (const j of this.jellies) {
        if (j.returnAt) continue;
        const jx = f.x - j.x;
        const jy = f.y - (j.y + j.r);
        const d = Math.hypot(jx, jy);
        const jr = j.r * 2.6;
        if (d >= jr || d < 1e-3) continue;
        const w = (1 - d / jr) ** 2;
        ax += (jx / d) * FISH_FLEE_K * 0.5 * w;
        ay += (jy / d) * FISH_FLEE_K * 0.5 * w;
        fear = Math.max(fear, Math.sqrt(w) * 0.5);
      }
      const oc = this.octopus;
      if (oc) {
        const ox = f.x - oc.x;
        const oy = f.y - oc.y;
        const d = Math.hypot(ox, oy);
        const orr = oc.r * 3.2;
        if (d < orr && d > 1e-3) {
          const w = (1 - d / orr) ** 2;
          ax += (ox / d) * FISH_FLEE_K * 0.7 * w;
          ay += (oy / d) * FISH_FLEE_K * 0.7 * w;
          fear = Math.max(fear, Math.sqrt(w) * 0.7);
        }
      }

      if (pointer.active) {
        const pr = 130;
        const dx = f.x - pointer.x;
        const dy = f.y - pointer.y;
        const d = Math.hypot(dx, dy);
        if (d < pr && d > 1e-3) {
          const w = (1 - d / pr) ** 2;
          ax += (dx / d) * FISH_FLEE_K * w;
          ay += (dy / d) * FISH_FLEE_K * w;
          fear = Math.max(fear, Math.sqrt(w) * 0.8);
        }
      }

      // Alarm: direct threat sets it, neighbours pass it along (slightly
      // weaker each hop), and it fades on its own.
      let alarm = Math.max(f.alarm * calmDecay, fear);
      const relayed = neighbourAlarm * 0.86;
      if (relayed > alarm) alarm += (relayed - alarm) * contagion;
      f.alarm = alarm;

      // Soft walls. AvaxHook: felt from further out (fish can't snap round any more, so
      // they start their turn sooner) and pushing harder the closer they get.
      const m = 90;
      if (f.x < m) ax += (m - f.x) ** 2 * 0.09;
      else if (f.x > W - m) ax -= (f.x - (W - m)) ** 2 * 0.09;
      if (f.y < m) ay += (m - f.y) ** 2 * 0.09;
      else if (f.y > H - m) ay -= (f.y - (H - m)) ** 2 * 0.09;

      // Ambient current and a little individual restlessness. The restlessness drifts
      // (it decays and gets nudged a bit each step) so a fish meanders instead of twitching.
      current(f.x, f.y, time, cur);
      f.wx += -f.wx * 1.2 * dt + (Math.random() - 0.5) * wanderKick;
      f.wy += -f.wy * 1.2 * dt + (Math.random() - 0.5) * wanderKick;
      ax += cur.x * 0.5 + f.wx * sp.jitter * 0.6;
      ay += cur.y * 0.5 + f.wy * sp.jitter * 0.6;
      // Swim level, except when bolting from danger.
      ay -= f.vy * sp.verticalDrag * (1 - 0.7 * f.alarm);

      // Relax toward a preferred speed that rises with panic.
      const preferred = sp.cruise * (1 + 1.3 * f.alarm);
      ax += (preferred - speed) * hx * 1.6;
      ay += (preferred - speed) * hy * 1.6;

      const before = Math.atan2(f.vy, f.vx);
      f.vx += ax * dt;
      f.vy += ay * dt;
      const maxSpeed = sp.maxSpeed * (1 + 1.8 * f.alarm);
      const s = clamp(Math.hypot(f.vx, f.vy), sp.minSpeed, maxSpeed);
      // The heading swings at a limited rate, so turns are arcs rather than snaps.
      const maxTurn = (FISH_TURN_CALM + (FISH_TURN_PANIC - FISH_TURN_CALM) * f.alarm) * dt;
      const turned = clamp(angleDiff(before, Math.atan2(f.vy, f.vx)), -maxTurn, maxTurn);
      const heading = before + turned;
      f.vx = Math.cos(heading) * s;
      f.vy = Math.sin(heading) * s;
      f.turn += (turned / dt - f.turn) * Math.min(1, dt * 5);
      if (f.vx > s * 0.3) f.facing = 1;
      else if (f.vx < -s * 0.3) f.facing = -1;
      f.phase += dt * (7 + Math.hypot(f.vx, f.vy) * 0.12);
      f.x = clamp(f.x + f.vx * dt, -60, W + 60);
      f.y = clamp(f.y + f.vy * dt, -60, H + 60);
    }
  }

  private stepSharks(dt: number) {
    const { sharks, width: W, height: H, time } = this;
    const minSide = Math.min(W, H);
    const cxW = W / 2;
    const cyW = H / 2;

    for (const sh of sharks) {
      const L = sh.length;
      const nodes = sh.nodes;
      const hx = nodes[0];
      const hy = nodes[1];

      // AvaxHook: time for this one to go: it heads for the nearer side and out of the frame.
      if (this.options.cycle && !sh.transit && !sh.leaving && time > sh.leaveAt) {
        sh.leaving = true;
        sh.target = null;
        sh.exitX = hx < W / 2 ? -L * 1.3 : W + L * 1.3;
        sh.exitY = clamp(hy, H * 0.15, H * 0.85);
      }
      const away = sh.leaving || sh.transit;

      // A whale shark strains plankton: it never hunts.
      sh.hunger = sh.kind === "whaleshark" ? 0 : Math.min(1, sh.hunger + dt * 0.03);

      // Momentum.
      let dx = Math.cos(sh.heading);
      let dy = Math.sin(sh.heading);

      // Wander: a slowly drifting offset on a circle ahead of the snout.
      sh.wander = clamp(sh.wander + (Math.random() - 0.5) * dt * 3.2 * noiseScale(dt), -1.1, 1.1);
      dx += Math.cos(sh.heading + sh.wander) * 0.45;
      dy += Math.sin(sh.heading + sh.wander) * 0.45;

      // Hunt.
      if (time >= sh.retargetAt) {
        sh.target = this.findPrey(sh);
        sh.retargetAt = time + 0.45;
      }
      const t = sh.target;
      let hunting = false;
      let closing = 0;
      if (!away && t && t.alive && sh.hunger > 0.3) {
        // Pursuit: aim at where the fish is about to be.
        const tx = t.x + t.vx * 0.35 - hx;
        const ty = t.y + t.vy * 0.35 - hy;
        const d = Math.hypot(tx, ty) || 1;
        const w = 1.4 + 2.6 * sh.hunger;
        dx += (tx / d) * w;
        dy += (ty / d) * w;
        hunting = true;
        closing = clamp(1 - d / (L * 0.9), 0, 1);
      } else if (away) {
        // AvaxHook: leaving for its exit, or a visitor holding its course across.
        const ox = sh.transit ? Math.cos(sh.course) : sh.exitX - hx;
        const oy = sh.transit ? Math.sin(sh.course) : sh.exitY - hy;
        const d = Math.hypot(ox, oy) || 1;
        // A visitor holds its line much harder than a shark heading home.
        const hold = sh.transit ? 6 : 2.2;
        dx += (ox / d) * hold;
        dy += (oy / d) * hold;
      } else {
        // Patrol: a lazy circuit around the headline.
        const rx = (hx - cxW) / (W / minSide);
        const ry = hy - cyW;
        const r = Math.hypot(rx, ry) || 1;
        const radius = sh.orbitRadius * (1 + 0.15 * Math.sin(time * 0.05 + sh.id));
        const radial = clamp((radius - r) / radius, -1, 1);
        dx += ((-ry / r) * sh.orbitDir + (rx / r) * radial * 0.9) * 0.55;
        dy += ((rx / r) * sh.orbitDir + (ry / r) * radial * 0.9) * 0.55;
      }

      // Give other sharks room.
      for (const other of sharks) {
        if (other === sh) continue;
        for (let k = 0; k < SHARK_NODES; k += 4) {
          const ox = hx - other.nodes[k * 2];
          const oy = hy - other.nodes[k * 2 + 1];
          const d = Math.hypot(ox, oy);
          const range = (L + other.length) * 0.45;
          if (d < range && d > 1e-3) {
            // AvaxHook: a visitor barely gives way; the residents move round it.
            const w = (1 - d / range) * (sh.transit ? 0.3 : 3);
            dx += (ox / d) * w;
            dy += (oy / d) * w;
          }
        }
      }

      // Keep the headline mostly clear: a soft elliptical no-swim zone.
      const z = this.clearZone;
      const ex = (hx - W * z.x) / (W * z.rx);
      const ey = (hy - H * z.y) / (H * z.ry);
      const e2 = ex * ex + ey * ey;
      // AvaxHook: a visitor crosses straight behind the headline (the hero's shade dims it there).
      if (e2 < 1 && !sh.transit) {
        const e = Math.sqrt(e2) || 1e-3;
        const w = (1 - e) * (hunting ? 1 : 2.5);
        dx += (ex / e) * w;
        dy += (ey / e) * w;
      }

      // Turn back once the snout leaves the frame, so bodies dip off-screen
      // now and then but the sharks never wander away for good.
      const over = Math.max(-hx, hx - W, -hy, hy - H);
      if (!away && over > -L * 0.05) {
        const w = clamp((over + L * 0.05) / (L * 0.35), 0, 1) * 3.5;
        const toX = cxW - hx;
        const toY = cyW - hy;
        const d = Math.hypot(toX, toY) || 1;
        dx += (toX / d) * w;
        dy += (toY / d) * w;
      }

      const desired = Math.atan2(dy, dx);
      // Sharks can't pivot on the spot: the turning circle grows with speed.
      const agility = Math.min(hunting ? 1.7 + closing : 0.8, sh.speed / (L * 0.22));
      const maxTurn = agility * dt;
      const turned = clamp(angleDiff(sh.heading, desired), -maxTurn, maxTurn);
      sh.heading += turned;
      sh.turn += (turned / dt - sh.turn) * Math.min(1, dt * 3);

      // AvaxHook: a swordfish darts, a whale shark ambles.
      const cruise = sh.kind === "swordfish" ? 210 : sh.kind === "whaleshark" ? 26 : 30 + L * 0.04;
      const targetSpeed = hunting ? cruise * (1.45 + closing * 1.5) : cruise;
      sh.speed += (targetSpeed - sh.speed) * Math.min(1, dt * 1.1);
      sh.phase += dt * (2 + sh.speed / 24);

      nodes[0] += Math.cos(sh.heading) * sh.speed * dt;
      nodes[1] += Math.sin(sh.heading) * sh.speed * dt;

      // Follow-the-leader spine, with a stiffness limit per joint so the
      // body bends into a C at most and never folds back on itself.
      const seg = L / (SHARK_NODES - 1);
      const maxBend = 0.16;
      let prevAngle = sh.heading + Math.PI;
      for (let k = 1; k < SHARK_NODES; k++) {
        const px = nodes[(k - 1) * 2];
        const py = nodes[(k - 1) * 2 + 1];
        let angle = Math.atan2(nodes[k * 2 + 1] - py, nodes[k * 2] - px);
        angle = prevAngle + clamp(angleDiff(prevAngle, angle), -maxBend, maxBend);
        nodes[k * 2] = px + Math.cos(angle) * seg;
        nodes[k * 2 + 1] = py + Math.sin(angle) * seg;
        prevAngle = angle;
      }

      // Feed.
      if (sh.hunger > 0.15) {
        const mouthR = L * 0.05 + 8;
        const mx = nodes[0];
        const my = nodes[1];
        for (const f of this.fish) {
          if (!f.alive) continue;
          if ((f.x - mx) ** 2 + (f.y - my) ** 2 < mouthR * mouthR) {
            f.alive = false;
            f.respawnAt = time + rand(3, 8);
            sh.hunger = Math.max(0, sh.hunger - 0.16);
            this.events.push({ kind: "eat", x: f.x, y: f.y });
          }
        }
      }

      // AvaxHook: a leaving shark or a visitor is done once its whole body is out of the frame.
      if (away) {
        let off = true;
        for (let k = 0; k < SHARK_NODES; k += 3) {
          const x = nodes[k * 2];
          const y = nodes[k * 2 + 1];
          if (x > -40 && x < W + 40 && y > -40 && y < H + 40) {
            off = false;
            break;
          }
        }
        if (!off) sh.crossed = true;
        else if (sh.crossed) sh.done = true;
        // A visitor that never made it into the frame (pushed off course, resized away) would otherwise
        // swim on forever and block every later visitor: past its lifetime it is removed.
        if (sh.transit && time > sh.leaveAt) sh.done = true;
      }
    }

    if (sharks.some((sh) => sh.done)) {
      for (let i = sharks.length - 1; i >= 0; i--) {
        if (!sharks[i].done) continue;
        if (sharks[i].transit) sharks.splice(i, 1);
        else this.recast(sharks[i]);
      }
      sharks.sort((a, b) => a.length - b.length);
    }
  }

  /** AvaxHook: lays a shark's spine out straight behind its snout at (x, y). */
  private layOut(sh: Shark, x: number, y: number) {
    const seg = sh.length / (SHARK_NODES - 1);
    for (let n = 0; n < SHARK_NODES; n++) {
      sh.nodes[n * 2] = x - Math.cos(sh.heading) * seg * n;
      sh.nodes[n * 2 + 1] = y - Math.sin(sh.heading) * seg * n;
    }
  }

  /** AvaxHook: a shark that left comes back as a different one, swimming in from a side. */
  private recast(sh: Shark) {
    const { width: W, height: H } = this;
    const present = new Set(this.sharks.filter((o) => o !== sh && !o.transit).map((o) => o.kind));
    const fresh = SHARK_POOL.filter((k) => !present.has(k) && k !== sh.kind);
    const pool = fresh.length ? fresh : SHARK_POOL;
    sh.kind = pool[randInt(0, pool.length - 1)];
    const size = rand(0.62, 0.92);
    sh.length = this.baseLength * size;
    sh.depth = size;
    sh.id = this.nextId++;
    const fromLeft = Math.random() < 0.5;
    const x = fromLeft ? -20 : W + 20;
    const y = rand(0.18, 0.82) * H;
    sh.heading = Math.atan2(rand(0.25, 0.75) * H - y, rand(0.5, 0.85) * W - x);
    this.layOut(sh, x, y);
    sh.speed = 30;
    sh.turn = 0;
    sh.wander = 0;
    sh.hunger = rand(0.2, 0.6);
    sh.target = null;
    sh.orbitDir = Math.random() < 0.5 ? 1 : -1;
    sh.orbitRadius = Math.min(W, H) * rand(0.28, 0.4);
    sh.leaveAt = this.time + rand(45, 110);
    sh.leaving = false;
    sh.done = false;
    sh.crossed = true;
  }

  /** AvaxHook: the octopus, if one is about, and every couple of minutes a new visitor. */
  private stepVisitors(dt: number) {
    const { width: W, height: H, pointer } = this;
    const o = this.octopus;
    if (o) {
      const threats = pointer.active ? [{ x: pointer.x, y: pointer.y, r: 110 }] : [];
      for (const sh of this.sharks) threats.push({ x: sh.nodes[0], y: sh.nodes[1], r: sh.length * 0.12 });
      for (const v of stepOctopus(o, dt, W, H, threats)) this.ink.push(v);
      if (o.done) this.octopus = null;
    }
    if (!this.options.visitors || this.time < this.nextVisitAt) return;
    if (this.octopus || this.sharks.some((sh) => sh.transit)) {
      this.nextVisitAt = this.time + 10;
      return;
    }
    const kinds = ["whaleshark", "swordfish", "octopus"].filter((k) => k !== this.lastVisitor);
    const pick = kinds[randInt(0, kinds.length - 1)];
    this.lastVisitor = pick;
    this.nextVisitAt = this.time + rand(70, 150);
    if (pick === "octopus") {
      this.octopus = spawnOctopus(W, H);
      return;
    }
    const whale = pick === "whaleshark";
    const fromLeft = Math.random() < 0.5;
    const course = (fromLeft ? 0 : Math.PI) + rand(-0.12, 0.12);
    const sh: Shark = {
      id: this.nextId++,
      kind: pick as SharkKind,
      length: whale ? clamp(this.baseLength * 1.5, 320, W * 0.55) : this.baseLength * 0.8,
      nodes: new Float32Array(SHARK_NODES * 2),
      heading: course,
      speed: whale ? 26 : 210,
      phase: rand(0, TAU),
      turn: 0,
      hunger: whale ? 0 : 0.5,
      wander: 0,
      orbitDir: 1,
      orbitRadius: 0,
      target: null,
      retargetAt: 0,
      depth: whale ? 1 : 0.85,
      // AvaxHook: for a visitor, its max lifetime (twice a straight crossing, plus slack); see step().
      leaveAt: Infinity,
      leaving: false,
      exitX: 0,
      exitY: 0,
      transit: true,
      course,
      done: false,
      crossed: false,
    };
    this.layOut(sh, fromLeft ? -10 : W + 10, rand(whale ? 0.3 : 0.2, whale ? 0.72 : 0.85) * H);
    sh.leaveAt = this.time + ((W + sh.length * 2) / sh.speed) * 2 + 20;
    this.sharks.push(sh);
    this.sharks.sort((a, b) => a.length - b.length);
  }

  /**
   * Pick prey in the shark's forward cone, preferring close fish in sparse
   * buckets (stragglers) over fish buried in a dense school.
   */
  private findPrey(sh: Shark): Fish | null {
    const range = sh.length * 0.9 + 160;
    const hx = sh.nodes[0];
    const hy = sh.nodes[1];
    const fx = Math.cos(sh.heading);
    const fy = Math.sin(sh.heading);
    let best: Fish | null = null;
    let bestScore = Infinity;
    let currentScore = Infinity;

    for (const f of this.fish) {
      if (!f.alive) continue;
      const dx = f.x - hx;
      const dy = f.y - hy;
      const d = Math.hypot(dx, dy);
      if (d > range || d < 1e-3) continue;
      const cos = (dx * fx + dy * fy) / d;
      if (cos < 0.2) continue;
      const crowd = this.bucketCount[this.bucketOf(f.x, f.y)];
      const score = d * (1 + (1 - cos) * 0.8) * (1 + crowd * 0.07);
      if (score < bestScore) {
        bestScore = score;
        best = f;
      }
      if (f === sh.target) currentScore = score;
    }
    // Stick with the current target unless something is clearly better.
    if (sh.target && currentScore < bestScore * 1.3) return sh.target;
    return best;
  }

  private respawn() {
    const { time, width: W, height: H } = this;
    const due: Fish[] = [];
    for (const f of this.fish) if (!f.alive && f.respawnAt <= time) due.push(f);
    if (due.length === 0) return;
    if (due.length < 6 && time - this.lastSpawn < 9) return;
    this.lastSpawn = time;

    // A new school swims in from a random edge.
    const side = randInt(0, 3);
    const along = rand(0.15, 0.85);
    const x = side === 0 ? -20 : side === 1 ? W + 20 : along * W;
    const y = side === 2 ? -20 : side === 3 ? H + 20 : along * H;
    const inward = Math.atan2(H / 2 - y, W / 2 - x) + rand(-0.5, 0.5);
    const species = pickSpecies();
    const sp = SPECIES[species];
    const millDir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    for (const f of due.slice(0, sp.schoolSize[1])) {
      f.alive = true;
      f.species = species;
      f.alarm = 0;
      f.turn = 0;
      f.millDir = millDir;
      f.facing = Math.cos(inward) >= 0 ? 1 : -1;
      f.wx = 0;
      f.wy = 0;
      f.x = x + rand(-1, 1) * this.perception;
      f.y = y + rand(-1, 1) * this.perception;
      f.vx = Math.cos(inward) * sp.cruise * 1.4;
      f.vy = Math.sin(inward) * sp.cruise * 1.4;
    }
  }
}
