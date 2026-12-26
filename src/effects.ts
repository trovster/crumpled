import * as T from 'three'
import type { Hit } from './damage.ts'
import { type Drive, vec } from './physics.ts'
import { clamp, random, ground, ramp, lip, hole, wall, pitDepth } from './road.ts'
import { texture, V } from './mesh.ts'

export class Debris {
  root = new T.Group()
  chunks = new T.InstancedMesh(
    new T.TetrahedronGeometry(1),
    new T.MeshStandardMaterial({ metalness: 0.43, roughness: 0.45 }),
    480,
  )
  bits: {
    p: T.Vector3
    v: T.Vector3
    life: number
    size: number
    color: T.Color
    spark?: boolean
    resting?: boolean
  }[] = []
  clouds: { obj: T.Sprite; v: T.Vector3; life: number }[] = []
  map = texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'white')
    g.addColorStop(0.5, '#ffffff58')
    g.addColorStop(1, '#ffffff00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  rand = random(248)
  constructor(scene: T.Scene) {
    scene.add(this.root, this.chunks)
    this.chunks.frustumCulled = false
    this.chunks.count = 0
  }
  clear() {
    this.bits.length = 0
    this.rand = random(248)
    this.chunks.count = 0
    this.clouds.forEach((c) => c.obj.material.dispose())
    this.clouds.length = 0
    this.root.clear()
  }
  private smoke(p: T.Vector3, v: T.Vector3, dust: boolean) {
    if (this.clouds.length > 52) return
    const obj = new T.Sprite(
      new T.SpriteMaterial({
        color: dust ? 0xdbc4a8 : 0x373536,
        map: this.map,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.root.add(obj)
    obj.position.copy(p)
    obj.material.rotation = this.rand() * 6
    this.clouds.push({ obj, v, life: 1 })
  }
  private sparks(p: T.Vector3, count: number) {
    const r = this.rand
    for (let i = 0; i < count; i++) {
      const v = new V(r() - 0.5, r() * 0.62 + 0.05, r() - 0.5).multiplyScalar(3 + r() * 11)
      this.bits.push({
        p: p.clone(),
        v,
        life: 0.09 + r() * 0.33,
        size: 0.006 + r() * 0.008,
        color: new T.Color(6, 1.7 + r(), 0.35),
        spark: true,
      })
    }
  }
  impact(sim: Drive, hit: Hit, fragments: T.Vector3[]) {
    const r = this.rand
    const p = hit.point.clone().applyQuaternion(sim.q).add(sim.pos)
    const v = vec(sim.body.linvel()).multiplyScalar(0.4)
    for (const origin of fragments) {
      const at = origin.clone().applyQuaternion(sim.q).add(sim.pos)
      for (let j = 0; j < 24; j++) {
        const offset = new V(r() - 0.5, r() - 0.35, r() - 0.5)
        this.bits.push({
          p: at.clone().addScaledVector(offset, 0.24),
          v: offset.multiplyScalar(4 + r() * 10).add(v),
          life: 14,
          size: 0.013 + r() ** 2 * 0.039,
          color: new T.Color([0x9ecbd9, 0xeaffff, 0x719496][j % 3]),
        })
      }
    }
    if (hit.source !== 'Pine') this.sparks(p, hit.delta * 1.42)
    for (let i = 0; i < Math.min(66, hit.delta * 3); i++) {
      const vel = new V(r() - 0.5, r() - 0.24, r() - 0.5).multiplyScalar(4 + r() * Math.min(hit.delta, 20)).add(v)
      if (i % 7 === 0) this.smoke(p, vel.clone().multiplyScalar(0.37), true)
      const color = new T.Color([0x151617, 0xf2a223, hit.source === 'Pine' ? 0x95623a : 0x726963, 0x686968][i % 4])
      this.bits.push({ p: p.clone(), v: vel, life: 16, size: 0.014 + r() ** 2 * 0.083, color })
    }
  }
  update(d: number, sim: Drive) {
    const obj = new T.Object3D()
    if (sim.scrape && d) this.sparks(sim.scrape, Math.ceil(sim.speed * d * 7))
    this.bits = this.bits.filter((b) => b.life > 0).slice(-this.chunks.instanceMatrix.count)
    this.bits.forEach((b, i) => {
      b.life -= d
      if (!b.resting) {
        b.v.y -= d * 9.81
        b.p.addScaledVector(b.v, d)
        const x = b.p.x,
          s = -b.p.z
        const road =
          x < 0 && s <= lip && x >= -7 ? ramp(s) : x > 0 && x < 7 && s >= hole && s < wall ? -pitDepth : ground(x, s)
        const height = road + b.size * 0.13
        if (b.p.y < height && b.v.y < 0) {
          if (b.p.y < height - 1.5) b.life = 0
          b.p.y = height
          b.v.multiplyScalar(0.6)
          b.v.y *= -0.56
          b.resting = b.v.y < 0.4
        }
      }
      obj.position.copy(b.p)
      if (b.spark) {
        obj.lookAt(b.p.clone().add(b.v))
        obj.scale.set(b.size, b.size, b.size + b.v.length() * 0.023).multiplyScalar(clamp(b.life * 9))
      } else {
        obj.rotation.set(b.resting ? 0 : b.life * 12, i * 2, b.resting ? 0 : b.life * 17)
        obj.scale.set(b.size, 0.16 * b.size, b.size * 1.28).multiplyScalar(clamp(b.life * 5))
      }
      obj.updateMatrix()
      this.chunks.setMatrixAt(i, obj.matrix)
      this.chunks.setColorAt(i, b.color)
    })
    this.chunks.count = this.bits.length
    this.chunks.instanceMatrix.needsUpdate = true
    if (this.chunks.instanceColor) this.chunks.instanceColor.needsUpdate = true
    if ((sim.cage.front > 0.35 || sim.cage.mounts[4] > 0.72) && this.rand() < d * 10)
      this.smoke(
        new V(0.32, 0.42, -1.24).applyQuaternion(sim.q).add(sim.pos),
        new V(this.rand() * 0.75, 1.2 + this.rand(), this.rand() - 0.5),
        false,
      )
    this.clouds = this.clouds.filter((c) => {
      c.life -= d * 0.67
      c.obj.position.addScaledVector(c.v, d)
      c.obj.scale.setScalar(0.57 + 3 * (1 - c.life))
      c.obj.material.opacity = 0.55 * c.life
      if (c.life > 0) return true
      c.obj.material.dispose()
      this.root.remove(c.obj)
      return false
    })
  }
}
