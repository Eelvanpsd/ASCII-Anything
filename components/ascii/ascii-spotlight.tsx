'use client';

import type { CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiSpotlightProps = {
  cellSize?: number;
  /** Text tiled across the whole canvas. */
  text?: string;
  /** Radius of the light in pixels. */
  radius?: number;
  /** Brightness of the text outside the light. 0 hides it. */
  ambient?: number;
  /** Let the light wander while the pointer is away. */
  idle?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

/** A wall of dim text. The pointer is a flashlight that reveals it. */
export default function AsciiSpotlight({
  cellSize = 13,
  text = 'ASCII ANYTHING ',
  radius = 150,
  ambient = 0.09,
  idle = true,
  color,
  className,
  style,
}: AsciiSpotlightProps) {
  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, pointer, put }) => {
      const lit = pointer.active || idle;
      const lx = pointer.active ? pointer.x : width * (0.5 + 0.36 * Math.sin(time * 0.5));
      const ly = pointer.active ? pointer.y : height * (0.5 + 0.3 * Math.sin(time * 0.8 + 1.2));
      const length = Math.max(1, text.length);

      for (let row = 0; row < rows; row++) {
        const y = (row + 0.5) * cellHeight;
        for (let col = 0; col < cols; col++) {
          const char = text[(col + row * 5) % length];
          if (!char || char === ' ') continue;
          const x = (col + 0.5) * cellWidth;
          const light = lit ? Math.exp(-((x - lx) ** 2 + (y - ly) ** 2) / (radius * radius)) : 0;
          const alpha = ambient + light * (1 - ambient);
          if (alpha > 0.02) put(col, row, char, alpha);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
