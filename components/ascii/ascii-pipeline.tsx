'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiPipelineProps = {
  cellSize?: number;
  /** Boxes on the left. Signals travel from them to the hub. */
  inputs?: string[];
  /** Boxes on the right. The hub passes each signal on to one of them. */
  outputs?: string[];
  /** Label of the box in the middle. */
  hub?: string;
  speed?: number;
  /** Color of the travelling signals. */
  accent?: string;
  /** Hovering a box on the left makes it send signals. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Cell = [col: number, row: number, char: string];
type Box = { col: number; row: number; wide: number; tall: number; label: string };
type Signal = { path: Cell[]; at: number; out: number };

const INPUTS = ['Stripe', 'GitHub', 'Slack', 'Postgres'];
const OUTPUTS = ['Email', 'Webhook', 'Dashboard'];

/** Walk from one point to another with a single step in the middle, and return every cell on the way. */
function route(fromCol: number, fromRow: number, toCol: number, toRow: number): Cell[] {
  const cells: Cell[] = [];
  const bend = Math.round((fromCol + toCol) / 2);
  const dir = toCol > fromCol ? 1 : -1;
  for (let col = fromCol; col !== bend; col += dir) cells.push([col, fromRow, '-']);
  if (fromRow === toRow) cells.push([bend, fromRow, '-']);
  else {
    cells.push([bend, fromRow, '+']);
    const down = toRow > fromRow ? 1 : -1;
    for (let row = fromRow + down; row !== toRow; row += down) cells.push([bend, row, '|']);
    cells.push([bend, toRow, '+']);
  }
  for (let col = bend + dir; col !== toCol + dir; col += dir) cells.push([col, toRow, '-']);
  return cells;
}

/** An integration diagram. Signals travel from the boxes on the left, through a hub, to the boxes on the right. */
export default function AsciiPipeline({
  cellSize = 12,
  inputs = INPUTS,
  outputs = OUTPUTS,
  hub = 'CORE',
  speed = 1,
  accent = '#f0b03f',
  interactive = true,
  color,
  className,
  style,
}: AsciiPipelineProps) {
  const state = useRef({ signals: [] as Signal[], due: [] as number[], heat: new Map<string, number>(), turn: 0 });

  const ref = useAsciiCanvas(
    ({ cols, rows, time, delta, pointer, put }) => {
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      const side = Math.max(5, Math.min(Math.floor(cols * 0.27), Math.max(...[...inputs, ...outputs].map((label) => label.length)) + 4));
      const middle = Math.max(6, Math.min(Math.floor(cols * 0.3), hub.length + 8));
      // Only as many boxes as fit with a free row between them.
      const stack = (labels: string[], col: number): Box[] => {
        const shown = labels.slice(0, Math.max(1, Math.floor(rows / 4)));
        return shown.map((label, i) => ({ col, row: Math.round(((i + 0.5) * rows) / shown.length - 1.5), wide: side, tall: 3, label }));
      };
      const left = stack(inputs, 1);
      const right = stack(outputs, cols - side - 1);
      const core: Box = { col: Math.floor((cols - middle) / 2), row: Math.floor(rows / 2) - 2, wide: middle, tall: 5, label: hub };
      const coreRow = core.row + 2;
      const inPaths = left.map((box) => route(box.col + box.wide, box.row + 1, core.col - 1, coreRow));
      const outPaths = right.map((box) => route(core.col + core.wide, coreRow, box.col - 1, box.row + 1));

      for (const path of [...inPaths, ...outPaths]) for (const [col, row, char] of path) put(col, row, char, 0.3);

      // Every input sends a signal now and then. A hovered input sends them quickly.
      left.forEach((box, i) => {
        const over = interactive && pointer.active && pointer.col >= box.col && pointer.col < box.col + box.wide && pointer.row >= box.row && pointer.row < box.row + 3;
        s.due[i] = (s.due[i] ?? 0.4 + i * 0.7) - dt * speed * (over ? 7 : 1);
        if (s.due[i] > 0) return;
        s.due[i] = 2 + Math.random() * 2.5;
        s.signals.push({ path: inPaths[i], at: 0, out: -1 });
        s.heat.set(`in${i}`, 1);
      });

      s.signals = s.signals.filter((signal) => {
        signal.at += 30 * speed * dt;
        const head = Math.floor(signal.at);
        for (let k = 0; k < 6; k++) {
          const cell = signal.path[head - k];
          if (!cell) continue;
          put(cell[0], cell[1], k === 0 && cell[2] === '-' ? '>' : cell[2] === '-' ? '=' : cell[2], 1 - k / 6, accent);
        }
        if (head - 6 < signal.path.length) return true;
        if (signal.out < 0 && outPaths.length) {
          // The hub passes the signal on to the next output in turn.
          s.heat.set('hub', 1);
          const out = s.turn++ % outPaths.length;
          s.signals.push({ path: outPaths[out], at: 0, out });
        } else if (signal.out >= 0) s.heat.set(`out${signal.out}`, 1);
        return false;
      });

      const draw = (box: Box, id: string, heavy: boolean) => {
        const heat = Math.max(0, (s.heat.get(id) ?? 0) - dt * 1.6);
        s.heat.set(id, heat);
        const tone = heat > 0.05 ? accent : undefined;
        const edge = 0.62 + heat * 0.38;
        for (let y = 0; y < box.tall; y++) {
          for (let x = 0; x < box.wide; x++) {
            const onRow = y === 0 || y === box.tall - 1;
            const onCol = x === 0 || x === box.wide - 1;
            if (onRow && onCol) put(box.col + x, box.row + y, '+', edge, tone);
            else if (onRow) put(box.col + x, box.row + y, heavy ? '=' : '-', edge, tone);
            else if (onCol) put(box.col + x, box.row + y, '|', edge, tone);
          }
        }
        const label = box.label.slice(0, box.wide - 2);
        const start = box.col + Math.floor((box.wide - label.length) / 2);
        const row = box.row + Math.floor(box.tall / 2);
        for (let i = 0; i < label.length; i++) put(start + i, row, label[i], 0.95);
        if (heavy) {
          // A small activity meter under the hub label.
          const meter = Math.max(0, box.wide - 4);
          for (let i = 0; i < meter; i++) put(box.col + 2 + i, row + 1, Math.sin(time * 6 + i * 0.9) * heat > 0.2 ? '#' : '.', 0.3 + heat * 0.6, heat > 0.05 ? accent : undefined);
        }
      };
      left.forEach((box, i) => draw(box, `in${i}`, false));
      right.forEach((box, i) => draw(box, `out${i}`, false));
      draw(core, 'hub', true);
    },
    { cellSize },
  );

  const label = `${inputs.join(', ')} feed ${hub}, which feeds ${outputs.join(', ')}`;
  return <canvas ref={ref} role="img" aria-label={label} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
