import type { Drive } from './physics.ts'
import type { Hit } from './damage.ts'
import { clamp } from './road.ts'
import { crashMix, sounds, renderSound, sampleRate, type Sound } from './crash.ts'

// Web Audio effects follow the engine speed and contact severity.
export class Engine {
  ctx?: AudioContext
  master?: GainNode
  motor?: GainNode
  hiss?: GainNode
  bank = new Map<Sound, AudioBuffer[]>()
  playing = new Set<AudioBufferSourceNode>()
  scrape?: GainNode
  scrapeSource?: AudioBufferSourceNode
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
    const limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -10
    limiter.ratio.value = 6
    limiter.knee.value = 6
    limiter.attack.value = 0.003
    limiter.release.value = 0.14
    out.connect(limiter).connect(c.destination)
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
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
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
    const scrape = (this.scrape = c.createGain())
    scrape.gain.value = 0
    scrape.connect(out)
    // Spread synthesis over several frames while the car is still idling.
    const loaded = new Map<Sound, AudioBuffer[]>()
    const prepare = (index: number) => {
      const sound = sounds[index % sounds.length]
      if (index >= sounds.length * 3) return
      if (!loaded.has(sound) && (index >= sounds.length || !this.bank.has(sound))) this.fallback(sound)
      setTimeout(() => prepare(index + 1), 32)
    }
    prepare(0)
    const recordings = import.meta.glob<string>('./sounds/*.{wav,mp3,ogg}', {
      eager: true,
      query: '?url',
      import: 'default',
    })
    for (const [name, url] of Object.entries(recordings)) {
      const key = name.split('/').pop()!.split(/[.-]/)[0] as Sound
      if (!sounds.includes(key)) continue
      void fetch(url)
        .then((r) => r.arrayBuffer())
        .then((data) => c.decodeAudioData(data))
        .then((clip) => {
          const variants = loaded.get(key) ?? []
          variants.push(clip)
          loaded.set(key, variants)
          this.bank.set(key, variants)
        })
        .catch(() => console.warn('Unable to decode', name))
    }
  }
  private fallback(sound: Sound) {
    const samples = renderSound(sound, 538 + sounds.indexOf(sound) + (this.bank.get(sound)?.length ?? 0) * 37)
    const clip = this.ctx!.createBuffer(1, samples.length, sampleRate)
    clip.copyToChannel(samples, 0)
    const options = this.bank.get(sound) ?? []
    options.push(clip)
    this.bank.set(sound, options)
    return options
  }
  toggle() {
    this.muted = !this.muted
    if (this.ctx) this.master!.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.015)
  }
  stop() {
    if (this.ctx) {
      for (const source of this.playing) source.stop()
      this.playing.clear()
      this.scrape!.gain.setTargetAtTime(0, this.ctx.currentTime, 0.012)
      this.motor!.gain.setTargetAtTime(0, this.ctx.currentTime, 0.025)
      this.hiss!.gain.setTargetAtTime(0, this.ctx.currentTime, 0.025)
    }
  }
  update(s: Drive, gas: number, rate: number) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    if (s.scrape && !this.scrapeSource) {
      const src = (this.scrapeSource = this.ctx.createBufferSource())
      src.buffer = (this.bank.get('scrape') ?? this.fallback('scrape'))[0]
      src.loop = true
      src.connect(this.scrape!)
      src.start()
    }
    this.scrape!.gain.setTargetAtTime(s.scrape ? 0.37 * clamp(s.speed / 17) : 0, t, 0.04)
    this.scrapeSource?.playbackRate.setTargetAtTime((0.62 + clamp(s.speed / 40)) * (0.65 + 0.35 * rate), t, 0.1)
    const gear = 1 + Math.floor(s.speed / 12)
    const hz = (36 + Math.min(130, (s.speed * 9) / Math.sqrt(gear)) + (gas ? 17 : 0)) * (0.36 + 0.64 * rate)
    this.oscillators.forEach((o, i) => o.frequency.setTargetAtTime(hz * [1, 0.497, 1.504][i], t, 0.088))
    this.motor!.gain.setTargetAtTime(s.cage.damage < 70 ? 0.054 + Math.abs(gas) * 0.062 : 0, t, 0.08)
    this.hiss!.gain.setTargetAtTime(s.speed * 0.002 + clamp(s.slip * 0.16) * 0.19, t, 0.07)
  }
  hit(hit: Hit, glass: number, lost: number, rate: number) {
    const c = this.ctx
    if (!c || this.muted) return
    const pan = c.createStereoPanner()
    pan.pan.value = clamp(hit.point.x * 0.5, -0.7, 0.7)
    pan.connect(this.master!)
    const pace = 0.58 + rate * 0.42
    for (const [layer, level, delay] of crashMix(hit, glass, lost)) {
      if (this.playing.size >= 20) break
      const clips = this.bank.get(layer) ?? this.fallback(layer)
      const src = c.createBufferSource(),
        gain = c.createGain()
      src.buffer = clips[Math.floor(Math.random() * clips.length)]
      src.playbackRate.value = (0.92 + Math.random() * 0.18) * pace
      gain.gain.value = level
      src.connect(gain).connect(pan)
      this.playing.add(src)
      src.onended = () => this.playing.delete(src)
      src.start(c.currentTime + delay / pace)
    }
  }
}
