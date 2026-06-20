import { RAMP, luminance, clamp } from './constants.js'

// Convert a source <canvas> (or anything drawable) into colored ASCII HTML.
// Used for the project thumbnails: rendered ONCE into innerHTML rather than
// per-frame, so the per-cell color spans cost nothing at runtime.
//
// cols/rows default to a 16:9-ish grid at the project's standard density.
export function canvasToAsciiHTML(srcCanvas, { cols = 64, rows = 28, ramp = RAMP, color = true } = {}) {
  const off = document.createElement('canvas')
  off.width = cols
  off.height = rows
  const ctx = off.getContext('2d', { willReadFrequently: true })
  // Downscale the source into the cell grid.
  ctx.drawImage(srcCanvas, 0, 0, cols, rows)
  const { data } = ctx.getImageData(0, 0, cols, rows)

  let html = ''
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const o = (j * cols + i) * 4
      const r = data[o], g = data[o + 1], b = data[o + 2]
      const lum = luminance(r, g, b) / 255
      const ch = ramp[Math.round(clamp(lum) * (ramp.length - 1))]
      if (ch === ' ') {
        html += ' '
        continue
      }
      if (color) {
        // Desaturate toward ink so thumbnails read as tinted, not gaudy.
        const mr = Math.round(r * 0.55 + 24 * 0.45)
        const mg = Math.round(g * 0.55 + 24 * 0.45)
        const mb = Math.round(b * 0.55 + 24 * 0.45)
        html += `<span style="color:rgb(${mr},${mg},${mb})">${escape(ch)}</span>`
      } else {
        html += escape(ch)
      }
    }
    html += '\n'
  }
  return html
}

function escape(c) {
  return c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c
}

// A few asset-free generative "thumbnails". Swap these for real images by
// drawing an <img> onto the canvas instead (see README).
export function drawGenerative(kind, size = 256) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const x = c.getContext('2d')

  if (kind === 'ink') {
    const g = x.createRadialGradient(size * 0.4, size * 0.35, 10, size * 0.5, size * 0.5, size * 0.7)
    g.addColorStop(0, '#1b2a4a')
    g.addColorStop(0.5, '#2e4a7a')
    g.addColorStop(1, '#0b0f18')
    x.fillStyle = g
    x.fillRect(0, 0, size, size)
    x.globalCompositeOperation = 'screen'
    for (let i = 0; i < 5; i++) {
      const rg = x.createRadialGradient(
        size * (0.3 + Math.random() * 0.4), size * (0.3 + Math.random() * 0.4), 4,
        size * 0.5, size * 0.5, size * (0.2 + Math.random() * 0.3)
      )
      rg.addColorStop(0, 'rgba(120,150,220,0.6)')
      rg.addColorStop(1, 'rgba(0,0,0,0)')
      x.fillStyle = rg
      x.fillRect(0, 0, size, size)
    }
  } else if (kind === 'grid') {
    x.fillStyle = '#101012'
    x.fillRect(0, 0, size, size)
    for (let gy = 0; gy < size; gy += size / 10) {
      for (let gx = 0; gx < size; gx += size / 10) {
        const v = (Math.sin(gx * 0.05) + Math.cos(gy * 0.06)) * 0.5 + 0.5
        x.fillStyle = `hsl(${30 + v * 30}, 60%, ${20 + v * 45}%)`
        x.fillRect(gx + 2, gy + 2, size / 10 - 4, size / 10 - 4)
      }
    }
  } else {
    // 'wave'
    const g = x.createLinearGradient(0, 0, size, size)
    g.addColorStop(0, '#0a0a0a')
    g.addColorStop(1, '#243018')
    x.fillStyle = g
    x.fillRect(0, 0, size, size)
    x.strokeStyle = 'rgba(180,210,120,0.8)'
    x.lineWidth = 3
    for (let k = 0; k < 8; k++) {
      x.beginPath()
      for (let px = 0; px <= size; px += 4) {
        const py = size * 0.5 + Math.sin(px * 0.03 + k) * (30 + k * 6)
        px === 0 ? x.moveTo(px, py) : x.lineTo(px, py)
      }
      x.stroke()
    }
  }
  return c
}
