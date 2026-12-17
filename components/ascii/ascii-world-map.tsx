'use client';

import { useRef, type CSSProperties } from 'react';
import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export type AsciiWorldMapCity = { name: string; lon: number; lat: number };

export type AsciiWorldMapProps = {
  cellSize?: number;
  /** Places that send and receive requests. */
  cities?: AsciiWorldMapCity[];
  /** Requests started per second. */
  rate?: number;
  speed?: number;
  /** Color of the land. */
  tint?: string;
  /** Color of the requests and the pings. */
  accent?: string;
  /** Show the status line above the map. The numbers in it are simulated. */
  hud?: boolean;
  /** Name the city under the pointer. */
  interactive?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
};

// Coarse outlines of the continents as longitude and latitude pairs.
const LAND: number[][] = [
  [-168, 65, -160, 70, -140, 70, -120, 72, -95, 74, -80, 72, -75, 62, -64, 60, -56, 52, -66, 45, -75, 38, -81, 31, -80, 25, -83, 29, -90, 30, -97, 26, -97, 20, -90, 21, -87, 16, -83, 10, -79, 8, -85, 12, -95, 16, -105, 20, -110, 24, -115, 31, -124, 40, -125, 48, -135, 58, -150, 60, -165, 55, -158, 59, -166, 62],
  [-55, 60, -43, 60, -22, 70, -20, 80, -45, 83, -70, 78, -58, 70],
  [-78, 8, -62, 11, -50, 0, -35, -6, -39, -18, -48, -26, -58, -38, -66, -46, -69, -54, -74, -50, -72, -35, -70, -18, -81, -5],
  [-9, 37, -9, 43, -1, 44, -4, 48, 3, 51, 8, 54, 5, 59, 6, 62, 14, 68, 25, 71, 40, 67, 60, 69, 75, 72, 100, 77, 115, 74, 140, 73, 160, 70, 180, 68, 178, 64, 163, 58, 157, 51, 143, 53, 140, 46, 130, 42, 127, 36, 122, 39, 121, 31, 115, 22, 108, 20, 109, 12, 104, 9, 100, 13, 103, 2, 98, 8, 94, 17, 90, 22, 80, 15, 78, 8, 73, 17, 66, 25, 57, 26, 60, 22, 52, 16, 44, 13, 39, 21, 34, 28, 36, 36, 27, 37, 22, 37, 20, 40, 13, 45, 18, 40, 15, 38, 12, 44, 3, 43, 0, 38, -5, 36],
  [-17, 15, -16, 22, -10, 29, -6, 35, 10, 37, 20, 32, 32, 31, 35, 24, 43, 12, 51, 11, 41, -2, 40, -15, 35, -24, 27, -34, 19, -34, 12, -17, 13, -5, 9, 4, -8, 5, -13, 9],
  [114, -22, 122, -18, 130, -12, 137, -12, 142, -11, 146, -19, 153, -27, 150, -37, 140, -38, 131, -32, 116, -35],
  [-5, 50, 1, 51, -2, 58, -6, 57],
  [130, 32, 136, 34, 141, 37, 142, 44, 140, 41, 136, 36],
  [96, 5, 105, -5, 103, -6, 95, 4],
  [109, 1, 117, 6, 118, 0, 114, -4, 110, -2],
  [132, -2, 141, -3, 150, -8, 141, -9, 133, -4],
  [44, -16, 50, -14, 49, -24, 44, -24],
  [172, -35, 178, -38, 170, -46, 167, -45],
  [-24, 64, -14, 65, -15, 63, -22, 63],
  [120, 18, 124, 13, 126, 7, 121, 8, 120, 14],
];

const CITIES: AsciiWorldMapCity[] = [
  { name: 'San Francisco', lon: -122, lat: 37 },
  { name: 'New York', lon: -74, lat: 40 },
  { name: 'Sao Paulo', lon: -46, lat: -23 },
  { name: 'London', lon: 0, lat: 51 },
  { name: 'Frankfurt', lon: 9, lat: 50 },
  { name: 'Lagos', lon: 4, lat: 7 },
  { name: 'Johannesburg', lon: 28, lat: -26 },
  { name: 'Dubai', lon: 55, lat: 24 },
  { name: 'Mumbai', lon: 73, lat: 19 },
  { name: 'Singapore', lon: 103, lat: 3 },
  { name: 'Tokyo', lon: 139, lat: 36 },
  { name: 'Sydney', lon: 151, lat: -33 },
];

const NORTH = 80;
const SOUTH = -58;

function onLand(lon: number, lat: number) {
  for (const shape of LAND) {
    let inside = false;
    for (let i = 0, j = shape.length - 2; i < shape.length; j = i, i += 2) {
      const xi = shape[i];
      const yi = shape[i + 1];
      const xj = shape[j];
      const yj = shape[j + 1];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

type Trip = { from: number; to: number; t: number };
type Ping = { city: number; age: number };

/** A dotted world map. Requests arc between cities and every arrival sends out a ping. */
export default function AsciiWorldMap({
  cellSize = 9,
  cities = CITIES,
  rate = 2.5,
  speed = 1,
  tint,
  accent = '#f0b03f',
  hud = true,
  interactive = true,
  color,
  className,
  style,
}: AsciiWorldMapProps) {
  const state = useRef({ key: '', mask: new Uint8Array(0), wide: 0, tall: 0, trips: [] as Trip[], pings: [] as Ping[], due: 0, total: 1284502 });

  const ref = useAsciiCanvas(
    ({ cols, rows, cellWidth, cellHeight, width, height, time, delta, pointer, put }) => {
      const s = state.current;
      const dt = Math.min(delta, 0.05);
      const head = hud ? 2 : 0;
      // Keep the proportions of a flat map whatever the shape of the box.
      const shape = 360 / (NORTH - SOUTH);
      const span = Math.min(width * 0.98, (height - head * cellHeight) * shape);
      const wide = Math.max(8, Math.floor(span / cellWidth));
      const tall = Math.max(4, Math.floor(span / shape / cellHeight));
      const left = Math.floor((cols - wide) / 2);
      const top = head + Math.max(0, Math.floor((rows - head - tall) / 2));
      const key = `${wide}|${tall}`;
      if (s.key !== key) {
        s.key = key;
        s.wide = wide;
        s.tall = tall;
        s.mask = new Uint8Array(wide * tall);
        for (let y = 0; y < tall; y++) {
          for (let x = 0; x < wide; x++) {
            s.mask[y * wide + x] = onLand(-180 + ((x + 0.5) / wide) * 360, NORTH - ((y + 0.5) / tall) * (NORTH - SOUTH)) ? 1 : 0;
          }
        }
      }
      const at = (city: AsciiWorldMapCity) => [left + ((city.lon + 180) / 360) * wide, top + ((NORTH - city.lat) / (NORTH - SOUTH)) * tall];

      for (let y = 0; y < tall; y++) {
        for (let x = 0; x < wide; x++) {
          if (!s.mask[y * wide + x]) continue;
          // A slow band of light drifts over the land.
          const band = 0.5 + 0.5 * Math.sin(x * 0.12 - time * 0.6);
          put(left + x, top + y, band > 0.93 ? ':' : '.', 0.5 + band * 0.25, tint);
        }
      }

      if (cities.length > 1 && (s.due -= dt * rate) <= 0) {
        s.due = 0.5 + Math.random();
        const from = Math.floor(Math.random() * cities.length);
        const to = (from + 1 + Math.floor(Math.random() * (cities.length - 1))) % cities.length;
        s.trips.push({ from, to, t: 0 });
      }

      s.trips = s.trips.filter((trip) => {
        if (!cities[trip.from] || !cities[trip.to]) return false;
        const [ax, ay] = at(cities[trip.from]);
        const [bx, by] = at(cities[trip.to]);
        const far = Math.hypot(bx - ax, (by - ay) * (cellHeight / cellWidth));
        trip.t += (dt * speed * 34) / Math.max(8, far);
        // The path bows upward like a flight route.
        for (let k = 0; k < 7; k++) {
          const t = trip.t - k * (1.4 / Math.max(8, far));
          if (t < 0 || t > 1) continue;
          const lift = Math.sin(t * Math.PI) * far * 0.16 * (cellWidth / cellHeight);
          put(Math.round(ax + (bx - ax) * t), Math.round(ay + (by - ay) * t - lift), k === 0 ? '*' : k < 3 ? '+' : '.', 1 - k / 7, accent);
        }
        if (trip.t < 1) return true;
        s.pings.push({ city: trip.to, age: 0 });
        s.total++;
        return false;
      });

      s.pings = s.pings.filter((ping) => {
        ping.age += dt;
        if (ping.age > 0.9 || !cities[ping.city]) return false;
        const [x, y] = at(cities[ping.city]);
        const reach = 1 + ping.age * 5;
        for (let a = 0; a < 14; a++) {
          const angle = (a / 14) * Math.PI * 2;
          put(Math.round(x + Math.cos(angle) * reach), Math.round(y + (Math.sin(angle) * reach * cellWidth) / cellHeight), 'o', 1 - ping.age / 0.9, accent);
        }
        return true;
      });

      let near = -1;
      cities.forEach((city, i) => {
        const [x, y] = at(city);
        const over = interactive && pointer.active && Math.hypot(pointer.col - x, (pointer.row - y) * (cellHeight / cellWidth)) < 2.5;
        if (over) near = i;
        const busy = s.pings.some((ping) => ping.city === i);
        put(Math.round(x), Math.round(y), busy || over ? '@' : 'o', 1, busy ? accent : undefined);
      });
      if (near >= 0) {
        const [x, y] = at(cities[near]);
        const label = cities[near].name;
        const start = Math.max(0, Math.min(cols - label.length, Math.round(x) + 2));
        for (let i = 0; i < label.length; i++) put(start + i, Math.round(y) - 1, label[i], 1);
      }

      if (hud) {
        const line = `REQ/S ${(4200 + Math.round(Math.sin(time * 0.7) * 380 + Math.sin(time * 2.3) * 90)).toLocaleString('en-US')}   REGIONS ${cities.length}   P50 ${40 + Math.round(Math.sin(time * 0.5) * 4)} MS   TOTAL ${s.total.toLocaleString('en-US')}`;
        const shown = line.slice(0, cols - 2);
        let label = true;
        for (let i = 0; i < shown.length; i++) {
          if (shown[i] === ' ' && shown[i + 1] === ' ') label = true;
          else if (shown[i] === ' ') label = false;
          put(1 + i, 0, shown[i], label ? 0.45 : 0.95);
        }
      }
    },
    { cellSize },
  );

  return <canvas ref={ref} role="img" aria-label={`World map with requests between ${cities.length} cities`} className={className} style={{ ...asciiCanvasStyle, color, ...style }} />;
}
