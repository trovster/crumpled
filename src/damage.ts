import { Vector3 as V } from 'three'
import { clamp } from './road.ts'

export type Hit = { point: V; normal: V; speed: number; delta: number; source: string }
export const hubs = [-1.31, 1.31].flatMap((z) => [-0.8, 0.8].map((x) => new V(x, -0.2, z)))
export const parts = [
  ...hubs,
  new V(0, 0.32, -1.49),
  new V(-0.87, 0.05, -0.02),
  new V(0.87, 0.05, -0.02),
  new V(0, -0.08, -2.31),
  new V(0, -0.08, 2.31),
  new V(0, 0.39, 1.94),
  new V(-0.86, 0.52, -1.56),
  new V(0.86, 0.52, -1.56),
]
export const partNames = [
  'Front left wheel',
  'Front right wheel',
  'Rear left wheel',
  'Rear right wheel',
  'Bonnet',
  'Left door',
  'Right door',
  'Front bumper',
  'Rear bumper',
  'Boot lid',
  'Left mirror',
  'Right mirror',
]
// Outside the four wheel mounts these dimensions are half-extents of the detached part.
export const panels = [
  { size: new V(0.73, 0.05, 0.69), mass: 20, limit: 0.93 },
  ...[-1, 1].map(() => ({ size: new V(0.055, 0.36, 0.64), mass: 30, limit: 0.94 })),
  ...[-1, 1].map(() => ({ size: new V(0.86, 0.055, 0.075), mass: 11, limit: 0.91 })),
  { size: new V(0.8, 0.05, 0.315), mass: 15, limit: 0.84 },
  ...[-1, 1].map(() => ({ size: new V(0.075, 0.07, 0.09), mass: 0.85, limit: 0.48 })),
]
export const limit = (i: number) => (i < 4 ? 0.74 : panels[i - 4].limit)
const nx = 21,
  ny = 15,
  nz = 45
const dx = 0.11,
  dy = 0.1,
  dz = 0.11
const index = (x: number, y: number, z: number) => x + nx * (y + ny * z)
function vertex(i: number) {
  return new V((i % nx) * dx - 1.1, (Math.floor(i / nx) % ny) * dy - 0.5, Math.floor(i / nx / ny) * dz - 2.42)
}
const rest = Array.from({ length: nx * ny * nz }, (_, i) => vertex(i))
const tmp = new V()
// A permanent displacement field shared by the body, glass, trim and wheel mounts.
// Trilinear sampling keeps adjacent panels together until a mount fails.
export class Cage {
  offsets = rest.map(() => new V())
  hits: Hit[] = []
  mounts = parts.map(() => 0)
  front = 0
  rear = 0
  roof = 0
  damage = 0
  strike(hit: Hit) {
    const { point: p, normal: n, delta } = hit
    const crush = clamp((delta - 1.5) / 22, 0.025, 1.25)
    const radius = 0.52 + Math.min(crush, 1) * 1.48
    this.hits.push(hit)
    this.damage = Math.min(100, this.damage + crush * 58)
    const longitudinal = Math.abs(n.z)
    const end = p.z < 0 ? 'front' : 'rear'
    this[end] = Math.min(0.86, this[end] + crush * longitudinal * 0.79 * clamp(Math.abs(p.z) - 0.65))
    this.roof = Math.min(0.35, this.roof + crush * clamp(-n.y) * clamp(p.y * 2) * 0.48)
    // A post pinches one strip of metal, a wall loads the whole crossmember.
    // Distance is measured on the already crushed shell for secondary strikes.
    const width = radius * (hit.source === 'Pine' ? 0.47 : hit.source === 'Rock' ? 0.69 : 1.1)
    const phase = p.x * 5 + p.y * 3 + this.hits.length
    for (let i = 0; i < rest.length; i++) {
      const at = tmp.copy(rest[i]).add(this.offsets[i])
      const depth = at.sub(p).dot(n)
      const dist2 = at.lengthSq() - depth * depth
      if (dist2 >= width * width || Math.abs(depth) >= radius) continue
      const stress = crush * (1 - dist2 / (width * width)) * (1 - Math.abs(depth) / radius)
      const ridge = depth * (14 + 3 * Math.sin(at.x * 3 + phase)) + Math.sin(at.x * 7 + at.y * 4) + at.z * 2.1 + phase
      const crease =
        (Math.abs(Math.sin(ridge * 0.5)) - 0.62) * 0.17 + 0.027 * Math.sin(ridge * 2.2 + at.y * 11 + at.x * 7)
      const d = this.offsets[i]
      // Stiffer rails beneath the cabin, a softer outer skin and roof.
      const skin = clamp((Math.abs(rest[i].x) - 0.46) * 3 + (rest[i].y + 0.2) * 1.8)
      const buckle = stress * crease * (0.24 + 0.76 * skin)
      d.addScaledVector(n, stress * (0.72 + 0.16 * skin) * (1 - 0.58 * clamp(n.y)) + buckle * 0.39)
      d.y += (1 - Math.abs(n.y)) * (buckle + stress * 0.105 * skin)
      d.x += (1 - Math.abs(n.x)) * (buckle * 0.74 + 0.085 * stress * clamp(at.x * 3, -1, 1))
      d.z += (1 - longitudinal) * buckle
      d.x = clamp(d.x, -0.67, 0.67)
      d.z = clamp(d.z, -1.18, 1.18)
      d.y = clamp(d.y, -0.61, 0.52)
    }
    // Once the end rails collapse, compression travels up the pillars and along
    // the sills. An offset hit loads the nearer door latch more heavily.
    const overload = longitudinal * clamp((delta - 20) / 17) * clamp(Math.abs(p.z) - 0.9)
    if (overload > 0) {
      const endSign = Math.sign(p.z)
      for (let i = 0; i < rest.length; i++) {
        const { x, y, z } = rest[i]
        const load = overload * clamp((z * endSign + 0.46) / 1.72) * clamp(1 - 0.46 * Math.abs(x - p.x))
        if (load <= 0) continue
        const d = this.offsets[i]
        const pillar = clamp((y - 0.24) * 2.1)
        const kink = Math.sin(13 * z + 4 * y + 2 * x) * clamp(1.35 - Math.abs(z))
        d.z = clamp(d.z - endSign * load * 0.27, -1.18, 1.18)
        d.y = clamp(d.y + load * (kink * 0.092 - pillar * 0.31), -0.61, 0.52)
        d.x = clamp(d.x + load * x * (0.095 + 0.16 * kink), -0.67, 0.67)
      }
      for (const i of [5, 6]) this.mounts[i] += overload * (0.38 + 0.16 * p.x * parts[i].x)
    }
    for (let i = 0; i < parts.length; i++) {
      const anchor = parts[i]
      const dist = anchor.distanceTo(p)
      const stress = clamp(1 - dist / (radius + 0.68)) * crush
      const factor = i < 4 ? 1.68 : i === 4 || i === 9 ? 2.05 : i >= 10 ? 1.26 : 1.45
      this.mounts[i] += stress * factor
    }
  }
  sample(p: V, out: V) {
    const a = clamp((p.x + 1.1) / dx, 0, nx - 1.001),
      b = clamp((p.y + 0.5) / dy, 0, ny - 1.001),
      c = clamp((p.z + 2.42) / dz, 0, nz - 1.001)
    const x = Math.floor(a),
      y = Math.floor(b),
      z = Math.floor(c)
    out.set(0, 0, 0)
    for (let k = 0; k <= 1; k++)
      for (let j = 0; j <= 1; j++)
        for (let i = 0; i <= 1; i++)
          out.addScaledVector(
            this.offsets[index(x + i, y + j, z + k)],
            (i ? a - x : 1 - a + x) * (j ? b - y : 1 - b + y) * (k ? c - z : 1 - c + z),
          )
    return out
  }
}
