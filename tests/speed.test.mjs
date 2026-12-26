import assert from 'node:assert/strict'
import test from 'node:test'
import { GameSpeed } from '../src/speed.ts'

test('Each press cycles through half, quarter and normal speed repeatedly', () => {
  const speed = new GameSpeed()
  assert.equal(speed.current.rate, 1)
  for (const rate of [0.5, 0.25, 1, 0.5, 0.25, 1]) {
    speed.cycle()
    assert.equal(speed.current.rate, rate)
    speed.impact()
    if (rate !== 1) assert.equal(speed.current.rate, rate)
    speed.advance(2)
    assert.equal(speed.current.rate, rate)
  }
})

test('An automatic crash slowdown can expire or be cancelled with one press', () => {
  const speed = new GameSpeed()
  speed.impact()
  assert.equal(speed.current.rate, 0.25)
  speed.advance(0.8)
  assert.equal(speed.current.rate, 1)
  speed.impact()
  speed.cycle()
  assert.equal(speed.current.rate, 1)
  speed.cycle()
  assert.equal(speed.current.rate, 0.5)
})
