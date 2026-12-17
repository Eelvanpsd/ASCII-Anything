<div align="center">
  <br />
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/logo-light.svg">
    <img src="assets/logo-light.svg" alt="ASCII Anything" width="200">
  </picture>
  <br />
  <br />
  <h1>ASCII Anything</h1>
  <h3>React components that draw with characters.</h3>
  <p>87 free ASCII effects for React: living scenes, backgrounds, text, objects, crypto and pointer effects.<br />One TypeScript file each. Copy it, paste it, own it.</p>
  <p>
    <a href="https://github.com/Eelvanpsd/ASCII-Anything/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/Eelvanpsd/ASCII-Anything?style=flat&logo=github&label=Stars&color=27272a&labelColor=18181b"></a>
    <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-27272a?style=flat&labelColor=18181b"></a>
    <img alt="87 components" src="https://img.shields.io/badge/Components-87-27272a?style=flat&labelColor=18181b">
    <img alt="Dependencies: React only" src="https://img.shields.io/badge/Dependencies-React%20only-27272a?style=flat&labelColor=18181b">
  </p>
  <p>
    <a href="#whats-inside"><strong>What's inside</strong></a> ·
    <a href="#installation"><strong>Installation</strong></a> ·
    <a href="#all-components"><strong>All components</strong></a> ·
    <a href="#build-your-own-effect"><strong>Build your own</strong></a>
  </p>
  <br />
</div>

<img src="assets/hero.jpg" alt="Nine ASCII Anything scenes: Ocean, Koi, Dragon, Jellyfish, Flock, Planet, City, Tree and Physics" width="100%">

## What's inside

Every component is one TypeScript file with typed props and sensible defaults, so `<AsciiOcean />` already looks right. The only import outside the folder is `react`.

| Category | Count | What you will find |
| --- | ---: | --- |
| [Media](#media) | 3 | Images and SVG icons turned into live character grids |
| [Text](#text) | 12 | Block letters, typewriters, split flaps, terminals and counters |
| [Scenes](#scenes) | 10 | Living scenes: an ocean, koi, a dragon, a city, mountains |
| [Backgrounds](#backgrounds) | 24 | Rain, waves, fire, tunnels, beams and other full section fills |
| [Objects](#objects) | 11 | Globes, maps, treemaps, calendars and other shaded objects |
| [Crypto](#crypto) | 15 | Charts, order books, mempools, trade tapes and tokens |
| [Interactive](#interactive) | 12 | Buttons, keyboards, file trees and pointer effects |

- **Sharp on every screen**: canvases follow the size of their box and the pixel density of the display
- **Quiet when it should be**: animation pauses while a canvas is off screen and respects `prefers-reduced-motion`
- **Works with the App Router**: every file starts with `'use client'`

## Installation

**1. Copy the files.** Grab the whole folder:

```bash
npx degit Eelvanpsd/ASCII-Anything/components/ascii src/components/ascii
```

Or copy single files from [`components/ascii`](components/ascii). The table below lists what each component needs next to it. Most need the canvas hook, scenes also need the scene helpers:

| File | Needed by |
| --- | --- |
| [`use-ascii-canvas.ts`](components/ascii/use-ascii-canvas.ts) | every canvas component |
| [`ascii-scene.ts`](components/ascii/ascii-scene.ts) | components marked `hook + scene` |
| [`ocean-engine/`](components/ascii/ocean-engine) | `ascii-ocean.tsx` only |

**2. Use it.** Canvas components fill their parent, so give the parent a size:

```tsx
import AsciiDragon from '@/components/ascii/ascii-dragon';

export default function Hero() {
  return (
    <div style={{ height: 400 }}>
      <AsciiDragon speed={1.2} from="#f0b03f" to="#e8384f" />
    </div>
  );
}
```

Text components render inline and size with the font around them:

```tsx
import AsciiCounter from '@/components/ascii/ascii-counter';

<AsciiCounter to={12480} duration={2} separator="," />
```

## All components

Every component, what it does and which helper files it needs next to it.

### Media

| Component | What it does | Needs |
| --- | --- | --- |
| [ASCII Image](components/ascii/ascii-image.tsx) | Turns any image into a live character grid that scrambles under the pointer. | hook |
| [ASCII Glass](components/ascii/ascii-glass.tsx) | An image seen through ribbed glass. Each rib bends and smears what is behind it. | hook |
| [ASCII Icon](components/ascii/ascii-icon.tsx) | Wrap any inline SVG icon and it renders as characters instead of strokes. | hook |

### Text

| Component | What it does | Needs |
| --- | --- | --- |
| [ASCII Text](components/ascii/ascii-text.tsx) | Large lettering built from characters, with a wave running through it. | hook |
| [ASCII Chrome](components/ascii/ascii-chrome.tsx) | Big chrome lettering. Each letter reflects a sky, a dark horizon and a ground, in shaded tiles. | hook |
| [ASCII Split Flap](components/ascii/ascii-split-flap.tsx) | A departure board that fills its box. Every flap runs through the alphabet until it lands on its letter. | hook |
| [ASCII Particle Text](components/ascii/ascii-particle-text.tsx) | Lettering made of loose characters. They fly in, dodge the pointer and reassemble after a burst. | hook |
| [ASCII Terminal](components/ascii/ascii-terminal.tsx) | A terminal window drawn in characters. Commands are typed out, progress bars fill and output scrolls. | nothing |
| [ASCII Status](components/ascii/ascii-status.tsx) | A status page in plain characters: one bar of daily marks per service, with its uptime. | nothing |
| [ASCII Git Log](components/ascii/ascii-git-log.tsx) | A commit history with its branch graph. New commits arrive at the top and older ones scroll away. | nothing |
| [ASCII Scramble](components/ascii/ascii-scramble.tsx) | Inline text that resolves left to right out of random characters. | nothing |
| [ASCII Type](components/ascii/ascii-type.tsx) | A typewriter that strikes large block letters, each one built from characters. | nothing |
| [ASCII Glitch Text](components/ascii/ascii-glitch-text.tsx) | Text that stays readable and now and then breaks into noise for a few frames. | nothing |
| [ASCII Counter](components/ascii/ascii-counter.tsx) | A number in large block digits built from characters. It counts up when it scrolls into view, and digits flicker through other characters until they settle. | nothing |
| [ASCII Banner](components/ascii/ascii-banner.tsx) | Large block letters set in plain text, like a terminal banner. Letters, digits and basic punctuation. | nothing |

### Scenes

| Component | What it does | Needs |
| --- | --- | --- |
| [ASCII Ocean](components/ascii/ascii-ocean.tsx) | Fish schools and the sharks that hunt them. The pointer scares the fish and a click splashes. | hook + ocean engine |
| [ASCII Koi](components/ascii/ascii-koi.tsx) | A koi pond seen from above. Fish are shaded tile by tile and leave ripples behind. | hook + scene |
| [ASCII Dragon](components/ascii/ascii-dragon.tsx) | A long dragon that winds across the canvas in shaded tiles and chases the pointer. | hook + scene |
| [ASCII Jellyfish](components/ascii/ascii-jellyfish.tsx) | A bloom of jellyfish. Bells pulse, glow at the rim and trail soft tentacles. | hook + scene |
| [ASCII Flock](components/ascii/ascii-flock.tsx) | A murmuration. Each bird is a character, and where the flock is dense it turns into solid tiles. | hook + scene |
| [ASCII Planet](components/ascii/ascii-planet.tsx) | A ringed gas giant lit from one side, with banded clouds and moons that pass in front and behind. | hook + scene |
| [ASCII City](components/ascii/ascii-city.tsx) | A night skyline over water. Windows switch on and off, traffic passes, and the lights reflect below. | hook + scene |
| [ASCII Tree](components/ascii/ascii-tree.tsx) | A blossom tree grown from a seed. Branches sway, the canopy is shaded in tiles and petals drift down. | hook + scene |
| [ASCII Physics](components/ascii/ascii-physics.tsx) | Soft shapes with faces that fall, pile up and can be thrown around. | hook + scene |
| [ASCII Mountains](components/ascii/ascii-mountains.tsx) | A mountain lake at sunrise: layered ridges, a sun, drifting clouds, birds and a rippling reflection. | hook + scene |

### Backgrounds

| Component | What it does | Needs |
| --- | --- | --- |
| [ASCII Waves](components/ascii/ascii-waves.tsx) | Interfering sine waves drawn as characters. Swells toward the pointer. | hook |
| [ASCII Noise](components/ascii/ascii-noise.tsx) | Slow drifting noise, like clouds seen through a terminal. | hook |
| [ASCII Rain](components/ascii/ascii-rain.tsx) | Columns of characters falling at their own pace, each with a fading tail. | hook |
| [ASCII Fire](components/ascii/ascii-fire.tsx) | A heat simulation that rises from the bottom edge. Hover to add fuel. | hook |
| [ASCII Starfield](components/ascii/ascii-starfield.tsx) | Stars flying past the camera, growing from a dot to a full character. | hook |
| [ASCII Aurora](components/ascii/ascii-aurora.tsx) | Northern lights: curtains with a sharp lower edge and rays that fade upward. | hook |
| [ASCII Plasma](components/ascii/ascii-plasma.tsx) | The demoscene plasma: four sine sources summed into one flowing field. | hook |
| [ASCII Liquid](components/ascii/ascii-liquid.tsx) | Slow folds of liquid metal. Bands of dense and sparse characters bend around each other. | hook |
| [ASCII Beams](components/ascii/ascii-beams.tsx) | Beams of light fall from the top and burst into sparks where they hit the floor. | hook |
| [ASCII Meteors](components/ascii/ascii-meteors.tsx) | Meteors streak across a field of twinkling stars, each with a tail of slashes. | hook |
| [ASCII Galaxy](components/ascii/ascii-galaxy.tsx) | A tilted spiral galaxy with a bright core and twinkling field stars. | hook |
| [ASCII Warp](components/ascii/ascii-warp.tsx) | Light-speed streaks flying out of a vanishing point. | hook |
| [ASCII Tunnel](components/ascii/ascii-tunnel.tsx) | An endless wireframe tunnel flying toward the viewer. | hook |
| [ASCII Lightning](components/ascii/ascii-lightning.tsx) | Forked lightning bolts that flash and fade down the grid. Click to strike. | hook |
| [ASCII Threads](components/ascii/ascii-threads.tsx) | A bundle of thin lines that drift like threads in a current. | hook |
| [ASCII Topography](components/ascii/ascii-topography.tsx) | A slowly shifting contour map. Each line follows one height of a noise terrain. | hook |
| [ASCII Metaballs](components/ascii/ascii-metaballs.tsx) | Soft blobs that merge and split like a lava lamp. | hook |
| [ASCII Life](components/ascii/ascii-life.tsx) | Conway's Game of Life. Cells age into denser characters and the board reseeds when it stalls. | hook |
| [ASCII Glitch](components/ascii/ascii-glitch.tsx) | A faulty terminal: a wall of letters that reshuffles, tears and flickers. | hook |
| [ASCII Snow](components/ascii/ascii-snow.tsx) | Snowfall in depth. Near flakes are larger, brighter and faster. | hook |
| [ASCII Flow](components/ascii/ascii-flow.tsx) | Particles ride a noise flow field and leave fading trails behind them. | hook |
| [ASCII Radar](components/ascii/ascii-radar.tsx) | A radar screen. The sweep leaves a fading wake and lights up contacts as it passes. | hook |
| [ASCII Bars](components/ascii/ascii-bars.tsx) | A spectrum analyzer that dances to a synthetic signal. No audio needed. | hook |
| [ASCII Horizon](components/ascii/ascii-horizon.tsx) | A retro perspective grid rolling toward the viewer under a striped sun. | hook |

### Objects

| Component | What it does | Needs |
| --- | --- | --- |
| [ASCII Torus](components/ascii/ascii-torus.tsx) | A lit, spinning 3D torus rendered one character per cell. | hook |
| [ASCII Globe](components/ascii/ascii-globe.tsx) | A lit, spinning planet. Land is dense characters, the sea is a faint dot grid. | hook |
| [ASCII Wireframe](components/ascii/ascii-wireframe.tsx) | A rotating wireframe solid. Edges pick the stroke that matches their slope. | hook |
| [ASCII Helix](components/ascii/ascii-helix.tsx) | A turning double helix. Near strands are dense, far strands are faint. | hook |
| [ASCII Orb](components/ascii/ascii-orb.tsx) | A glowing sphere with a churning surface and a soft halo. | hook |
| [ASCII Pipeline](components/ascii/ascii-pipeline.tsx) | An integration diagram. Signals travel from the boxes on the left, through a hub, to the boxes on the right. | hook |
| [ASCII World Map](components/ascii/ascii-world-map.tsx) | A dotted world map. Requests arc between cities and every arrival sends out a ping. The numbers are simulated. | hook |
| [ASCII Treemap](components/ascii/ascii-treemap.tsx) | A treemap built from tiles. Every block is as large as its value, with its name and size written inside. | hook |
| [ASCII Activity](components/ascii/ascii-activity.tsx) | A contribution calendar in tiles: one column per week, brighter tiles for busier days. | hook |
| [ASCII Clock](components/ascii/ascii-clock.tsx) | The current time in large pixel digits, drawn from characters. | hook |
| [ASCII Fireworks](components/ascii/ascii-fireworks.tsx) | Rockets climb, burst into sparks and fall under gravity. Click to launch one. | hook |

### Crypto

| Component | What it does | Needs |
| --- | --- | --- |
| [ASCII Coin](components/ascii/ascii-coin.tsx) | A spinning coin with a token mark on its face: Bitcoin, Ethereum, Solana, Avalanche or BNB. | hook |
| [ASCII Chart](components/ascii/ascii-chart.tsx) | A candlestick chart drawn in characters. It runs on simulated prices unless you pass your own candles. | hook |
| [ASCII Ticker](components/ascii/ascii-ticker.tsx) | Price tapes scrolling across the grid. The built-in numbers are samples, so pass items for real prices. | hook |
| [ASCII Order Book](components/ascii/ascii-order-book.tsx) | A live order book: asks above, bids below, with cumulative depth bars. The data is simulated. | hook |
| [ASCII Blocks](components/ascii/ascii-blocks.tsx) | A blockchain sliding by. Each new block scrambles until its hash settles. Click to mine one. | hook |
| [ASCII Network](components/ascii/ascii-network.tsx) | A peer to peer network. Transactions and blocks spread from node to node until every peer has them. The data is simulated. | hook + scene |
| [ASCII Hash](components/ascii/ascii-hash.tsx) | A hash that keeps being guessed until one starts with enough zeros, like a miner at work. | nothing |
| [ASCII Mempool](components/ascii/ascii-mempool.tsx) | Pending transactions wait in a pool, the best paying ones are packed into the next block, and full blocks are mined. The data is simulated. | hook + scene |
| [ASCII Depth](components/ascii/ascii-depth.tsx) | A market depth chart: bids pile up to the left of the mid price, asks to the right. The book is simulated. | hook |
| [ASCII Market Map](components/ascii/ascii-market-map.tsx) | A market heat map: one block per coin, sized by market cap and colored by how much it moved. Changes are simulated unless you pass them. | hook |
| [ASCII Trades](components/ascii/ascii-trades.tsx) | A trade tape. Every fill slides in at the top with its side, size and price, and large ones stand out. The trades are simulated. | hook |
| [ASCII Price](components/ascii/ascii-price.tsx) | A large price built from characters, with its change and a small chart drawn in punctuation. | nothing |
| [ASCII Gauge](components/ascii/ascii-gauge.tsx) | A half circle gauge with colored zones and a needle, like a fear and greed index or a gas meter. | hook |
| [ASCII Swap](components/ascii/ascii-swap.tsx) | The curve of a constant product pool. Every swap slides the pool along it and moves the price. The swaps are simulated. | hook |
| [ASCII Diamond](components/ascii/ascii-diamond.tsx) | A faceted token that spins in place: two pyramids joined at the middle, shaded face by face. | hook + scene |

### Interactive

| Component | What it does | Needs |
| --- | --- | --- |
| [ASCII Ripple](components/ascii/ascii-ripple.tsx) | A resting dot grid that sends out rings where you move and click. | hook |
| [ASCII Trail](components/ascii/ascii-trail.tsx) | The pointer paints a fading stroke of characters across the grid. | hook |
| [ASCII Dot Grid](components/ascii/ascii-dot-grid.tsx) | An even dot grid that swells near the pointer and sends a shockwave on click. | hook |
| [ASCII Spark](components/ascii/ascii-spark.tsx) | Click anywhere and a ring of short strokes flies out from the pointer. | hook |
| [ASCII Magnet](components/ascii/ascii-magnet.tsx) | A field of compass needles. Every stroke turns to face the pointer. | hook |
| [ASCII Smoke](components/ascii/ascii-smoke.tsx) | The pointer leaves smoke that rises, curls and thins out. | hook |
| [ASCII Spotlight](components/ascii/ascii-spotlight.tsx) | A wall of dim text. The pointer is a flashlight that reveals it. | hook |
| [ASCII Bounce](components/ascii/ascii-bounce.tsx) | Shaded balls that fall, collide and scatter away from the pointer. | hook |
| [ASCII Button](components/ascii/ascii-button.tsx) | A button with a frame drawn in characters. The frame marches on hover and the button sinks when pressed. | nothing |
| [ASCII Cursors](components/ascii/ascii-cursors.tsx) | Named cursors that move around like teammates: they travel to buttons, press them and move on. | hook + scene |
| [ASCII Keyboard](components/ascii/ascii-keyboard.tsx) | A keyboard built from tiles. Keys light up as you type, and it types by itself when left alone. | hook |
| [ASCII File Tree](components/ascii/ascii-file-tree.tsx) | A file tree drawn with pipes and dashes. Folders open and close, and files can be picked. | nothing |

## Shared props

Most canvas components understand the same handful of props:

| Prop | Type | What it does |
| --- | --- | --- |
| `cellSize` | `number` | Font size of one character cell in pixels. Smaller cells give finer detail. |
| `speed` | `number` | Playback speed multiplier. `0` freezes the effect. |
| `color` | `string` | Character color. Defaults to the inherited text color. |
| `charset` | `string` | Characters ordered from lightest to densest, where an effect shades by density. |
| `interactive` | `boolean` | Reacts to the pointer. Turn it off for a pure background. |
| `className`, `style` | | Passed to the canvas or the wrapping element. |

Every component file documents its own props in a typed `Props` export with a comment on each one.

## Build your own effect

All canvas components sit on one hook. It sizes the canvas, splits it into a character grid and calls your function once per frame:

```tsx
'use client';

import { asciiCanvasStyle, useAsciiCanvas } from './use-ascii-canvas';

export default function AsciiPulse() {
  const ref = useAsciiCanvas(
    ({ cols, rows, time, put }) => {
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const wave = Math.sin(Math.hypot(col - cols / 2, (row - rows / 2) * 2) * 0.4 - time * 3);
          if (wave > 0.2) put(col, row, wave > 0.8 ? '#' : wave > 0.5 ? '+' : '.', wave);
        }
      }
    },
    { cellSize: 12 },
  );

  return <canvas ref={ref} aria-hidden style={asciiCanvasStyle} />;
}
```

The frame gives you `cols`, `rows`, `cellWidth`, `cellHeight`, `width`, `height`, `time`, `delta`, the `pointer`, and three ways to draw: `put` for a character, `fill` for a flat cell and `tile` for a shaded cell with a character on it. Pass `tiles: true` for the crisp, near square cells the scenes use.

## Live data components

<img src="assets/crypto.jpg" alt="Nine crypto components: Coin, Chart, Ticker, Order Book, Blocks, Network, Hash, Mempool and Depth" width="100%">

The crypto and live data components (prices, order books, trades, blocks, map requests, status history) generate their own numbers, so they look alive out of the box. That data is simulated. Each component takes real data through its props.

## Good to know

- **Fonts.** Canvas components use the monospace font their element inherits. Set `font-family` on a parent to change it.
- **Server rendering.** Components render an empty canvas on the server and start drawing in the browser.
- **Requirements.** React 18 or 19 and TypeScript. Nothing else.

## Contributing

Found a bug or have an idea for an effect? [Open an issue](https://github.com/Eelvanpsd/ASCII-Anything/issues). The files in `components/ascii` are generated from the project's main source, so describe the change in an issue instead of editing them in a pull request.

## Credits

The sharks in the ocean engine started from [ascii-sharks](https://github.com/stackedlol/ascii-sharks) by drewdi (MIT). The fish schools, the other species, the color themes and the pointer interaction were built on top of it. Its license ships in [`components/ascii/ocean-engine`](components/ascii/ocean-engine/LICENSE).

## License

[MIT](LICENSE)
