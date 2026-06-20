import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { AsciiEffect } from 'three/addons/effects/AsciiEffect.js'

// A single face photo displaced by its depth map onto a subdivided plane,
// tilted toward the cursor for parallax, then rendered to ASCII by three's
// AsciiEffect. Put two same-size files in /public:
//   image  -> the photo            (e.g. /face.jpg)
//   depth  -> grayscale depth map  (near = white, far = black)
//
// Generate the depth map with a monocular depth model (Depth Anything V2,
// MiDaS, or Marigold) — locally or via a Hugging Face Space — and save the
// grayscale result at the same resolution as the photo.
export default function FaceAscii({
  image = '/face.jpg',
  depth = '/face-depth.png',
  displacementScale = 0.45, // relief strength; flip sign if it caves inward
  maxTilt = 0.32,           // radians the face turns toward the cursor
  resolution = 0.18,        // AsciiEffect sampling: lower = chunkier + faster
  invert = true,            // flip if the face comes out as negative space
}) {
  const wrapRef = useRef(null)

  useEffect(() => {
    const wrap = wrapRef.current
    let W = wrap.clientWidth || 480
    let H = wrap.clientHeight || 480

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x000000) // black -> spaces around the face

    const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 100)
    camera.position.z = 3

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(W, H)

    // AsciiEffect uses your ramp as its default charset.
    const effect = new AsciiEffect(renderer, ' .:-=+*#%@', { invert, resolution })
    effect.setSize(W, H)
    Object.assign(effect.domElement.style, {
      color: '#181818',
      backgroundColor: '#f5f5f0',
      fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
    })
    wrap.appendChild(effect.domElement)

    let mesh, geometry, material, colorTex, depthTex, raf
    const target = { x: 0, y: 0 }
    const rot = { x: 0, y: 0 }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const loader = new THREE.TextureLoader()
    Promise.all([loader.loadAsync(image), loader.loadAsync(depth)]).then(
      ([cTex, dTex]) => {
        colorTex = cTex
        depthTex = dTex
        colorTex.colorSpace = THREE.SRGBColorSpace // photo is color data
        // depthTex stays linear (it's data, not color) — leave default.

        const iw = colorTex.image.width || 1
        const ih = colorTex.image.height || 1
        const aspect = iw / ih
        const h = 2
        const w = h * aspect
        geometry = new THREE.PlaneGeometry(w, h, 240, 240)

        // Unlit: emissive map shows the photo's own tones regardless of lights,
        // while the depth map pushes the geometry. No lights needed.
        material = new THREE.MeshStandardMaterial({
          color: 0x000000,
          emissive: 0xffffff,
          emissiveMap: colorTex,
          emissiveIntensity: 1,
          displacementMap: depthTex,
          displacementScale,
          roughness: 1,
          metalness: 0,
        })
        mesh = new THREE.Mesh(geometry, material)
        scene.add(mesh)
      }
    )

    const onMove = (e) => {
      const r = wrap.getBoundingClientRect()
      target.x = ((e.clientX - r.left) / r.width) * 2 - 1
      target.y = ((e.clientY - r.top) / r.height) * 2 - 1
    }
    const onLeave = () => {
      target.x = 0
      target.y = 0
    }
    wrap.addEventListener('pointermove', onMove)
    wrap.addEventListener('pointerleave', onLeave)

    function frame() {
      // ease rotation toward the cursor (parallax "look")
      rot.x += (-target.y * maxTilt - rot.x) * 0.08
      rot.y += (target.x * maxTilt - rot.y) * 0.08
      if (mesh && !reduce) {
        mesh.rotation.x = rot.x
        mesh.rotation.y = rot.y
      }
      effect.render(scene, camera)
      raf = requestAnimationFrame(frame)
    }
    frame()

    const onResize = () => {
      W = wrap.clientWidth
      H = wrap.clientHeight
      camera.aspect = W / H
      camera.updateProjectionMatrix()
      renderer.setSize(W, H)
      effect.setSize(W, H)
    }
    window.addEventListener('resize', onResize)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      wrap.removeEventListener('pointermove', onMove)
      wrap.removeEventListener('pointerleave', onLeave)
      if (effect.domElement.parentNode === wrap) wrap.removeChild(effect.domElement)
      geometry?.dispose()
      material?.dispose()
      colorTex?.dispose()
      depthTex?.dispose()
      renderer.dispose()
    }
  }, [image, depth, displacementScale, maxTilt, resolution, invert])

  return <div ref={wrapRef} className="face-ascii" />
}
