/**
 * Draws the World as a grid of ASCII cells:
 *   1. a pure black cell grid
 *   2. a wake field that diffuses where things swim, lighting the dots cyan
 *   3. fish as minimal ASCII dashes, one per cell, glinting on hard turns
 *   4. sharks rasterised cell-by-cell with supersampled edges: grey blocks
 *      shaded by the light, dense glyphs, and shimmering accent colours
 */
import { clamp, hash3, smoothstep } from "./math";
import { MANTA_BODY, MANTA_EYE, MANTA_NONE, sampleManta, type Manta, type MantaHit } from "./manta";
import { JELLY_BELL, JELLY_NONE, JELLY_RIM, sampleJelly, type Jelly, type JellyHit } from "./jelly";
import { OCTO_BODY, OCTO_EYE, OCTO_NONE, OCTO_SUCKER, octopusReach, sampleOctopus, type Octopus, type OctoHit } from "./octopus";
import { SHARK_NODES, type Shark, type SharkKind, type World } from "./world";

/** AvaxHook: the canvas background and grid colour (defaults: black, faint white). */
/** `fish` is a 6-digit hex colour for the schools (default: red). */
export type OceanTheme = { background?: string; grid?: string; fish?: string };

const ALPHA_LEVELS = 6;
/** Oddsy: glyph pairs for drawing a fish facing the other way. */
const MIRROR: Record<string, string> = { ">": "<", "<": ">", "(": ")", ")": "(", "}": "{", "{": "}" };
const FISH_ALPHAS = [0.28, 0.42, 0.58, 0.74, 0.9];

// Dot colour classes: blue, green, red, pale; the last entry is the cyan wake.
const DOT_RGB: [number, number, number][] = [
  [48, 52, 235],
  [52, 205, 60],
  [228, 50, 44],
  [190, 212, 255],
  [110, 230, 255],
];
const DOT_BASE_ALPHA = [1, 1, 1, 1, 1];
const WAKE = DOT_RGB.length - 1;

const ACCENTS = ["#e0892c", "#e03a32", "#b44ae0", "#33c8cc", "#3cb54a", "#3150e8", "#d9c14a"];

// Sparse glyphs on bright skin, dense glyphs in shadow, so the texture
// reinforces the shading instead of fighting it.
const SKIN_RAMP = ":;t%SX8#@";
const FIN_GLYPHS = "%;tS:";
const RIDGE_GLYPHS = "@8%";
const EDGE_HEAVY = ":;";
const EDGE_LIGHT = ".',`";


const FLAG_BODY = 1;
const FLAG_EDGE = 2;
const FLAG_FIN = 3;
const FLAG_RIDGE = 4;
const FLAG_EYE = 5;
/** Dark skin markings: tiger bars, zebra-shark spots. */
const FLAG_MARK = 6;
const MARK_GLYPHS = "#%@";
/** AvaxHook: jellyfish cells, drawn as glyphs only (no block), so they read translucent. */
const FLAG_JELLY = 7;
const FLAG_JELLY_RIM = 8;
const FLAG_STRAND = 9;
const JELLY_GLYPHS = "o0O@";
const STRAND_GLYPHS = "|!:;'";
/** AvaxHook: jelly colours (pink, violet, cyan) and the ink cloud's. */
const JELLY_RGB: [number, number, number][] = [
  [255, 150, 205],
  [190, 150, 255],
  [120, 220, 255],
];
/** AvaxHook: the same jellies on a light page, deeper so they don't wash out. */
const JELLY_RGB_LIGHT: [number, number, number][] = [
  [214, 60, 135],
  [118, 78, 214],
  [18, 140, 196],
];
const INK_GLYPHS = ".:░▒";

// Sub-cell sample offsets for anti-aliased silhouettes.
/** AvaxHook: cells per side of a culling block in rasterizeSharks. */
const BLOCK = 4;

const SUBSAMPLES = [0.25, 0.3, 0.75, 0.3, 0.25, 0.72, 0.75, 0.72];

/** Classic top-down half-width at s ∈ [0, 1] (snout → tail), as a fraction of length. */
function classicHalfWidth(s: number) {
  if (s < 0.13) return 0.09 * Math.pow(Math.sin(((s / 0.13) * Math.PI) / 2), 0.95);
  if (s < 0.3) return 0.09 + 0.016 * smoothstep(0.13, 0.3, s);
  if (s < 0.84) return 0.019 + 0.087 * Math.pow(1 - (s - 0.3) / 0.54, 1.25);
  const k = (s - 0.84) / 0.16;
  return 0.019 * (1 - k) + 0.012 * Math.sin(k * Math.PI);
}

/** Body outline and fin layout per species. All values are fractions of length. */
interface SharkShape {
  halfWidth: (s: number) => number;
  /** Pectoral fin: leading root, trailing root, tip position along the body, and reach. */
  pectoral: [number, number, number, number];
  /** Notched (falcate) trailing edge on the pectorals. */
  falcate: boolean;
  /** Pelvic fins: leading root, trailing root, tip, reach. */
  pelvic: [number, number, number, number];
  /** Forked caudal fin reach, or 0 when the tail is a ribbon (zebra shark). */
  caudal: number;
  dorsal: [number, number];
  secondDorsal: [number, number];
  /**
   * Hammerheads' cephalofoil: half-span, how far its tips sweep back, its depth, and the
   * notch in the middle of the front edge. All fractions of length; absent for other sharks.
   */
  head?: { span: number; sweep: number; depth: number; notch: number };
  /** null when the eyes sit somewhere else (hammerhead: on the cephalofoil tips). */
  eye: [number, number] | null;
  gills: [number, number];
  /** Skin colour multipliers (r, g, b). */
  tint: [number, number, number];
}

const SHAPES: Record<SharkKind, SharkShape> = {
  classic: {
    halfWidth: classicHalfWidth,
    pectoral: [0.15, 0.43, 0.55, 0.26],
    falcate: true,
    pelvic: [0.57, 0.65, 0.69, 0.085],
    caudal: 0.085,
    dorsal: [0.33, 0.47],
    secondDorsal: [0.71, 0.76],
    eye: [0.1, 0.14],
    gills: [0.19, 0.29],
    tint: [0.92, 0.97, 1.05],
  },
  // Slim neck under a wide, swept-back cephalofoil (drawn in sampleShark),
  // tall first dorsal, long upper tail lobe. Bronze-olive grey.
  hammerhead: {
    halfWidth: (s) => {
      if (s < 0.06) return 0.045;
      if (s < 0.3) return 0.045 + 0.061 * smoothstep(0.06, 0.3, s);
      return classicHalfWidth(s) * 0.92;
    },
    head: { span: 0.17, sweep: 0.035, depth: 0.09, notch: 0 },
    pectoral: [0.17, 0.4, 0.5, 0.22],
    falcate: true,
    pelvic: [0.56, 0.63, 0.67, 0.075],
    caudal: 0.11,
    dorsal: [0.28, 0.44],
    secondDorsal: [0.7, 0.74],
    eye: null,
    gills: [0.16, 0.26],
    tint: [0.96, 0.98, 0.9],
  },
  // Blunt, square snout on a heavy body; barred back. Warm grey-brown.
  tiger: {
    halfWidth: (s) => {
      if (s < 0.13) return 0.1 * Math.pow(Math.sin(((s / 0.13) * Math.PI) / 2), 0.45);
      if (s < 0.3) return 0.1 + 0.014 * smoothstep(0.13, 0.3, s);
      if (s < 0.84) return 0.019 + 0.095 * Math.pow(1 - (s - 0.3) / 0.54, 1.2);
      const k = (s - 0.84) / 0.16;
      return 0.019 * (1 - k) + 0.012 * Math.sin(k * Math.PI);
    },
    pectoral: [0.15, 0.42, 0.53, 0.25],
    falcate: true,
    pelvic: [0.57, 0.65, 0.69, 0.085],
    caudal: 0.095,
    dorsal: [0.33, 0.46],
    secondDorsal: [0.71, 0.75],
    eye: [0.08, 0.12],
    gills: [0.19, 0.28],
    tint: [1.02, 0.95, 0.84],
  },
  // Short rounded head, body done by half-length, then a long ribbon of a
  // tail fin. Broad rounded pectorals, spotted sandy skin.
  zebra: {
    halfWidth: (s) => {
      if (s < 0.1) return 0.075 * Math.pow(Math.sin(((s / 0.1) * Math.PI) / 2), 0.7);
      if (s < 0.28) return 0.075 + 0.025 * smoothstep(0.1, 0.28, s);
      if (s < 0.55) return 0.022 + 0.078 * Math.pow(1 - (s - 0.28) / 0.27, 1.1);
      const k = (s - 0.55) / 0.45;
      return 0.022 * (1 - k * k) + 0.012 * Math.sin(k * Math.PI);
    },
    pectoral: [0.12, 0.3, 0.36, 0.19],
    falcate: false,
    pelvic: [0.42, 0.48, 0.51, 0.065],
    caudal: 0,
    dorsal: [0.36, 0.44],
    secondDorsal: [0.49, 0.53],
    eye: [0.06, 0.09],
    gills: [0.13, 0.2],
    tint: [1.08, 0.97, 0.74],
  },
  // Great hammerhead: a broader, nearly straight-edged cephalofoil with a notch at the centre,
  // a towering sickle first dorsal (drawn long and bright from above), and a cooler slate skin.
  greathammer: {
    halfWidth: (s) => {
      if (s < 0.05) return 0.04;
      if (s < 0.3) return 0.04 + 0.07 * smoothstep(0.05, 0.3, s);
      return classicHalfWidth(s) * 0.95;
    },
    head: { span: 0.21, sweep: 0.006, depth: 0.085, notch: 0.014 },
    pectoral: [0.16, 0.38, 0.49, 0.24],
    falcate: true,
    pelvic: [0.55, 0.62, 0.67, 0.085],
    caudal: 0.13,
    dorsal: [0.24, 0.45],
    secondDorsal: [0.68, 0.74],
    eye: null,
    gills: [0.15, 0.25],
    tint: [0.86, 0.93, 1.02],
  },
  // Shortfin mako: a long conical snout, a torpedo body that narrows hard to the tail stalk,
  // and a tall crescent tail. Metallic indigo back.
  mako: {
    halfWidth: (s) => {
      if (s < 0.17) return 0.088 * Math.pow(Math.sin(((s / 0.17) * Math.PI) / 2), 1.5);
      if (s < 0.32) return 0.088 + 0.012 * smoothstep(0.17, 0.32, s);
      if (s < 0.86) return 0.014 + 0.086 * Math.pow(1 - (s - 0.32) / 0.54, 1.45);
      const k = (s - 0.86) / 0.14;
      return 0.014 * (1 - k) + 0.01 * Math.sin(k * Math.PI);
    },
    pectoral: [0.18, 0.4, 0.5, 0.21],
    falcate: true,
    pelvic: [0.58, 0.64, 0.68, 0.06],
    caudal: 0.13,
    dorsal: [0.34, 0.45],
    secondDorsal: [0.76, 0.79],
    eye: [0.11, 0.15],
    gills: [0.2, 0.3],
    tint: [0.78, 0.9, 1.2],
  },
  // Thresher: a compact body over the front half, then the upper tail lobe as a long whip
  // that's as long as the shark itself. Big eyes, long sickle pectorals, bronze-violet skin.
  thresher: {
    halfWidth: (s) => {
      if (s < 0.08) return 0.07 * Math.pow(Math.sin(((s / 0.08) * Math.PI) / 2), 0.75);
      if (s < 0.2) return 0.07 + 0.02 * smoothstep(0.08, 0.2, s);
      if (s < 0.48) return 0.012 + 0.078 * Math.pow(1 - (s - 0.2) / 0.28, 1.3);
      // The whip: thin, with a slight sickle swell before it tapers out.
      const k = (s - 0.48) / 0.52;
      return 0.012 * (1 - k) + 0.006 * Math.sin(k * Math.PI * 0.9) + 0.002;
    },
    pectoral: [0.12, 0.27, 0.36, 0.2],
    falcate: true,
    pelvic: [0.37, 0.41, 0.44, 0.045],
    caudal: 0,
    dorsal: [0.24, 0.32],
    secondDorsal: [0.45, 0.47],
    eye: [0.05, 0.1],
    gills: [0.11, 0.18],
    tint: [1.0, 0.9, 1.08],
  },
  // Nurse shark: a blunt, broad head, a heavy flattened body with both dorsals set far back,
  // rounded paddle pectorals, and a long low tail with no lower lobe. Tawny brown.
  nurse: {
    halfWidth: (s) => {
      if (s < 0.08) return 0.085 * Math.pow(Math.sin(((s / 0.08) * Math.PI) / 2), 0.4);
      if (s < 0.3) return 0.085 + 0.02 * smoothstep(0.08, 0.3, s);
      if (s < 0.72) return 0.022 + 0.083 * Math.pow(1 - (s - 0.3) / 0.42, 1.1);
      const k = (s - 0.72) / 0.28;
      return 0.022 * (1 - k * k) + 0.014 * Math.sin(k * Math.PI);
    },
    pectoral: [0.16, 0.34, 0.4, 0.17],
    falcate: false,
    pelvic: [0.45, 0.52, 0.55, 0.075],
    caudal: 0,
    dorsal: [0.5, 0.58],
    secondDorsal: [0.63, 0.69],
    eye: [0.05, 0.075],
    gills: [0.14, 0.22],
    tint: [1.1, 0.96, 0.76],
  },
  // AvaxHook (visitor): whale shark. A wide, flat, square head with the mouth across the front,
  // a broad back with low ridges, white spots on dark blue-grey, and a tall crescent tail.
  whaleshark: {
    halfWidth: (s) => {
      if (s < 0.05) return 0.11 * Math.pow(Math.sin(((s / 0.05) * Math.PI) / 2), 0.3);
      if (s < 0.3) return 0.11 + 0.012 * smoothstep(0.05, 0.3, s);
      if (s < 0.84) return 0.02 + 0.102 * Math.pow(1 - (s - 0.3) / 0.54, 1.15);
      const k = (s - 0.84) / 0.16;
      return 0.02 * (1 - k) + 0.012 * Math.sin(k * Math.PI);
    },
    pectoral: [0.2, 0.36, 0.5, 0.24],
    falcate: true,
    pelvic: [0.6, 0.66, 0.7, 0.07],
    caudal: 0.15,
    dorsal: [0.42, 0.52],
    secondDorsal: [0.74, 0.77],
    eye: [0.04, 0.06],
    gills: [0.1, 0.2],
    tint: [0.72, 0.86, 1.12],
  },
  // AvaxHook (visitor): swordfish. A long flat sword ahead of a small head, a torpedo body,
  // a tall sickle dorsal, and a deep crescent tail. Silver-blue.
  swordfish: {
    halfWidth: (s) => {
      if (s < 0.26) return 0.012 + 0.006 * (s / 0.26);
      if (s < 0.38) return 0.018 + 0.055 * smoothstep(0.26, 0.38, s);
      if (s < 0.84) return 0.012 + 0.061 * Math.pow(1 - (s - 0.38) / 0.46, 1.3);
      return 0.012;
    },
    pectoral: [0.38, 0.44, 0.54, 0.12],
    falcate: true,
    pelvic: [0.6, 0.61, 0.62, 0],
    caudal: 0.17,
    dorsal: [0.38, 0.46],
    secondDorsal: [0.86, 0.87],
    eye: [0.3, 0.33],
    gills: [0.33, 0.37],
    tint: [0.82, 0.92, 1.15],
  },
};

const KINDS = Object.keys(SHAPES) as SharkKind[];
/** AvaxHook: skin tint per cell owner: each shark kind, then the octopus (a rusty red). */
const OCTO_KIND = KINDS.length;
const JELLY_KIND = KINDS.length + 1;
const TINTS: [number, number, number][] = [...KINDS.map((k) => SHAPES[k].tint), [1.25, 0.72, 0.6]];

function inTriangle(
  px: number, py: number,
  ax: number, ay: number, bx: number, by: number, cx: number, cy: number,
) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

/** Visible dark-grey cell grid, snapped to device pixels. Shared with the sidebar backdrop. */
export function paintGrid(g: CanvasRenderingContext2D, W: number, H: number, cw: number, ch: number, dpr: number, stroke = "rgba(255,255,255,0.055)") {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.strokeStyle = stroke;
  g.lineWidth = 1;
  g.beginPath();
  for (let c = 0; c <= Math.ceil(W / cw); c++) {
    const x = Math.round(c * cw * dpr) + 0.5;
    g.moveTo(x, 0);
    g.lineTo(x, H * dpr);
  }
  for (let r = 0; r <= Math.ceil(H / ch); r++) {
    const y = Math.round(r * ch * dpr) + 0.5;
    g.moveTo(0, y);
    g.lineTo(W * dpr, y);
  }
  g.stroke();
}

export class AsciiRenderer {
  private ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement;
  private dpr = 1;
  private width = 0;
  private height = 0;
  private cw = 12;
  private ch = 18;
  private cols = 0;
  private rows = 0;
  private fontFamily = "ui-monospace, Menlo, monospace";

  private dotKind = new Uint8Array(0); // 0 none, 1 blue, 2 green, 3 red, 4 pale
  private dotPhase = new Float32Array(0);
  private dotFreq = new Float32Array(0);
  private energy = new Float32Array(0);
  private energyTmp = new Float32Array(0);
  private heat = new Float32Array(0);
  /** AvaxHook: the octopus's ink cloud: spreads slowly and fades over a few seconds. */
  private ink = new Float32Array(0);
  private inkTmp = new Float32Array(0);
  private bucketOf = new Uint8Array(0);
  private bucketOrder = new Int32Array(0);
  private bucketCounts = new Int32Array(DOT_RGB.length * ALPHA_LEVELS + 1);
  private dotStyles: string[] = [];

  private sharkFlag = new Uint8Array(0);
  private sharkShade = new Float32Array(0);
  private sharkKey = new Uint32Array(0);
  private sharkDepth = new Float32Array(0);
  private sharkKind = new Uint8Array(0);
  /** Cells darkened by a shark's shadow on the seabed. */
  private sharkShadow = new Uint8Array(0);
  private spine = new Float32Array(SHARK_NODES * 2);
  private arc = new Float32Array(SHARK_NODES);
  private arcTotal = 1;
  private shape = SHAPES.classic;
  private sharkId = 0;
  private finTipLeft = 0;
  private finTipRight = 0;
  // Scratch outputs of sampleShark(), to avoid allocating per sample.
  private hitFlag = 0;
  private hitShade = 0;
  private hitS = 0;
  private hitV = 0;
  private hitDist = 0;
  /** Body half-width at the sampled point (px), to spot cells deep inside. */
  private hitW = 0;

  /** Cells holding a fish this frame (frame stamp); dots skip them. */
  private fishStamp = new Uint32Array(0);
  private frameId = 0;
  /** Fish cells bucketed by brightness, so each bucket is one fillStyle. */
  private fishBuckets: number[][] = FISH_ALPHAS.map(() => []);
  /** AvaxHook: fish in the AVAX red; the brightest bucket (glinting, near) runs paler. */
  private fishStyles = FISH_ALPHAS.map((a, k) => (k === FISH_ALPHAS.length - 1 ? `rgba(255,83,84,${a})` : `rgba(232,65,66,${a})`));
  private fishRef: World["fish"] = [];

  /** AvaxHook: page background and grid lines, so the ocean sits on either theme. */
  private bgColor: string;
  private jellyRgb = JELLY_RGB;
  private gridColor: string;

  constructor(private canvas: HTMLCanvasElement, theme: OceanTheme = {}) {
    this.bgColor = theme.background ?? "#000";
    // A light page (the light theme's background) gets the deeper jelly colours.
    const hex = this.bgColor.replace("#", "");
    const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
    this.jellyRgb = parseInt(full.slice(0, 2), 16) > 128 ? JELLY_RGB_LIGHT : JELLY_RGB;
    this.gridColor = theme.grid ?? "rgba(255,255,255,0.055)";
    if (theme.fish && /^#[0-9a-f]{6}$/i.test(theme.fish)) {
      const n = parseInt(theme.fish.slice(1), 16);
      this.fishStyles = FISH_ALPHAS.map((a) => `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`);
    }
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;
    this.bg = document.createElement("canvas");

    for (let c = 0; c < DOT_RGB.length; c++) {
      const [r, g, b] = DOT_RGB[c];
      for (let l = 0; l < ALPHA_LEVELS; l++) {
        const a = (DOT_BASE_ALPHA[c] * (l + 1)) / ALPHA_LEVELS;
        this.dotStyles.push(`rgba(${r},${g},${b},${a.toFixed(3)})`);
      }
    }
  }

  get cellWidth() {
    return this.cw;
  }

  get cellHeight() {
    return this.ch;
  }

  setFontFamily(family: string) {
    if (family) this.fontFamily = family;
  }

  resize(width: number, height: number, dpr: number) {
    const prevCols = this.cols;
    const prevRows = this.rows;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    // Oddsy: finer cells than upstream (width / 124, 8–13 px). The hero is wide and
    // short, so upstream's cells come out at their coarsest; smaller cells give the
    // sharks several times the resolution.
    this.cw = clamp(Math.round(width / 200), 7, 9);
    this.ch = Math.round(this.cw * 1.45);
    this.cols = Math.ceil(width / this.cw);
    this.rows = Math.ceil(height / this.ch);

    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.bg.width = this.canvas.width;
    this.bg.height = this.canvas.height;

    const n = this.cols * this.rows;
    if (this.cols !== prevCols || this.rows !== prevRows) {
      this.dotKind = new Uint8Array(n);
      this.dotPhase = new Float32Array(n);
      this.dotFreq = new Float32Array(n);
      this.energy = new Float32Array(n);
      this.energyTmp = new Float32Array(n);
      this.heat = new Float32Array(n);
      this.ink = new Float32Array(n);
      this.inkTmp = new Float32Array(n);
      this.bucketOf = new Uint8Array(n);
      this.bucketOrder = new Int32Array(n);
      this.sharkFlag = new Uint8Array(n);
      this.sharkShade = new Float32Array(n);
      this.sharkKey = new Uint32Array(n);
      this.sharkDepth = new Float32Array(n);
      this.sharkKind = new Uint8Array(n);
      this.sharkShadow = new Uint8Array(n);
      this.fishStamp = new Uint32Array(n);
    }

    for (let i = 0; i < n; i++) {
      const col = i % this.cols;
      const row = (i / this.cols) | 0;
      // No ambient dots: the grid stays black. Only the cyan wake lights cells.
      this.dotKind[i] = 0;
      this.dotPhase[i] = hash3(col, row, 23) * Math.PI * 2;
      this.dotFreq[i] = 0.3 + hash3(col, row, 37) * 1.1;
    }
    this.paintBackground();
  }

  private paintBackground() {
    const g = this.bg.getContext("2d");
    if (!g) return;
    const { width: W, height: H, dpr, cw, ch } = this;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = this.bgColor;
    g.fillRect(0, 0, W, H);
    paintGrid(g, W, H, cw, ch, dpr, this.gridColor);
  }

  render(world: World, dt: number) {
    const { ctx, dpr, cols, ch } = this;
    if (cols === 0) return;
    const t = world.time;

    this.consumeEvents(world);
    this.rasterizeSharks(world.sharks, t);
    this.rasterizeMantas(world.mantas, t);
    this.rasterizeOctopus(world.octopus, t);
    this.rasterizeJellies(world.jellies);
    this.depositWake(world);
    this.diffuse(dt);
    this.spreadInk(dt);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.markFish(world);
    this.drawDots(t);

    ctx.font = `600 ${Math.round(ch * 0.74)}px ${this.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    this.drawInk();
    this.drawHeat();
    this.drawFish();
    this.drawSharks(t);
  }

  // ── simulation → field ──────────────────────────────────────────────

  private cellIndex(x: number, y: number) {
    const c = Math.floor(x / this.cw);
    const r = Math.floor(y / this.ch);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return r * this.cols + c;
  }

  private stamp(field: Float32Array, x: number, y: number, radius: number, amount: number) {
    const c0 = Math.floor(x / this.cw);
    const r0 = Math.floor(y / this.ch);
    for (let r = r0 - radius; r <= r0 + radius; r++) {
      for (let c = c0 - radius; c <= c0 + radius; c++) {
        if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
        const d = Math.hypot(c - c0, (r - r0) * 1.4);
        if (d > radius + 0.5) continue;
        const i = r * this.cols + c;
        field[i] = Math.min(1.6, field[i] + amount * (1 - d / (radius + 1)));
      }
    }
  }

  private consumeEvents(world: World) {
    for (const e of world.events) {
      if (e.kind === "eat") {
        this.stamp(this.heat, e.x, e.y, 2, 1);
        this.stamp(this.energy, e.x, e.y, 3, 0.9);
      } else {
        this.stamp(this.energy, e.x, e.y, 6, 1.4);
      }
    }
    world.events.length = 0;
    const ink = world.ink;
    for (let k = 0; k + 2 < ink.length; k += 3) this.stamp(this.ink, ink[k], ink[k + 1], 2, ink[k + 2]);
    ink.length = 0;
  }

  private depositWake(world: World) {
    const { energy } = this;
    for (const f of world.fish) {
      if (!f.alive) continue;
      const i = this.cellIndex(f.x, f.y);
      if (i >= 0) energy[i] = Math.min(1.6, energy[i] + 0.012 + f.alarm * 0.03);
    }
    for (const sh of world.sharks) {
      // The tail sweeps the most water.
      for (let k = SHARK_NODES - 6; k < SHARK_NODES; k++) {
        const i = this.cellIndex(sh.nodes[k * 2], sh.nodes[k * 2 + 1]);
        if (i >= 0) energy[i] = Math.min(1.6, energy[i] + 0.05 + sh.speed * 0.0012);
      }
    }
    if (world.pointer.active) {
      this.stamp(energy, world.pointer.x, world.pointer.y, 1, 0.08);
    }
  }

  /** Blur + decay so wakes spread out like ripples and fade. */
  private diffuse(dt: number) {
    const { cols, rows, energy, energyTmp: tmp, heat } = this;
    const decay = Math.exp(-dt * 1.5);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const l = c > 0 ? energy[i - 1] : energy[i];
        const rt = c < cols - 1 ? energy[i + 1] : energy[i];
        const u = r > 0 ? energy[i - cols] : energy[i];
        const d = r < rows - 1 ? energy[i + cols] : energy[i];
        tmp[i] = (energy[i] * 4 + l + rt + u + d) * 0.125 * decay;
      }
    }
    this.energy = tmp;
    this.energyTmp = energy;
    const heatDecay = Math.exp(-dt * 2.2);
    for (let i = 0; i < heat.length; i++) heat[i] *= heatDecay;
  }

  // ── sharks ──────────────────────────────────────────────────────────

  /**
   * Classify one point against the current shark (spine/arc already built).
   * Body coordinates: s along the spine (0 snout → 1 tail), v across it.
   * Writes hit* fields and returns whether the point is on the shark.
   */
  /** Distance from a point to the current shark's spine polyline. */
  private spineDistance(px: number, py: number) {
    const { spine } = this;
    let best = Infinity;
    for (let k = 0; k < SHARK_NODES - 1; k++) {
      const ax = spine[k * 2];
      const ay = spine[k * 2 + 1];
      const sx = spine[(k + 1) * 2] - ax;
      const sy = spine[(k + 1) * 2 + 1] - ay;
      const len2 = sx * sx + sy * sy || 1;
      const u = clamp(((px - ax) * sx + (py - ay) * sy) / len2, 0, 1);
      const d2 = (px - ax - sx * u) ** 2 + (py - ay - sy * u) ** 2;
      if (d2 < best) best = d2;
    }
    return Math.sqrt(best);
  }

  private blockNear = new Uint8Array(0);

  private sampleShark(px: number, py: number, L: number) {
    const { spine, arc } = this;
    const N = SHARK_NODES;
    let best = Infinity;
    let bestS = 0;
    let bestSign = 1;
    let bestNx = 0;
    let bestNy = 0;
    for (let k = 0; k < N - 1; k++) {
      const ax = spine[k * 2];
      const ay = spine[k * 2 + 1];
      const sx = spine[(k + 1) * 2] - ax;
      const sy = spine[(k + 1) * 2 + 1] - ay;
      const len2 = sx * sx + sy * sy || 1;
      const u = clamp(((px - ax) * sx + (py - ay) * sy) / len2, 0, 1);
      const qx = ax + sx * u;
      const qy = ay + sy * u;
      const d2 = (px - qx) ** 2 + (py - qy) ** 2;
      if (d2 < best) {
        best = d2;
        const len = Math.sqrt(len2);
        bestS = (arc[k] + u * len) / this.arcTotal;
        bestSign = sx * (py - ay) - sy * (px - ax) >= 0 ? 1 : -1;
        bestNx = (-sy / len) * bestSign;
        bestNy = (sx / len) * bestSign;
      }
    }

    const a = Math.sqrt(best);
    const s = bestS;
    const u = s * L;
    const shape = this.shape;
    const w = shape.halfWidth(s) * L;
    this.hitW = w;
    this.hitDist = a;
    this.hitS = s;
    this.hitV = a * bestSign;

    const head = this.shape.head;
    if (head && u < L * (head.sweep + head.depth + head.notch)) {
      // Cephalofoil: a wide wing across the snout, its tips swept back toward the eyes,
      // and on a great hammerhead a shallow notch in the middle of the front edge.
      const span = L * head.span;
      const r = a / span;
      const front = L * head.sweep * r * r + L * head.notch * Math.max(0, 1 - r / 0.14);
      // Full depth almost to the tips, so the wing reads as a solid bar rather than a thin line.
      const depth = L * head.depth * (1 - 0.2 * r * r * r * r);
      if (r <= 1 && u >= front && u <= front + depth) {
        this.hitFlag = r > 0.84 ? FLAG_EYE : FLAG_BODY;
        this.hitShade = r > 0.84 ? 0 : 0.62 - 0.2 * r + (u < front + L * 0.012 ? 0.1 : 0);
        return true;
      }
    }

    if (a <= w) {
      const across = a / (w || 1);
      // Rounded back lit from the top-left; flanks fall off into shadow.
      const facing = (bestNx * -0.6 + bestNy * -0.8) * across;
      let shade = 0.58 - across * across * 0.42 + facing * 0.26;
      let flag = FLAG_BODY;
      if (s > shape.dorsal[0] && s < shape.dorsal[1] && across < 0.3) {
        // First dorsal fin, catching the light.
        flag = FLAG_RIDGE;
        shade = 1;
      } else if (s > shape.secondDorsal[0] && s < shape.secondDorsal[1] && across < 0.4) {
        shade = Math.max(shade, 0.82);
      } else if (shape.eye && s > shape.eye[0] && s < shape.eye[1] && across > 0.6) {
        flag = FLAG_EYE;
        shade = 0;
      } else if (s > shape.gills[0] && s < shape.gills[1] && across > 0.58) {
        // Five gill slits.
        if (Math.floor(((s - shape.gills[0]) / (shape.gills[1] - shape.gills[0])) * 5) % 2 === 0) shade *= 0.45;
      } else if (s < 0.05) {
        // Pale snout tip.
        shade = Math.max(shade, 0.7);
      } else if (shape === SHAPES.zebra && s > 0.08 && s < 0.55 && (across < 0.1 || Math.abs(across - 0.6) < 0.08)) {
        // Zebra sharks carry pale ridges down the back.
        shade = Math.max(shade, 0.8);
      } else if (shape === SHAPES.whaleshark && this.spotted(s, a * bestSign, L)) {
        // Pale spots all over the back.
        shade = 0.98;
      } else if (this.marked(s, a * bestSign, L, across)) {
        flag = FLAG_MARK;
      }
      this.hitFlag = flag;
      this.hitShade = shade;
      return true;
    }

    const tip = bestSign > 0 ? this.finTipRight : this.finTipLeft;
    const [p0, p1, p2] = shape.pectoral;
    if (
      inTriangle(u, a, L * p0, 0, L * p1, 0, L * p2, tip) &&
      // Falcate (sickle) fins get a concave trailing edge.
      !(shape.falcate && inTriangle(u, a, L * p1, 0, L * (p1 + (p2 - p1) * 0.33), tip * 0.55, L * p2, tip))
    ) {
      this.hitFlag = this.marked(s, a * bestSign, L, 0) ? FLAG_MARK : FLAG_FIN;
      this.hitShade = 0.38 + 0.22 * (1 - clamp(a / tip, 0, 1));
      return true;
    }
    const [v0, v1, v2, vr] = shape.pelvic;
    if (
      inTriangle(u, a, L * v0, 0, L * v1, 0, L * v2, L * vr) ||
      // Forked caudal fin.
      (shape.caudal > 0 && inTriangle(u, a, L * 0.86, 0, L * 0.95, 0, L, L * shape.caudal))
    ) {
      this.hitFlag = FLAG_FIN;
      this.hitShade = 0.36;
      return true;
    }
    return false;
  }

  /** AvaxHook: a whale shark's white spots, on a jittered grid that rides with the skin. */
  private spotted(s: number, v: number, L: number) {
    if (s < 0.08 || s > 0.82) return false;
    const gu = s / 0.045;
    const gv = v / (L * 0.035);
    const cu = Math.floor(gu);
    const cv = Math.floor(gv);
    const jx = hash3(cu, cv, this.sharkId) * 0.5 + 0.25;
    const jy = hash3(cu, cv, this.sharkId + 7) * 0.5 + 0.25;
    return (gu - cu - jx) ** 2 + (gv - cv - jy) ** 2 < 0.06;
  }

  /** Whether a body point (s along, v across) falls on a dark marking. */
  private marked(s: number, v: number, L: number, across: number) {
    if (this.shape === SHAPES.tiger) {
      // Wavy vertical bars over the back half, fading out toward the head.
      if (s < 0.2 || s > 0.9 || across > 0.85) return false;
      const wobble = 0.35 * Math.sin((v / L) * 25 + s * 5);
      const bar = Math.sin(s * Math.PI * 2 * 9 + wobble);
      return bar > 0.65 - 0.5 * smoothstep(0.2, 0.42, s) + 0.4 * smoothstep(0.8, 0.9, s);
    }
    if (this.shape === SHAPES.zebra) {
      // Leopard spots on a jittered grid, so they ride along with the skin.
      if (s < 0.07) return false;
      const gu = (s * L) / (L * 0.06);
      const gv = v / (L * 0.045);
      const cu = Math.floor(gu);
      const cv = Math.floor(gv);
      const jx = hash3(cu, cv, this.sharkId) * 0.5 + 0.25;
      const jy = hash3(cu, cv, this.sharkId + 11) * 0.5 + 0.25;
      return (gu - cu - jx) ** 2 + (gv - cv - jy) ** 2 < 0.08;
    }
    return false;
  }

  /**
   * Build a smooth, undulating render spine from the sim spine, then
   * supersample every cell in the shark's bounding box against the shape.
   * Fully covered cells become solid skin; partial cells become edge glyphs.
   */
  private rasterizeSharks(sharks: Shark[], t: number) {
    const { sharkFlag, sharkShade, sharkKey, sharkDepth, sharkKind, sharkShadow, spine, arc, cw, ch, cols, rows } = this;
    sharkFlag.fill(0);
    sharkShadow.fill(0);

    for (const sh of sharks) {
      const L = sh.length;
      const N = SHARK_NODES;
      const n = sh.nodes;
      const swim = clamp(sh.speed / 60, 0.4, 1.4);
      this.shape = SHAPES[sh.kind];
      this.sharkId = sh.id;
      const kindIndex = KINDS.indexOf(sh.kind);

      // Travelling body wave, growing toward the tail.
      for (let k = 0; k < N; k++) {
        const s = k / (N - 1);
        const a = Math.max(0, k - 1);
        const b = Math.min(N - 1, k + 1);
        let tx = n[a * 2] - n[b * 2];
        let ty = n[a * 2 + 1] - n[b * 2 + 1];
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl;
        ty /= tl;
        const amp = L * 0.05 * (0.1 + 0.9 * Math.pow(s, 1.8)) * swim;
        const off = amp * Math.sin(sh.phase - s * 5.2);
        spine[k * 2] = n[k * 2] - ty * off;
        spine[k * 2 + 1] = n[k * 2 + 1] + tx * off;
      }
      arc[0] = 0;
      for (let k = 1; k < N; k++) {
        arc[k] =
          arc[k - 1] +
          Math.hypot(spine[k * 2] - spine[(k - 1) * 2], spine[k * 2 + 1] - spine[(k - 1) * 2 + 1]);
      }
      this.arcTotal = arc[N - 1] || 1;

      // Bank into turns: the inside fin foreshortens, the outside one spreads.
      const bank = clamp(sh.turn * 0.45, -0.35, 0.35);
      const flex = 1 + 0.06 * Math.sin(sh.phase * 0.5);
      const reachFin = this.shape.pectoral[3];
      this.finTipRight = L * reachFin * flex * (1 - bank);
      this.finTipLeft = L * reachFin * flex * (1 + bank);

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let k = 0; k < N; k++) {
        minX = Math.min(minX, spine[k * 2]);
        maxX = Math.max(maxX, spine[k * 2]);
        minY = Math.min(minY, spine[k * 2 + 1]);
        maxY = Math.max(maxY, spine[k * 2 + 1]);
      }
      const reach = L * 0.36;
      const c0 = Math.max(0, Math.floor((minX - reach) / cw));
      const c1 = Math.min(cols - 1, Math.floor((maxX + reach) / cw));
      const r0 = Math.max(0, Math.floor((minY - reach) / ch));
      const r1 = Math.min(rows - 1, Math.floor((maxY + reach) / ch));
      if (c0 > c1 || r0 > r1) continue;

      const skipBeyond = reach + Math.hypot(cw, ch);
      const edgeBand = Math.hypot(cw, ch);
      const shadowDc = Math.round((L * 0.035) / cw) + 1;
      const shadowDr = Math.round((L * 0.02) / ch) + 1;

      // AvaxHook: most of the box is open water. Test it in BLOCK×BLOCK cell blocks
      // first, one spine distance per block, and skip blocks nowhere near the shark.
      const bCols = Math.floor((c1 - c0) / BLOCK) + 1;
      const bRows = Math.floor((r1 - r0) / BLOCK) + 1;
      if (this.blockNear.length < bCols * bRows) this.blockNear = new Uint8Array(bCols * bRows * 2);
      const blockNear = this.blockNear;
      const blockReach = skipBeyond + Math.hypot(cw * BLOCK, ch * BLOCK) / 2;
      for (let br = 0; br < bRows; br++) {
        for (let bc = 0; bc < bCols; bc++) {
          const bx = (c0 + bc * BLOCK + BLOCK / 2) * cw;
          const by = (r0 + br * BLOCK + BLOCK / 2) * ch;
          blockNear[br * bCols + bc] = this.spineDistance(bx, by) < blockReach ? 1 : 0;
        }
      }

      for (let r = r0; r <= r1; r++) {
        const brow = (((r - r0) / BLOCK) | 0) * bCols;
        for (let c = c0; c <= c1; c++) {
          if (!blockNear[brow + (((c - c0) / BLOCK) | 0)]) continue;
          const x = c * cw;
          const y = r * ch;
          const centerHit = this.sampleShark(x + cw / 2, y + ch / 2, L);
          if (!centerHit && this.hitDist > skipBeyond) continue;
          const flag = this.hitFlag;
          const shade = this.hitShade;
          const s = this.hitS;
          const v = this.hitV;

          // AvaxHook: a body cell well inside the outline is fully covered; only
          // cells near the edge pay for the four extra anti-aliasing samples.
          let coverage: number;
          if (centerHit && flag === FLAG_BODY && this.hitDist < this.hitW - edgeBand) {
            coverage = 1;
          } else {
            let hits = centerHit ? 1 : 0;
            for (let k = 0; k < SUBSAMPLES.length; k += 2) {
              if (this.sampleShark(x + SUBSAMPLES[k] * cw, y + SUBSAMPLES[k + 1] * ch, L)) hits++;
            }
            if (hits === 0) continue;
            coverage = hits / 5;
          }

          const i = r * cols + c;
          // Body-anchored key so each glyph rides along with the skin.
          const key = (hash3(Math.round(s * 52), Math.round(v / (cw * 0.9)), sh.id) * 4294967295) >>> 0;
          sharkKey[i] = key;
          sharkDepth[i] = sh.depth;
          sharkKind[i] = kindIndex;

          if (centerHit && coverage >= 0.6) {
            sharkFlag[i] = flag;
            const flicker = (hash3(c, r, Math.floor(t * 6)) - 0.5) * 0.06;
            sharkShade[i] = clamp(shade + flicker, 0, 1);
            const sc = c + shadowDc;
            const sr = r + shadowDr;
            if (sc < cols && sr < rows) sharkShadow[sr * cols + sc] = 1;
          } else {
            sharkFlag[i] = FLAG_EDGE;
            sharkShade[i] = coverage;
          }
        }
      }
    }
  }

  /**
   * AvaxHook: manta rays, written into the sharks' cell buffers so they share
   * their look. Drawn under the sharks: cells a shark already holds are skipped.
   */
  private mantaHit: MantaHit = { part: 0, shade: 0, along: 0, across: 0, dist: 0 };
  private rasterizeMantas(mantas: Manta[], t: number) {
    const { sharkFlag, sharkShade, sharkKey, sharkDepth, sharkKind, sharkShadow, cw, ch, cols, rows, mantaHit: hit } = this;
    const kindIndex = KINDS.indexOf("classic");
    for (const m of mantas) {
      const L = m.length;
      const reach = L * 1.35;
      const c0 = Math.max(0, Math.floor((m.x - reach) / cw));
      const c1 = Math.min(cols - 1, Math.floor((m.x + reach) / cw));
      const r0 = Math.max(0, Math.floor((m.y - reach) / ch));
      const r1 = Math.min(rows - 1, Math.floor((m.y + reach) / ch));
      if (c0 > c1 || r0 > r1) continue;
      const shadowDc = Math.round((L * 0.05) / cw) + 1;
      const shadowDr = Math.round((L * 0.035) / ch) + 1;
      const near = Math.hypot(cw, ch) * 1.5;

      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const i = r * cols + c;
          if (sharkFlag[i]) continue;
          const x = c * cw;
          const y = r * ch;
          sampleManta(m, x + cw / 2, y + ch / 2, hit);
          const part = hit.part;
          if (part === MANTA_NONE && hit.dist > near) continue;
          const shade = hit.shade;
          const along = hit.along;
          const across = hit.across;

          let hits = part !== MANTA_NONE ? 1 : 0;
          for (let k = 0; k < SUBSAMPLES.length; k += 2) {
            if (sampleManta(m, x + SUBSAMPLES[k] * cw, y + SUBSAMPLES[k + 1] * ch, hit).part !== MANTA_NONE) hits++;
          }
          if (hits === 0) continue;
          const coverage = hits / 5;

          sharkKey[i] = (hash3(Math.round(along / (cw * 0.9)), Math.round(across / (cw * 0.9)), m.id) * 4294967295) >>> 0;
          sharkDepth[i] = 0.85;
          sharkKind[i] = kindIndex;
          if (part !== MANTA_NONE && coverage >= 0.6) {
            sharkFlag[i] = part === MANTA_EYE ? FLAG_EYE : part === MANTA_BODY ? FLAG_BODY : FLAG_FIN;
            const flicker = (hash3(c, r, Math.floor(t * 6)) - 0.5) * 0.06;
            sharkShade[i] = clamp(shade + flicker, 0, 1);
            const sc = c + shadowDc;
            const sr = r + shadowDr;
            if (sc < cols && sr < rows) sharkShadow[sr * cols + sc] = 1;
          } else {
            sharkFlag[i] = FLAG_EDGE;
            sharkShade[i] = coverage;
          }
        }
      }
    }
  }

  /**
   * AvaxHook: the octopus, written into the sharks' cell buffers like the mantas (under the
   * sharks), in its own rusty tint.
   */
  private octoHit: OctoHit = { part: 0, shade: 0, along: 0, across: 0 };
  private rasterizeOctopus(o: Octopus | null, t: number) {
    if (!o) return;
    const { sharkFlag, sharkShade, sharkKey, sharkDepth, sharkKind, sharkShadow, cw, ch, cols, rows, octoHit: hit } = this;
    const reach = octopusReach(o);
    const c0 = Math.max(0, Math.floor((o.x - reach) / cw));
    const c1 = Math.min(cols - 1, Math.floor((o.x + reach) / cw));
    const r0 = Math.max(0, Math.floor((o.y - reach) / ch));
    const r1 = Math.min(rows - 1, Math.floor((o.y + reach) / ch));
    const thin = cw * 0.5;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * cols + c;
        if (sharkFlag[i]) continue;
        sampleOctopus(o, c * cw + cw / 2, r * ch + ch / 2, thin, hit);
        if (hit.part === OCTO_NONE) continue;
        sharkKey[i] = (hash3(Math.round(hit.along / (cw * 0.9)), Math.round(hit.across / (cw * 0.9)), 31) * 4294967295) >>> 0;
        sharkDepth[i] = 0.9;
        sharkKind[i] = OCTO_KIND;
        sharkFlag[i] = hit.part === OCTO_EYE ? FLAG_EYE : hit.part === OCTO_BODY ? FLAG_BODY : hit.part === OCTO_SUCKER ? FLAG_MARK : FLAG_FIN;
        const flicker = (hash3(c, r, Math.floor(t * 6)) - 0.5) * 0.06;
        sharkShade[i] = clamp(hit.shade + flicker, 0, 1);
        if (c + 1 < cols && r + 1 < rows) sharkShadow[(r + 1) * cols + c + 1] = 1;
      }
    }
  }

  /** AvaxHook: jellyfish, under everything else in the buffers; glyph-only, so they look see-through. */
  private jellyHit: JellyHit = { part: 0, shade: 0 };
  private rasterizeJellies(jellies: Jelly[]) {
    const { sharkFlag, sharkShade, sharkKey, sharkDepth, sharkKind, cw, ch, cols, rows, jellyHit: hit } = this;
    const thin = cw * 0.5;
    for (const j of jellies) {
      if (j.returnAt) continue;
      const side = j.r * 3.2;
      const c0 = Math.max(0, Math.floor((j.x - side) / cw));
      const c1 = Math.min(cols - 1, Math.floor((j.x + side) / cw));
      const r0 = Math.max(0, Math.floor((j.y - j.r * 2) / ch));
      const r1 = Math.min(rows - 1, Math.floor((j.y + j.r * 4.4) / ch));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const i = r * cols + c;
          if (sharkFlag[i]) continue;
          sampleJelly(j, c * cw + cw / 2, r * ch + ch / 2, thin, hit);
          if (hit.part === JELLY_NONE) continue;
          sharkFlag[i] = hit.part === JELLY_BELL ? FLAG_JELLY : hit.part === JELLY_RIM ? FLAG_JELLY_RIM : FLAG_STRAND;
          sharkShade[i] = hit.shade;
          sharkKey[i] = (hash3(c, r, j.id) * 4294967295) >>> 0;
          sharkDepth[i] = 0.8;
          sharkKind[i] = JELLY_KIND + j.hue;
        }
      }
    }
  }

  /** AvaxHook: the ink cloud spreads a little and fades. */
  private spreadInk(dt: number) {
    const { cols, rows, ink, inkTmp: tmp } = this;
    const decay = Math.exp(-dt * 0.45);
    let any = false;
    for (let i = 0; i < ink.length; i++) if (ink[i] > 0.01) { any = true; break; }
    if (!any) return;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const l = c > 0 ? ink[i - 1] : ink[i];
        const rt = c < cols - 1 ? ink[i + 1] : ink[i];
        const u = r > 0 ? ink[i - cols] : ink[i];
        const d = r < rows - 1 ? ink[i + cols] : ink[i];
        // Mostly stays put: a slow bloom, not a ripple.
        tmp[i] = (ink[i] * 12 + l + rt + u + d) * 0.0625 * decay;
      }
    }
    this.ink = tmp;
    this.inkTmp = ink;
  }

  private drawInk() {
    const { ctx, ink, cols, cw, ch, sharkFlag } = this;
    for (let i = 0; i < ink.length; i++) {
      const v = ink[i];
      if (v < 0.06 || sharkFlag[i]) continue;
      const col = i % cols;
      const row = (i / cols) | 0;
      const a = Math.min(0.85, v * 0.7);
      ctx.fillStyle = `rgba(92,70,150,${a.toFixed(2)})`;
      ctx.fillText(INK_GLYPHS[clamp(Math.floor(v * 2.6), 0, INK_GLYPHS.length - 1)], col * cw + cw / 2, row * ch + ch / 2 + 1);
    }
  }

  private drawSharks(t: number) {
    const { ctx, cols, rows, cw, ch, sharkFlag, sharkShade, sharkKey, sharkDepth, sharkKind } = this;
    const n = cols * rows;
    for (let i = 0; i < n; i++) {
      const flag = sharkFlag[i];
      if (!flag) continue;
      const col = i % cols;
      const row = (i / cols) | 0;
      const x = col * cw;
      const y = row * ch;
      const key = sharkKey[i];
      const shade = sharkShade[i];
      const dim = 0.7 + 0.3 * sharkDepth[i];

      // AvaxHook: jellyfish: a glyph alone in the jelly's colour, faint toward the tentacle tips.
      if (flag >= FLAG_JELLY) {
        const [jr, jg, jb] = this.jellyRgb[sharkKind[i] - JELLY_KIND] ?? this.jellyRgb[0];
        const pulse = 0.85 + 0.15 * Math.sin(t * 3 + (key % 13));
        const a = flag === FLAG_STRAND ? 0.3 + 0.55 * shade : Math.min(1, (0.6 + 0.45 * shade) * pulse);
        ctx.fillStyle = `rgba(${jr},${jg},${jb},${a.toFixed(2)})`;
        const set = flag === FLAG_STRAND ? STRAND_GLYPHS : flag === FLAG_JELLY_RIM ? "~-=" : JELLY_GLYPHS;
        ctx.fillText(set[(key >>> 8) % set.length], x + cw / 2, y + ch / 2 + 1);
        continue;
      }

      const [tr, tg, tb] = TINTS[sharkKind[i]];

      // Colours re-roll on a staggered clock so the hide shimmers.
      const tick = Math.floor(t * 2.4 + (key % 997) / 97);
      const roll = hash3(key, tick, 7);

      if (flag === FLAG_EDGE) {
        // Soft, anti-aliased silhouette: no block, just a light glyph.
        const set = shade >= 0.5 ? EDGE_HEAVY : EDGE_LIGHT;
        const g = (70 + shade * 80) * dim;
        ctx.fillStyle =
          roll < 0.07
            ? ACCENTS[key % ACCENTS.length]
            : `rgb(${Math.round(g * tr)},${Math.round(g * tg)},${Math.min(255, Math.round(g * tb + 6))})`;
        ctx.fillText(set[(key >>> 8) % set.length], x + cw / 2, y + ch / 2 + 1);
        continue;
      }

      let level: number;
      let glyph: string;
      if (flag === FLAG_RIDGE) {
        level = 226;
        glyph = RIDGE_GLYPHS[(key >>> 8) % RIDGE_GLYPHS.length];
      } else if (flag === FLAG_EYE) {
        level = 12;
        glyph = "o";
      } else if (flag === FLAG_MARK) {
        level = 24 + shade * 22;
        glyph = MARK_GLYPHS[(key >>> 8) % MARK_GLYPHS.length];
      } else if (flag === FLAG_FIN) {
        level = 40 + shade * 120;
        glyph = FIN_GLYPHS[(key >>> 8) % FIN_GLYPHS.length];
      } else {
        level = 46 + shade * 160;
        const jitter = ((key >>> 4) % 3) - 1;
        glyph = SKIN_RAMP[clamp(Math.floor((1 - shade) * 8.99) + jitter, 0, SKIN_RAMP.length - 1)];
      }
      level *= dim;
      // Tinted per species; the classic tint is a cool blue-grey, like a back seen through deep water.
      ctx.fillStyle = `rgb(${Math.min(255, Math.round(level * tr))},${Math.min(255, Math.round(level * tg))},${Math.min(255, Math.round(level * tb + 4))})`;
      ctx.fillRect(x + 1, y + 1, cw - 1, ch - 1);

      let color: string;
      if (flag === FLAG_EYE) color = "#9aa0ad";
      else if (flag === FLAG_MARK) color = `rgb(${Math.round(70 * tr)},${Math.round(70 * tg)},${Math.round(70 * tb)})`;
      else if (roll < 0.09) color = ACCENTS[key % ACCENTS.length];
      else if (roll < 0.13) color = "#ffffff";
      else color = shade > 0.55 ? "#0e0f13" : "#1b1d24";
      ctx.fillStyle = color;
      ctx.fillText(glyph, x + cw / 2, y + ch / 2 + 1);
    }
  }

  // ── fish, dots, heat ────────────────────────────────────────────────

  /**
   * Oddsy: each fish is a three-glyph ASCII fish ("><>" swimming right, "<><"
   * swimming left) instead of a single dash, so it reads as a fish. It takes
   * three cells; nearer fish claim theirs first, and a fish whose cells are
   * taken (by another fish or a shark) is skipped this frame. Bucketed by
   * brightness: far fish dim, near fish brighter, turning or panicking fish glint.
   */
  private markFish(world: World) {
    const { fishStamp, fishBuckets, sharkFlag, cols } = this;
    const frame = ++this.frameId;
    for (const bucket of fishBuckets) bucket.length = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (let fi = 0; fi < world.fish.length; fi++) {
        const f = world.fish[fi];
        if (!f.alive || (f.depth > 0.78 ? 0 : 1) !== pass) continue;
        const i = this.cellIndex(f.x, f.y);
        if (i < 0) continue;
        // Near fish are drawn big (5 glyphs), the rest small (3 glyphs).
        const half = f.depth > 0.86 ? 2 : 1;
        const col = i % cols;
        if (col < half || col > cols - 1 - half) continue;
        let free = true;
        for (let k = -half; k <= half && free; k++) if (fishStamp[i + k] === frame || sharkFlag[i + k]) free = false;
        if (!free) continue;
        for (let k = -half; k <= half; k++) fishStamp[i + k] = frame;
        const glint = clamp(Math.abs(f.turn) / 3.5, 0, 1);
        const v = 0.3 + (0.4 * (f.depth - 0.55)) / 0.45 + 0.3 * Math.max(glint, f.alarm);
        fishBuckets[clamp(Math.floor(v * FISH_ALPHAS.length), 0, FISH_ALPHAS.length - 1)].push(fi);
      }
    }
    this.fishRef = world.fish;
  }

  private drawFish() {
    const { ctx, cw, fishBuckets, fishRef } = this;
    for (let b = 0; b < fishBuckets.length; b++) {
      const bucket = fishBuckets[b];
      if (!bucket.length) continue;
      ctx.fillStyle = this.fishStyles[b];
      for (const fi of bucket) {
        const f = fishRef[fi];
        // AvaxHook: drawn at the fish's own position, not snapped to its cell, so it glides
        // instead of hopping a whole cell (about 12px down) at a time. The cells it claimed
        // in markFish still hide the dots underneath.
        const x = f.x;
        const y = f.y + 1;
        // The tail beats between two glyphs on the fish's own tail-beat clock.
        const beat = Math.sin(f.phase) > 0;
        const big = f.depth > 0.86;
        // Written swimming right, tail first; mirrored for fish swimming left.
        const right = big ? [beat ? ">" : "}", "<", "(", "°", ">"] : [beat ? ">" : "}", "<", ">"];
        const glyphs = f.facing > 0 ? right : right.map((g) => MIRROR[g] ?? g).reverse();
        const start = -((glyphs.length - 1) / 2);
        for (let k = 0; k < glyphs.length; k++) ctx.fillText(glyphs[k], x + (start + k) * cw, y);
      }
    }
  }

  private drawHeat() {
    const { ctx, heat, cols, cw, ch } = this;
    for (let i = 0; i < heat.length; i++) {
      const h = heat[i];
      if (h < 0.08) continue;
      const col = i % cols;
      const row = (i / cols) | 0;
      ctx.fillStyle = h > 0.5 ? `rgba(255,120,60,${h.toFixed(2)})` : `rgba(220,40,40,${(h * 1.6).toFixed(2)})`;
      ctx.fillText(h > 0.6 ? "*" : "·", col * cw + cw / 2, row * ch + ch / 2 + 1);
    }
  }

  /**
   * Every cell's dot twinkles on its own clock, is modulated by slow
   * caustic light bands, and flares cyan where the wake field is strong.
   * Dots are bucketed by colour/alpha so each bucket is one fillStyle.
   */
  private drawDots(t: number) {
    const { ctx, cols, rows, cw, ch, dotKind, dotPhase, dotFreq, energy, sharkFlag, sharkShadow, fishStamp, frameId } = this;
    const { bucketOf, bucketOrder, bucketCounts } = this;
    const n = cols * rows;
    const SKIP = bucketCounts.length - 1;
    bucketCounts.fill(0);

    for (let i = 0; i < n; i++) {
      const e = energy[i];
      const kind = dotKind[i];
      if (sharkFlag[i] || fishStamp[i] === frameId || (kind === 0 && e < 0.45)) {
        bucketOf[i] = SKIP;
        continue;
      }
      let bucket: number;
      if (e > 0.45) {
        const level = clamp(Math.floor((e - 0.45) * 5), 0, ALPHA_LEVELS - 1);
        bucket = WAKE * ALPHA_LEVELS + level;
      } else {
        const col = i % cols;
        const row = (i / cols) | 0;
        // Dots stay bright and crisp; the twinkle is a gentle breathe, not a fade.
        const twinkle = 0.5 + 0.5 * Math.sin(t * dotFreq[i] + dotPhase[i]);
        const caustic = 0.85 + 0.15 * Math.sin(col * 0.11 + t * 0.35) * Math.sin(row * 0.17 - t * 0.27);
        let v = clamp((0.55 + 0.45 * twinkle) * caustic + e * 2, 0, 1);
        if (sharkShadow[i]) v *= 0.2;
        bucket = (kind - 1) * ALPHA_LEVELS + clamp(Math.floor(v * ALPHA_LEVELS), 0, ALPHA_LEVELS - 1);
      }
      bucketOf[i] = bucket;
      bucketCounts[bucket]++;
    }

    // Counting sort cells by bucket.
    const starts = new Int32Array(bucketCounts.length);
    for (let b = 1; b < bucketCounts.length; b++) starts[b] = starts[b - 1] + bucketCounts[b - 1];
    const cursor = starts.slice();
    for (let i = 0; i < n; i++) {
      const b = bucketOf[i];
      if (b !== SKIP) bucketOrder[cursor[b]++] = i;
    }

    const small = Math.max(2, Math.round(cw * 0.19));
    const large = small + 1;
    for (let b = 0; b < SKIP; b++) {
      const count = bucketCounts[b];
      if (!count) continue;
      ctx.fillStyle = this.dotStyles[b];
      const size = b >= WAKE * ALPHA_LEVELS ? large : small;
      const start = starts[b];
      for (let k = start; k < start + count; k++) {
        const i = bucketOrder[k];
        const col = i % cols;
        const row = (i / cols) | 0;
        // Sit the dot low-right in its cell, as in the reference.
        ctx.fillRect(Math.round(col * cw + cw * 0.66 - size / 2), Math.round(row * ch + ch * 0.64 - size / 2), size, size);
      }
    }
  }
}
