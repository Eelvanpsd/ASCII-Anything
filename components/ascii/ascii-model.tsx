'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Stage, orbit, shadow, tone } from './ascii-3d';
import { CHARSETS, asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiModelProps = {
  /** Address of a Wavefront OBJ file. */
  src: string;
  /** Text for screen readers. */
  alt?: string;
  cellSize?: number;
  charset?: string;
  speed?: number;
  /** Size relative to the canvas. */
  size?: number;
  /** Round the shading across faces. Off shows every face flat. */
  smooth?: boolean;
  /** Lean of the model toward the viewer, in degrees. */
  tilt?: number;
  /** Color of the model. */
  tint?: string;
  colored?: boolean;
  /** Turn the model with the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Mesh = { positions: Float32Array; indices: Uint32Array; normals: Float32Array };

/** Read the points and faces of an OBJ file, center it, fit it in a ball of radius one and work out its normals. */
function parse(text: string): Mesh {
  const points: number[] = [];
  const faces: number[] = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('v ')) {
      const part = line.trim().split(/\s+/);
      points.push(+part[1], +part[2], +part[3]);
    } else if (line.startsWith('f ')) {
      const part = line.trim().split(/\s+/).slice(1);
      const index = part.map((item) => {
        const n = parseInt(item, 10);
        return n < 0 ? points.length / 3 + n : n - 1;
      });
      for (let i = 1; i < index.length - 1; i++) faces.push(index[0], index[i], index[i + 1]);
    }
  }
  const positions = new Float32Array(points);
  const count = positions.length / 3;
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i++) {
    low[i % 3] = Math.min(low[i % 3], positions[i]);
    high[i % 3] = Math.max(high[i % 3], positions[i]);
  }
  let reach = 1e-9;
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) positions[i * 3 + k] -= (low[k] + high[k]) / 2;
    reach = Math.max(reach, Math.hypot(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]));
  }
  for (let i = 0; i < positions.length; i++) positions[i] /= reach;
  const indices = new Uint32Array(faces.filter((index) => index >= 0 && index < count).length === faces.length ? faces : []);
  const normals = new Float32Array(positions.length);
  for (let f = 0; f < indices.length; f += 3) {
    const a = indices[f] * 3;
    const b = indices[f + 1] * 3;
    const c = indices[f + 2] * 3;
    const ux = positions[b] - positions[a];
    const uy = positions[b + 1] - positions[a + 1];
    const uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a];
    const vy = positions[c + 1] - positions[a + 1];
    const vz = positions[c + 2] - positions[a + 2];
    // The cross product is as long as the face is large, so big faces count for more.
    for (const at of [a, b, c]) {
      normals[at] += uy * vz - uz * vy;
      normals[at + 1] += uz * vx - ux * vz;
      normals[at + 2] += ux * vy - uy * vx;
    }
  }
  for (let i = 0; i < count; i++) {
    const length = Math.hypot(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) normals[i * 3 + k] /= length;
  }
  return { positions, indices, normals };
}

/** A viewer for your own 3D models: loads an OBJ file and draws it shaded in characters. */
export default function AsciiModel({
  src,
  alt = '',
  cellSize = 8,
  charset = CHARSETS.standard,
  speed = 1,
  size = 1,
  smooth = true,
  tilt = 15,
  tint = '#d9dde6',
  colored = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiModelProps) {
  const stage = useRef<Stage | null>(null);
  const view = useRef({ yaw: 0, pitch: 0.25 });
  const [loaded, setLoaded] = useState<{ src: string; mesh: Mesh | null } | null>(null);

  useEffect(() => {
    let live = true;
    fetch(src)
      .then((response) => (response.ok ? response.text() : Promise.reject(new Error(String(response.status)))))
      .then((text) => live && setLoaded({ src, mesh: parse(text) }))
      .catch(() => live && setLoaded({ src, mesh: null }));
    return () => {
      live = false;
    };
  }, [src]);

  const ref = useAsciiCanvas(
    (frame) => {
      const s = (stage.current ??= new Stage());
      const { width, height, cols, rows, time, put } = frame;
      const mesh = loaded?.src === src ? loaded.mesh : undefined;
      if (!mesh || mesh.indices.length === 0) {
        // Still loading, or the file could not be read.
        const note = mesh === undefined ? 'loading' + '.'.repeat(1 + (Math.floor(time * 3) % 3)) : 'no model';
        for (let i = 0; i < note.length; i++) put(((cols - note.length) >> 1) + i, rows >> 1, note[i], 0.6);
        return;
      }
      orbit(view.current, frame, speed, interactive, (tilt * Math.PI) / 180, 0.6);
      const unit = Math.min(width, height) * 0.4 * size;
      s.begin(frame, unit, 6);
      s.shine = 0.4;
      s.ambient = 0.24;
      s.pose(view.current.yaw, view.current.pitch);
      s.mesh(mesh.positions, mesh.indices, smooth ? mesh.normals : null, tone(tint));
      s.flush(frame, charset, colored, 0.55, 0.15);
      shadow(frame, width / 2, height / 2 + unit * 1.12, unit * 0.7, 0.4);
    },
    { cellSize },
  );

  return <canvas ref={ref} role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
