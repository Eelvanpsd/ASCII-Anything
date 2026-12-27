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
  <p>139 free ASCII effects for React: living scenes, 3D objects, backgrounds, text, crypto and pointer effects.<br />One TypeScript file each. Copy it, paste it, own it.</p>
  <p>
    <a href="https://github.com/Eelvanpsd/ASCII-Anything/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/Eelvanpsd/ASCII-Anything?style=flat&logo=github&label=Stars&color=27272a&labelColor=18181b"></a>
    <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-27272a?style=flat&labelColor=18181b"></a>
    <img alt="139 components" src="https://img.shields.io/badge/Components-139-27272a?style=flat&labelColor=18181b">
    <img alt="Dependencies: React only" src="https://img.shields.io/badge/Dependencies-React%20only-27272a?style=flat&labelColor=18181b">
  </p>
  <p>
    <a href="https://asciianything.dev"><strong>Website</strong></a> ·
    <a href="https://asciianything.dev/components"><strong>Components</strong></a> ·
    <a href="https://asciianything.dev/docs/installation"><strong>Installation</strong></a> ·
    <a href="https://asciianything.dev/tools/converter"><strong>Image converter</strong></a>
  </p>
  <br />
</div>

<a href="https://asciianything.dev/components">
  <img src="assets/hero.jpg" alt="Nine ASCII Anything scenes: Ocean, Koi, Dragon, Jellyfish, Flock, Planet, City, Tree and Physics" width="100%">
</a>

## What's inside

Every component has a [live demo with controls](https://asciianything.dev/components) and is one TypeScript file with typed props and sensible defaults, so `<AsciiOcean />` already looks right. The only import outside the folder is `react`.

| Category | Count | What you will find |
| --- | ---: | --- |
| [Media](#media) | 3 | Images and SVG icons turned into live character grids |
| [Text](#text) | 12 | Block letters, typewriters, split flaps, terminals and counters |
| [Scenes](#scenes) | 25 | Living scenes: an ocean, a breaching whale, koi, a dragon, a city, a year by a lake |
| [3D](#3d) | 32 | A rose, a gem, a laptop, 3D text, your own OBJ models and other shaded solids |
| [Backgrounds](#backgrounds) | 24 | Rain, waves, fire, tunnels, beams and other full section fills |
| [Objects](#objects) | 6 | Maps, treemaps, calendars, clocks and pipelines |
| [Crypto](#crypto) | 24 | Charts, order books, mempools, trade tapes and tokens |
| [Interactive](#interactive) | 13 | Buttons, keyboards, file trees and pointer effects |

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
| [`ascii-3d.ts`](components/ascii/ascii-3d.ts) | components marked `hook + 3d` |
| [`ascii-glow.ts`](components/ascii/ascii-glow.ts) | components marked `hook + glow` |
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

Every component, with a link to its live demo, its source file and the helper files it needs next to it.

### Media

| Component | What it does | Source | Needs |
| --- | --- | --- | --- |
| [ASCII Image](https://asciianything.dev/components/ascii-image) | Turns any image into a live character grid that scrambles under the pointer. | [`ascii-image.tsx`](components/ascii/ascii-image.tsx) | hook |
| [ASCII Glass](https://asciianything.dev/components/ascii-glass) | An image seen through ribbed glass. Each rib bends and smears what is behind it. | [`ascii-glass.tsx`](components/ascii/ascii-glass.tsx) | hook |
| [ASCII Icon](https://asciianything.dev/components/ascii-icon) | Wrap any inline SVG icon and it renders as characters instead of strokes. | [`ascii-icon.tsx`](components/ascii/ascii-icon.tsx) | hook |

### Text

| Component | What it does | Source | Needs |
| --- | --- | --- | --- |
| [ASCII Text](https://asciianything.dev/components/ascii-text) | Large lettering built from characters, with a wave running through it. | [`ascii-text.tsx`](components/ascii/ascii-text.tsx) | hook |
| [ASCII Chrome](https://asciianything.dev/components/ascii-chrome) | Big chrome lettering. Each letter reflects a sky, a dark horizon and a ground, in shaded tiles. | [`ascii-chrome.tsx`](components/ascii/ascii-chrome.tsx) | hook |
| [ASCII Split Flap](https://asciianything.dev/components/ascii-split-flap) | A departure board that fills its box. Every flap runs through the alphabet until it lands on its letter. | [`ascii-split-flap.tsx`](components/ascii/ascii-split-flap.tsx) | hook |
| [ASCII Particle Text](https://asciianything.dev/components/ascii-particle-text) | Lettering made of loose characters. They fly in, dodge the pointer and reassemble after a burst. | [`ascii-particle-text.tsx`](components/ascii/ascii-particle-text.tsx) | hook |
| [ASCII Terminal](https://asciianything.dev/components/ascii-terminal) | A terminal window drawn in characters. Commands are typed out, progress bars fill and output scrolls. | [`ascii-terminal.tsx`](components/ascii/ascii-terminal.tsx) | nothing |
| [ASCII Status](https://asciianything.dev/components/ascii-status) | A status page in plain characters: one bar of daily marks per service, with its uptime. | [`ascii-status.tsx`](components/ascii/ascii-status.tsx) | nothing |
| [ASCII Git Log](https://asciianything.dev/components/ascii-git-log) | A commit history with its branch graph. New commits arrive at the top and older ones scroll away. | [`ascii-git-log.tsx`](components/ascii/ascii-git-log.tsx) | nothing |
| [ASCII Scramble](https://asciianything.dev/components/ascii-scramble) | Inline text that resolves left to right out of random characters. | [`ascii-scramble.tsx`](components/ascii/ascii-scramble.tsx) | nothing |
| [ASCII Type](https://asciianything.dev/components/ascii-type) | A typewriter that strikes large block letters, each one built from characters. | [`ascii-type.tsx`](components/ascii/ascii-type.tsx) | nothing |
| [ASCII Glitch Text](https://asciianything.dev/components/ascii-glitch-text) | Text that stays readable and now and then breaks into noise for a few frames. | [`ascii-glitch-text.tsx`](components/ascii/ascii-glitch-text.tsx) | nothing |
| [ASCII Counter](https://asciianything.dev/components/ascii-counter) | A number in large block digits built from characters. It counts up when it scrolls into view, and digits flicker through other characters until they settle. | [`ascii-counter.tsx`](components/ascii/ascii-counter.tsx) | nothing |
| [ASCII Banner](https://asciianything.dev/components/ascii-banner) | Large block letters set in plain text, like a terminal banner. Letters, digits and basic punctuation. | [`ascii-banner.tsx`](components/ascii/ascii-banner.tsx) | nothing |

### Scenes

| Component | What it does | Source | Needs |
| --- | --- | --- | --- |
| [ASCII Ocean](https://asciianything.dev/components/ascii-ocean) | Fish schools and the sharks that hunt them. The pointer scares the fish and a click splashes. | [`ascii-ocean.tsx`](components/ascii/ascii-ocean.tsx) | hook + ocean engine |
| [ASCII Koi](https://asciianything.dev/components/ascii-koi) | A koi pond seen from above. Fish are shaded tile by tile and leave ripples behind. | [`ascii-koi.tsx`](components/ascii/ascii-koi.tsx) | hook + scene |
| [ASCII Dragon](https://asciianything.dev/components/ascii-dragon) | A long dragon that winds across the canvas in shaded tiles and chases the pointer. | [`ascii-dragon.tsx`](components/ascii/ascii-dragon.tsx) | hook + scene |
| [ASCII Jellyfish](https://asciianything.dev/components/ascii-jellyfish) | A bloom of jellyfish. Bells pulse, glow at the rim and trail soft tentacles. | [`ascii-jellyfish.tsx`](components/ascii/ascii-jellyfish.tsx) | hook + scene |
| [ASCII Flock](https://asciianything.dev/components/ascii-flock) | A murmuration. Each bird is a character, and where the flock is dense it turns into solid tiles. | [`ascii-flock.tsx`](components/ascii/ascii-flock.tsx) | hook + scene |
| [ASCII Planet](https://asciianything.dev/components/ascii-planet) | A ringed gas giant lit from one side, with banded clouds and moons that pass in front and behind. | [`ascii-planet.tsx`](components/ascii/ascii-planet.tsx) | hook + scene |
| [ASCII City](https://asciianything.dev/components/ascii-city) | A night skyline over water. Windows switch on and off, traffic passes, and the lights reflect below. | [`ascii-city.tsx`](components/ascii/ascii-city.tsx) | hook + scene |
| [ASCII Tree](https://asciianything.dev/components/ascii-tree) | A blossom tree grown from a seed. Branches sway, the canopy is shaded in tiles and petals drift down. | [`ascii-tree.tsx`](components/ascii/ascii-tree.tsx) | hook + scene |
| [ASCII Christmas Tree](https://asciianything.dev/components/ascii-christmas-tree) | A tree in three dimensions that grows, gets dressed and lights up on a snowy night. Turn it with the pointer and click to play it again. | [`ascii-christmas-tree.tsx`](components/ascii/ascii-christmas-tree.tsx) | hook |
| [ASCII Sleigh](https://asciianything.dev/components/ascii-sleigh) | Santa crosses the moon, his dust turns into a tree, and on the way back he drops the presents. Click to start the story again. | [`ascii-sleigh.tsx`](components/ascii/ascii-sleigh.tsx) | hook + glow |
| [ASCII Night Drive](https://asciianything.dev/components/ascii-night-drive) | A record player at night. A small town grows out of the groove and one car drives home through it, waking the streets as it passes. | [`ascii-night-drive.tsx`](components/ascii/ascii-night-drive.tsx) | hook + glow |
| [ASCII Blossom](https://asciianything.dev/components/ascii-blossom) | A cherry tree in the wind. Every petal that falls stays on the ground. Move the pointer to stir the air and click to shake the tree. | [`ascii-blossom.tsx`](components/ascii/ascii-blossom.tsx) | hook + glow |
| [ASCII Northern Lights](https://asciianything.dev/components/ascii-northern-lights) | Folded curtains of light over a mountain lake that mirrors them. The curtains lean toward the pointer. | [`ascii-northern-lights.tsx`](components/ascii/ascii-northern-lights.tsx) | hook + glow |
| [ASCII Physics](https://asciianything.dev/components/ascii-physics) | Soft shapes with faces that fall, pile up and can be thrown around. | [`ascii-physics.tsx`](components/ascii/ascii-physics.tsx) | hook + scene |
| [ASCII Mountains](https://asciianything.dev/components/ascii-mountains) | A mountain lake at sunrise: layered ridges, a sun, drifting clouds, birds and a rippling reflection. | [`ascii-mountains.tsx`](components/ascii/ascii-mountains.tsx) | hook + scene |
| [ASCII Whale](https://asciianything.dev/components/ascii-whale) | A humpback breaches: it climbs out of the sea, rolls onto its back and falls into its own spray. | [`ascii-whale.tsx`](components/ascii/ascii-whale.tsx) | hook + scene |
| [ASCII Shark](https://asciianything.dev/components/ascii-shark) | A shark seen from above closes in on a school of fish. The school splits, flows around it and joins again. | [`ascii-shark.tsx`](components/ascii/ascii-shark.tsx) | hook + scene |
| [ASCII Marlin](https://asciianything.dev/components/ascii-marlin) | A marlin circles a ball of sardines in deep blue water, under shafts of light from the surface. | [`ascii-marlin.tsx`](components/ascii/ascii-marlin.tsx) | hook + scene |
| [ASCII Submarine](https://asciianything.dev/components/ascii-submarine) | A small submarine sinks through a cavern of basalt columns. Only what its two lamps touch can be seen. | [`ascii-submarine.tsx`](components/ascii/ascii-submarine.tsx) | hook + scene |
| [ASCII Clownfish](https://asciianything.dev/components/ascii-clownfish) | A clownfish keeps house in a swaying sea anemone. The arms lean out of its way as it passes. | [`ascii-clownfish.tsx`](components/ascii/ascii-clownfish.tsx) | hook + scene |
| [ASCII Jelly Heart](https://asciianything.dev/components/ascii-jelly-heart) | Two jellyfish swim side by side. Their bells are the shoulders of a heart and their tentacles meet at its tip. | [`ascii-jelly-heart.tsx`](components/ascii/ascii-jelly-heart.tsx) | hook + scene |
| [ASCII Seasons](https://asciianything.dev/components/ascii-seasons) | A cabin, an apple tree and a lake under a mountain, through a whole year. The lake mirrors it all and freezes in winter. | [`ascii-seasons.tsx`](components/ascii/ascii-seasons.tsx) | hook + scene |
| [ASCII Canopy](https://asciianything.dev/components/ascii-canopy) | Lying on the forest floor and looking straight up: crowns, shafts of light, and a bird that crosses the sun. | [`ascii-canopy.tsx`](components/ascii/ascii-canopy.tsx) | hook + scene |
| [ASCII Heart Rain](https://asciianything.dev/components/ascii-heart-rain) | Code rain pools inside a heart until it is full. Then sparks fly out of it and settle into words. | [`ascii-heart-rain.tsx`](components/ascii/ascii-heart-rain.tsx) | hook |
| [ASCII Corridor](https://asciianything.dev/components/ascii-corridor) | A long corridor whose walls, floor and ceiling are streams of falling code, with figures cut out of the same code. | [`ascii-corridor.tsx`](components/ascii/ascii-corridor.tsx) | hook |

### 3D

| Component | What it does | Source | Needs |
| --- | --- | --- | --- |
| [ASCII Torus](https://asciianything.dev/components/ascii-torus) | A lit, spinning 3D torus rendered one character per cell. | [`ascii-torus.tsx`](components/ascii/ascii-torus.tsx) | hook |
| [ASCII Bloom](https://asciianything.dev/components/ascii-bloom) | A rose that grows from its stem, gathers its petals out of loose letters and opens. Turn it with the pointer and click to grow it again. | [`ascii-bloom.tsx`](components/ascii/ascii-bloom.tsx) | hook + glow |
| [ASCII Watch](https://asciianything.dev/components/ascii-watch) | A watch that is put together gear by gear out of loose letters, then shows your local time. Tilt it with the pointer and click to build it again. | [`ascii-watch.tsx`](components/ascii/ascii-watch.tsx) | hook + glow |
| [ASCII Globe](https://asciianything.dev/components/ascii-globe) | A lit, spinning planet. Land is dense characters, the sea is a faint dot grid. | [`ascii-globe.tsx`](components/ascii/ascii-globe.tsx) | hook |
| [ASCII Wireframe](https://asciianything.dev/components/ascii-wireframe) | A rotating wireframe solid. Edges pick the stroke that matches their slope. | [`ascii-wireframe.tsx`](components/ascii/ascii-wireframe.tsx) | hook |
| [ASCII Helix](https://asciianything.dev/components/ascii-helix) | A turning double helix. Near strands are dense, far strands are faint. | [`ascii-helix.tsx`](components/ascii/ascii-helix.tsx) | hook |
| [ASCII Orb](https://asciianything.dev/components/ascii-orb) | A glowing sphere with a churning surface and a soft halo. | [`ascii-orb.tsx`](components/ascii/ascii-orb.tsx) | hook |
| [ASCII Rose](https://asciianything.dev/components/ascii-rose) | A rose in three dimensions: a spiral of petals around a bud, on a stem with two leaves. Turns with the pointer. | [`ascii-rose.tsx`](components/ascii/ascii-rose.tsx) | hook + 3d |
| [ASCII Heart](https://asciianything.dev/components/ascii-heart) | A solid, glossy heart that beats: two quick pulses, then a rest. | [`ascii-heart.tsx`](components/ascii/ascii-heart.tsx) | hook + 3d |
| [ASCII Gem](https://asciianything.dev/components/ascii-gem) | A cut gemstone. Every facet is flat, so each one flashes as it turns into the light. | [`ascii-gem.tsx`](components/ascii/ascii-gem.tsx) | hook + 3d |
| [ASCII Shell](https://asciianything.dev/components/ascii-shell) | A seashell grown from a logarithmic spiral, with ribs, growth bands and an open mouth you can look into. | [`ascii-shell.tsx`](components/ascii/ascii-shell.tsx) | hook + 3d |
| [ASCII Knot](https://asciianything.dev/components/ascii-knot) | A torus knot: one thick rope wound around a ring, shaded and turning in space. | [`ascii-knot.tsx`](components/ascii/ascii-knot.tsx) | hook + 3d |
| [ASCII Möbius](https://asciianything.dev/components/ascii-mobius) | A Möbius strip: a band with a half twist, with stripes that travel around its single side. | [`ascii-mobius.tsx`](components/ascii/ascii-mobius.tsx) | hook + 3d |
| [ASCII Blob](https://asciianything.dev/components/ascii-blob) | A blob of liquid in zero gravity: drops that drift, touch and melt into one glossy body. | [`ascii-blob.tsx`](components/ascii/ascii-blob.tsx) | hook + 3d |
| [ASCII Gyroscope](https://asciianything.dev/components/ascii-gyroscope) | Nested rings that each turn on their own axis around a bright core, like a gyroscope or an armillary sphere. | [`ascii-gyroscope.tsx`](components/ascii/ascii-gyroscope.tsx) | hook + 3d |
| [ASCII Lotus](https://asciianything.dev/components/ascii-lotus) | A lotus on the water: rings of cupped petals around a golden heart, opening and closing as it breathes. | [`ascii-lotus.tsx`](components/ascii/ascii-lotus.tsx) | hook + 3d |
| [ASCII Butterfly](https://asciianything.dev/components/ascii-butterfly) | A butterfly seen from above, beating two pairs of patterned wings as it drifts. | [`ascii-butterfly.tsx`](components/ascii/ascii-butterfly.tsx) | hook + 3d |
| [ASCII Extrude](https://asciianything.dev/components/ascii-extrude) | Any word or logo as a solid block of characters with real thickness, shaded face by face as it turns. | [`ascii-extrude.tsx`](components/ascii/ascii-extrude.tsx) | hook + 3d |
| [ASCII Model](https://asciianything.dev/components/ascii-model) | A viewer for your own 3D models: loads an OBJ file and draws it shaded in characters. | [`ascii-model.tsx`](components/ascii/ascii-model.tsx) | hook + 3d |
| [ASCII Lathe](https://asciianything.dev/components/ascii-lathe) | An object turned on a lathe: an outline spun around its axis into a vase, a goblet, a chess pawn, a bottle or a bowl. | [`ascii-lathe.tsx`](components/ascii/ascii-lathe.tsx) | hook + 3d |
| [ASCII Laptop](https://asciianything.dev/components/ascii-laptop) | A laptop that opens its lid and turns in space, with code scrolling up its screen. | [`ascii-laptop.tsx`](components/ascii/ascii-laptop.tsx) | hook + 3d |
| [ASCII Lanyard](https://asciianything.dev/components/ascii-lanyard) | A badge on a strap that hangs from the top of the canvas. Grab it, throw it, and it swings and twists back to rest. | [`ascii-lanyard.tsx`](components/ascii/ascii-lanyard.tsx) | hook + 3d |
| [ASCII Card Stack](https://asciianything.dev/components/ascii-card-stack) | A stack of cards in perspective. The front card drops away, the rest step forward and it returns at the back. | [`ascii-card-stack.tsx`](components/ascii/ascii-card-stack.tsx) | hook + 3d |
| [ASCII Carousel](https://asciianything.dev/components/ascii-carousel) | A ring of picture cards turning in space. Cards at the front are bright, the ones behind fade back. | [`ascii-carousel.tsx`](components/ascii/ascii-carousel.tsx) | hook + 3d |
| [ASCII Dome](https://asciianything.dev/components/ascii-dome) | A gallery wall wrapped around a dome: rows of picture tiles that drift past and bend away at the edges. | [`ascii-dome.tsx`](components/ascii/ascii-dome.tsx) | hook + 3d |
| [ASCII Cubes](https://asciianything.dev/components/ascii-cubes) | A field of blocks seen from a corner. A slow wave runs through it and the blocks under the pointer rise. | [`ascii-cubes.tsx`](components/ascii/ascii-cubes.tsx) | hook + 3d |
| [ASCII Ballpit](https://asciianything.dev/components/ascii-ballpit) | A pit of shaded balls that fall, pile up and bounce off each other. The pointer shoves them aside. | [`ascii-ballpit.tsx`](components/ascii/ascii-ballpit.tsx) | hook + 3d |
| [ASCII Particle Sphere](https://asciianything.dev/components/ascii-particle-sphere) | A ball of drifting particles inside a faint glass rim. They swirl at their own pace and scatter from the pointer. | [`ascii-particle-sphere.tsx`](components/ascii/ascii-particle-sphere.tsx) | hook + 3d |
| [ASCII Atom](https://asciianything.dev/components/ascii-atom) | The classic picture of an atom: a nucleus of packed balls with electrons racing around it on tilted orbits. | [`ascii-atom.tsx`](components/ascii/ascii-atom.tsx) | hook + 3d |
| [ASCII Black Hole](https://asciianything.dev/components/ascii-black-hole) | A black hole: a ring of hot gas whose far side is bent up and over the dark by gravity. | [`ascii-black-hole.tsx`](components/ascii/ascii-black-hole.tsx) | hook + 3d |
| [ASCII Terrain](https://asciianything.dev/components/ascii-terrain) | A flight over an endless landscape: hills, peaks and a sea, drawn column by column all the way to the horizon. | [`ascii-terrain.tsx`](components/ascii/ascii-terrain.tsx) | hook + 3d |
| [ASCII Silk](https://asciianything.dev/components/ascii-silk) | A sheet of silk that fills the canvas, rolling in slow folds that catch the light. | [`ascii-silk.tsx`](components/ascii/ascii-silk.tsx) | hook + 3d |

### Backgrounds

| Component | What it does | Source | Needs |
| --- | --- | --- | --- |
| [ASCII Waves](https://asciianything.dev/components/ascii-waves) | Interfering sine waves drawn as characters. Swells toward the pointer. | [`ascii-waves.tsx`](components/ascii/ascii-waves.tsx) | hook |
| [ASCII Noise](https://asciianything.dev/components/ascii-noise) | Slow drifting noise, like clouds seen through a terminal. | [`ascii-noise.tsx`](components/ascii/ascii-noise.tsx) | hook |
| [ASCII Rain](https://asciianything.dev/components/ascii-rain) | Columns of characters falling at their own pace, each with a fading tail. | [`ascii-rain.tsx`](components/ascii/ascii-rain.tsx) | hook |
| [ASCII Fire](https://asciianything.dev/components/ascii-fire) | A heat simulation that rises from the bottom edge. Hover to add fuel. | [`ascii-fire.tsx`](components/ascii/ascii-fire.tsx) | hook |
| [ASCII Starfield](https://asciianything.dev/components/ascii-starfield) | Stars flying past the camera, growing from a dot to a full character. | [`ascii-starfield.tsx`](components/ascii/ascii-starfield.tsx) | hook |
| [ASCII Aurora](https://asciianything.dev/components/ascii-aurora) | Northern lights: curtains with a sharp lower edge and rays that fade upward. | [`ascii-aurora.tsx`](components/ascii/ascii-aurora.tsx) | hook |
| [ASCII Plasma](https://asciianything.dev/components/ascii-plasma) | The demoscene plasma: four sine sources summed into one flowing field. | [`ascii-plasma.tsx`](components/ascii/ascii-plasma.tsx) | hook |
| [ASCII Liquid](https://asciianything.dev/components/ascii-liquid) | Slow folds of liquid metal. Bands of dense and sparse characters bend around each other. | [`ascii-liquid.tsx`](components/ascii/ascii-liquid.tsx) | hook |
| [ASCII Beams](https://asciianything.dev/components/ascii-beams) | Beams of light fall from the top and burst into sparks where they hit the floor. | [`ascii-beams.tsx`](components/ascii/ascii-beams.tsx) | hook |
| [ASCII Meteors](https://asciianything.dev/components/ascii-meteors) | Meteors streak across a field of twinkling stars, each with a tail of slashes. | [`ascii-meteors.tsx`](components/ascii/ascii-meteors.tsx) | hook |
| [ASCII Galaxy](https://asciianything.dev/components/ascii-galaxy) | A tilted spiral galaxy with a bright core and twinkling field stars. | [`ascii-galaxy.tsx`](components/ascii/ascii-galaxy.tsx) | hook |
| [ASCII Warp](https://asciianything.dev/components/ascii-warp) | Light-speed streaks flying out of a vanishing point. | [`ascii-warp.tsx`](components/ascii/ascii-warp.tsx) | hook |
| [ASCII Tunnel](https://asciianything.dev/components/ascii-tunnel) | An endless wireframe tunnel flying toward the viewer. | [`ascii-tunnel.tsx`](components/ascii/ascii-tunnel.tsx) | hook |
| [ASCII Lightning](https://asciianything.dev/components/ascii-lightning) | Forked lightning bolts that flash and fade down the grid. Click to strike. | [`ascii-lightning.tsx`](components/ascii/ascii-lightning.tsx) | hook |
| [ASCII Threads](https://asciianything.dev/components/ascii-threads) | A bundle of thin lines that drift like threads in a current. | [`ascii-threads.tsx`](components/ascii/ascii-threads.tsx) | hook |
| [ASCII Topography](https://asciianything.dev/components/ascii-topography) | A slowly shifting contour map. Each line follows one height of a noise terrain. | [`ascii-topography.tsx`](components/ascii/ascii-topography.tsx) | hook |
| [ASCII Metaballs](https://asciianything.dev/components/ascii-metaballs) | Soft blobs that merge and split like a lava lamp. | [`ascii-metaballs.tsx`](components/ascii/ascii-metaballs.tsx) | hook |
| [ASCII Life](https://asciianything.dev/components/ascii-life) | Conway's Game of Life. Cells age into denser characters and the board reseeds when it stalls. | [`ascii-life.tsx`](components/ascii/ascii-life.tsx) | hook |
| [ASCII Glitch](https://asciianything.dev/components/ascii-glitch) | A faulty terminal: a wall of letters that reshuffles, tears and flickers. | [`ascii-glitch.tsx`](components/ascii/ascii-glitch.tsx) | hook |
| [ASCII Snow](https://asciianything.dev/components/ascii-snow) | Snowfall in depth. Near flakes are larger, brighter and faster. | [`ascii-snow.tsx`](components/ascii/ascii-snow.tsx) | hook |
| [ASCII Flow](https://asciianything.dev/components/ascii-flow) | Particles ride a noise flow field and leave fading trails behind them. | [`ascii-flow.tsx`](components/ascii/ascii-flow.tsx) | hook |
| [ASCII Radar](https://asciianything.dev/components/ascii-radar) | A radar screen. The sweep leaves a fading wake and lights up contacts as it passes. | [`ascii-radar.tsx`](components/ascii/ascii-radar.tsx) | hook |
| [ASCII Bars](https://asciianything.dev/components/ascii-bars) | A spectrum analyzer that dances to a synthetic signal. No audio needed. | [`ascii-bars.tsx`](components/ascii/ascii-bars.tsx) | hook |
| [ASCII Horizon](https://asciianything.dev/components/ascii-horizon) | A retro perspective grid rolling toward the viewer under a striped sun. | [`ascii-horizon.tsx`](components/ascii/ascii-horizon.tsx) | hook |

### Objects

| Component | What it does | Source | Needs |
| --- | --- | --- | --- |
| [ASCII Pipeline](https://asciianything.dev/components/ascii-pipeline) | An integration diagram. Signals travel from the boxes on the left, through a hub, to the boxes on the right. | [`ascii-pipeline.tsx`](components/ascii/ascii-pipeline.tsx) | hook |
| [ASCII World Map](https://asciianything.dev/components/ascii-world-map) | A dotted world map. Requests arc between cities and every arrival sends out a ping. The numbers are simulated. | [`ascii-world-map.tsx`](components/ascii/ascii-world-map.tsx) | hook |
| [ASCII Treemap](https://asciianything.dev/components/ascii-treemap) | A treemap built from tiles. Every block is as large as its value, with its name and size written inside. | [`ascii-treemap.tsx`](components/ascii/ascii-treemap.tsx) | hook |
| [ASCII Activity](https://asciianything.dev/components/ascii-activity) | A contribution calendar in tiles: one column per week, brighter tiles for busier days. | [`ascii-activity.tsx`](components/ascii/ascii-activity.tsx) | hook |
| [ASCII Clock](https://asciianything.dev/components/ascii-clock) | The current time in large pixel digits, drawn from characters. | [`ascii-clock.tsx`](components/ascii/ascii-clock.tsx) | hook |
| [ASCII Fireworks](https://asciianything.dev/components/ascii-fireworks) | Rockets climb, burst into sparks and fall under gravity. Click to launch one. | [`ascii-fireworks.tsx`](components/ascii/ascii-fireworks.tsx) | hook |

### Crypto

| Component | What it does | Source | Needs |
| --- | --- | --- | --- |
| [ASCII Coin](https://asciianything.dev/components/ascii-coin) | A coin with real thickness, ray cast one character at a time. Turns between the AVAX and HOOK coins, with a reeded rim and light from the top left. | [`ascii-coin.tsx`](components/ascii/ascii-coin.tsx) | hook |
| [ASCII Chart](https://asciianything.dev/components/ascii-chart) | A candlestick chart drawn in characters. It runs on simulated prices unless you pass your own candles. | [`ascii-chart.tsx`](components/ascii/ascii-chart.tsx) | hook |
| [ASCII Ticker](https://asciianything.dev/components/ascii-ticker) | Price tapes scrolling across the grid. The built-in numbers are samples, so pass items for real prices. | [`ascii-ticker.tsx`](components/ascii/ascii-ticker.tsx) | hook |
| [ASCII Order Book](https://asciianything.dev/components/ascii-order-book) | A live order book: asks above, bids below, with cumulative depth bars. The data is simulated. | [`ascii-order-book.tsx`](components/ascii/ascii-order-book.tsx) | hook |
| [ASCII Blocks](https://asciianything.dev/components/ascii-blocks) | A blockchain sliding by. Each new block scrambles until its hash settles. Click to mine one. | [`ascii-blocks.tsx`](components/ascii/ascii-blocks.tsx) | hook |
| [ASCII Network](https://asciianything.dev/components/ascii-network) | A peer to peer network. Transactions and blocks spread from node to node until every peer has them. The data is simulated. | [`ascii-network.tsx`](components/ascii/ascii-network.tsx) | hook + scene |
| [ASCII Hash](https://asciianything.dev/components/ascii-hash) | A hash that keeps being guessed until one starts with enough zeros, like a miner at work. | [`ascii-hash.tsx`](components/ascii/ascii-hash.tsx) | nothing |
| [ASCII Mempool](https://asciianything.dev/components/ascii-mempool) | Pending transactions wait in a pool, the best paying ones are packed into the next block, and full blocks are mined. The data is simulated. | [`ascii-mempool.tsx`](components/ascii/ascii-mempool.tsx) | hook + scene |
| [ASCII Depth](https://asciianything.dev/components/ascii-depth) | A market depth chart: bids pile up to the left of the mid price, asks to the right. The book is simulated. | [`ascii-depth.tsx`](components/ascii/ascii-depth.tsx) | hook |
| [ASCII Market Map](https://asciianything.dev/components/ascii-market-map) | A market heat map: one block per coin, sized by market cap and colored by how much it moved. Changes are simulated unless you pass them. | [`ascii-market-map.tsx`](components/ascii/ascii-market-map.tsx) | hook |
| [ASCII Trades](https://asciianything.dev/components/ascii-trades) | A trade tape. Every fill slides in at the top with its side, size and price, and large ones stand out. The trades are simulated. | [`ascii-trades.tsx`](components/ascii/ascii-trades.tsx) | hook |
| [ASCII Price](https://asciianything.dev/components/ascii-price) | A large price built from characters, with its change and a small chart drawn in punctuation. | [`ascii-price.tsx`](components/ascii/ascii-price.tsx) | nothing |
| [ASCII Gauge](https://asciianything.dev/components/ascii-gauge) | A half circle gauge with colored zones and a needle, like a fear and greed index or a gas meter. | [`ascii-gauge.tsx`](components/ascii/ascii-gauge.tsx) | hook |
| [ASCII Swap](https://asciianything.dev/components/ascii-swap) | The curve of a constant product pool. Every swap slides the pool along it and moves the price. The swaps are simulated. | [`ascii-swap.tsx`](components/ascii/ascii-swap.tsx) | hook |
| [ASCII Avax](https://asciianything.dev/components/ascii-avax) | The Avalanche logo as a solid block that spins in place, shaded face by face. | [`ascii-avax.tsx`](components/ascii/ascii-avax.tsx) | hook + scene |
| [ASCII Consensus](https://asciianything.dev/components/ascii-consensus) | Avalanche style consensus: validators keep asking small random groups of peers and switch to the majority, until the whole network agrees. Simulated. | [`ascii-consensus.tsx`](components/ascii/ascii-consensus.tsx) | hook + scene |
| [ASCII Subnets](https://asciianything.dev/components/ascii-subnets) | A network of chains around the Avalanche C-Chain, sending messages straight to each other. The traffic is simulated. | [`ascii-subnets.tsx`](components/ascii/ascii-subnets.tsx) | hook |
| [ASCII Bridge](https://asciianything.dev/components/ascii-bridge) | Assets crossing a bridge to Avalanche: locked on the left, minted on the right. The transfers are simulated. | [`ascii-bridge.tsx`](components/ascii/ascii-bridge.tsx) | hook |
| [ASCII Burn](https://asciianything.dev/components/ascii-burn) | Fees going up in flames: a fire along the bottom, coins dropping into it and a running count of what was burned. The numbers are simulated. | [`ascii-burn.tsx`](components/ascii/ascii-burn.tsx) | hook + scene |
| [ASCII Validators](https://asciianything.dev/components/ascii-validators) | A staking board: validators ranked by stake, with their share, uptime and a running rewards count. The data is simulated. | [`ascii-validators.tsx`](components/ascii/ascii-validators.tsx) | hook |
| [ASCII Gas](https://asciianything.dev/components/ascii-gas) | Gas used block by block, with the base fee rising after full blocks and falling after empty ones. The data is simulated. | [`ascii-gas.tsx`](components/ascii/ascii-gas.tsx) | hook |
| [ASCII Liquidity](https://asciianything.dev/components/ascii-liquidity) | Liquidity spread over price bins: one token on each side of the active bin, and swaps that eat through bins and move the price. Simulated. | [`ascii-liquidity.tsx`](components/ascii/ascii-liquidity.tsx) | hook |
| [ASCII Portfolio](https://asciianything.dev/components/ascii-portfolio) | A wallet as a ring chart: one slice per holding, with the total in the middle and the breakdown beside it. Sample data unless you pass holdings. | [`ascii-portfolio.tsx`](components/ascii/ascii-portfolio.tsx) | hook |
| [ASCII Launch](https://asciianything.dev/components/ascii-launch) | A token launch on a bonding curve: every buy climbs the curve and raises the price, until the goal is reached and the pool goes live. Simulated. | [`ascii-launch.tsx`](components/ascii/ascii-launch.tsx) | hook |

### Interactive

| Component | What it does | Source | Needs |
| --- | --- | --- | --- |
| [ASCII Eye](https://asciianything.dev/components/ascii-eye) | An eye that follows the pointer and narrows to a slit when it comes close. Click to change the iris, click fast to break the picture up. | [`ascii-eye.tsx`](components/ascii/ascii-eye.tsx) | hook + glow |
| [ASCII Ripple](https://asciianything.dev/components/ascii-ripple) | A resting dot grid that sends out rings where you move and click. | [`ascii-ripple.tsx`](components/ascii/ascii-ripple.tsx) | hook |
| [ASCII Trail](https://asciianything.dev/components/ascii-trail) | The pointer paints a fading stroke of characters across the grid. | [`ascii-trail.tsx`](components/ascii/ascii-trail.tsx) | hook |
| [ASCII Dot Grid](https://asciianything.dev/components/ascii-dot-grid) | An even dot grid that swells near the pointer and sends a shockwave on click. | [`ascii-dot-grid.tsx`](components/ascii/ascii-dot-grid.tsx) | hook |
| [ASCII Spark](https://asciianything.dev/components/ascii-spark) | Click anywhere and a ring of short strokes flies out from the pointer. | [`ascii-spark.tsx`](components/ascii/ascii-spark.tsx) | hook |
| [ASCII Magnet](https://asciianything.dev/components/ascii-magnet) | A field of compass needles. Every stroke turns to face the pointer. | [`ascii-magnet.tsx`](components/ascii/ascii-magnet.tsx) | hook |
| [ASCII Smoke](https://asciianything.dev/components/ascii-smoke) | The pointer leaves smoke that rises, curls and thins out. | [`ascii-smoke.tsx`](components/ascii/ascii-smoke.tsx) | hook |
| [ASCII Spotlight](https://asciianything.dev/components/ascii-spotlight) | A wall of dim text. The pointer is a flashlight that reveals it. | [`ascii-spotlight.tsx`](components/ascii/ascii-spotlight.tsx) | hook |
| [ASCII Bounce](https://asciianything.dev/components/ascii-bounce) | Shaded balls that fall, collide and scatter away from the pointer. | [`ascii-bounce.tsx`](components/ascii/ascii-bounce.tsx) | hook |
| [ASCII Button](https://asciianything.dev/components/ascii-button) | A button with a frame drawn in characters. The frame marches on hover and the button sinks when pressed. | [`ascii-button.tsx`](components/ascii/ascii-button.tsx) | nothing |
| [ASCII Cursors](https://asciianything.dev/components/ascii-cursors) | Named cursors that move around like teammates: they travel to buttons, press them and move on. | [`ascii-cursors.tsx`](components/ascii/ascii-cursors.tsx) | hook + scene |
| [ASCII Keyboard](https://asciianything.dev/components/ascii-keyboard) | A keyboard built from tiles. Keys light up as you type, and it types by itself when left alone. | [`ascii-keyboard.tsx`](components/ascii/ascii-keyboard.tsx) | hook |
| [ASCII File Tree](https://asciianything.dev/components/ascii-file-tree) | A file tree drawn with pipes and dashes. Folders open and close, and files can be picked. | [`ascii-file-tree.tsx`](components/ascii/ascii-file-tree.tsx) | nothing |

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

## Image converter

The website also has a [converter](https://asciianything.dev/tools/converter) that turns any image or icon into characters, right in the browser.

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
