import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene, Vector3 } from 'three'
import R from '@dimforge/rapier3d-deterministic-compat'
import { Drive } from '../src/physics.ts'
import { Camera } from '../src/camera.ts'
import { Car } from '../src/car.ts'
await R.init()

test('The visible car folds, releases parts, frames the wreck and resets to factory geometry', (t) => {
  globalThis.matchMedia = () => ({ matches: true })
  globalThis.document = {
    createElement: () => ({ getContext: () => ({ fillText() {}, fillRect() {} }) }),
  }
  const sim = new Drive()
  t.after(() => {
    sim.free()
    delete globalThis.document
    delete globalThis.matchMedia
  })
  const scene = new Scene(),
    car = new Car(scene),
    rig = new Camera()
  car.reset()
  const changed = () =>
    car.surfaces.some(({ obj, original }) => original.some((v, i) => v !== obj.geometry.attributes.position.array[i]))
  assert.equal(changed(), false)
  while (!sim.ended && sim.tick < 2800) {
    const hit = sim.step({ gas: 1, steer: 0, brake: false })
    if (hit) {
      car.deform(sim.cage)
      car.update(sim, scene)
    }
  }
  assert.equal(sim.ended, true)
  assert.ok(changed())
  assert.ok(car.body.wheels.some((w) => w.parent === scene))
  assert.equal(car.body.groups[1].parent, scene)
  for (const { obj } of car.surfaces) {
    assert.ok(obj.geometry.attributes.position.array.every(Number.isFinite))
  }
  rig.inspect(sim)
  for (const [w, h] of [
    [393, 852],
    [852, 393],
    [820, 1180],
    [1180, 820],
    [1600, 900],
  ]) {
    rig.compose('result', sim, w, h, 0)
    rig.camera.updateMatrixWorld()
    const centre = new Vector3().copy(sim.pos).project(rig.camera)
    assert.ok(Math.abs(centre.x) < 0.7 && Math.abs(centre.y) < 0.7 && centre.z < 1)
  }
  car.reset()
  assert.equal(changed(), false)
  assert.ok([...car.body.groups, ...car.body.wheels].every((part) => part.parent === car.root))
})
