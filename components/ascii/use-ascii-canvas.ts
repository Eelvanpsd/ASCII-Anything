import { useEffect, useRef, type CSSProperties } from 'react';

/** Character ramps ordered from lightest to densest. */
export const CHARSETS = {
  standard: ' .:-=+*#%@',
  detailed: ' .\'`^",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$',
  blocks: ' ░▒▓█',
  dots: ' ·•●',
  binary: ' 01',
  minimal: ' .oO@',
} as const;

export type AsciiPointer = {
  /** Position in CSS pixels, relative to the canvas. */
  x: number;
  y: number;
  /** Position in grid cells. */
  col: number;
  row: number;
  active: boolean;
  down: boolean;
};

export type AsciiFrame = {
  ctx: CanvasRenderingContext2D;
  cols: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  width: number;
  height: number;
  /** Seconds since the canvas started animating. */
  time: number;
  /** Seconds since the previous frame. */
  delta: number;
  pointer: AsciiPointer;
  /** Draw one character into a cell. */
  put: (col: number, row: number, char: string, alpha?: number, color?: string) => void;
  /** Fill a cell with a flat color, leaving a one pixel gap so cells read as tiles. */
  fill: (col: number, row: number, color: string, alpha?: number) => void;
  /**
   * Fill a cell with an RGB tint at a brightness level, then draw a character on it.
   * Levels above 1 blend toward white. The character color contrasts with the tile unless `ink` is given.
   */
  tile: (col: number, row: number, rgb: AsciiRgb, level?: number, char?: string, ink?: string) => void;
};

export type AsciiRgb = readonly [number, number, number];

export type AsciiDraw = (frame: AsciiFrame) => void;

export type AsciiCanvasOptions = {
  /** Font size of one cell in pixels. */
  cellSize?: number;
  /** Defaults to the canvas element's inherited font family. */
  fontFamily?: string;
  /** Render a single frame and redraw only when props or the pointer change. */
  paused?: boolean;
  fps?: number;
  /** Lay the grid out as crisp, near-square tiles with centered bold characters. For scene components. */
  tiles?: boolean;
  /** Color of a faint cell grid drawn behind everything. Only with `tiles`. */
  grid?: string;
};

export const asciiCanvasStyle: CSSProperties = { display: 'block', width: '100%', height: '100%' };

/** Pick a character from a ramp for a 0 to 1 value. */
export function glyph(charset: string, value: number) {
  const index = Math.floor(value * charset.length);
  return charset[index < 0 ? 0 : index >= charset.length ? charset.length - 1 : index];
}

/**
 * Sizes a canvas to its box, splits it into a character grid and calls `draw`
 * every frame. Pauses when off screen and settles on a still frame when the
 * user prefers reduced motion.
 */
export function useAsciiCanvas(draw: AsciiDraw, options: AsciiCanvasOptions = {}) {
  const { cellSize = 12, fontFamily, paused = false, fps = 30, tiles = false, grid } = options;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  const refreshRef = useRef<(() => void) | null>(null);

  // Runs after every render so new props reach the next frame.
  useEffect(() => {
    drawRef.current = draw;
    refreshRef.current?.();
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const still = paused || reduced;
    const pointer: AsciiPointer = { x: 0, y: 0, col: -1, row: -1, active: false, down: false };

    let offsetX = 0;
    let offsetY = 0;
    let baseColor = '#fff';
    let glyphX = 0;
    const tones = new Map<number, string>();
    const tone = (r: number, g: number, b: number) => {
      const key = (r << 16) | (g << 8) | b;
      let value = tones.get(key);
      if (!value) {
        value = `rgb(${r} ${g} ${b})`;
        tones.set(key, value);
      }
      return value;
    };
    const paint = (color: string, alpha: number) => {
      if (color !== lastColor) {
        ctx.fillStyle = color;
        lastColor = color;
      }
      if (alpha !== lastAlpha) {
        ctx.globalAlpha = alpha > 1 ? 1 : alpha;
        lastAlpha = alpha;
      }
    };
    let lastColor = '';
    let lastAlpha = 1;
    let raf = 0;
    let last = 0;
    let visible = true;
    let disposed = false;

    const frame: AsciiFrame = {
      ctx,
      cols: 0,
      rows: 0,
      cellWidth: 1,
      cellHeight: 1,
      width: 0,
      height: 0,
      time: 0,
      delta: 0,
      pointer,
      put(col, row, char, alpha = 1, color = baseColor) {
        if (char === ' ' || alpha <= 0) return;
        if (color !== lastColor) {
          ctx.fillStyle = color;
          lastColor = color;
        }
        if (alpha !== lastAlpha) {
          ctx.globalAlpha = alpha > 1 ? 1 : alpha;
          lastAlpha = alpha;
        }
        ctx.fillText(char, offsetX + col * frame.cellWidth + glyphX, offsetY + row * frame.cellHeight + (tiles ? 2 : 0));
      },
      fill(col, row, color, alpha = 1) {
        if (alpha <= 0) return;
        paint(color, alpha);
        ctx.fillRect(offsetX + col * frame.cellWidth + 1, offsetY + row * frame.cellHeight + 1, frame.cellWidth - 1, frame.cellHeight - 1);
      },
      tile(col, row, rgb, level = 1, char, ink) {
        const q = level < 0 ? 0 : level > 2 ? 2 : level;
        const lift = q > 1 ? q - 1 : 0;
        const k = q > 1 ? 1 : q;
        // Channels snap to steps of 8 so the color cache stays small.
        const snap = (value: number) => Math.min(255, Math.round(value / 8) * 8);
        const shade = (value: number) => snap(value * k + (255 - value * k) * lift);
        frame.fill(col, row, tone(shade(rgb[0]), shade(rgb[1]), shade(rgb[2])));
        if (!char || char === ' ') return;
        // Dark ink on bright tiles, lighter ink on dark ones.
        const f = q > 0.6 ? 0.22 * k : Math.min(1, k + 0.4);
        const w = q > 0.6 ? 0 : 0.12;
        const tint = (value: number) => snap(value * f + (255 - value * f) * w);
        frame.put(col, row, char, 1, ink ?? tone(tint(rgb[0]), tint(rgb[1]), tint(rgb[2])));
      },
    };

    const render = (delta: number) => {
      if (!frame.cols || !frame.rows) return;
      frame.time += delta;
      frame.delta = delta;
      ctx.clearRect(0, 0, frame.width, frame.height);
      ctx.globalAlpha = 1;
      if (tiles && grid) {
        ctx.fillStyle = grid;
        for (let col = 0; col <= frame.cols; col++) ctx.fillRect(offsetX + col * frame.cellWidth, offsetY, 1, frame.rows * frame.cellHeight);
        for (let row = 0; row <= frame.rows; row++) ctx.fillRect(offsetX, offsetY + row * frame.cellHeight, frame.cols * frame.cellWidth, 1);
      }
      ctx.fillStyle = baseColor;
      lastAlpha = 1;
      lastColor = baseColor;
      drawRef.current(frame);
    };

    // Reduced motion: advance simulations far enough to show a full still frame.
    const settle = () => {
      const steps = reduced ? 60 : 1;
      for (let i = 0; i < steps; i++) render(reduced ? 1 / 30 : 0);
    };

    const resize = () => {
      if (disposed) return;
      // Layout size, not the painted size, so the grid stays right inside a scaled parent.
      const rect = { width: canvas.clientWidth, height: canvas.clientHeight };
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const style = getComputedStyle(canvas);
      frame.width = rect.width;
      frame.height = rect.height;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.textBaseline = 'top';
      baseColor = style.color;
      if (tiles) {
        frame.cellHeight = Math.round(cellSize * 1.2);
        frame.cellWidth = Math.round(cellSize * 0.84);
        ctx.font = `600 ${Math.round(frame.cellHeight * 0.74)}px ${fontFamily ?? style.fontFamily}`;
        ctx.textAlign = 'center';
        glyphX = frame.cellWidth / 2 + 0.5;
      } else {
        ctx.font = `${style.fontWeight} ${cellSize}px ${fontFamily ?? style.fontFamily}`;
        ctx.textAlign = 'start';
        glyphX = 0;
        frame.cellWidth = ctx.measureText('M').width || cellSize * 0.6;
        frame.cellHeight = Math.round(cellSize * 1.2);
      }
      frame.cols = Math.floor(rect.width / frame.cellWidth);
      frame.rows = Math.floor(rect.height / frame.cellHeight);
      offsetX = (rect.width - frame.cols * frame.cellWidth) / 2;
      offsetY = (rect.height - frame.rows * frame.cellHeight) / 2;
      if (tiles) {
        offsetX = Math.floor(offsetX);
        offsetY = Math.floor(offsetY);
      }
      if (still) settle();
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!last) last = now;
      const elapsed = now - last;
      if (elapsed < 1000 / fps - 1) return;
      last = now;
      render(Math.min(elapsed, 100) / 1000);
    };
    const start = () => {
      if (still || !visible || raf) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    refreshRef.current = () => {
      baseColor = getComputedStyle(canvas).color;
      if (still) render(0);
    };

    const track = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) * frame.width) / (rect.width || 1);
      pointer.y = ((event.clientY - rect.top) * frame.height) / (rect.height || 1);
      pointer.col = Math.floor((pointer.x - offsetX) / frame.cellWidth);
      pointer.row = Math.floor((pointer.y - offsetY) / frame.cellHeight);
      pointer.active = true;
      if (still) render(0);
    };
    const leave = () => {
      pointer.active = false;
      pointer.down = false;
      if (still) render(0);
    };
    const press = (event: PointerEvent) => {
      track(event);
      pointer.down = true;
    };
    const release = () => {
      pointer.down = false;
    };

    canvas.addEventListener('pointermove', track);
    canvas.addEventListener('pointerdown', press);
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointerleave', leave);

    const resizer = new ResizeObserver(resize);
    resizer.observe(canvas);
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
      else stop();
    });
    watcher.observe(canvas);
    document.fonts?.ready.then(resize);

    resize();
    start();

    return () => {
      disposed = true;
      stop();
      resizer.disconnect();
      watcher.disconnect();
      refreshRef.current = null;
      canvas.removeEventListener('pointermove', track);
      canvas.removeEventListener('pointerdown', press);
      canvas.removeEventListener('pointerup', release);
      canvas.removeEventListener('pointerleave', leave);
    };
  }, [cellSize, fontFamily, paused, fps, tiles, grid]);

  return canvasRef;
}
