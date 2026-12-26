import R from '@dimforge/rapier3d-deterministic-compat'
import { Vector3 as V, Quaternion as Q } from 'three'
import { Cage, hubs, parts, panels, limit, type Hit } from './damage.ts'
import { clamp, hills, incline, rails, rocks, slabs, trees, wall } from './road.ts'

export const dt = 1 / 120
export type Input = { gas: number; steer: number; brake: boolean }
export const idle: Input = { gas: 0, steer: 0, brake: false }
export const vec = (v: R.Vector) => new V(v.x, v.y, v.z)
export const quat = (q: R.Rotation) => new Q(q.x, q.y, q.z, q.w)
const X = new V(1, 0, 0),
  Y = new V(0, 1, 0)
const box = R.ColliderDesc.cuboid.bind(R.ColliderDesc)
const fixed = R.QueryFilterFlags.ONLY_FIXED
const mass = 1190
export class Drive {
  world = new R.World({ x: 0, y: -9.81, z: 0 })
  labels = new Map<number, string>()
  body: R.RigidBody
  hull: R.Collider
  cabin: R.Collider
  cage = new Cage()
  loose = new Map<number, R.RigidBody>()
  springs = [0, 0, 0, 0]
  rotation = [0, 0, 0, 0]
  steering = 0
  slip = 0
  scrape?: V
  contact = 0
  speed = 0
  topSpeed = 0
  impactSpeed = 0
  airtime = 0
  fall = 0
  tick = 0
  started = false
  settled = 0
  ended = false
  cooldown = 0
  get pos() {
    return vec(this.body.translation())
  }
  get q() {
    return quat(this.body.rotation())
  }
  constructor(start = -2.35) {
    const w = this.world
    w.timestep = dt
    w.maxCcdSubsteps = 3
    const add = (desc: R.ColliderDesc, kind: string) =>
      this.labels.set(w.createCollider(desc.setFriction(0.65)).handle, kind)
    for (const t of hills)
      add(R.ColliderDesc.trimesh(t.points, t.indices, R.TriMeshFlags.FIX_INTERNAL_EDGES), 'Cliff')
    add(R.ColliderDesc.trimesh(incline.points, incline.indices, R.TriMeshFlags.FIX_INTERNAL_EDGES), 'Ramp')
    for (const b of slabs)
      if (!b.pitch)
        add(
          box(b.width / 2, b.height / 2, b.length / 2)
            .setTranslation(b.x, b.y, -b.s)
            .setRotation(new Q().setFromAxisAngle(X, b.pitch)),
          b.kind === 'barrier' ? 'Barrier' : b.y < -45 ? 'Valley' : b.kind === 'pit' ? 'Pit' : 'Road',
        )
    for (const t of trees)
      if (t.x > -24) add(R.ColliderDesc.cylinder(t.h * 0.5, t.r).setTranslation(t.x, t.y + t.h * 0.5, -t.s), 'Pine')
    for (const r of rocks)
      add(R.ColliderDesc.ball(r.r * 0.9).setTranslation(r.x, r.y + r.h - r.r * 0.93, -r.s), 'Rock')
    for (const s of rails) add(box(0.13, 0.36, 3.25).setTranslation(5.94, 0.48, -s), 'Guardrail')
    this.body = w.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(start, 0.54, 0)
        .setCcdEnabled(true)
        .setAngularDamping(0.32)
        .setCanSleep(false)
        .setAdditionalMassProperties(mass, new V(0, -0.06, 0), new V(1610, 1850, 520), new Q()),
    )
    this.hull = w.createCollider(
      box(0.9, 0.335, 2.26).setDensity(0).setRestitution(0.17).setFriction(0.52),
      this.body,
    )
    this.cabin = w.createCollider(
      box(0.735, 0.24, 0.99).setDensity(0).setTranslation(0, 0.555, 0.21).setRestitution(0.19),
      this.body,
    )
    w.step()
  }
  free() {
    this.world.free()
  }
  // Each contact patch carries spring and damper forces plus limited tyre friction.
  // All forces act at their own contact points, so an unsupported side rolls freely.
  private tyres(input: Input, p: V, q: Q, v: V) {
    const up = Y.clone().applyQuaternion(q),
      down = up.clone().negate()
    const forward = new V(0, 0, -1).applyQuaternion(q)
    const longitudinal = forward.dot(v),
      angular = vec(this.body.angvel())
    // Ease digital steering back to the road heading after a short tap.
    // Sustained turns, slides, damaged cars and departures get no assistance.
    const assist =
      !input.steer &&
      longitudinal > 6 &&
      forward.z < -0.91 &&
      Math.abs(p.x) < 5.2 &&
      p.y < 1 &&
      this.contact === 4 &&
      this.cage.damage === 0
    const steer = assist
      ? clamp((forward.x * 4.2 - angular.y * 1.55) / longitudinal, -0.15, 0.15)
      : -input.steer * (0.035 + 0.44 / (1 + (Math.abs(longitudinal) / 9) ** 2))
    this.steering += (steer - this.steering) * dt * 9.5
    this.contact = 0
    this.slip = 0
    for (let i = 0; i < 4; i++) {
      if (this.loose.has(i)) continue
      const hub = hubs[i]
      const strain = this.cage.mounts[i]
      const offset = strain ? this.cage.sample(hub, new V()).multiplyScalar(0.38) : new V()
      const anchor = hub.clone().add(offset).addScaledVector(Y, 0.37).applyQuaternion(q).add(p)
      const ray = new R.Ray(anchor, down)
      const hit = this.world.castRayAndGetNormal(ray, 0.84, true, fixed)
      if (!hit || vec(hit.normal).dot(up) < 0.42) {
        this.springs[i] = Math.max(-0.12, this.springs[i] - dt * 1.7)
        continue
      }
      this.contact++
      const normal = vec(hit.normal)
      const at = vec(ray.pointAt(hit.timeOfImpact))
      const speed = angular.clone().cross(at.clone().sub(p)).add(v)
      const compression = 0.71 - hit.timeOfImpact
      this.springs[i] = clamp(compression, -0.12, 0.135)
      const load = clamp(2918 + compression * 36500 - speed.dot(normal) * 3750, 0, 15400)
      const f = forward
        .clone()
        .applyAxisAngle(up, i < 2 ? this.steering : 0)
        .projectOnPlane(normal)
        .normalize()
      const side = f.clone().cross(normal)
      const rolling = speed.dot(f),
        skid = speed.dot(side)
      this.slip = Math.max(this.slip, Math.abs(skid))
      const stopping = input.brake || input.gas * rolling < -0.45
      const engine =
        input.gas > 0 ? 1790 * clamp((54 - rolling) / 31) : input.gas < 0 ? -1050 * clamp(1 + rolling / 11) : 0
      const drive = stopping ? -clamp(rolling * 11000, -3750, 3750) : engine - clamp(rolling * 205, -55, 55)
      const grip = load * (1 - strain * 0.68) * (Math.abs(at.x) > 5.25 ? 0.76 : 1.15)
      const force = f
        .multiplyScalar(drive)
        .addScaledVector(side, -skid * 2750)
        .clampLength(0, grip)
      force.addScaledVector(normal, load)
      this.body.applyImpulseAtPoint(force.multiplyScalar(dt), at, true)
      this.rotation[i] -= (rolling * dt) / 0.34
    }
    this.body.applyImpulse(v.clone().multiplyScalar(-0.49 * v.length() * dt), true)
  }
  private breakOff(i: number, p: V, q: Q, v: V) {
    const wheel = i < 4,
      lid = i === 4 || i === 9,
      bumper = i === 7 || i === 8
    const local = parts[i].clone()
    const side = Math.sign(local.x),
      end = Math.sign(local.z)
    const kick = new V(side * (2 + (i % 3)), lid ? 5 : 2, lid || bumper ? -end * 3 : -1)
    if (bumper) {
      // Deflect a sheared bumper out to the side of the impact, clear of the wall.
      local.y += 0.55
      local.z -= end * 0.58
      kick.x = end * 5
    } else {
      local.x += side * (wheel ? 0.3 : 0.19)
      if (lid) local.y += 0.34
    }
    const at = local.applyQuaternion(q).add(p)
    const vel = v.clone().multiplyScalar(0.55).add(kick.applyQuaternion(q))
    const spin = new V(wheel ? -19 : 5, side * 3 + (bumper ? 7 : 0), lid ? 2 : side * 7).applyQuaternion(q)
    const part = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(at.x, at.y, at.z)
        .setRotation(q)
        .setLinvel(vel.x, vel.y, vel.z)
        .setAngvel(spin)
        .setCcdEnabled(true)
        .setAngularDamping(0.48),
    )
    const panel = panels[i - 4]
    const shape = wheel
      ? R.ColliderDesc.cylinder(0.115, 0.335).setRotation(new Q().setFromAxisAngle(new V(0, 0, 1), Math.PI / 2))
      : box(panel.size.x, panel.size.y, panel.size.z)
    this.world.createCollider(
      shape
        .setMass(wheel ? 19 : panel.mass)
        .setRestitution(0.28)
        .setFriction(0.68),
      part,
    )
    this.loose.set(i, part)
  }
  private collide(p: V, q: Q, v: V, omega: V): Hit | undefined {
    let best: Hit | undefined
    const inv = q.clone().invert()
    this.scrape = undefined
    for (const shell of [this.hull, this.cabin])
      this.world.contactPairsWith(shell, (other) => {
        const source = this.labels.get(other.handle)
        if (!source) return
        this.world.contactPair(shell, other, (m, flipped) => {
          if (!m.numSolverContacts()) return
          const point = new V()
          for (let i = 0; i < m.numSolverContacts(); i++) point.add(vec(m.solverContactPoint(i)!))
          point.divideScalar(m.numSolverContacts()).sub(p)
          const normal = vec(m.normal()).multiplyScalar(flipped ? 1 : -1)
          const velocity = omega.clone().cross(point).add(v)
          const delta = -normal.dot(velocity)
          if (source !== 'Pine' && velocity.lengthSq() - delta * delta > 16) this.scrape = point.clone().add(p)
          if (delta < 2.65 || (best && best.delta >= delta)) return
          best = {
            point: point.applyQuaternion(inv),
            normal: normal.applyQuaternion(inv),
            delta,
            speed: v.length(),
            source,
          }
        })
      })
    // CCD can resolve and separate a pair between two published manifolds.
    // Recover these very short hits from the change in momentum. Trace back
    // towards the surface to find which region of the car took the load.
    const impulse = vec(this.body.linvel()).sub(v)
    if (impulse.length() > 4.2 && (!best || impulse.length() > best.delta * 1.6)) {
      const delta = impulse.length(),
        normal = impulse.normalize()
      const dir = normal.clone().negate()
      const obstacle = this.world.castRay(new R.Ray(p, dir), 3.1, true, fixed)
      const local = normal.clone().applyQuaternion(inv)
      const point = local
        .clone()
        .multiplyScalar(
          -Math.min(
            0.9 / Math.abs(local.x),
            (local.y > 0 ? 0.34 : 0.79) / Math.abs(local.y),
            2.23 / Math.abs(local.z),
          ),
        )
      const source = obstacle ? this.labels.get(obstacle.collider.handle) : undefined
      best = {
        point,
        normal: local,
        delta: Math.min(delta, v.length() + omega.length()),
        speed: v.length(),
        source: source ?? (p.x > 7 ? 'Cliff' : 'Rock'),
      }
    }
    if (!best) return
    if (best.source === 'Road' && -p.z < wall && -p.z > wall - 4 && p.x > 0) best.source = 'Pit wall'
    this.cage.strike(best)
    this.cooldown = 8
    this.impactSpeed = Math.max(this.impactSpeed, best.speed)
    const { front, rear, roof, mounts } = this.cage
    this.hull.setHalfExtents(new V(0.9, 0.335, 2.26 - (front + rear) / 2))
    this.hull.setTranslationWrtParent(new V(0, 0, (front - rear) / 2))
    this.cabin.setHalfExtents(new V(0.735, 0.24 - roof / 2, 0.99))
    this.cabin.setTranslationWrtParent(new V(0, 0.555 - roof / 2, 0.21))
    mounts.forEach((strain, i) => {
      if (!this.loose.has(i) && strain >= limit(i)) this.breakOff(i, p, q, v)
    })
    return best
  }
  step(input: Input) {
    const p = this.pos,
      q = this.q,
      v = vec(this.body.linvel()),
      omega = vec(this.body.angvel())
    this.tick++
    this.tyres(this.cage.damage >= 70 ? idle : input, p, q, v)
    this.world.step()
    this.speed = vec(this.body.linvel()).length()
    this.topSpeed = Math.max(this.speed, this.topSpeed)
    this.fall = Math.max(this.fall, 0.54 - p.y)
    if (!this.contact) this.airtime += dt
    if (this.speed > 3) this.started = true
    const hit = --this.cooldown <= 0 ? this.collide(p, q, v, omega) : undefined
    if (this.cooldown > 0 && !hit) this.scrape = undefined
    const wreck = this.cage.damage > 6 || this.loose.size > 0 || p.y < -4 || Math.abs(p.x) > 12
    this.settled = this.speed < 0.78 && omega.length() < 0.8 && wreck ? this.settled + dt : 0
    this.ended = this.settled > 1.65 || p.y < -60 || Math.abs(p.x) > 130 || Math.abs(p.z) > 406
    return hit
  }
}
