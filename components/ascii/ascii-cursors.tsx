'use client';

import { useRef, type CSSProperties } from 'react';
import { Cells, hash, rgb, type Rgb } from './ascii-scene';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiCursorsProps = {
  cellSize?: number;
  /** One cursor is drawn for each name. */
  names?: string[];
  /** Colors the cursors are picked from. */
  palette?: string[];
  speed?: number;
  /** Label for the visitor's own cursor. An empty string hides it. */
  you?: string;
  /** Draw a faint cell grid behind the scene. */
  grid?: boolean;
  /** Show the visitor's pointer as one of the cursors. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

type Cursor = { x: number; y: number; fromX: number; fromY: number; toX: number; toY: number; t: number; rest: number; target: number; click: number };

const NAMES = ['Ada', 'Linus', 'Grace'];
const PALETTE = ['#2f8cff', '#ec4899', '#22b573', '#f5a623', '#8b5cff'];
const BOXES = [
  { x: 0.2, y: 0.3, label: 'Deploy' },
  { x: 0.72, y: 0.24, label: 'Settings' },
  { x: 0.52, y: 0.68, label: 'Add comment' },
  { x: 0.18, y: 0.74, label: 'Like 12' },
  { x: 0.84, y: 0.66, label: 'Share' },
];
// The pointer shape, as columns filled on each row.
const ARROW = [1, 2, 3, 4, 2, 1];
const PLATE: Rgb = [150, 150, 160];

/** Named cursors that move around like teammates: they travel to buttons, press them and move on. */
export default function AsciiCursors({
  cellSize = 10,
  names = NAMES,
  palette = PALETTE,
  speed = 1,
  you = 'You',
  grid = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiCursorsProps) {
  const state = useRef({ list: [] as Cursor[], cells: new Cells(), flash: [] as number[], key: '' });

  const ref = useAsciiCanvas(
    (frame) => {
      const { cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer } = frame;
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      if (s.key !== names.join()) {
        s.key = names.join();
        s.list = names.map((_, i) => {
          const x = width * hash(i, 1);
          const y = height * hash(i, 2);
          return { x, y, fromX: x, fromY: y, toX: x, toY: y, t: 1, rest: hash(i, 3), target: -1, click: 9 };
        });
        s.flash = BOXES.map(() => 9);
      }

      const cells = s.cells;
      cells.begin(cols, rows);
      const place = BOXES.map((box) => {
        const wide = box.label.length + 4;
        const col = Math.max(1, Math.min(cols - wide - 1, Math.round(cols * box.x - wide / 2)));
        const row = Math.max(1, Math.min(rows - 4, Math.round(rows * box.y)));
        return { col, row, wide };
      });

      s.flash = s.flash.map((age) => age + dt);
      s.list.forEach((cursor, i) => {
        cursor.click += dt;
        if (cursor.t < 1) {
          cursor.t = Math.min(1, cursor.t + (dt * speed) / 1.1);
          const k = cursor.t < 0.5 ? 4 * cursor.t ** 3 : 1 - Math.pow(-2 * cursor.t + 2, 3) / 2;
          // A slight arc makes the path look hand made.
          const arc = Math.sin(cursor.t * Math.PI) * 26 * (i % 2 ? 1 : -1);
          cursor.x = cursor.fromX + (cursor.toX - cursor.fromX) * k;
          cursor.y = cursor.fromY + (cursor.toY - cursor.fromY) * k + arc;
          if (cursor.t === 1 && cursor.target >= 0) {
            cursor.click = 0;
            s.flash[cursor.target] = 0;
            cursor.rest = 0.5 + Math.random() * 1.2;
          }
        } else if ((cursor.rest -= dt * speed) <= 0) {
          // Pick a button nobody else is heading for.
          const free = BOXES.map((_, index) => index).filter((index) => index !== cursor.target && !s.list.some((other) => other !== cursor && other.target === index));
          cursor.target = free[Math.floor(Math.random() * free.length)] ?? 0;
          const box = place[cursor.target];
          cursor.fromX = cursor.x;
          cursor.fromY = cursor.y;
          cursor.toX = (box.col + 1 + Math.random() * (box.wide - 2)) * cellWidth;
          cursor.toY = (box.row + 1.5) * cellHeight;
          cursor.t = 0;
        }
      });

      // The buttons the cursors work with.
      place.forEach((box, index) => {
        const lit = s.flash[index] < 0.28;
        const label = `  ${BOXES[index].label}  `;
        for (let k = 0; k < box.wide; k++) {
          const corner = k === 0 || k === box.wide - 1;
          cells.ghost(box.col + k, box.row, PLATE, 0.5, corner ? '+' : '-');
          cells.ghost(box.col + k, box.row + 2, PLATE, 0.5, corner ? '+' : '-');
          if (corner) cells.ghost(box.col + k, box.row + 1, PLATE, 0.5, '|');
          else if (lit) cells.solid(box.col + k, box.row + 1, PLATE, 1.25, label[k - 1] ?? ' ');
          else if (label[k - 1] !== ' ') cells.ghost(box.col + k, box.row + 1, [237, 237, 237], 0.9, label[k - 1]);
        }
      });

      const draw = (x: number, y: number, name: string, tone: Rgb, click: number) => {
        const col = Math.floor(x / cellWidth);
        const row = Math.floor(y / cellHeight);
        if (click < 0.5) {
          // A press sends out a small ring.
          const reach = 1 + click * 9;
          for (let a = 0; a < 16; a++) {
            const angle = (a / 16) * Math.PI * 2;
            cells.ghost(col + Math.round((Math.cos(angle) * reach * cellHeight) / cellWidth), row + Math.round(Math.sin(angle) * reach), tone, 1 - click * 2, '.');
          }
        }
        ARROW.forEach((wide, r) => {
          for (let c = 0; c < wide; c++) cells.solid(col + (r >= 4 ? c + 1 : c), row + r, tone, c === wide - 1 ? 1.2 : 0.95, ' ');
        });
        if (!name) return;
        const tag = ` ${name} `;
        for (let k = 0; k < tag.length; k++) cells.solid(col + 4 + k, row + 5, tone, 1, tag[k]);
      };
      s.list.forEach((cursor, i) => draw(cursor.x, cursor.y, names[i], rgb(palette[i % palette.length]), cursor.click));
      if (interactive && pointer.active) draw(pointer.x, pointer.y, you, [237, 237, 237], pointer.down ? 0.1 : 9);

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) if (cells.empty(col, row) && hash(col, row) > 0.975) frame.put(col, row, '.', 0.12 + 0.04 * Math.sin(time + col));
      }
      cells.flush(frame);
    },
    { cellSize, tiles: true, grid: grid ? 'rgba(255,255,255,0.04)' : undefined },
  );

  return <canvas ref={ref} aria-hidden className={className} style={{ ...asciiCanvasStyle, cursor: interactive ? 'none' : undefined, color, ...style }} />;
}
