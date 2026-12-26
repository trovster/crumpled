import { Vector3 as V } from 'three'
import { clamp } from './road.ts'

export type Hit = { point: V; normal: V; speed: number; delta: number; source: string }
export const hubs = [-1.31, 1.31].flatMap((z) => [-0.8, 0.8].map((x) => new V(x, -0.2, z)))
export const parts = [...hubs, new V(0, 0.32, -1.49), new V(-0.87, 0.05, -0.02), new V(0.87, 0.05, -0.02)]
export const partNames = [
  'Front left wheel',
  'Front right wheel',
  'Rear left wheel',
  'Rear right wheel',
  'Bonnet',
  'Left door',
  'Right door',
]
const nx = 11,
  ny = 8,
  nz = 23
const index = (x: number, y: number, z: number) => x + nx * (y + ny * z)
function vertex(i: number) {
  return new V((i % nx) * 0.22 - 1.1, (Math.floor(i / nx) % ny) * 0.2 - 0.5, Math.floor(i / nx / ny) * 0.22 - 2.42)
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
    for (let i = 0; i < rest.length; i++) {
      const at = tmp.copy(rest[i]).add(this.offsets[i])
      const depth = at.clone().sub(p).dot(n)
      const radial = Math.sqrt(Math.max(0, at.distanceToSquared(p) - depth * depth))
      const range = clamp(1 - (radial / radius) ** 2) * clamp(1 - Math.abs(depth) / radius)
      if (!range) continue
      const amount = range * crush
      const fold = Math.sin(depth * 15 + at.x * 4 + at.y * 6) * 0.125 * amount
      const d = this.offsets[i]
      d.addScaledVector(n, amount * 0.89)
      d.y += (1 - Math.abs(n.y)) * (fold + amount * 0.13)
      d.x += (1 - Math.abs(n.x)) * fold * 0.53
      d.z += (1 - longitudinal) * fold
      d.x = clamp(d.x, -0.64, 0.64)
      d.z = clamp(d.z, -1.1, 1.1)
      d.y = clamp(d.y, -0.58, 0.52)
    }
    for (let i = 0; i < parts.length; i++) {
      const dist = parts[i].distanceTo(p)
      const stress = clamp(1 - dist / (radius + 0.68)) * crush
      this.mounts[i] += stress * (i === 4 ? 2.05 : i < 4 ? 1.68 : 1.45)
    }
  }
  sample(p: V, out: V) {
    const a = clamp((p.x + 1.1) / 0.22, 0, nx - 1.001),
      b = clamp((p.y + 0.5) / 0.2, 0, ny - 1.001),
      c = clamp((p.z + 2.42) / 0.22, 0, nz - 1.001)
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
