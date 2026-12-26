import * as T from 'three'
import { clamp, random } from './road.ts'
import type { Hit } from './damage.ts'

// Each pane is a regular UV grid. Keep the first fracture in the original
// coordinates so it follows the frame when the roof folds on a later hit.
export class Pane {
  mesh: T.Mesh
  indices: T.BufferAttribute
  columns: number
  rows: number
  stress = 0
  centre = new T.Vector2()
  lines = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: 0xc8e6ec, transparent: true, depthWrite: false, opacity: 0.8 }),
  )
  constructor(mesh: T.Mesh) {
    this.mesh = mesh
    const g = mesh.geometry
    this.indices = g.index!
    this.columns = Math.round(1 / g.attributes.uv.getX(1))
    this.rows = g.attributes.uv.count / (this.columns + 1) - 1
    this.lines.visible = false
    this.lines.renderOrder = 2
    mesh.add(this.lines)
  }
  reset() {
    this.stress = 0
    this.lines.visible = false
    this.mesh.geometry.setIndex(this.indices)
  }
  strike(hit: Hit, original: Float32Array) {
    const g = this.mesh.geometry,
      pos = g.attributes.position,
      uv = g.attributes.uv
    const p = new T.Vector3()
    let near = Infinity,
      closest = 0
    for (let i = 0; i < pos.count; i++) {
      const dist = p.fromArray(original, i * 3).distanceTo(hit.point)
      if (dist < near) {
        near = dist
        closest = i
      }
    }
    const previous = this.stress
    const shock = (clamp(1 - near / 2.62) * Math.max(0, hit.delta - 2)) / 13
    this.stress = Math.min(2, previous + shock)
    if (this.stress < 0.27) return
    if (previous < 0.27) {
      this.centre.set(uv.getX(closest), uv.getY(closest))
      this.centre.lerp(new T.Vector2(0.5, 0.5), 0.36)
    }
    const w = this.columns,
      h = this.rows
    const rng = random(3821 + w * 17)
    // Punch out an irregular patch, leaving a toothed edge in the seals.
    const hole = clamp((this.stress - 0.76) * 1.3)
    const u0 = this.centre.x,
      v0 = this.centre.y
    const radius = (u: number, v: number) => Math.hypot(((u - u0) * w) / h, v - v0)
    if (hole > 0) {
      const ix: number[] = []
      for (let j = 0; j < this.indices.count; j += 3) {
        const a = this.indices.getX(j),
          b = this.indices.getX(j + 1),
          c = this.indices.getX(j + 2)
        const u = (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3,
          v = (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3
        const edge = Math.min(u, 1 - u, v, 1 - v)
        if (edge < rng() * 0.059 || radius(u, v) > hole * (1.3 + rng() * 0.25)) ix.push(a, b, c)
      }
      g.setIndex(ix)
    }
    // Project the fracture spokes and connecting arcs onto the bent glass.
    const points: T.Vector3[] = []
    const vertex = (u: number, v: number) => {
      const x = clamp(u * w, 0, w - 0.001),
        y = clamp(v * h, 0, h - 0.001)
      const k = Math.floor(x) + Math.floor(y) * (w + 1)
      const row = (i: number) =>
        new T.Vector3().fromBufferAttribute(pos, i).lerp(p.fromBufferAttribute(pos, i + 1), x % 1)
      return row(k).lerp(row(k + w + 1), y % 1)
    }
    const spokes = 8 + Math.floor(12 * clamp(this.stress))
    const last: T.Vector3[] = []
    for (let j = 0; j < spokes; j++) {
      const angle = ((j + rng() * 0.57) * 2 * Math.PI) / spokes
      let prev: T.Vector3 | undefined
      const reach = (0.3 + rng()) * this.stress
      for (let i = 0; i < 25; i++) {
        const a = angle + (rng() - 0.5) * 0.15
        const r = i * (0.03 + 0.002 * i) * (1 + 0.09 * rng())
        const u = u0 + (Math.cos(a) * r * h) / w,
          v = v0 + Math.sin(a) * r
        if (u < 0 || v < 0 || u > 1 || v > 1 || r > reach) break
        if (r < hole * 1.55) continue
        const point = vertex(u, v)
        if (prev) points.push(prev, point)
        if (last[i] && rng() < 0.36 && point.distanceTo(last[i]) < 0.15) points.push(last[i], point)
        last[i] = point
        prev = point
      }
    }
    this.lines.geometry.dispose()
    this.lines.geometry = new T.BufferGeometry().setFromPoints(points)
    this.lines.visible = points.length > 0
    if (previous <= 0.76 && this.stress > 0.76) return vertex(u0, v0)
  }
}
