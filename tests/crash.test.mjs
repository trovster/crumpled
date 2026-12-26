import assert from 'node:assert/strict'
import test from 'node:test'
import { renderSound, sounds, crashMix } from '../src/crash.ts'

test('Crash layers follow actual glass and part failures', () => {
  const mix = (source, glass = 0, lost = 0, delta = 8) =>
    crashMix({ source, normal: { y: 1 }, delta }, glass, lost).map(([type]) => type)
  assert.deepEqual(mix('Road'), ['landing'])
  assert.deepEqual(mix('Pine'), ['pine'])
  assert.deepEqual(mix('Pit wall', 2, 3, 32), ['crush', 'glass', 'tear', 'clatter'])
  assert.deepEqual(mix('Rock', 1), ['crush', 'glass'])
  assert.ok(!mix('Road', 0, 1, 17).includes('glass'))
})

test('Every fallback sound has distinct takes, finite samples, headroom and a fading tail', () => {
  for (const kind of sounds) {
    const a = renderSound(kind, 743),
      b = renderSound(kind, 284)
    assert.ok(a.every((x) => Number.isFinite(x) && Math.abs(x) < 1))
    assert.ok(a.some((x) => Math.abs(x) > 0.4))
    assert.ok(Math.abs(a.at(-1)) < 0.001)
    assert.notDeepEqual(a, b)
  }
})
