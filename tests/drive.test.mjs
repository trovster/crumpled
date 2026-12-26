import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-deterministic-compat'
import { Vector3 as V } from 'three'
import { Drive, dt, idle } from '../src/physics.ts'
import { Cage } from '../src/damage.ts'
import { wall, lip, hole, pitDepth, slabs } from '../src/road.ts'
await R.init()

const throttle = { ...idle, gas: 1 }
function run(t, from = 0, duration = 0, turn = 0) {
  const sim = new Drive()
  t.after(() => sim.free())
  let peak = 0,
    up = 1
  const impacts = []
  for (let i = 0; !sim.ended && i < 25 / dt; i++) {
    const hit = sim.step({ ...throttle, steer: i >= from && i < from + duration ? turn : 0 })
    const p = sim.pos
    peak = Math.max(peak, p.y)
    up = Math.min(up, new V(0, 1, 0).applyQuaternion(sim.q).y)
    if (hit) impacts.push({ source: hit.source, p, delta: hit.delta })
  }
  assert.ok(sim.ended, 'wreck should come to rest')
  for (const part of sim.loose.values()) assert.ok(Number.isFinite(part.translation().y))
  return { sim, peak, up, impacts }
}

test('A straight launch lands on the road and can continue to the barrier', (t) => {
  const { sim, impacts, peak } = run(t)
  assert.ok(peak > 11)
  assert.ok(sim.airtime > 2.65)
  assert.equal(impacts[0].source, 'Road')
  assert.ok(impacts[0].p.y > 0 && impacts[0].p.y < 1)
  assert.ok(impacts.some((i) => i.source === 'Barrier' && -i.p.z > 390))
  assert.ok(-impacts[0].p.z > 260)
  assert.ok(sim.cage.damage > 70)
  assert.ok(sim.loose.has(4), 'bonnet separated')
  assert.ok(
    [...sim.loose.keys()].some((id) => id < 4),
    'wheel separated',
  )
})

test('A brief right turn reaches the far wall, then the floor of the pit', (t) => {
  const { sim, impacts } = run(t, 495, 30, 1)
  const first = impacts[0]
  assert.equal(first.source, 'Pit wall')
  assert.ok(Math.abs(-first.p.z + 2.26 - wall) < 0.5)
  assert.ok(first.p.y < 0 && first.delta > 29)
  assert.ok(impacts.some((i) => i.source === 'Pit'))
  assert.ok(sim.pos.y >= -pitDepth && sim.pos.y < -pitDepth + 1.4)
  assert.ok(sim.cage.front > 0.45)
  assert.ok(sim.hull.halfExtents().z < 2.1)
  assert.ok(sim.loose.has(0) && sim.loose.has(1))
  assert.ok(sim.loose.has(7) && !sim.loose.has(8), 'front bumper torn off, rear retained')
  assert.ok(sim.contact <= 2)
})

test('Turning into the trees hits a pine and breaks the near wheel', (t) => {
  const { sim, impacts } = run(t, 400, 132, -1)
  assert.equal(impacts[0].source, 'Pine')
  assert.ok(sim.loose.has(0))
  assert.ok(sim.cage.mounts[0] > sim.cage.mounts[1])
})

test('A longer right turn rolls the roof under the car, strikes rock and reaches the valley', (t) => {
  const { sim, up, impacts } = run(t, 480, 85, 1)
  assert.ok(up < -0.85)
  assert.ok(sim.fall > 48)
  assert.ok(impacts.some((i) => i.source === 'Rock'))
  assert.ok(impacts.some((i) => i.source === 'Cliff'))
  assert.ok(sim.cage.damage >= 90)
  assert.ok(sim.loose.size > 0)
})

test('Replaying an identical input stream reproduces the wreck', (t) => {
  const a = run(t, 495, 30, 1),
    b = run(t, 495, 30, 1)
  assert.deepEqual(a.impacts, b.impacts)
  assert.deepEqual(a.sim.pos, b.sim.pos)
  assert.deepEqual(a.sim.q, b.sim.q)
  assert.deepEqual([...a.sim.loose.keys()], [...b.sim.loose.keys()])
})
test('Braking stops a clean run and holding reverse backs up', (t) => {
  const sim = new Drive()
  t.after(() => sim.free())
  for (let i = 0; i < 230; i++) sim.step(throttle)
  assert.ok(sim.speed > 10 && Math.abs(sim.pos.x + 2.35) < 0.01)
  for (let i = 0; i < 195; i++) sim.step({ ...idle, brake: true })
  assert.ok(sim.speed < 0.1)
  const stop = sim.pos.z
  for (let i = 0; i < 160; i++) sim.step({ ...idle, gas: -1 })
  assert.ok(sim.pos.z > stop + 1)
  assert.equal(sim.cage.damage, 0)
})

test('Side impacts fold only the struck door and repeated roof impacts accumulate', () => {
  const cage = new Cage()
  const side = { point: new V(-0.91, 0.014, 0), normal: new V(1, 0, 0), source: 'Pine', speed: 26, delta: 22 }
  cage.strike(side)
  assert.ok(cage.sample(side.point, new V()).x > 0.38)
  assert.ok(cage.mounts[5] > 1 && cage.mounts[6] < 1)
  const roof = { point: new V(0, 0.79, 0), normal: new V(0, -1, 0), source: 'Rock', speed: 16, delta: 10 }
  cage.strike(roof)
  const dent = cage.sample(roof.point, new V()).y
  cage.strike(roof)
  assert.ok(cage.sample(roof.point, new V()).y < dent)
  assert.ok(cage.roof > 0 && cage.roof <= 0.35)
  cage.strike(roof)
  assert.equal(cage.damage, 100)
  assert.ok(cage.sample(new V(0, 0.1, 2.3), new V()).length() < 0.001)
})

test('The gap is limited to the pit lane and a full-width road resumes at the lip', () => {
  assert.equal(wall - hole, 18)
  assert.equal(pitDepth, 5)
  const asphalt = slabs.find((b) => b.kind === 'asphalt' && b.s > lip)
  assert.equal(asphalt.s - asphalt.length / 2, wall)
  assert.equal(asphalt.width, 14)
  assert.equal(asphalt.y + asphalt.height / 2, 0)
  assert.ok(asphalt.s + asphalt.length / 2 >= 397)
})

test('A tree pinches the nose more locally than a flat barrier at the same speed', () => {
  const hit = { point: new V(0, 0, -2.27), normal: new V(0, 0, 1), delta: 18, speed: 18 }
  const dent = (source) => {
    const c = new Cage()
    c.strike({ ...hit, source })
    return c.sample(new V(0.79, 0.06, -2.2), new V()).z
  }
  assert.ok(dent('Barrier') > dent('Pine') + 0.18)
})

test('Severe offset hits buckle the near pillar and put extra strain on its door', () => {
  const pillar = new V(-0.65, 0.77, -0.21)
  const damage = (delta) => {
    const c = new Cage()
    c.strike({ point: new V(-0.69, 0, -2.27), normal: new V(0, 0, 1), source: 'Barrier', delta, speed: delta })
    return c
  }
  assert.equal(damage(13).sample(pillar, new V()).length(), 0)
  const severe = damage(37)
  assert.ok(severe.sample(pillar, new V()).y < -0.06)
  assert.ok(severe.mounts[5] > severe.mounts[6])
  assert.equal(severe.sample(new V(0.7, 0.3, 2.1), new V()).length(), 0)
})
