// Shared technical constants — keep these identical across the portfolio
// and any baking tools so renderers stay in sync.

// Light-to-dense character ramp. Index 0 = empty/lightest, last = densest.
export const RAMP = ' .:-=+*#%@'

// Monospace cells are taller than they are wide. A value of ~2 means each
// cell is treated as twice as tall as it is wide, so circles look round.
// The CSS line-height is tuned to match this in styles.css.
export const CELL_ASPECT = 2

// Rec. 601 luminance weights — used when sampling pixels to a ramp index.
export const LUMA = { r: 0.299, g: 0.587, b: 0.114 }

export function luminance(r, g, b) {
  return LUMA.r * r + LUMA.g * g + LUMA.b * b
}

export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v)
export const lerp = (a, b, t) => a + (b - a) * t

// Cheap deterministic hash → [0,1). Used for the dissolve threshold per cell
// so the sphere disintegrates in a stable, non-random-per-frame pattern.
export function hash2(x, y) {
  let h = x * 374761393 + y * 668265263
  h = (h ^ (h >> 13)) * 1274126177
  h = h ^ (h >> 16)
  return (h >>> 0) / 4294967295
}

// Map a brightness in [0,1] to a ramp character.
export function rampChar(v, ramp = RAMP) {
  const i = Math.round(clamp(v) * (ramp.length - 1))
  return ramp[i]
}
