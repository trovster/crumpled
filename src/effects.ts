import * as T from 'three'
import type { Hit } from './damage.ts'
import { type Drive, vec } from './physics.ts'
import { clamp, random } from './road.ts'
import { texture, V } from './mesh.ts'

export class Debris {
  root = new T.Group()
  chunks = new T.InstancedMesh(
    new T.TetrahedronGeometry(1),
    new T.MeshStandardMaterial({ metalness: 0.43, roughness: 0.45 }),
    250,
  )
  bits: { p: T.Vector3; v: T.Vector3; life: number; size: number; color: T.Color }[] = []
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
  impact(sim: Drive, hit: Hit) {
    const r = this.rand
    const p = hit.point.clone().applyQuaternion(sim.q).add(sim.pos)
    const v = vec(sim.body.linvel()).multiplyScalar(0.4)
    for (let i = 0; i < Math.min(108, hit.delta * 4); i++) {
      const vel = new V(r() - 0.5, r() - 0.24, r() - 0.5).multiplyScalar(4 + r() * Math.min(hit.delta, 20)).add(v)
      if (i % 7 === 0) this.smoke(p, vel.clone().multiplyScalar(0.44), true)
      const color = new T.Color([0x151617, 0xf2a223, 0xb1cfd6, 0x686968, 0xffffff][i % 5])
      if (i % 5 === 4) color.setRGB(5, 1.8, 0.16)
      this.bits.push({ p: p.clone(), v: vel, life: 0.45 + r() * 1.2, size: 0.018 + r() ** 2 * 0.095, color })
    }
    this.bits.splice(0, Math.max(0, this.bits.length - 250))
  }
  update(d: number, sim: Drive) {
    const obj = new T.Object3D()
    this.bits = this.bits.filter((b) => b.life > 0)
    this.bits.forEach((b, i) => {
      b.life -= d
      b.v.y -= d * 12
      b.p.addScaledVector(b.v, d)
      obj.position.copy(b.p)
      obj.rotation.set(b.life * 12, i * 2, b.life * 17)
      obj.scale.set(b.size, 0.21 * b.size, b.size * 1.28).multiplyScalar(clamp(b.life * 5))
      obj.updateMatrix()
      this.chunks.setMatrixAt(i, obj.matrix)
      this.chunks.setColorAt(i, b.color)
    })
    this.chunks.count = this.bits.length
    this.chunks.instanceMatrix.needsUpdate = true
    if (this.chunks.instanceColor) this.chunks.instanceColor.needsUpdate = true
    if (sim.cage.damage > 52 && this.rand() < d * 13)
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

// Web Audio effects follow the engine speed and contact severity.
export class Engine {
  ctx?: AudioContext
  master?: GainNode
  motor?: GainNode
  hiss?: GainNode
  noise?: AudioBuffer
  oscillators: OscillatorNode[] = []
  muted = false
  start() {
    if (!window.AudioContext) return
    if (this.ctx) {
      void this.ctx.resume()
      return
    }
    const c = (this.ctx = new AudioContext())
    const out = (this.master = c.createGain())
    out.connect(c.destination)
    out.gain.value = this.muted ? 0 : 0.55
    const motor = (this.motor = c.createGain())
    motor.gain.value = 0
    const low = c.createBiquadFilter()
    low.frequency.value = 420
    motor.connect(low).connect(out)
    for (let i = 0; i < 3; i++) {
      const osc = c.createOscillator()
      osc.type = i === 0 ? 'sawtooth' : 'triangle'
      osc.connect(motor)
      osc.start()
      this.oscillators.push(osc)
    }
    const buf = (this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate))
    const channel = buf.getChannelData(0)
    for (let j = 0; j < channel.length; j++) channel[j] = Math.random() * 2 - 1
    const src = c.createBufferSource()
    src.buffer = buf
    src.loop = true
    const hiss = (this.hiss = c.createGain())
    hiss.gain.value = 0
    const filter = c.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 1160
    src.connect(filter).connect(hiss).connect(out)
    src.start()
  }
  toggle() {
    this.muted = !this.muted
    if (this.ctx) this.master!.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.015)
  }
  stop() {
    if (this.ctx) {
      this.motor!.gain.setTargetAtTime(0, this.ctx.currentTime, 0.025)
      this.hiss!.gain.setTargetAtTime(0, this.ctx.currentTime, 0.025)
    }
  }
  update(s: Drive, gas: number, rate: number) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const gear = 1 + Math.floor(s.speed / 12)
    const hz = (36 + Math.min(130, (s.speed * 9) / Math.sqrt(gear)) + (gas ? 17 : 0)) * (0.36 + 0.64 * rate)
    this.oscillators.forEach((o, i) => o.frequency.setTargetAtTime(hz * [1, 0.497, 1.504][i], t, 0.088))
    this.motor!.gain.setTargetAtTime(s.cage.damage < 70 ? 0.054 + Math.abs(gas) * 0.062 : 0, t, 0.08)
    this.hiss!.gain.setTargetAtTime(s.speed * 0.002 + clamp(s.slip * 0.16) * 0.19, t, 0.07)
  }
  hit(delta: number) {
    if (!this.ctx || !this.noise) return
    const c = this.ctx,
      t = c.currentTime,
      power = clamp(delta / 20, 0.2, 1)
    for (let i = 0; i < 9; i++) {
      const src = c.createBufferSource()
      src.buffer = this.noise
      const f = c.createBiquadFilter()
      f.type = i < 2 ? 'lowpass' : 'bandpass'
      f.frequency.value = [150, 470, 1750, 3250, 7200, 1250, 8700, 3600, 6700][i]
      f.Q.value = i < 3 ? 1 : 6
      const g = c.createGain(),
        start = t + (i < 3 ? 0 : Math.random() * 0.23)
      g.gain.setValueAtTime((i < 2 ? 2.5 : 1.2) * power, start)
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.19 + power * (i < 2 ? 0.69 : 0.45))
      src.connect(f).connect(g).connect(this.master!)
      src.start(start)
      src.stop(start + 1)
    }
  }
}
