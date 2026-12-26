import * as T from 'three'
import R from '@dimforge/rapier3d-deterministic-compat'
import { type Drive, vec } from './physics.ts'
import { clamp } from './road.ts'
const V = T.Vector3
export class Camera {
  camera = new T.PerspectiveCamera(47, 1, 0.055, 1100)
  angle = 0
  height = 0.27
  zoom = 1
  drag = false
  orbit = 0
  direction = new V(0, 0, 1)
  shake = 0
  reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
  reset() {
    this.angle = 0
    this.height = 0.27
    this.zoom = 1
    this.drag = false
    this.orbit = 0
    this.shake = 0
    this.direction.set(0, 0, 1)
  }
  inspect(sim: Drive) {
    const origin = sim.pos.clone().add(new V(0, 0.26, 0))
    const samples = [new V(), new V(0, 0, -1.85), new V(0, 0, 1.85), new V(0.8, -0.2, 0), new V(-0.8, -0.2, 0)]
    const contacts = sim.cage.hits
    const damage = contacts
      .reduce((v, h) => v.addScaledVector(h.point, h.delta), new V())
      .applyQuaternion(sim.q)
      .normalize()
    const roof = new V(0, 1, 0).applyQuaternion(sim.q)
    let best = -Infinity
    for (const elevation of [0.35, 0.62, 0.91]) {
      for (let j = 0; j < 16; j++) {
        const a = (j * Math.PI) / 8
        const dir = new V(Math.sin(a) * Math.cos(elevation), Math.sin(elevation), Math.cos(a) * Math.cos(elevation))
        const eye = origin.clone().addScaledVector(dir, 8)
        const visible = samples.map((local) => {
          const target = local.clone().applyQuaternion(sim.q).add(origin)
          const ray = new R.Ray(eye, target.clone().sub(eye).normalize())
          return !sim.world.castRay(ray, eye.distanceTo(target) - 0.24, true, R.QueryFilterFlags.ONLY_FIXED)
        })
        const score =
          visible.filter(Boolean).length * 3 +
          Number(visible[0]) * 6 +
          damage.dot(dir) +
          roof.dot(dir) * 1.18 -
          elevation * 0.67 +
          Math.abs(new V(1, 0, 0).applyQuaternion(sim.q).dot(dir)) * 0.88
        if (score > best) {
          best = score
          this.angle = a - Math.atan2(this.direction.x, this.direction.z)
          this.height = elevation
        }
      }
    }
    this.zoom = 1
    this.shake = 0
  }
  toggle() {
    this.angle = (this.angle + (Math.PI * 2) / 3) % (Math.PI * 2)
    this.orbit = Infinity
  }
  compose(mode: string, sim: Drive, w: number, h: number, d: number) {
    const c = this.camera,
      a = (c.aspect = w / h),
      portrait = a <= 1.1
    const p = sim.pos
    if (mode === 'title') {
      c.fov = (2 * Math.atan(Math.tan(0.568) / a) * 180) / Math.PI
      const dir = new V(-0.77, 0.146, -0.66).normalize()
      c.position.copy(p).addScaledVector(dir, portrait ? 4.85 : 8.55)
      c.lookAt(p.clone().add(new V(0, 0.12, 0)))
      c.setViewOffset(w, h, portrait ? -w * 0.052 : -w * 0.192, portrait ? -h * 0.16 : -h * 0.055, w, h)
      return
    }
    const result = mode === 'result'
    this.orbit -= d
    if (!this.drag && this.orbit < 0 && !result) {
      this.angle *= Math.exp(-d * 5)
      this.height += (0.27 - this.height) * (1 - Math.exp(-d * 5))
    }
    const rear = new V(0, 0, 1).applyQuaternion(sim.q).setY(0).normalize()
    const velocity = vec(sim.body.linvel()).setY(0)
    const stable = sim.contact >= 2 && sim.cage.damage < 30
    if (!result) {
      if (!stable && velocity.length() > 5) rear.copy(velocity).normalize().negate()
      if (stable || velocity.length() > 5)
        this.direction.lerp(rear, 1 - Math.exp(-d * (stable ? 6 : 1.55))).normalize()
    }
    const angle = Math.atan2(this.direction.x, this.direction.z) + this.angle
    const height = clamp(this.height + (sim.body.linvel().y < -4 && !result ? 0.31 : 0), 0.045, 1.32)
    const distance = (result ? (portrait ? 5.1 : 7.9) : 7.15 + clamp(sim.speed / 40) * 1.6) * this.zoom
    const offset = new V(Math.sin(angle) * Math.cos(height), Math.sin(height), Math.cos(angle) * Math.cos(height))
    const centre = p.clone().add(new V(0, 0.26, 0))
    // Prefer a higher angle at a tree or a wall so the wreck stays in view.
    let available = distance
    for (let i = 0; i < 8; i++) {
      const ray = new R.Ray(centre, offset)
      const block = sim.world.castRay(ray, distance + 0.35, true, R.QueryFilterFlags.ONLY_FIXED)
      available = block ? Math.max(1.3, block.timeOfImpact - 0.35) : distance
      if (available > distance * 0.79 || offset.y > 0.977) break
      offset.y += 0.32
      offset.normalize()
    }
    c.position.copy(centre).addScaledVector(offset, available)
    if (!this.reduced && this.shake > 0) {
      c.position.x += (Math.random() - 0.5) * this.shake
      c.position.y += (Math.random() - 0.5) * this.shake
      this.shake = Math.max(0, this.shake - d * 1.25)
    }
    if (result) {
      c.fov = (2 * Math.atan(Math.tan(0.59) / a) * 180) / Math.PI
      c.lookAt(centre)
      c.setViewOffset(w, h, portrait ? 0 : -w * 0.18, portrait ? -h * 0.205 : 0, w, h)
    } else {
      c.clearViewOffset()
      c.fov = portrait ? Math.min(89, 57 / a) : 50 + Math.min(7, sim.speed * 0.18)
      c.lookAt(centre)
      c.setViewOffset(w, h, 0, -h * (portrait ? 0.045 : 0.105), w, h)
    }
  }
}
