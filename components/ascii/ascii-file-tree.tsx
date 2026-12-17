'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

export type AsciiFileNode = {
  name: string;
  /** Present on folders. */
  children?: AsciiFileNode[];
  /** Start with this folder open. */
  open?: boolean;
};

export type AsciiFileTreeProps = {
  tree?: AsciiFileNode[];
  /** Path of the file selected at the start, such as `src/app/page.tsx`. */
  defaultSelected?: string;
  /** Called with the path of a file when it is picked. */
  onSelect?: (path: string) => void;
  /** Color of the selected file and of open folders. */
  accent?: string;
  /** Let names decode from random characters when they appear. */
  animate?: boolean;
  className?: string;
  style?: CSSProperties;
};

const TREE: AsciiFileNode[] = [
  {
    name: 'src',
    open: true,
    children: [
      { name: 'app', open: true, children: [{ name: 'layout.tsx' }, { name: 'page.tsx' }, { name: 'globals.css' }] },
      {
        name: 'components',
        open: true,
        children: [{ name: 'ascii', children: [{ name: 'ascii-image.tsx' }, { name: 'ascii-ocean.tsx' }, { name: 'use-ascii-canvas.ts' }] }, { name: 'header.tsx' }],
      },
      { name: 'lib', children: [{ name: 'utils.ts' }] },
    ],
  },
  { name: 'public', children: [{ name: 'logo.svg' }] },
  { name: 'package.json' },
  { name: 'README.md' },
];

const NOISE = '#%&@$*+=-:/\\';

function openPaths(nodes: AsciiFileNode[], base = '', into = new Set<string>()) {
  for (const node of nodes) {
    const path = base + node.name;
    if (node.children && node.open) into.add(path);
    if (node.children) openPaths(node.children, `${path}/`, into);
  }
  return into;
}

/** Shows a name that settles from random characters, left to right. */
function Decode({ text, animate }: { text: string; animate: boolean }) {
  const [shown, setShown] = useState(text);

  useEffect(() => {
    if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const frames = 7;
    const timer = setInterval(() => {
      frame++;
      const settled = Math.floor((frame / frames) * text.length);
      setShown(text.slice(0, settled) + Array.from(text.slice(settled), () => NOISE[Math.floor(Math.random() * NOISE.length)]).join(''));
      if (frame >= frames) clearInterval(timer);
    }, 34);
    return () => clearInterval(timer);
  }, [text, animate]);

  return <>{animate ? shown : text}</>;
}

/** A file tree drawn with pipes and dashes. Folders open and close, and files can be picked. */
export default function AsciiFileTree({ tree = TREE, defaultSelected = '', onSelect, accent = '#f0b03f', animate = true, className, style }: AsciiFileTreeProps) {
  const [open, setOpen] = useState(() => openPaths(tree));
  const [selected, setSelected] = useState(defaultSelected);
  const [hover, setHover] = useState('');

  const rows: ReactNode[] = [];
  const walk = (nodes: AsciiFileNode[], base: string, prefix: string, depth: number) => {
    nodes.forEach((node, index) => {
      const path = base + node.name;
      const lastOne = index === nodes.length - 1;
      const folder = Boolean(node.children);
      const isOpen = folder && open.has(path);
      const picked = !folder && selected === path;
      rows.push(
        <button
          key={path}
          type="button"
          aria-expanded={folder ? isOpen : undefined}
          aria-current={picked ? 'true' : undefined}
          onPointerEnter={() => setHover(path)}
          onPointerLeave={() => setHover('')}
          onClick={() => {
            if (folder) {
              setOpen((current) => {
                const next = new Set(current);
                if (!next.delete(path)) next.add(path);
                return next;
              });
            } else {
              setSelected(path);
              onSelect?.(path);
            }
          }}
          style={{
            display: 'block',
            width: '100%',
            padding: 0,
            border: 0,
            background: 'none',
            font: 'inherit',
            textAlign: 'left',
            whiteSpace: 'pre',
            cursor: 'pointer',
            color: picked || isOpen ? accent : 'inherit',
          }}
        >
          <span aria-hidden style={{ color: 'inherit', opacity: 0.35 }}>
            {depth ? prefix + (lastOne ? '`-- ' : '|-- ') : ''}
          </span>
          <span style={{ opacity: picked || isOpen || hover === path ? 1 : 0.72 }}>
            {folder && <span aria-hidden>{isOpen ? '[-] ' : '[+] '}</span>}
            <Decode text={node.name + (folder ? '/' : '')} animate={animate} />
            {picked && <span aria-hidden>{' <'}</span>}
          </span>
        </button>,
      );
      if (isOpen && node.children) walk(node.children, `${path}/`, depth ? prefix + (lastOne ? '    ' : '|   ') : '', depth + 1);
    });
  };
  walk(tree, '', '', 0);

  return (
    <div className={className} style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', lineHeight: 1.45, ...style }}>
      {rows}
    </div>
  );
}
