// Metres. Travel is towards -Z. The same triangles are used for terrain and collision.
export function random(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
export const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(n, hi))
export const edge = 7
export const lip = 186
export const hole = 168
export const wall = 201
export const floor = -52
export function ramp(s: number) {
  const d = Math.max(0, s - 155)
  return d < 19 ? d * d * 0.009 : (d - 9.5) * 0.342
}
export function ground(x: number, s: number) {
  const n = Math.sin(s * 0.21 + x * 0.72) + 0.68 * Math.cos(s * 0.49 - x * 0.58) + 0.54 * Math.sin(1.6 * x + s * 0.33)
  if (x < -7) return Math.max(0, -x - 7) * 0.48 + n * clamp((-x - 7) / 3) * 0.63
  if (x <= edge) return 0
  const d = x - edge
  const ledge = 1 - 0.72 * clamp((d - 31) / 6)
  return Math.max(floor, -d * 0.88 + ledge * (-2.4 * Math.sin(d * 0.396) + n * 1.1 * clamp(d / 4)))
}
export type Slab = {
  x: number
  y: number
  s: number
  width: number
  height: number
  length: number
  pitch: number
  kind: string
}
export const slabs: Slab[] = []
function slab(x: number, a: number, b: number, width: number, y0 = 0, y1 = y0, depth = 1, kind = 'asphalt') {
  const pitch = Math.atan2(y1 - y0, b - a)
  slabs.push({
    x,
    y: (y0 + y1) / 2 - (Math.cos(pitch) * depth) / 2,
    s: (a + b) / 2 + (Math.sin(pitch) * depth) / 2,
    width,
    length: Math.hypot(b - a, y1 - y0),
    height: depth,
    pitch,
    kind,
  })
}
slab(0, -60, 155, 14, 0, 0, 18)
for (let s = 155; s < 174; s++) slab(-3.5, s, s + 1, 7, ramp(s), ramp(s + 1))
slab(-3.5, 174, lip, 7, ramp(174), ramp(lip))
slab(3.5, 155, hole, 7, 0, 0, 18)
slab(3.5, wall, 224, 7, 0, 0, 18)
slab(0, 155, 415, 14, -17, -17, 5, 'basin')
slab(0, -78, -60, 14, -17, -17, 3, 'basin')
slab(0, -60, -59, 14, 1.3, 1.3, 2, 'barrier')
slab(0, 397, 400, 15, -11, -11, 8, 'barrier')
// The centre divider has a short blunt nose and a retaining wall beside the pit.
slab(0, 142, 168, 0.44, 0.85, 0.85, 1, 'barrier')
slab(-0.18, 168, lip, 0.36, 0, 0, 17, 'barrier')
slab(0, -420, 640, 800, floor - 1, floor - 1, 4, 'basin')
export function terrain(sign: number) {
  const points: number[] = [],
    indices: number[] = []
  for (let j = 0; j <= 178; j++)
    for (let i = 0; i <= 46; i++) {
      const x = sign * (edge + i * 1.6),
        s = j * 3 - 87,
        p = points.length / 3
      points.push(x, ground(x, s), -s)
      if (i && j)
        indices.push(...(sign > 0 ? [p - 48, p - 47, p, p - 48, p, p - 1] : [p - 48, p, p - 47, p - 48, p - 1, p]))
    }
  return { points: new Float32Array(points), indices: new Uint32Array(indices) }
}
export const hills = [terrain(-1), terrain(1)]
export type Prop = { x: number; y: number; s: number; r: number; h: number }
export const trees: Prop[] = [],
  rocks: Prop[] = []
const rand = random(24)
for (let s = -56; s < 390; s += 4 + rand() * 4) {
  for (const offset of [0, 4, 10, 17, 26, 37]) {
    const x = -6.35 - rand() * 1.8 - offset,
      z = s + rand() * 4
    trees.push({ x, y: ground(x, z) - 0.48, s: z, r: 0.22 + rand() * 0.24, h: 9 + rand() * 13 })
  }
}
for (let s = -60; s < 385; s += 4 + rand() * 4) {
  for (const d of [5, 11, 20, 30, 42, 55, 68]) {
    const x = edge + d + rand() * 6,
      z = s + rand() * 6,
      r = 0.65 + rand() * 2.4
    rocks.push({ x, y: ground(x, z) - 0.3, s: z, r, h: r * (0.66 + rand() * 0.7) })
  }
  const x = -8 - rand() * 3
  rocks.push({ x, y: ground(x, s), s, r: 1 + rand() * 1.6, h: 1 + rand() * 2.1 })
}
for (let s = 227; s < 396; s += 4.7) {
  rocks.push({ x: -6 + rand() * 12, y: -17, s, r: 1.2 + rand() * 2, h: 1.4 + rand() * 3 })
}
export const rails = [-48, -33, -18, -3, 29, 66, 102, 140]
export const incline = (() => {
  const p: number[] = [],
    ix: number[] = []
  for (let s = 155; s <= lip; s++) {
    const i = p.length / 3
    p.push(-7, ramp(s), -s, 0, ramp(s), -s)
    if (i) ix.push(i - 2, i - 1, i, i, i - 1, i + 1)
  }
  return { points: new Float32Array(p), indices: new Uint32Array(ix) }
})()
// Leave a clearing by the starting lay-by for the walk-around view.
for (const list of [trees, rocks])
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].x < 0 && list[i].x > -13 && Math.abs(list[i].s - 4) < 8) list.splice(i, 1)
  }
// Retain both sides of the excavation, down to its floor.
slab(-7.35, hole, 400, 0.7, 0, 0, 19, 'barrier')
slab(7.35, hole, 400, 0.7, 0, 0, 19, 'barrier')
