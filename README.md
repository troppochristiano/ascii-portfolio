# ASCII Portfolio

A single-page portfolio whose hero is one cloud of monospace glyph-particles.
The same characters form a rotating, light-shaded globe, flow out to spell the
name in ASCII, reassemble into a face that follows the cursor in 2.5D, then
collapse back into the globe — on a loop. Spring dynamics carry every glyph.
Ink on paper, no libraries in the hero.

## Run

```bash
npm install
npm run dev      # local dev server
npm run build    # static bundle -> dist/
```

## The hero: one cloud, three layouts

`src/ascii/particleMorph.js` holds one particle array. Each particle has a
target in up to three layouts and the schedule eases the whole cloud between
them (globe -> name -> face -> globe):

- globe - a Fibonacci sphere, rotated each frame, shaded by `normal . light`
  plus depth, mapped to the ramp `' .:-=+*#%@'`.
- name  - dark pixels sampled from `CHRISTIAN` / `BIANCHI` rendered offscreen.
- face  - pixels sampled from a face photo; each point carries a depth value
  and a paper-ink brightness (dark pixel -> denser glyph).

All three layouts are normalized to the same point count and paired by sorting
on x, so the morph between any two is a coherent flow rather than a swarm. A
spring + friction integrator carries each glyph toward its blended target.

### Enabling the face

The face layout activates only when its image loads; otherwise the hero stays
globe <-> name (no error). To turn it on:

1. Put a **background-removed PNG** of your head at `/public/face.jpg` (a
   transparent cut-out is ideal — the engine drops transparent pixels, giving a
   floating head). An opaque photo on a pure-white background also works.
2. Optional but recommended: a grayscale depth map at `/public/face-depth.png`.
   Generate it from the **original, unedited color photo** (with its
   background) using a monocular depth model (Depth Anything V2 / MiDaS /
   Marigold) — those models want a natural RGB image, not a high-contrast or
   B&W one. Keep it the same size/framing as the cut-out so depth lookups line
   up; near = white.
3. The paths are set in `ParticleHero.jsx` (`faceImage` / `faceDepth`).

For the portrait itself, contrast and directional lighting matter (the ramp has
10 density levels); the engine reads luminance only, so color vs grayscale makes
no difference. The depth value offsets each face point toward the cursor (near
points move more), so the face reads as 2.5D and "looks" at the pointer. With no
depth map it falls back to a gentle center-bulge parallax that still tracks the
cursor. Background culling lives in `_sampleFace` (alpha < 16, or near-white
opaque).

### Tuning (`particleMorph.js`)

- Timeline: the `segs` arrays in `_schedule` (hold + ease durations per state).
- Density: `N` in `build` (shared budget for all layouts).
- Feel: `K` (spring), `FR` (friction), `RAD` / `REP` (cursor push).
- Parallax: `this.P` in `build` (max face shift in px).
- Glyph size: `this.fontSize` in `build`.

## Standalone 3D face (optional, not used by default)

`src/components/FaceAscii.jsx` renders the depth-displaced face as a real
three.js mesh through `AsciiEffect`. It looks great on its own but CANNOT
seamlessly morph with the particle cloud (different renderer), which is why the
hero bakes the face in as a particle layout instead. It requires `three`
(already in package.json). If you only use the baked-in face, you can delete
this file and run `npm remove three`.

## Project thumbnails

`src/ascii/imageAscii.js` converts a canvas to colored ASCII once for the
project cards (static innerHTML). Swap the generative scenes for real images by
drawing an `<img>` to a canvas and passing it to `canvasToAsciiHTML`.

## Accessibility

`prefers-reduced-motion` freezes the hero on the globe. The canvas keeps
vertical scroll (`touch-action: pan-y`) and attaches no wheel listeners.
