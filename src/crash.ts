import { clamp, random } from './road.ts'
import type { Hit } from './damage.ts'

export const sounds = ['crush', 'glass', 'tear', 'scrape', 'pine', 'landing', 'clatter'] as const
export type Sound = (typeof sounds)[number]
export const sampleRate = 32000

// Render a short impulse train into a bank of damped resonances. Each fold
// excites the panel again. Smaller fragments ring higher and lose energy faster.
export function renderSound(kind: Sound, seed: number) {
  const r = random(seed)
  const pcm = new Float32Array(sampleRate * (kind === 'glass' ? 1.45 : kind === 'scrape' ? 1 : 0.94))
  function strike(time: number, gain: number, pitch: number, duration: number, hardness: number) {
    const start = Math.floor(time * sampleRate)
    const length = Math.min(pcm.length - start, Math.ceil(6 * duration * sampleRate))
    const noise = new Float32Array(length)
    let smooth = 0,
      last = 0
    const fade = Math.exp(-1 / (sampleRate * duration * 0.4))
    let amp = gain
    for (let i = 0; i < length; i++) {
      smooth += (r() * 2 - 1 - smooth) * hardness
      last += (smooth - last) * 0.02
      noise[i] = (smooth - last) * amp
      pcm[start + i] += noise[i] * 0.76
      amp *= fade
    }
    for (const freq of [1, 1.48, 2.16, 3.53, 5.23, 8.15, 12.3, 16.9]) {
      const hz = pitch * freq * (0.88 + 0.27 * r())
      if (hz > 13200) break
      const decay = Math.exp(-Math.sqrt(freq) / (duration * sampleRate))
      const phase = (2 * Math.PI * hz) / sampleRate
      const a = 2 * decay * Math.cos(phase),
        b = decay * decay
      const strength = ((0.45 + 0.6 * r()) * Math.sin(phase)) / Math.sqrt(freq)
      let x = 0,
        prev = 0
      for (let i = 0; i < length; i++) {
        const next = a * x - b * prev + noise[i] * strength
        pcm[start + i] += next * (kind === 'glass' ? 0.038 : 0.023)
        prev = x
        x = next
      }
    }
  }
  switch (kind) {
    case 'glass':
      for (let i = 0; i < 206; i++) {
        const t = r() ** 2.2
        strike(t * 1.08, (0.21 + r()) * (1 - t * 0.78), 1700 + 5500 * r(), 0.005 + 0.015 * r(), 0.92)
      }
      break
    case 'scrape':
      for (let i = 0; i < 150; i++) strike(r() * 0.94, 0.08 + r() ** 3, 265 + 230 * r(), 0.006 + 0.035 * r(), 0.5)
      break
    case 'clatter':
      for (let i = 0; i < 32; i++) {
        const t = r()
        strike(t * 0.68, (0.26 + r()) * (1 - t * 0.81), 200 + 1600 * r(), 0.007 + 0.012 * r(), 0.65)
      }
      break
    case 'tear':
      for (let i = 0; i < 36; i++) strike(i * 0.009 + r() * 0.058, 0.2 + r(), 210 + i * 11 + r() * 510, 0.009, 0.78)
      break
    case 'pine':
      strike(0, 1.2, 136, 0.056, 0.25)
      for (let i = 0; i < 34; i++) strike(r() ** 2 * 0.44, 0.18 + r() * 0.5, 284 + r() * 820, 0.012, 0.45)
      break
    case 'landing':
      for (const t of [0, 0.028, 0.083, 0.165, 0.21]) strike(t, 1 - t * 3, 109 + 55 * r(), 0.049, 0.31)
      break
    case 'crush':
      strike(0, 2.45, 89, 0.14, 0.19)
      strike(0.009, 1.44, 171, 0.096, 0.56)
      for (let i = 0; i < 83; i++) {
        const t = r() ** 1.8
        strike(t * 0.54, (0.1 + r()) * (1 - 0.52 * t), 86 + r() ** 2 * 1050, 0.007 + r() * 0.023, 0.16 + 0.54 * r())
      }
  }
  // A few early reflections diffuse the attack without masking later collisions.
  for (const delay of [0.023, 0.046, 0.071, 0.117]) {
    const offset = Math.floor(sampleRate * delay)
    for (let i = offset; i < pcm.length; i++) pcm[i] += pcm[i - offset] * (0.24 - delay)
  }
  let peak = 0
  for (const sample of pcm) peak = Math.max(peak, Math.abs(sample))
  for (let i = 0; i < pcm.length; i++) pcm[i] = Math.tanh((2.1 * pcm[i]) / peak) * clamp((pcm.length - i) / 1200)
  return pcm
}

export function crashMix(hit: Hit, glass: number, lost: number) {
  const power = clamp(hit.delta / 24, 0.08, 1)
  const primary = hit.source === 'Pine' ? 'pine' : hit.source === 'Road' && hit.normal.y > 0.65 ? 'landing' : 'crush'
  const layers: [Sound, number, number][] = [[primary, 0.26 + power * 0.82, 0]]
  if (primary !== 'crush' && power > 0.36) layers.push(['crush', power * 0.53, 0.034])
  if (glass) layers.push(['glass', Math.min(0.53, 0.074 + 0.11 * glass), 0.021])
  if (lost) layers.push(['tear', 0.26 + power * 0.25, 0.047])
  if (lost || power > 0.44) layers.push(['clatter', 0.09 + power * 0.16, 0.19])
  return layers
}
