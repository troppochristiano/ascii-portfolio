import { RAMP, clamp, lerp, rampChar } from './constants.js'

// One cloud of character-particles with up to THREE target layouts:
//   globe  - points on a rotating, light-shaded Fibonacci sphere
//   name   - points sampled from the rendered name
//   face   - points sampled from a face photo, with per-point depth used to
//            offset toward the cursor (2.5D parallax) so the face "looks"
// A schedule eases the whole cloud globe -> name -> face -> globe on a loop.
// Spring dynamics carry every glyph; the same glyphs form all three. The face
// target only activates once its image loads; until then it's globe <-> name.

const PHI = Math.PI * (1 + Math.sqrt(5)) // golden angle
const G = 0, NAME = 1, FACE = 2, SPIRAL = 3, LISS = 4, SUPER = 5, DONUT = 6, FIELD = 7

export class ParticleMorph {
  constructor(canvas, { lines = ['CHRISTIAN', 'BIANCHI'], faceImage = null, faceDepth = null } = {}) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.lines = lines
    this.faceImage = faceImage
    this.faceDepth = faceDepth
    this.mouse = { x: -9999, y: -9999, active: false }
    this.parX = 0
    this.parY = 0
    this.yaw = 0
    this.spin = 0
    this.mtime = 0 // monotonic clock driving the parametric curve states
    // effect cycle state machine (auto-advances; click jumps to the next)
    this.si = 0
    this.cyclePrev = G
    this.cycleCur = G
    this.txAt = 0
    this.auto = true
    this._t = 0
    this.lastT = 0
    this.t0 = performance.now()
    this.raf = 0
    this.hasFace = false
    this._faceEl = null
    this._depthEl = null
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    this._loop = this._loop.bind(this)
    this.build()
    if (faceImage) this._loadFace()
  }

  build() {
    const c = this.canvas
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.W = c.clientWidth
    this.H = c.clientHeight
    c.width = this.W * this.dpr
    c.height = this.H * this.dpr

    this.fontSize = Math.max(7, Math.round(Math.min(this.W, this.H) * 0.013))
    this.R = Math.min(this.W, this.H) * 0.34
    this.SR = Math.min(this.W, this.H) * 0.44 // phyllotaxis spiral radius
    this.P = Math.round(Math.min(this.W, this.H) * 0.05) // max parallax shift (px)

    const N = this.W < 700 ? 2600 : 6000
    this.N = N
    this._cols = Math.max(1, Math.round(Math.sqrt(N * (this.W / this.H)))) // FIELD grid

    // globe: even sphere, sorted by x for stable pairing
    const sph = new Array(N)
    for (let i = 0; i < N; i++) {
      const k = i + 0.5
      const phi = Math.acos(1 - (2 * k) / N)
      const th = PHI * k
      sph[i] = {
        x: Math.sin(phi) * Math.cos(th),
        y: Math.cos(phi),
        z: Math.sin(phi) * Math.sin(th),
      }
    }
    sph.sort((a, b) => a.x - b.x)
    this.sphere = sph

    // name: sample, normalize to N, sort by x
    this.name = sortX(normalizeToN(this._sampleName(), N))

    // (re)sample face if its image is already loaded (e.g. on resize)
    if (this._faceEl) this._sampleFace()

    if (!this.particles || this.particles.length !== N) {
      this.particles = new Array(N)
      for (let i = 0; i < N; i++) {
        this.particles[i] = {
          x: this.W / 2 + (Math.random() - 0.5) * 40,
          y: this.H / 2 + (Math.random() - 0.5) * 40,
          vx: 0,
          vy: 0,
        }
      }
    }
  }

  _sampleName() {
    const { W, H, lines } = this
    const off = document.createElement('canvas')
    off.width = W
    off.height = H
    const c = off.getContext('2d', { willReadFrequently: true })
    c.fillStyle = '#fff'
    c.fillRect(0, 0, W, H)
    c.fillStyle = '#000'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const maxLen = Math.max(...lines.map((l) => l.length))
    const fs = Math.min((W * 0.9) / (maxLen * 0.62), H * 0.2)
    c.font = `800 ${fs}px ui-monospace, "SF Mono", Menlo, monospace`
    const lineGap = fs * 1.06
    const startY = H / 2 - ((lines.length - 1) * lineGap) / 2
    lines.forEach((ln, i) => c.fillText(ln, W / 2, startY + i * lineGap))
    const img = c.getImageData(0, 0, W, H).data
    const gap = Math.max(5, Math.round(fs * 0.085))
    const pts = []
    for (let y = 0; y < H; y += gap) {
      for (let x = 0; x < W; x += gap) {
        if (img[(y * W + x) * 4] < 128) pts.push({ x, y })
      }
    }
    return pts
  }

  _loadFace() {
    const load = (src) =>
      new Promise((res, rej) => {
        const im = new Image()
        im.crossOrigin = 'anonymous'
        im.onload = () => res(im)
        im.onerror = rej
        im.src = src
      })
    const jobs = [load(this.faceImage)]
    if (this.faceDepth) jobs.push(load(this.faceDepth))
    Promise.all(jobs)
      .then(([face, depth]) => {
        this._faceEl = face
        this._depthEl = depth || null
        this._sampleFace()
        this.hasFace = !!(this.face && this.face.length === this.N)
      })
      .catch(() => {
        this.hasFace = false
      })
  }

  // Sample the photo into N points carrying screen pos, depth, and a
  // paper-ink brightness (dark pixels -> denser glyphs).
  _sampleFace() {
    const { W, H, N } = this
    const img = this._faceEl
    const iw = img.naturalWidth || img.width
    const ih = img.naturalHeight || img.height
    const scale = Math.min((W * 0.84) / iw, (H * 0.98) / ih)
    const dw = iw * scale
    const dh = ih * scale
    const dx = (W - dw) / 2
    const dy = (H - dh) / 2

    const off = document.createElement('canvas')
    off.width = W
    off.height = H
    const c = off.getContext('2d', { willReadFrequently: true })
    // Keep transparency: a cut-out PNG's empty background stays alpha 0 so we
    // can drop it cleanly (floating head). An opaque photo gets the near-white
    // cull below instead.
    c.clearRect(0, 0, W, H)
    c.drawImage(img, dx, dy, dw, dh)
    const data = c.getImageData(0, 0, W, H).data

    let depthData = null
    if (this._depthEl) {
      const od = document.createElement('canvas')
      od.width = W
      od.height = H
      const cd = od.getContext('2d', { willReadFrequently: true })
      cd.fillStyle = '#000'
      cd.fillRect(0, 0, W, H)
      cd.drawImage(this._depthEl, dx, dy, dw, dh)
      depthData = cd.getImageData(0, 0, W, H).data
    }

    const cx = W / 2
    const cy = H / 2
    const maxr = Math.hypot(dw, dh) / 2
    const gap = Math.max(4, Math.round(this.fontSize * 0.62))
    const pts = []
    for (let y = dy; y < dy + dh; y += gap) {
      for (let x = dx; x < dx + dw; x += gap) {
        const o = ((y | 0) * W + (x | 0)) * 4
        const a = data[o + 3]
        if (a < 16) continue // removed (transparent) background -> floating head
        const lum = (data[o] * 0.299 + data[o + 1] * 0.587 + data[o + 2] * 0.114) / 255
        if (a > 250 && lum > 0.96) continue // opaque near-white background
        let d
        if (depthData) {
          d = depthData[o] / 255
        } else {
          const r = Math.hypot(x - cx, y - cy) / maxr
          d = clamp(0.4 + 0.55 * (1 - r))
        }
        pts.push({ x, y, d, b: clamp(1 - lum) })
      }
    }
    this.face = sortX(normalizeToN(pts, N))
  }

  setMouse(x, y, active) {
    this.mouse.x = x
    this.mouse.y = y
    this.mouse.active = active
  }

  start() {
    cancelAnimationFrame(this.raf)
    this.lastT = (performance.now() - this.t0) / 1000
    this.raf = requestAnimationFrame(this._loop)
  }
  stop() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  // Ordered effect cycle (FACE only once its photo has loaded).
  _states() {
    return this.hasFace
      ? [G, NAME, FACE, SPIRAL, DONUT, LISS, SUPER, FIELD]
      : [G, NAME, SPIRAL, DONUT, LISS, SUPER, FIELD]
  }

  // Step to the next effect now (used by auto-advance and by click).
  advance() {
    const st = this._states()
    this.si = (this.si + 1) % st.length
    this.cyclePrev = this.cycleCur
    this.cycleCur = st[this.si]
    this.txAt = this._t
  }

  _schedule(t) {
    if (this.reduced) return { a: G, b: G, blend: 0 }
    const TX = 1.6, DWELL = 2.6 // morph time, then hold before auto-advancing
    if (this.auto && t - this.txAt > TX + DWELL) this.advance()
    const e = t - this.txAt
    if (e >= TX) return { a: this.cycleCur, b: this.cycleCur, blend: 0 }
    return { a: this.cyclePrev, b: this.cycleCur, blend: smooth(e / TX) }
  }

  _layout(i, L, out) {
    if (L === G) {
      const s = this.sphere[i]
      const cyv = Math.cos(this.yaw), syv = Math.sin(this.yaw)
      const cxv = Math.cos(0.28), sxv = Math.sin(0.28)
      let rx = s.x * cyv + s.z * syv
      let rz = -s.x * syv + s.z * cyv
      let ry = s.y * cxv - rz * sxv
      rz = s.y * sxv + rz * cxv
      out.x = this._cx + rx * this.R
      out.y = this._cy + ry * this.R
      const diff = clamp((rx * -0.4 + ry * -0.62 + rz * 0.68 + 1) * 0.5)
      out.b = clamp(diff * 0.55 + (rz * 0.5 + 0.5) * 0.5 - 0.05)
    } else if (L === NAME) {
      const n = this.name[i]
      out.x = n.x
      out.y = n.y
      out.b = 0.82
    } else if (L === FACE) {
      const f = this.face[i]
      out.x = f.x + this.parX * this.P * f.d
      out.y = f.y + this.parY * this.P * f.d
      out.b = f.b
    } else if (L === SPIRAL) {
      // Fibonacci phyllotaxis (Vogel spiral): even florets on a disc, each
      // stepped by the golden angle. r grows as sqrt(i) for equal-area spacing.
      const k = i + 0.5
      const rr = Math.sqrt(k / this.N)
      const ang = k * PHI + this.spin
      out.x = this._cx + Math.cos(ang) * rr * this.SR
      out.y = this._cy + Math.sin(ang) * rr * this.SR
      out.b = clamp(0.22 + 0.72 * rr) // sparse, bright core -> dense rim
    } else if (L === LISS) {
      // Lissajous RIBBON: the 3:2 figure x=sin(3u+φ), y=sin(2u) given real width
      // by pushing each glyph along the curve normal, so the N points spread into
      // a legible band of characters instead of stacking on a 1px line.
      const u = (i / this.N) * Math.PI * 2
      const ph = this.mtime * 0.6
      const px = Math.sin(3 * u + ph)
      const py = Math.sin(2 * u)
      const dx = 3 * Math.cos(3 * u + ph) // d/du -> tangent
      const dy = 2 * Math.cos(2 * u)
      const dl = Math.hypot(dx, dy) || 1
      const across = ((i * 0.6180339887) % 1) - 0.5 // golden low-discrepancy width
      const off = across * 0.34
      out.x = this._cx + (px + (-dy / dl) * off) * this.R * 1.2
      out.y = this._cy + (py + (dx / dl) * off) * this.R * 1.2
      out.b = clamp(0.5 + 0.4 * Math.cos(u * 3 - ph)) // density bands ride the ribbon
    } else if (L === SUPER) {
      // Gielis superformula, FILLED: a golden-angle spray of directions, each
      // glyph pushed out by sqrt(i) of the boundary radius for its own direction,
      // so the breathing m-fold shape is packed with characters across its area.
      const k = i + 0.5
      const frac = Math.sqrt(k / this.N)
      const th = k * PHI
      const m = 5 + 3 * Math.sin(this.mtime * 0.5) // symmetry breathes ~2..8
      const t1 = Math.pow(Math.abs(Math.cos((m * th) / 4)), 1.2)
      const t2 = Math.pow(Math.abs(Math.sin((m * th) / 4)), 1.2)
      const bound = Math.pow(t1 + t2, -1 / 0.6) // boundary radius for this angle
      const rad = frac * bound * this.R * 1.25
      const rot = this.mtime * 0.3
      out.x = this._cx + Math.cos(th + rot) * rad
      out.y = this._cy + Math.sin(th + rot) * rad
      out.b = clamp(0.32 + 0.6 * frac) // light core -> dense rim
    } else if (L === DONUT) {
      // Spinning torus, Lambert-shaded (the classic ASCII "donut"). Glyphs are
      // sprayed over the tube×ring surface; brightness is surface-normal · light,
      // so the lit front reads bright and the back falls to spaces — the
      // self-occlusion that makes it look solid, with no z-buffer.
      const theta = ((i * 0.6180339887) % 1) * Math.PI * 2 // around the tube
      const phi = (i / this.N) * Math.PI * 2 // around the ring
      const ct = Math.cos(theta), stt = Math.sin(theta)
      const cp = Math.cos(phi), sp = Math.sin(phi)
      const r1 = 1, r2 = 2.2
      const X = (r2 + r1 * ct) * cp
      const Y = (r2 + r1 * ct) * sp
      const Z = r1 * stt
      const nx = ct * cp, ny = ct * sp, nz = stt // surface normal
      const A = this.mtime * 0.9, B = this.mtime * 0.6
      const cA = Math.cos(A), sA = Math.sin(A)
      const cB = Math.cos(B), sB = Math.sin(B)
      const y1 = Y * cA - Z * sA, z1 = Y * sA + Z * cA // rotate about X by A
      const ny1 = ny * cA - nz * sA, nz1 = ny * sA + nz * cA
      const x2 = X * cB + z1 * sB // rotate about Y by B
      const nx2 = nx * cB + nz1 * sB
      const nz2 = -nx * sB + nz1 * cB
      const s = this.R * 0.3
      out.x = this._cx + x2 * s
      out.y = this._cy + y1 * s
      out.b = clamp(ny1 * 0.55 + nz2 * 0.83) // light from front-top; back -> spaces
    } else {
      // Flowing ASCII field (animated-ascii style): a full grid of glyphs whose
      // brightness ripples through layered traveling waves -> rolling plasma.
      const cols = this._cols
      const rows = Math.ceil(this.N / cols)
      const gx = cols > 1 ? (i % cols) / (cols - 1) : 0.5
      const gy = rows > 1 ? ((i / cols) | 0) / (rows - 1) : 0.5
      out.x = this._cx + (gx - 0.5) * this.W * 0.92
      out.y = this._cy + (gy - 0.5) * this.H * 0.86
      const tt = this.mtime
      const v =
        Math.sin(gx * 8 + tt) +
        Math.sin(gy * 7 - tt * 1.2) +
        Math.sin((gx + gy) * 6 + tt * 0.8) +
        Math.sin(Math.hypot(gx - 0.5, gy - 0.5) * 18 - tt * 2)
      out.b = clamp(0.5 + 0.15 * v)
    }
  }

  _loop(now) {
    const t = (now - this.t0) / 1000
    const dt = Math.min(0.05, t - this.lastT || 0.016)
    this.lastT = t
    this._t = t
    const { ctx, W, H, dpr } = this
    const sch = this._schedule(t)

    const faceW = (sch.a === FACE ? 1 - sch.blend : 0) + (sch.b === FACE ? sch.blend : 0)
    const globeW = (sch.a === G ? 1 - sch.blend : 0) + (sch.b === G ? sch.blend : 0)
    const spiralW = (sch.a === SPIRAL ? 1 - sch.blend : 0) + (sch.b === SPIRAL ? sch.blend : 0)

    this.yaw += dt * 0.5 * (0.25 + 0.75 * globeW)
    this.spin += dt * (0.15 + 0.55 * spiralW)
    this.mtime += dt
    this._cx = W / 2
    this._cy = H / 2

    const nx = this.mouse.active ? clamp((this.mouse.x / W) * 2 - 1, -1, 1) : 0
    const ny = this.mouse.active ? clamp((this.mouse.y / H) * 2 - 1, -1, 1) : 0
    this.parX += (nx - this.parX) * 0.08
    this.parY += (ny - this.parY) * 0.08

    const K = 0.10
    const FR = 0.84
    const RAD = 95, RAD2 = RAD * RAD, REP = 5.5
    const repScale = 1 - 0.85 * faceW

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    ctx.font = `${this.fontSize}px ui-monospace, "SF Mono", Menlo, monospace`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#181818'

    const A = this._outA || (this._outA = { x: 0, y: 0, b: 0 })
    const B = this._outB || (this._outB = { x: 0, y: 0, b: 0 })

    for (let i = 0; i < this.N; i++) {
      const p = this.particles[i]
      this._layout(i, sch.a, A)
      let tx, ty, b
      if (sch.blend === 0) {
        tx = A.x; ty = A.y; b = A.b
      } else {
        this._layout(i, sch.b, B)
        tx = lerp(A.x, B.x, sch.blend)
        ty = lerp(A.y, B.y, sch.blend)
        b = lerp(A.b, B.b, sch.blend)
      }

      let ax = (tx - p.x) * K
      let ay = (ty - p.y) * K

      if (this.mouse.active && repScale > 0.02) {
        const dx = p.x - this.mouse.x
        const dy = p.y - this.mouse.y
        const d2 = dx * dx + dy * dy
        if (d2 < RAD2 && d2 > 0.01) {
          const d = Math.sqrt(d2)
          const f = (1 - d / RAD) * REP * repScale
          ax += (dx / d) * f
          ay += (dy / d) * f
        }
      }

      p.vx = (p.vx + ax) * FR
      p.vy = (p.vy + ay) * FR
      p.x += p.vx
      p.y += p.vy

      ctx.globalAlpha = clamp(0.12 + b * 0.88)
      ctx.fillText(rampChar(b, RAMP), p.x, p.y)
    }
    ctx.globalAlpha = 1
    this.raf = requestAnimationFrame(this._loop)
  }
}

function smooth(x) {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}

function sortX(list) {
  return list.sort((a, b) => a.x - b.x || a.y - b.y)
}

function normalizeToN(list, N) {
  if (list.length === N) return list
  const out = new Array(N)
  if (list.length > N) {
    const step = list.length / N
    for (let i = 0; i < N; i++) out[i] = list[Math.floor(i * step)]
  } else if (list.length > 0) {
    for (let i = 0; i < N; i++) {
      const src = list[i % list.length]
      out[i] = { ...src, x: src.x + (Math.random() - 0.5) * 2, y: src.y + (Math.random() - 0.5) * 2 }
    }
  } else {
    for (let i = 0; i < N; i++) out[i] = { x: 0, y: 0, d: 0.5, b: 0 }
  }
  return out
}
