import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import * as T from 'three'
import R from '@dimforge/rapier3d-deterministic-compat'
import { Drive } from '../src/physics.ts'
import { Car } from '../src/car.ts'
import { Pass } from '../src/pass.ts'
import { Camera } from '../src/camera.ts'
import './icons.mjs'

// Export actual geometry and instances without starting a browser. Cycles supplies
// its own environment and surface shaders in place of the runtime canvas maps.
const scratch = mkdtempSync(join(tmpdir(), 'crumpled-art-'))
const run = (...args) => execFileSync('magick', args)
const noop = () => {}
const context = new Proxy(
  {
    createImageData: (w, h) => ({ data: new Uint8Array(4 * w * h) }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
  },
  { get: (obj, name) => obj[name] ?? noop },
)
globalThis.document = { createElement: () => ({ getContext: () => context }) }
globalThis.Path2D = class {}
globalThis.matchMedia = () => ({ matches: true })
await R.init()
const sim = new Drive(),
  scene = new T.Scene(),
  stage = new Pass(scene),
  car = new Car(scene),
  rig = new Camera()
car.update(sim, scene)
rig.compose('title', sim, 1200, 630, 0)
stage.move(sim.pos, rig.camera, sim.q)
scene.updateMatrixWorld()
const meshes = [],
  cache = new Map()
scene.traverseVisible((obj) => {
  if (!obj.isMesh || obj === stage.sky || obj === stage.shadow) return
  const g = obj.geometry,
    m = obj.material
  if (!cache.has(g)) {
    const pos = g.attributes.position.array
    const file = join(scratch, 'mesh' + cache.size)
    writeFileSync(file + '.xyz', Buffer.from(new Float32Array(pos).buffer))
    const ix = g.index?.array ?? Uint32Array.from({ length: pos.length / 3 }, (_, i) => i)
    writeFileSync(file + '.idx', Buffer.from(new Uint32Array(ix).buffer))
    cache.set(g, file)
  }
  const matrices = []
  for (let i = 0; i < (obj.isInstancedMesh ? obj.count : 1); i++) {
    const mat = new T.Matrix4()
    if (obj.isInstancedMesh) obj.getMatrixAt(i, mat)
    mat.premultiply(obj.matrixWorld)
    const p = new T.Vector3().setFromMatrixPosition(mat)
    if (obj.isInstancedMesh && (p.z < -15 || p.length() > 124)) continue
    matrices.push(mat.elements)
  }
  let rgb = m.bumpMap ? [0.074, 0.071, 0.076] : m.color.toArray()
  if (m.vertexColors && obj.isInstancedMesh) rgb = [0.033, 0.068, 0.02]
  if (m.vertexColors && obj.parent === stage.mountains)
    rgb = [
      [0.37, 0.46, 0.52],
      [0.17, 0.27, 0.33],
      [0.07, 0.15, 0.17],
    ][stage.mountains.children.indexOf(obj)]
  if (m.vertexColors && g.attributes.color && g.attributes.position.count > 120000) rgb = [0.34, 0.23, 0.076]
  if (m.map && obj.parent !== scene && !obj.isInstancedMesh && m.color.getHex() === 0xffffff)
    rgb = [0.013, 0.016, 0.018]
  meshes.push({
    file: cache.get(g),
    matrices,
    rgb,
    metal: m.metalness ?? 0,
    rough: m.roughness ?? 0.8,
    glass: m.name === 'Glass',
    textured: !!m.map,
  })
})
const c = rig.camera
writeFileSync(
  join(scratch, 'scene.json'),
  JSON.stringify({ meshes, eye: c.position.toArray(), target: sim.pos.add(new T.Vector3(0, 0.12, 0)).toArray() }),
)
sim.free()
try {
  execFileSync('blender', ['-b', '--factory-startup', '--python', 'scripts/render.py', '--', scratch], {
    stdio: 'inherit',
  })
  run(
    join(scratch, 'frame.png'),
    '(',
    '-size',
    '1200x630',
    'xc:none',
    '-sparse-color',
    'Barycentric',
    '0,0 #060c14e6 680,0 #060c1400 680,630 #060c1400',
    ')',
    '-compose',
    'over',
    '-composite',
    '(',
    'public/assets/ui/logo.webp',
    '-resize',
    '488x',
    ')',
    '-geometry',
    '+63+210',
    '-composite',
    '-font',
    'node_modules/@fontsource/barlow/files/barlow-latin-600-italic.woff2',
    '-pointsize',
    '31',
    '-fill',
    '#fff9ec',
    '-annotate',
    '+68+365',
    'Every dent tells a story.',
    '-quality',
    '89',
    'public/assets/img/og-image.jpg',
  )
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
