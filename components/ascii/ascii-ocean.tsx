'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import type { SharkKind, SharkSpec } from './ocean-engine';

export type AsciiOceanProps = {
  /** Number of sharks in the water, drawn at random from eight kinds. */
  sharks?: number;
  /** Jellyfish drifting through. */
  jellies?: number;
  /** Rare visitors now and then: a whale shark, a swordfish, an octopus. */
  visitors?: boolean;
  /** Sharks leave after a while and new ones swim in. */
  cycle?: boolean;
  /** Six digit hex color of the fish schools. */
  fishColor?: string;
  /** Canvas background. The engine paints an opaque canvas. */
  background?: string;
  /** Color of the faint cell grid. */
  grid?: string;
  className?: string;
  style?: CSSProperties;
};

const KINDS: SharkKind[] = ['classic', 'hammerhead', 'zebra', 'tiger', 'greathammer', 'mako', 'thresher', 'nurse'];

/** One big shark and the rest smaller, a different cast on every mount. */
function randomCast(count: number): SharkSpec[] {
  const kinds = [...KINDS].sort(() => Math.random() - 0.5).slice(0, count);
  return kinds.map((kind, index) => ({ kind, size: index === 0 ? 0.88 : 0.62 + Math.random() * 0.2 }));
}

/**
 * An ocean of fish schools and the sharks that hunt them. The pointer scares the
 * small fish off and a click splashes.
 */
export default function AsciiOcean({
  sharks = 4,
  jellies = 1,
  visitors = true,
  cycle = true,
  fishColor,
  background = '#000',
  grid = 'rgba(255,255,255,0.055)',
  className,
  style,
}: AsciiOceanProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let engine: { destroy: () => void } | null = null;
    let cancelled = false;

    // The engine is about 3,000 lines, so it loads only when an ocean mounts.
    import('./ocean-engine').then(({ OceanEngine }) => {
      if (cancelled) return;
      try {
        engine = new OceanEngine(canvas, randomCast(sharks), { background, grid, fish: fishColor }, { cycle, jellies, visitors });
      } catch {
        // No 2D canvas: the parent background shows through.
      }
    });

    return () => {
      cancelled = true;
      engine?.destroy();
    };
  }, [sharks, jellies, visitors, cycle, fishColor, background, grid]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className={className}
      style={{ display: 'block', width: '100%', height: '100%', ...style }}
    />
  );
}
