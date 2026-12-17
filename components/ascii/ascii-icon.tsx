'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import AsciiImage, { type AsciiImageProps } from './ascii-image';
import { CHARSETS } from './use-ascii-canvas';

export type AsciiIconProps = Omit<AsciiImageProps, 'src' | 'colored' | 'invert'> & {
  /** One inline SVG element, for example an icon from lucide-react. */
  children: ReactNode;
};

/** Renders any inline SVG icon as characters. The icon's shape decides which cells fill. */
export default function AsciiIcon({
  children,
  cellSize = 10,
  charset = CHARSETS.standard,
  contrast = 1.4,
  transition = 0.8,
  ...props
}: AsciiIconProps) {
  const holder = useRef<HTMLSpanElement>(null);
  const [src, setSrc] = useState('');

  // Serialize the rendered SVG to a data URL so it can be sampled like an image.
  useEffect(() => {
    const svg = holder.current?.querySelector('svg');
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', '256');
    clone.setAttribute('height', '256');
    clone.style.color = '#fff';
    const next = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
    setSrc((current) => (current === next ? current : next));
  });

  return (
    <>
      <span ref={holder} hidden aria-hidden>
        {children}
      </span>
      {src && <AsciiImage src={src} cellSize={cellSize} charset={charset} contrast={contrast} transition={transition} {...props} />}
    </>
  );
}
