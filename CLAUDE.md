# CLAUDE.md

Context for the Claude agent working in this repo. Read before editing.

## What this is

A single-page personal **portfolio** with an ASCII aesthetic. The signature is
the hero: one cloud of monospace glyphs that forms a rotating, light-shaded
globe, flows out to spell the owner's name **in ASCII** (small glyphs arranged
into the letterforms — not a large font), holds, then collapses back into the
globe. The page is the portfolio and the demo at once.

Owner: Christian Bianchi, designer & developer, Bologna.

## ⚠️ The hero animation is WIP — nothing here is set in stone

The hero is the experimental surface of this project. The current implementation
(see below) is one direction, not a final decision. When working on it, propose
and try alternatives freely; don't treat the current technique as a constraint.

**Open questions** (no committed answer yet):

- Should the morph run on an auto-loop (current), be scroll-driven (globe at top,
  name as you scroll), or trigger on click?
- Is the globe⇄name the right pair, or should it morph through more scenes
  (e.g. into an ASCII project image, like the aino.agency reference)?
- Density, timing, and the spring feel are all untuned placeholders.

**Already tried and moved on from** (don't re-pitch these without reason):

- A per-cell shaded ASCII sphere rendered to a `<pre>` via `textContent` — looked
  good but was "just a globe," not complex enough.
- `matter.js` rigid-body typography (each name letter a big falling glyph) — the
  letters were a big font, not built from ASCII. Rejected; `matter.js` removed.
- Current: a particle morph (below), which is the approach to iterate on for now.

Everything **outside** the hero (stack, aesthetic, constants, architecture rules)
is stable — keep those steady while experimenting on the animation.

## Commands

```bash
npm install
npm run dev      # local dev server
npm run build    # static bundle -> dist/
```

No test suite yet. Validate visually in the browser; the build must stay green.

## Stack

Vite + React 18, ES modules (`type: module`). **No animation libraries** for core
effects — the hero is hand-written math + a `requestAnimationFrame` loop.

## Structure

```
src/
  main.jsx                 React entry
  App.jsx                  Nav · ParticleHero · Projects · About · Footer
  styles.css               all styles; palette via CSS custom properties
  ascii/
    constants.js           shared ramp / cell aspect / luminance + helpers
    particleMorph.js       the hero engine (globe <-> name morph)  [WIP]
    imageAscii.js          canvas -> colored ASCII for project thumbnails
  components/
    Nav.jsx
    ParticleHero.jsx       mounts ParticleMorph, feeds it pointer + resize
    Projects.jsx           project cards; thumbnails rendered once; IO reveal
    Footer.jsx             contact
```

## Current hero engine (`ascii/particleMorph.js`)

One particle array. Each particle has two anchors: a point on a Fibonacci unit
sphere (rotated each frame, shaded by `normal · light` + depth, mapped to the
ramp) and a point sampled from the name rendered to an offscreen canvas. A morph
value `m` (0 = globe, 1 = name) blends the targets; a spring + friction
integrator eases each glyph toward its blended target; the cursor adds radial
repulsion. Rendered as one `fillText` per particle to a canvas, in a single rAF
loop **outside React**.

Tuning knobs: `HOLD_G` / `EASE` / `HOLD_N` (loop timing), `K` / `FR` (spring),
`RAD` / `REP` (cursor push), `gap` in `_sampleName` and `maxN` in `build`
(glyph density), `fontSize` in `build`. Change the name via the `lines` prop in
`ParticleHero.jsx`.

## Stable conventions (keep these)

- **Aesthetic**: ink on paper — paper `#f5f5f0`, ink `#181818`. System monospace
  only (`ui-monospace` stack). Color appears only on ASCII project thumbnails,
  desaturated toward ink.
- **Shared constants** live in `ascii/constants.js`: ramp `' .:-=+*#%@'`, cell
  aspect `2`, Rec. 601 luminance `0.299/0.587/0.114`. Import them — never redefine
  inline.
- **Rendering stays outside React's cycle.** Animation engines are plain
  classes/closures running their own rAF loop; React components only mount them
  via refs and pass input through refs. Do not move per-frame work into React
  state or effect deps.
- **No external animation libraries** for core effects; **no downloaded image or
  font assets** (thumbnails are generated procedurally or from the user's own
  footage).
- **Accessibility floor**: honor `prefers-reduced-motion` (freeze the hero),
  decorative canvases are `aria-hidden`, keep `touch-action: pan-y` and attach no
  wheel listeners so the page scrolls over the hero, keep visible focus, stay
  responsive to mobile.

## Code style

- ES modules; named exports for utilities, default export for components.
- Keep per-frame loops allocation-light (reuse arrays, avoid per-cell object churn
  and per-call string building where it matters).
- CSS in `styles.css` using the palette custom properties; watch selector
  specificity around section padding/margins.
- This runs in the owner's own editor — produce runnable code, keep the build
  green, don't assume a hosted preview.

## Don't

- Don't add animation libraries or asset files.
- Don't hardcode the ramp, cell aspect, or luminance weights — import them.
- Don't move the render loop into React state.
- Don't treat the hero animation as final; it's a work in progress.
