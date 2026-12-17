'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, glyph, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiTorusProps = {
  cellSize?: number;
  /** Characters from shadow to highlight. */
  charset?: string;
  speed?: number;
  /** Size relative to the canvas, from 0.3 to 1.2. */
  size?: number;
  /** Tilt the torus toward the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

const TUBE = 1;
const RING = 2;
const DISTANCE = 5;
const TAU = Math.PI * 2;

export default function AsciiTorus({
  cellSize = 12,
  charset = '.,-~:;=!*#$@',
  speed = 1,
  size = 1,
  interactive = true,
  color,
  className,
  style,
}: AsciiTorusProps) {
  const buffers = useRef({ length: 0, depth: new Float32Array(0), light: new Float32Array(0) });
  const tilt = useRef({ a: 0, b: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, pointer, put }) => {
      const cells = cols * rows;
      if (buffers.current.length !== cells) {
        buffers.current = { length: cells, depth: new Float32Array(cells), light: new Float32Array(cells) };
      }
      const { depth, light } = buffers.current;
      depth.fill(0);
      light.fill(-1);

      const targetA = interactive && pointer.active ? (pointer.y / height - 0.5) * 1.6 : 0;
      const targetB = interactive && pointer.active ? (pointer.x / width - 0.5) * 1.6 : 0;
      tilt.current.a += (targetA - tilt.current.a) * 0.08;
      tilt.current.b += (targetB - tilt.current.b) * 0.08;

      const a = time * speed * 0.9 + tilt.current.a;
      const b = time * speed * 0.45 + tilt.current.b;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const cosB = Math.cos(b);
      const sinB = Math.sin(b);

      // Projection scale in pixels, so the torus stays round on any cell shape.
      const reach = Math.min(cols * cellWidth, rows * cellHeight) * 0.42 * size;
      const k1 = (reach * DISTANCE) / (TUBE + RING);
      const thetaSteps = Math.ceil((TAU * TUBE * k1) / DISTANCE / cellHeight) * 2;
      const phiSteps = Math.ceil((TAU * (TUBE + RING) * k1) / DISTANCE / cellWidth) * 2;

      for (let i = 0; i < thetaSteps; i++) {
        const theta = (i / thetaSteps) * TAU;
        const cosTheta = Math.cos(theta);
        const sinTheta = Math.sin(theta);
        const circleX = RING + TUBE * cosTheta;
        const circleY = TUBE * sinTheta;

        for (let j = 0; j < phiSteps; j++) {
          const phi = (j / phiSteps) * TAU;
          const cosPhi = Math.cos(phi);
          const sinPhi = Math.sin(phi);

          const x = circleX * (cosB * cosPhi + sinA * sinB * sinPhi) - circleY * cosA * sinB;
          const y = circleX * (sinB * cosPhi - sinA * cosB * sinPhi) + circleY * cosA * cosB;
          const inverse = 1 / (DISTANCE + cosA * circleX * sinPhi + circleY * sinA);

          const col = Math.floor((cols * cellWidth * 0.5 + k1 * inverse * x) / cellWidth);
          const row = Math.floor((rows * cellHeight * 0.5 - k1 * inverse * y) / cellHeight);
          if (col < 0 || col >= cols || row < 0 || row >= rows) continue;

          const index = row * cols + col;
          if (inverse <= depth[index]) continue;
          depth[index] = inverse;
          light[index] =
            cosPhi * cosTheta * sinB -
            cosA * cosTheta * sinPhi -
            sinA * sinTheta +
            cosB * (cosA * sinTheta - cosTheta * sinA * sinPhi);
        }
      }

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const value = light[row * cols + col];
          if (value === -1) continue;
          const lit = value > 0 ? value / 1.42 : 0;
          put(col, row, glyph(charset, lit), 0.35 + lit * 0.65);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
