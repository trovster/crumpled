import './style.css'
import * as T from 'three'
import R from '@dimforge/rapier3d-deterministic-compat'
import { Drive, dt, type Input } from './physics.ts'
import { Pass } from './pass.ts'
import { Car } from './car.ts'
import { partNames } from './damage.ts'
import { Haptics } from './Haptics.ts'
import { Camera } from './camera.ts'
import { Engine } from './engine.ts'
import { Debris } from './effects.ts'
import { clamp } from './road.ts'
import { GameSpeed } from './speed.ts'

if ((navigator as Navigator & { standalone?: boolean }).standalone) {
  const root = document.documentElement
  root.classList.add('standalone')
  const fit = () => {
    const short = Math.min(screen.width, screen.height),
      long = Math.max(screen.width, screen.height),
      w = root.clientWidth
    root.style.setProperty('--app-h', w === short ? `${long}px` : w === long ? `${short}px` : '100%')
  }
  new ResizeObserver(fit).observe(root)
  addEventListener('load', fit)
}
const el = (id: string) => document.getElementById(id)!
const app = el('app'),
  splash = el('splash')
const overlay = el('overlay')
const keys = new Set<string>(),
  touches = new Map<number, string>()
const pads = [...document.querySelectorAll<HTMLButtonElement>('[data-key]')]
const touch = () => app.classList.add('touch')
if (matchMedia('(pointer:coarse)').matches || new URLSearchParams(location.search).has('touch')) touch()
addEventListener('touchstart', touch, { passive: true, once: true })
for (const event of ['gesturestart', 'gesturechange'])
  addEventListener(event, (e) => e.preventDefault(), { passive: false })
const down = (...codes: string[]) => codes.some((k) => keys.has(k) || [...touches.values()].includes(k))
function controls(): Input {
  return {
    gas: +down('ArrowUp', 'KeyW') - +down('ArrowDown', 'KeyS'),
    steer: +down('ArrowRight', 'KeyD') - +down('ArrowLeft', 'KeyA'),
    brake: down('ShiftLeft', 'ShiftRight'),
  }
}
function release() {
  keys.clear()
  touches.clear()
  pads.forEach((p) => p.classList.remove('pressed'))
}
function show(id: string, value: string) {
  const node = el(id)
  if (node.textContent !== value) node.textContent = value
}
function icon(id: string, symbol: string, label: string) {
  el(id)
    .querySelector('use')!
    .setAttribute('href', '#' + symbol)
  el(id).setAttribute('aria-label', label)
}
const kmh = (speed: number) => Math.round(speed * 3.6)
type Mode = 'title' | 'drive' | 'result'

async function init() {
  await R.init()
  const canvas = document.querySelector('canvas')!
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(),
    rig = new Camera()
  const pass = new Pass(scene),
    car = new Car(scene),
    fx = new Debris(scene)
  const engine = new Engine(),
    haptics = new Haptics(...pads)
  let sim = new Drive()
  let speed = new GameSpeed()
  let mode: Mode = 'title',
    replaying = false,
    paused = false
  let lag = 0,
    previous = 0,
    message = '',
    notice = 0,
    quality = 1,
    frames = 0,
    elapsed = 0
  let tape: Input[] = [],
    firstImpact = 0,
    activeGas = 0
  const size = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(2, devicePixelRatio, Math.sqrt(2700000 / (w * h))) * quality)
    renderer.setSize(w, h, false)
    draw(0)
  }
  function draw(d: number) {
    if (!canvas.clientWidth || !canvas.clientHeight) return
    car.update(sim, scene)
    rig.compose(mode, sim, canvas.clientWidth, canvas.clientHeight, d)
    pass.move(sim.pos, rig.camera, sim.q)
    renderer.render(scene, rig.camera)
  }
  function messageFor(text: string) {
    message = text
    notice = 1.6
  }
  function hud() {
    const damage = Math.round(sim.cage.damage)
    show('damage', damage + '%')
    const meter = el('meter').firstElementChild as HTMLElement
    meter.style.width = damage + '%'
    meter.style.backgroundColor = damage >= 70 ? '#ff5536' : ''
    el('speed').firstElementChild!.textContent = String(kmh(sim.speed))
    const { rate, label } = speed.current
    const button = el('time')
    if (button.dataset.rate !== String(rate)) {
      button.dataset.rate = String(rate)
      button.classList.toggle('active', rate !== 1)
      button.title = label + ' · Cycle speed (Space)'
      button.setAttribute('aria-label', 'Cycle speed, currently ' + label)
    }
    const status = [replaying ? 'Replay' : '', rate !== 1 ? label : ''].filter(Boolean).join('  ·  ')
    show('status', status)
    let hint = ''
    if (notice > 0) hint = message
    else if (!sim.started)
      hint = app.classList.contains('touch')
        ? 'Hold Gas to drive'
        : 'W / ↑  Accelerate     A D / ← →  Steer     S / ↓  Brake'
    else if (-sim.pos.z > 65 && -sim.pos.z < 133 && Math.abs(sim.pos.x) < 6) hint = '↖  Jump      |      Pit  ↗'
    show('hint', hint)
  }
  function panel(open: boolean) {
    paused = open
    overlay.hidden = !open
    for (const node of app.querySelectorAll<HTMLElement>('nav, main, #hud, #summary')) node.inert = open
    el('pauseActions').hidden = mode !== 'drive'
    overlay.querySelector('h2')!.textContent = mode === 'drive' ? 'Paused' : 'Controls'
    if (open) {
      rig.drag = false
      release()
      engine.stop()
      haptics.stop()
      el('closePanel').focus()
    } else {
      previous = performance.now()
      ;(document.activeElement as HTMLElement)?.blur()
    }
  }
  function begin(next: Mode, replay = false) {
    release()
    engine.stop()
    haptics.stop()
    panel(false)
    sim.free()
    sim = new Drive()
    car.reset()
    fx.clear()
    rig.reset()
    speed = new GameSpeed()
    replaying = replay
    app.classList.toggle('replay', replay)
    mode = next
    app.dataset.mode = mode
    notice = lag = 0
    if (!replay) {
      tape = []
      firstImpact = 0
    } else {
      // Feed the same 120 Hz inputs, skipping the uneventful approach.
      const start = Math.max(0, firstImpact - 2.6 / dt)
      while (sim.tick < start) sim.step(tape[sim.tick])
      rig.direction.set(0, 0, 1).applyQuaternion(sim.q).setY(0).normalize()
      rig.angle = 0.84
      rig.orbit = Infinity
    }
    if (mode === 'drive') {
      engine.start()
      hud()
    }
    previous = performance.now()
    draw(0)
  }
  function result() {
    mode = 'result'
    app.dataset.mode = mode
    app.classList.remove('replay')
    release()
    engine.stop()
    haptics.stop()
    rig.inspect(sim)
    const damage = Math.round(sim.cage.damage)
    show('verdict', damage >= 90 ? 'Total wreck' : damage >= 55 ? 'Crumpled' : 'Run complete')
    show('report', replaying ? 'Replay complete' : 'Impact report')
    el('stats').replaceChildren()
    for (const [key, value] of [
      ['Damage', damage + '%'],
      ['Impact', kmh(sim.impactSpeed) + ' km/h'],
      ['Parts lost', String(sim.loose.size)],
      ['Drop', Math.round(sim.fall) + ' m'],
    ]) {
      const stat = document.createElement('div'),
        label = document.createElement('small'),
        val = document.createElement('b')
      label.textContent = key
      val.textContent = value
      stat.append(label, val)
      el('stats').append(stat)
    }
  }
  const actions: Record<string, () => void> = {
    start: () => begin('drive'),
    restart: () => begin('drive'),
    retry: () => begin('drive'),
    replay: () => begin('drive', true),
    home: () => begin('title'),
    menu: () => begin('title'),
    help: () => panel(true),
    stop: () => panel(true),
    closePanel: () => panel(false),
    resume: () => panel(false),
    time: () => speed.cycle(),
    view: () => {
      rig.toggle()
      messageFor('Drag to orbit')
    },
    audio: () => {
      engine.toggle()
      icon('audio', engine.muted ? 'silent' : 'sound', engine.muted ? 'Enable sound' : 'Mute sound')
    },
    fullscreen: () => {
      if (document.fullscreenElement) void document.exitFullscreen()
      else
        void document.documentElement.requestFullscreen().catch(() => {
          el('fullscreen').hidden = true
        })
    },
  }
  el('fullscreen').hidden = !document.fullscreenEnabled
  document.addEventListener('fullscreenchange', () =>
    icon(
      'fullscreen',
      document.fullscreenElement ? 'restore' : 'full',
      document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen',
    ),
  )
  for (const [id, action] of Object.entries(actions)) {
    const button = el(id)
    button.addEventListener('click', () => {
      button.blur()
      action()
    })
    haptics.button(button)
  }
  for (const pad of pads) {
    pad.addEventListener('pointerdown', (e) => {
      pad.setPointerCapture(e.pointerId)
      touches.set(e.pointerId, pad.dataset.key!)
      pad.classList.add('pressed')
    })
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId)
      pad.classList.remove('pressed')
    }
    pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = up
  }
  let originX = 0,
    originY = 0
  canvas.onpointerdown = (e) => {
    if (mode === 'title' || paused) return
    originX = e.clientX
    originY = e.clientY
    canvas.setPointerCapture(e.pointerId)
    rig.drag = true
  }
  canvas.onpointermove = (e) => {
    if (!rig.drag) return
    rig.angle -= (e.clientX - originX) * 0.009
    rig.height = clamp(rig.height + (e.clientY - originY) * 0.006, 0.04, 1.29)
    originX = e.clientX
    originY = e.clientY
    rig.orbit = 2.7
    if (mode === 'result') draw(0)
  }
  canvas.onlostpointercapture = () => {
    rig.drag = false
  }
  canvas.onwheel = (e) => {
    if (mode === 'title') return
    rig.zoom = clamp(rig.zoom + e.deltaY * 0.00085, 0.65, 1.65)
    if (mode === 'result') draw(0)
  }
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return
    const k = e.code
    if (k === 'Escape' || k === 'KeyP') {
      if (paused || mode === 'drive') panel(!paused)
      else if (mode === 'result') begin('title')
      return
    }
    if (paused) return
    if ((k === 'Space' || k === 'Enter') && e.target instanceof HTMLButtonElement) return
    if (k === 'KeyM') actions.audio()
    if (k === 'KeyF' && document.fullscreenEnabled) actions.fullscreen()
    if (mode !== 'drive' && ['Enter', 'KeyW', 'ArrowUp', 'Space', 'KeyR'].includes(k)) {
      e.preventDefault()
      begin('drive')
    } else if (mode === 'drive') {
      if (k === 'KeyR') actions.restart()
      if (k === 'Space') {
        e.preventDefault()
        actions.time()
      }
      if (k === 'KeyC') actions.view()
    }
    keys.add(k)
  })
  addEventListener('keyup', (e) => keys.delete(e.code))
  const stop = () => {
    release()
    rig.drag = false
    if (mode === 'drive' && !paused) panel(true)
  }
  addEventListener('blur', stop)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
  })
  function animate(now: number) {
    requestAnimationFrame(animate)
    if (paused || mode !== 'drive') return
    const d = clamp((now - previous) / 1000, 0, 0.1)
    previous = now
    speed.advance(d)
    notice -= d
    const input = controls(),
      rate = speed.current.rate
    // Don't record minutes of idling before the first control input.
    if (!replaying && !sim.tick && !input.gas && !input.steer && !input.brake) {
      engine.update(sim, 0, rate)
      hud()
      draw(d)
      return
    }
    lag += d * rate
    let steps = 0
    while (lag >= dt) {
      const cmd = replaying ? tape[sim.tick] : input
      if (!cmd) {
        result()
        break
      }
      if (!replaying) tape.push(cmd)
      activeGas = cmd.gas
      const partsBefore = sim.loose.size
      const hit = sim.step(cmd)
      steps++
      lag -= dt
      if (hit) {
        if (!replaying && !firstImpact) firstImpact = sim.tick
        const { fragments, glass } = car.deform(sim.cage, sim.tick)
        car.update(sim, scene)
        fx.impact(sim, hit, fragments)
        rig.shake = clamp(hit.delta * 0.012, 0, 0.32)
        if (hit.delta > 8 && !rig.reduced) speed.impact()
        const lost = [...sim.loose.keys()].slice(partsBefore)
        messageFor(
          lost.length === 1 ? partNames[lost[0]] + ' torn off' : hit.source + '  ·  ' + kmh(hit.speed) + ' km/h',
        )
        engine.hit(hit, glass, lost.length, speed.current.rate)
        haptics.play(hit.delta > 12 ? [135, 48, 89, 31, 50] : [45])
      }
      if (sim.ended || (replaying && sim.tick >= tape.length)) {
        result()
        break
      }
    }
    fx.update(steps * dt, sim)
    if (app.dataset.mode === 'drive') {
      engine.update(sim, activeGas, rate)
      hud()
    }
    draw(d)
    frames++
    elapsed += d
    if (elapsed > 2.4) {
      if (frames / elapsed < 35 && quality > 0.56) {
        quality *= 0.81
        size()
      }
      elapsed = frames = 0
    }
  }
  new ResizeObserver(size).observe(canvas)
  size()
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    stop()
    splash.classList.remove('done')
    splash.textContent = 'Graphics interrupted. Reload to restart Crumpled.'
  })
  splash.classList.add('done')
  requestAnimationFrame(animate)
}
init().catch((e) => {
  console.error(e)
  splash.textContent = 'Crumpled could not start. Check WebGL 2 and reload. ' + e.message
})
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js')
