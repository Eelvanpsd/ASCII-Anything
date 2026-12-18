'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Stage, blend, tone, type Ink } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiExtrudeProps = {
  /** The word to turn into a solid. */
  text?: string;
  /** An image to use instead of text: a logo or icon with a transparent background. */
  src?: string;
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Thickness of the solid, relative to its height. */
  depth?: number;
  /** Turn all the way around. Off rocks the solid from side to side so text stays readable. */
  spin?: boolean;
  /** Font the text is cut from. */
  font?: string;
  /** Color of the faces and of the side walls. */
  tint?: string;
  accent?: string;
  colored?: boolean;
  /** Turn the solid with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Mask = { w: number; h: number; data: Uint8Array };

/** Keep only the part of a canvas that has ink in it. */
function crop(ctx: CanvasRenderingContext2D, w: number, h: number): Mask | null {
  const image = ctx.getImageData(0, 0, w, h).data;
  let left = w;
  let right = -1;
  let top = h;
  let bottom = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (image[(y * w + x) * 4 + 3] < 110) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < left) return null;
  const mw = right - left + 1;
  const mh = bottom - top + 1;
  const data = new Uint8Array(mw * mh);
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) data[y * mw + x] = image[((y + top) * w + x + left) * 4 + 3] >= 110 ? 1 : 0;
  return { w: mw, h: mh, data };
}

const WHITE = [255, 255, 255] as const;

/** Any word or logo as a solid block of characters with real thickness, shaded face by face as it turns. */
export default function AsciiExtrude({
  text = 'ASCII',
  src,
  cellSize = 9,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  depth = 0.35,
  spin = false,
  font = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  tint = '#f0b03f',
  accent = '#8a4b12',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiExtrudeProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0.2, clock: 0 });
  const [mask, setMask] = useState<Mask | null>(null);

  useEffect(() => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    let live = true;
    if (src) {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        if (!live) return;
        const h = 160;
        const w = Math.max(1, Math.round((image.naturalWidth / (image.naturalHeight || 1)) * h));
        canvas.width = w;
        canvas.height = h;
        ctx.drawImage(image, 0, 0, w, h);
        setMask(crop(ctx, w, h));
      };
      image.src = src;
    } else {
      const px = 120;
      const face = `900 ${px}px ${font}`;
      ctx.font = face;
      const w = Math.ceil(ctx.measureText(text || ' ').width) + 16;
      const h = Math.ceil(px * 1.5);
      canvas.width = w;
      canvas.height = h;
      ctx.font = face;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(text, w / 2, h / 2);
      // Not an effect that mirrors props into state: the mask comes from a canvas, which only exists in the browser.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMask(crop(ctx, w, h));
    }
    return () => {
      live = false;
    };
  }, [text, src, font]);

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { cols, rows, cellWidth, cellHeight, width, height, delta, pointer } = frame;
      s.begin(frame, 1, 0);
      if (!mask) return;
      const v = view.current;
      const dt = Math.min(delta, 0.05);
      const ease = Math.min(1, dt * 7);
      v.clock += dt * speed;
      const over = interactive && pointer.active;
      const wantYaw = over ? (pointer.x / width - 0.5) * Math.PI * 1.3 : spin ? v.yaw + dt * speed * 0.9 : Math.sin(v.clock * 0.8) * 0.75;
      const wantPitch = over ? 0.1 + (pointer.y / height - 0.5) * 1.1 : 0.2;
      v.yaw += over || !spin ? Math.atan2(Math.sin(wantYaw - v.yaw), Math.cos(wantYaw - v.yaw)) * ease : wantYaw - v.yaw;
      v.pitch += (wantPitch - v.pitch) * ease;

      const most = Math.max(mask.w, mask.h);
      const halfX = mask.w / most;
      const halfY = mask.h / most;
      const thick = Math.max(0.01, depth * halfY);
      const unit = Math.min((width * 0.42) / halfX, (height * 0.36) / halfY) * size;
      const cosY = Math.cos(v.yaw);
      const sinY = Math.sin(v.yaw);
      const cosT = Math.cos(v.pitch);
      const sinT = Math.sin(v.pitch);
      const face = tone(tint);
      const wall = tone(accent);
      const ink: Ink = [0, 0, 0];
      const mark = (x: number, y: number) => {
        const px = Math.floor((x / halfX + 1) * 0.5 * mask.w);
        const py = Math.floor((1 - y / halfY) * 0.5 * mask.h);
        return px >= 0 && py >= 0 && px < mask.w && py < mask.h && mask.data[py * mask.w + px] === 1;
      };
      const stride = Math.max(0.008, 1.6 / most);
      const probe = 5 / most;
      const boundX = Math.hypot(halfX, thick) + 0.05;
      const boundY = Math.hypot(halfY, thick) + 0.05;
      const left = (width - cols * cellWidth) / 2;
      const top = (height - rows * cellHeight) / 2;

      for (let row = 0; row < rows; row++) {
        const vy = (height / 2 - (top + (row + 0.5) * cellHeight)) / unit;
        if (Math.abs(vy) > boundY) continue;
        for (let col = 0; col < cols; col++) {
          const vx = (left + (col + 0.5) * cellWidth - width / 2) / unit;
          if (Math.abs(vx) > boundX) continue;
          // A ray straight into the screen, moved into the solid's own space.
          const oy = vy * cosT + 5 * sinT;
          const oz1 = -vy * sinT + 5 * cosT;
          const dy = -sinT;
          const dz1 = -cosT;
          const ox = vx * cosY - oz1 * sinY;
          const oz = vx * sinY + oz1 * cosY;
          const dx = -dz1 * sinY;
          const dz = dz1 * cosY;
          let near = -1e9;
          let far = 1e9;
          const clip = (origin: number, step: number, limit: number) => {
            if (Math.abs(step) < 1e-6) return Math.abs(origin) <= limit;
            const a = (-limit - origin) / step;
            const b = (limit - origin) / step;
            near = Math.max(near, Math.min(a, b));
            far = Math.min(far, Math.max(a, b));
            return true;
          };
          if (!clip(oz, dz, thick) || !clip(ox, dx, halfX) || !clip(oy, dy, halfY) || near >= far) continue;
          // Walk through the slab. A hit on the first step of a ray that came in through a face is that face, any other is a side wall.
          const entered = Math.abs(Math.abs(oz + dz * near) - thick) < 1e-4;
          const steps = Math.min(220, Math.max(2, Math.ceil(((far - near) * Math.hypot(dx, dy)) / stride)));
          let found = -1;
          let px = 0;
          let py = 0;
          let reach = 0;
          for (let i = 0; i <= steps; i++) {
            reach = near + ((far - near) * i) / steps;
            px = ox + dx * reach;
            py = oy + dy * reach;
            if (mark(px, py)) {
              found = i === 0 && entered ? 0 : i + 1;
              break;
            }
          }
          if (found < 0) continue;
          let nx = 0;
          let ny = 0;
          let nz = 0;
          if (found === 0) nz = dz < 0 ? 1 : -1;
          else {
            nx = (mark(px - probe, py) ? 1 : 0) - (mark(px + probe, py) ? 1 : 0);
            ny = (mark(px, py - probe) ? 1 : 0) - (mark(px, py + probe) ? 1 : 0);
            const length = Math.hypot(nx, ny);
            if (length > 0) [nx, ny] = [nx / length, ny / length];
            else [nx, ny] = [-dx / (Math.hypot(dx, dy) || 1), -dy / (Math.hypot(dx, dy) || 1)];
          }
          const lx = nx * cosY + nz * sinY;
          const lz1 = -nx * sinY + nz * cosY;
          const ly = ny * cosT - lz1 * sinT;
          const lz = ny * sinT + lz1 * cosT;
          const light = Math.max(0, lx * -0.35 + ly * 0.45 + lz * 0.82);
          if (found === 0) s.cell(col, row, 0, 0.5 + light * 0.62, blend(face, WHITE, Math.max(0, light - 0.8) * 1.5, ink));
          else s.cell(col, row, 0, 0.32 + light * 0.5 + Math.max(0, ly) * 0.25, wall);
        }
      }
      s.flush(frame, charset, colored, 0.65, 0);
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label={src ? 'Logo' : text} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
