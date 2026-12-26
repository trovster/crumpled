import * as T from 'three'
import { V, paint, mesh, box, cyl, tube, surface, batch, texture } from './mesh.ts'
import { hubs, parts, limit, type Cage } from './damage.ts'
import { type Drive, vec, quat } from './physics.ts'
import { Pane } from './glass.ts'
import { clamp } from './road.ts'

const gold = paint(0xffad10, 0.44, 0.245)
const bright = paint(0xffc43e, 0.42, 0.23)
const chrome = paint(0xd5d9db, 0.93, 0.19)
const alloy = paint(0x696b69, 0.8, 0.32)
const dark = paint(0x16171a, 0.36, 0.41)
const black = paint(0x07080a, 0.02, 0.78)
const rubber = paint(0x151518, 0.03, 0.87)
const leather = paint(0x241e1d, 0, 0.78)
const red = paint(0xbb1b09, 0.37, 0.26)
const orange = paint(0xff6507, 0.2, 0.23)
const windowGlass = paint(0x26333b, 0.53, 0.11)
windowGlass.name = 'Glass'
windowGlass.transparent = true
windowGlass.opacity = 0.72
windowGlass.depthWrite = false
const headlamp = paint(0xe6dec3, 0.46, 0.13)
headlamp.emissive.set(0x534b36)
const tau = 2 * Math.PI
const sides = [-1, 1]

function wheel() {
  const g = new T.Group()
  const profile = [
    [0.205, -0.114],
    [0.26, -0.127],
    [0.303, -0.121],
    [0.329, -0.099],
    [0.34, -0.075],
    [0.34, 0.075],
    [0.329, 0.099],
    [0.303, 0.121],
    [0.26, 0.127],
    [0.205, 0.114],
    [0.205, -0.114],
  ]
  mesh(
    g,
    new T.LatheGeometry(
      profile.map(([a, b]) => new T.Vector2(a, b)),
      56,
    ),
    rubber,
  ).rotation.z = Math.PI / 2
  for (const x of [-0.074, -0.032, 0.032, 0.074]) cyl(g, black, x, 0, 0, 0.341, 0.009)
  cyl(g, alloy, 0, 0, 0, 0.205, 0.21)
  for (const s of sides) {
    for (const r of [0.207, 0.22, 0.263, 0.299]) {
      mesh(
        g,
        new T.TorusGeometry(r, r < 0.25 ? 0.008 : 0.002, 6, 52),
        r < 0.25 ? chrome : rubber,
        s * (r < 0.25 ? 0.117 : 0.124),
      ).rotation.y = Math.PI / 2
    }
    cyl(g, black, s * 0.107, 0, 0, 0.194, 0.014)
    cyl(g, alloy, s * 0.114, 0, 0, 0.137, 0.006)
    cyl(g, dark, s * 0.119, 0, 0, 0.078, 0.032)
    cyl(g, chrome, s * 0.141, 0, 0, 0.041, 0.023)
    cyl(g, red, s * 0.154, 0, 0, 0.031, 0.005)
    for (let j = 0; j < 8; j++) {
      const a = (tau * j) / 8,
        c = Math.cos(a),
        sn = Math.sin(a)
      const spoke = box(g, dark, s * 0.12, 0.133 * c, 0.133 * sn, 0.026, 0.13, 0.048)
      spoke.rotation.x = a
      box(g, alloy, s * 0.136, 0.138 * c, 0.138 * sn, 0.005, 0.113, 0.031).rotation.x = a
      if (j % 2 === 0) cyl(g, chrome, s * 0.14, 0.057 * c, 0.057 * sn, 0.011, 0.023, 'x', 6)
      for (const d of [0, 0.26, 0.52])
        cyl(g, chrome, s * 0.123, 0.197 * Math.cos(a + d), 0.197 * Math.sin(a + d), 0.004, 0.012, 'x', 6)
    }
  }
  batch(g)
  return g
}
function badge(label: string, fg: string, bg: string, weight = 700) {
  const map = texture(512, 144, (c) => {
    c.fillStyle = bg
    c.fillRect(0, 0, 512, 144)
    c.fillStyle = fg
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'italic ' + weight + ' 114px Arial'
    c.fillText(label, 256, 80, 474)
  })
  return new T.MeshStandardMaterial({ map, roughness: 0.45, metalness: 0.23 })
}
function model() {
  const g = new T.Group(),
    hood = new T.Group(),
    doors = [new T.Group(), new T.Group()],
    bumpers = [new T.Group(), new T.Group()],
    boot = new T.Group(),
    mirrors = [new T.Group(), new T.Group()]
  const height = (z: number) => 0.932 - 0.093 * clamp(-z - 1.35) - 0.04 * clamp(z - 1.55)
  const width = (z: number) => 0.89 - 0.087 * clamp((Math.abs(z) - 1.83) / 0.45) ** 1.5
  const sideAt = (s: number, z: number, y: number) =>
    s * (width(z) + 0.023 * Math.sin((y - 0.2) * 4.4) - 0.055 * clamp((y - 0.795) / 0.126))
  const plate = badge('240K GT', '#ffcb54', '#0c1014')
  const script = badge('DATSUN', '#eef1ed', '#101315')
  const gt = badge('GT', '#f5efe1', '#b21c09')
  function label(mat: T.Material, w: number, h: number, x: number, y: number, z: number, yaw = 0, parent = g) {
    mesh(parent, new T.PlaneGeometry(w, h, 6, 2), mat, x, y, z).rotation.y = yaw
  }
  // Floorpan, sill, transmission, sump, exhaust and a straight-six under the bonnet.
  box(g, black, 0, 0.41, 0, 1.41, 0.42, 4.29, 8)
  box(g, black, 0, 0.57, 0, 1.61, 0.45, 1.76, 5)
  box(g, alloy, 0, 0.224, -0.21, 0.48, 0.095, 2.61, 5)
  tube(g, alloy, 0.043, [
    new V(0.23, 0.26, -1.62),
    new V(0.26, 0.2, 0),
    new V(0.58, 0.21, 1.82),
    new V(0.62, 0.25, 2.38),
  ])
  cyl(g, chrome, 0.62, 0.25, 2.23, 0.066, 0.32, 'z')
  cyl(g, black, 0.62, 0.25, 2.393, 0.055, 0.006, 'z')
  box(g, alloy, 0, 0.658, -1.43, 0.6, 0.28, 1.1, 5)
  box(g, red, 0, 0.798, -1.45, 0.29, 0.064, 0.94, 4)
  for (let i = 0; i < 6; i++) {
    const z = -1.08 - i * 0.135
    tube(g, chrome, 0.033, [new V(0.05, 0.79, z), new V(0.26, 0.812, z), new V(0.37, 0.68, z), new V(0.39, 0.58, z)])
    cyl(g, dark, -0.19, 0.795, z, 0.045, 0.1, 'y')
  }
  // Ribbed floor, prop shaft, gearbox, differential and transversely mounted tank.
  for (const s of sides) {
    for (let j = 0; j < 4; j++) box(g, dark, s * (0.27 + j * 0.053), 0.199, -0.12, 0.024, 0.021, 1.81, 3)
    box(g, alloy, s * 0.5, 0.183, -0.92, 0.52, 0.059, 0.09, 2)
    box(g, dark, s * 0.545, 0.186, 0.85, 0.32, 0.073, 0.39, 2)
    tube(g, alloy, 0.036, [new V(s * 0.17, 0.162, 1.29), new V(s * 0.38, 0.169, 1.31), new V(s * 0.72, 0.318, 1.31)])
  }
  cyl(g, dark, 0, 0.154, 0.39, 0.048, 1.67, 'z')
  cyl(g, alloy, 0, 0.166, -0.529, 0.126, 0.386, 'z', 10)
  for (let i = 0; i < 6; i++) cyl(g, dark, 0, 0.166, -0.64 + i * 0.05, 0.135, 0.012, 'z', 10)
  cyl(g, dark, 0, 0.157, 1.304, 0.127, 0.286, 'x', 14)
  box(g, alloy, -0.159, 0.173, 1.785, 0.908, 0.116, 0.497, 3)
  for (const x of [-0.442, 0.139]) box(g, black, x, 0.114, 1.786, 0.047, 0.018, 0.497)
  // Exposed radiator core, fan shroud, battery, leads and longitudinal chassis rails.
  box(g, dark, 0, 0.643, -2.063, 1.12, 0.34, 0.105, 4)
  for (let i = -14; i <= 14; i++) box(g, alloy, i * 0.034, 0.68, -2.124, 0.013, 0.235, 0.028)
  box(g, alloy, 0, 0.82, -2.06, 1.13, 0.041, 0.11, 4)
  cyl(g, chrome, 0.33, 0.853, -2.06, 0.045, 0.03, 'y')
  box(g, black, -0.505, 0.696, -1.12, 0.24, 0.22, 0.31, 2)
  for (const s of sides) {
    cyl(g, s < 0 ? red : alloy, -0.51, 0.824, -1.12 + s * 0.109, 0.027, 0.035, 'y')
    box(g, alloy, s * 0.51, 0.235, -0.04, 0.102, 0.12, 4.24, 6)
    for (const z of [-1.31, 1.31]) {
      // Keep the hub, brake disc, studs, damper and coils when the rim comes off.
      cyl(g, alloy, s * 0.584, 0.34, z, 0.071, 0.43)
      cyl(g, dark, s * 0.742, 0.34, z, 0.165, 0.046)
      cyl(g, alloy, s * 0.772, 0.34, z, 0.153, 0.019)
      cyl(g, dark, s * 0.79, 0.34, z, 0.077, 0.031)
      box(g, red, s * 0.775, 0.37, z + 0.113, 0.068, 0.13, 0.054, 2)
      for (let i = 0; i < 5; i++)
        cyl(
          g,
          chrome,
          s * 0.816,
          0.34 + 0.055 * Math.cos((tau * i) / 5),
          z + 0.055 * Math.sin((tau * i) / 5),
          0.01,
          0.05,
          'x',
          8,
        )
      cyl(g, chrome, s * 0.726, 0.53, z, 0.024, 0.36, 'y')
      for (let j = 0; j < 6; j++)
        mesh(g, new T.TorusGeometry(0.061, 0.009, 5, 12), dark, s * 0.728, 0.445 + j * 0.04, z).rotation.x =
          Math.PI / 2
    }
  }
  tube(g, black, 0.026, [new V(0.24, 0.765, -1.71), new V(0.45, 0.83, -1.87), new V(0.48, 0.777, -2.06)])
  for (let i = 0; i < 6; i++)
    tube(g, black, 0.008, [
      new V(-0.074, 0.831, -1.075 - i * 0.136),
      new V(-0.27, 0.845, -1.125 - i * 0.117),
      new V(-0.315, 0.72, -1.75),
    ])
  // Curved bonnet, two raised swages and the deck lid.
  const bonnet = (u: number, v: number) => {
    const z = -2.24 + 1.44 * v,
      t = u * 2 - 1
    return new V(
      t * (width(z) - 0.148),
      height(z) + 0.032 * (1 - t * t) + 0.027 * clamp((0.49 - Math.abs(t)) * 11) * v,
      z,
    )
  }
  surface(hood, gold, 52, 56, bonnet)
  surface(
    boot,
    gold,
    48,
    20,
    (u, v) => new V((u * 2 - 1) * 0.83, height(v * 0.64 + 1.6) + 0.023 * Math.sin(u * Math.PI), v * 0.64 + 1.6),
  )
  box(g, leather, 0, 0.87, 0.987, 1.57, 0.095, 1.28, 6)
  box(g, dark, 0, 0.84, -0.216, 1.55, 0.085, 1.16, 5)
  for (const s of sides) box(g, leather, s * 0.378, 1.015, 0.788, 0.59, 0.27, 0.185, 3).rotation.x = 0.32
  for (const s of sides) {
    const door = doors[s === -1 ? 0 : 1],
      stalk = mirrors[s === -1 ? 0 : 1]
    // Inner door card with window crank and grab handle behind the outer shell.
    box(door, leather, s * 0.842, 0.55, -0.108, 0.056, 0.525, 1.258, 5)
    box(door, black, s * 0.824, 0.829, -0.108, 0.046, 0.151, 1.253, 4)
    box(door, dark, s * 0.791, 0.596, -0.099, 0.061, 0.073, 0.47, 2)
    box(door, chrome, s * 0.781, 0.71, -0.458, 0.025, 0.024, 0.171)
    cyl(door, black, s * 0.765, 0.71, -0.53, 0.021, 0.046)
    for (let j = 0; j < 6; j++) box(door, dark, s * 0.81, 0.344 + j * 0.029, -0.117, 0.012, 0.008, 1.137, 2)
    // Side panels are cut around each wheel. Inner returns keep the arches dark.
    for (const [start, end, panel] of [
      [-2.25, -0.783, g],
      [-0.78, 0.559, door],
      [0.562, 2.25, g],
    ] as const) {
      surface(panel, gold, 58, 24, (u, v) => {
        const z = start + (end - start) * u,
          dist = Math.abs(Math.abs(z) - 1.31)
        const low =
          dist < 0.397 ? 0.34 + Math.sqrt(0.397 ** 2 - dist ** 2) : 0.236 + 0.115 * clamp((Math.abs(z) - 1.85) / 0.4)
        const y = low + v * (height(z) - low)
        return new V(sideAt(s, z, y), y, z)
      })
      surface(panel, gold, 32, 6, (u, v) => {
        const z = start + (end - start) * u,
          y = height(z)
        return new V(
          T.MathUtils.lerp(sideAt(s, z, y), s * (width(z) - 0.15), v),
          y + 0.019 * Math.sin(v * Math.PI),
          z,
        )
      })
      for (const [y, h, m] of [
        [0.79, 0.012, bright],
        [0.735, 0.009, dark],
        [0.692, 0.046, dark],
        [0.66, 0.007, dark],
      ] as const)
        surface(panel, m, 54, 1, (u, v) => {
          const z = start + (end - start) * u,
            yy = y + v * h
          return new V(sideAt(s, z, yy) + s * 0.004, yy, z)
        })
    }
    box(g, dark, 0.881 * s, 0.238, -0.062, 0.056, 0.05, 1.79, 5)
    box(g, chrome, 0.911 * s, 0.257, -0.062, 0.012, 0.021, 1.8, 4)
    for (const z of [-0.782, 0.56])
      tube(
        door,
        black,
        0.004,
        [0.277, 0.51, 0.748, 0.9].map((y) => new V(sideAt(s, z, y) + s * 0.002, y, z)),
      )
    box(door, dark, s * 0.907, 0.814, 0.38, 0.016, 0.052, 0.164)
    box(door, chrome, s * 0.925, 0.829, 0.38, 0.031, 0.024, 0.181)
    for (const z of [-1.31, 1.31]) {
      const arch = (u: number, v: number) => {
        const a = -0.18 + u * (Math.PI + 0.36),
          r = 0.394 + v * 0.065
        return new V(s * (0.906 + 0.068 * (1 - v)), 0.34 + r * Math.sin(a), z + r * Math.cos(a))
      }
      surface(g, dark, 40, 4, arch)
      surface(g, black, 40, 2, (u, v) => arch(u, 0).setX(s * (0.97 - v * 0.28)))
      for (let j = 0; j < 9; j++) {
        const pos = arch(0.06 + j * 0.11, 0.67)
        cyl(g, alloy, s * 0.932, pos.y, pos.z, 0.008, 0.013, 'x', 8)
      }
    }
    // Fender mirrors and side marker.
    tube(stalk, dark, 0.018, [
      new V(s * 0.775, 0.928, -1.54),
      new V(s * 0.81, 1.012, -1.57),
      new V(s * 0.864, 1.06, -1.56),
    ])
    const mirror = mesh(stalk, new T.SphereGeometry(0.084, 20, 12), dark, s * 0.884, 1.075, -1.56)
    mirror.scale.set(1, 0.75, 1.28)
    cyl(stalk, chrome, s * 0.884, 1.075, -1.48, 0.053, 0.012, 'z')
    box(g, chrome, s * 0.888, 0.617, -2.024, 0.016, 0.077, 0.151)
    box(g, orange, s * 0.901, 0.617, -2.024, 0.018, 0.056, 0.127)
    label(gt, 0.103, 0.049, s * 0.915, 0.587, -0.85, (s * Math.PI) / 2)
    label(script, 0.212, 0.048, s * 0.9, 0.793, 1.952, (s * Math.PI) / 2)
    // Door glass, C-pillar, polished window frames and quarter vent.
    const shape = (u: number, v: number) => {
      const z = T.MathUtils.lerp(-0.775 + v * 0.57, 1.65 - v * 0.91, u)
      return new V(s * (0.809 - 0.177 * v + 0.019 * Math.sin(v * Math.PI)), 0.923 + v * 0.408, z)
    }
    surface(g, gold, 14, 12, (u, v) => shape(0.706 + 0.294 * u, v))
    // The movable glass leaves with the door. Rear quarter glass stays with the shell.
    const split = (v: number) => (0.56 - (-0.775 + v * 0.57)) / (2.425 - v * 1.48)
    surface(door, windowGlass.clone(), 32, 15, (u, v) => shape(split(v) * u, v))
    surface(g, windowGlass.clone(), 12, 15, (u, v) => shape(T.MathUtils.lerp(split(v), 0.709, u), v))
    for (const [fn, r, m] of [
      [(u: number) => shape(0, u), 0.03, gold],
      [(u: number) => shape(1, u), 0.023, gold],
      [(u: number) => shape(0.709, u), 0.015, chrome],
      [(u: number) => shape(0, u), 0.012, chrome],
      [(u: number) => shape(u, 1), 0.015, chrome],
      [(u: number) => shape(u, 0), 0.015, chrome],
    ] as const)
      tube(
        g,
        m,
        r,
        Array.from({ length: 10 }, (_, i) => fn(i / 9)),
      )
    tube(g, chrome, 0.012, [shape(split(0), 0), shape(split(0.51), 0.51), shape(split(1), 1)])
    cyl(g, chrome, s * 0.749, 1.118, 1.005, 0.071, 0.039)
    cyl(g, dark, s * 0.77, 1.118, 1.005, 0.059, 0.016)
    for (let j = -2; j < 3; j++) box(g, alloy, s * 0.78, 1.118 + 0.015 * j, 1.005, 0.009, 0.008, 0.086)
    box(g, leather, s * 0.38, 1.02, 0.29, 0.435, 0.54, 0.128, 3).rotation.x = 0.17
    box(g, leather, s * 0.38, 1.232, 0.29, 0.306, 0.15, 0.137, 3)
  }
  box(g, dark, 0, 0.914, -0.578, 1.46, 0.139, 0.352, 6)
  mesh(g, new T.TorusGeometry(0.163, 0.015, 8, 32), dark, 0.381, 1.012, -0.363).rotation.x = -0.51
  for (const s of sides) {
    const windshield = (u: number, v: number) => {
      const a = u * 2 - 1
      return new V(
        a * (0.807 - 0.174 * v),
        0.921 + v * 0.415 + 0.022 * (1 - a * a),
        s < 0 ? -0.775 + v * 0.57 - 0.05 * (1 - a * a) : 1.65 - v * 0.91 + 0.02 * (1 - a * a),
      )
    }
    surface(g, windowGlass.clone(), 44, 22, windshield)
    for (const v of [0, 1])
      tube(
        g,
        chrome,
        0.016,
        Array.from({ length: 12 }, (_, i) => windshield(i / 11, v)),
      )
    if (s < 0)
      for (const u of [0.035, 0.49])
        tube(g, dark, 0.009, [windshield(u, 0.094), windshield(u + 0.197, 0.084), windshield(u + 0.403, 0.05)])
    else
      for (let j = 0; j < 8; j++)
        box(g, dark, 0, 0.971 + j * 0.047, 1.668 - j * 0.104, 1.48 - j * 0.048, 0.019, 0.129, 4).rotation.x = 0.176
  }
  surface(
    g,
    gold,
    48,
    36,
    (u, v) =>
      new V(
        (u * 2 - 1) * 0.647,
        1.332 + 0.035 * Math.sin(u * Math.PI) + 0.028 * Math.sin(v * Math.PI),
        -0.222 + v * 0.992,
      ),
  )
  // Quad headlamps, ribbed grille, twin round lamps at each side of the tail panel.
  for (const s of sides) {
    const front = s < 0,
      bumper = bumpers[front ? 0 : 1]
    box(g, gold, 0, 0.61, s * 2.223, 1.636, 0.496, 0.074, 8)
    box(g, chrome, 0, 0.704, s * 2.268, 1.635, 0.313, 0.04, 6)
    box(g, black, 0, 0.704, s * 2.293, 1.598, 0.285, 0.035, 6)
    box(bumper, chrome, 0, 0.458, s * 2.309, 1.754, 0.096, 0.132, 8)
    box(bumper, dark, 0, 0.451, s * 2.379, 1.685, 0.027, 0.013, 6)
    box(bumper, black, 0, 0.432, s * 2.391, 0.486, 0.153, 0.029, 3)
    label(plate, 0.45, 0.13, 0, 0.436, s * 2.409, front ? Math.PI : 0, bumper)
    for (const b of sides) {
      box(bumper, chrome, b * 0.845, 0.458, s * 2.165, 0.082, 0.096, 0.343, 4)
      box(g, orange, b * 0.627, 0.355, s * 2.278, 0.207, 0.066, 0.051, 3)
      for (const x of [0.446, 0.687]) {
        cyl(g, alloy, b * x, 0.705, s * 2.317, 0.122, 0.035, 'z')
        cyl(g, chrome, b * x, 0.705, s * 2.337, 0.105, 0.014, 'z')
        cyl(g, black, b * x, 0.705, s * 2.346, 0.094, 0.008, 'z')
        cyl(g, alloy, b * x, 0.705, s * 2.351, 0.027, 0.012, 'z')
        const lens = (front ? headlamp : red).clone()
        lens.name = 'Lens'
        cyl(g, lens, b * x, 0.705, s * 2.353, 0.093, 0.018, 'z')
        if (front) {
          for (let j = -4; j <= 4; j++)
            box(g, lens, b * x + j * 0.018, 0.705, -2.364, 0.003, 0.156 - Math.abs(j) * 0.013, 0.003)
        } else {
          cyl(g, lens, b * x, 0.705, 2.369, 0.062, 0.01, 'z')
          cyl(g, lens, b * x, 0.705, 2.376, 0.051, 0.01, 'z')
        }
      }
    }
    if (front) {
      for (let j = 0; j < 8; j++) box(g, alloy, 0, 0.59 + j * 0.032, -2.32, 0.635, 0.009, 0.018, 3)
      label(gt, 0.098, 0.067, 0.187, 0.706, -2.342, Math.PI)
      box(g, dark, 0, 0.29, -2.245, 1.69, 0.09, 0.12, 5).rotation.x = 0.29
    } else {
      label(script, 0.389, 0.083, 0, 0.72, 2.318)
      box(boot, dark, 0, 0.962, 2.209, 1.72, 0.067, 0.137, 5).rotation.x = -0.29
    }
  }
  const groups = [g, hood, ...doors, ...bumpers, boot, ...mirrors]
  for (const group of groups) batch(group, new V(0, -0.54, 0))
  return { groups, wheels: hubs.map(() => wheel()) }
}

// Abrasion follows the original panel coordinates. The surface carries its
// scratch marks along when a second impact folds it in another direction.
function scuffedPaint(material: T.MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec3 factory; varying vec3 panel; varying float wear;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        panel = factory;
        wear = length(position - factory);
      `,
      )
    shader.fragmentShader =
      'varying vec3 panel; varying float wear;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        vec2 st = vec2(panel.z + panel.x*.32, panel.y + panel.x*.41 + .074*panel.z);
        vec2 grain = st*vec2(22.,340.);
        float flake = fract(sin(dot(floor(grain),vec2(12.99,78.23)))*43758.54);
        float chip = fract(sin(dot(floor(st*143.),vec2(41.6,18.13)))*15431.);
        float strain = length(dFdx(panel))+length(dFdy(panel));
        float fold = (abs(dFdx(wear))+abs(dFdy(wear)))/max(.0001,strain);
        float scuff = smoothstep(.045,.33,wear);
        float cut = scuff*max(smoothstep(.90,.98,flake),smoothstep(.68,1.12,fold+.22*chip));
        vec3 steel = mix(vec3(.045,.046,.05),vec3(.56,.58,.6),smoothstep(.45,.94,chip));
        diffuseColor.rgb=mix(diffuseColor.rgb,steel,cut);
      `,
      )
  }
}
export class Car {
  root = new T.Group()
  body = model()
  surfaces: { obj: T.Mesh; original: Float32Array; part: number; pane?: Pane; target?: Float32Array }[] = []
  pivots = parts.map((p) => p.clone())
  lastStrike = -Infinity
  blend = 1
  constructor(scene: T.Scene) {
    scene.add(this.root)
    const { groups, wheels } = this.body
    for (const [i, group] of groups.entries()) {
      this.root.add(group)
      for (const child of group.children) {
        const obj = child as T.Mesh
        const geom = obj.geometry
        const pane = (obj.material as T.Material).name === 'Glass' ? new Pane(obj) : undefined
        this.surfaces.push({
          obj,
          pane,
          original: Float32Array.from(geom.attributes.position.array),
          part: i ? i + 3 : -1,
        })
        if ([gold, bright, dark, chrome].includes(obj.material as T.MeshStandardMaterial)) {
          const mat = (obj.material as T.MeshStandardMaterial).clone()
          if (obj.material === gold || obj.material === bright) {
            scuffedPaint(mat)
            geom.setAttribute('factory', geom.attributes.position.clone())
          }
          mat.vertexColors = true
          obj.material = mat
          geom.setAttribute(
            'color',
            new T.BufferAttribute(new Float32Array(geom.attributes.position.count * 3).fill(1), 3),
          )
        }
      }
    }
    for (const wheel of wheels) this.root.add(wheel)
  }
  deform(cage?: Cage, tick?: number) {
    const p = new V(),
      d = new V(),
      fragments: T.Vector3[] = []
    let glass = 0
    const hit = cage?.hits.at(-1)
    this.lastStrike = tick ?? -Infinity
    this.blend = tick === undefined ? 1 : 0
    const bounds = parts.map(() => new T.Box3())
    for (const surface of this.surfaces) {
      const { obj, original, part, pane } = surface
      if (obj.parent?.parent !== this.root) continue
      const g = obj.geometry,
        pos = g.attributes.position,
        col = g.attributes.color
      const lens = (obj.material as T.Material).name === 'Lens'
      const leaving = cage && part >= 4 && cage.mounts[part] >= limit(part)
      const animate = tick !== undefined && !pane && !lens && !leaving
      const target = (surface.target = animate ? new Float32Array(original.length) : undefined)
      let peak = 0
      for (let i = 0; i < pos.count; i++) {
        p.fromArray(original, i * 3)
        if (!cage) d.set(0, 0, 0)
        else cage.sample(p, d)
        const displacement = d.length()
        peak = Math.max(peak, displacement)
        if (col) {
          const scrape = clamp(displacement * 3.2)
          const shade = 1 - scrape * (0.28 + 0.16 * Math.sin(p.z * 64 + p.y * 143 + p.x * 36))
          col.setXYZ(i, shade, shade, shade + scrape * 0.06)
        }
        p.add(d)
        if (leaving) bounds[part].expandByPoint(p)
        if (target) p.toArray(target, i * 3)
        else pos.setXYZ(i, p.x, p.y, p.z)
      }
      if (pane) {
        if (!hit) pane.reset()
        else {
          const burst = pane.strike(hit, original)
          if (burst) {
            fragments.push(burst)
            glass++
          }
        }
      }
      if (lens) {
        if (!cage) obj.visible = true
        else if (obj.visible && peak > 0.115) {
          obj.visible = false
          fragments.push(p.clone())
          glass += 0.22
        }
      }
      if (col) col.needsUpdate = true
      if (!target) {
        pos.needsUpdate = true
        g.computeVertexNormals()
        g.computeBoundingSphere()
      }
    }
    // Keep the centre of a torn and folded assembly on its own rigid body.
    bounds.forEach((box, i) => {
      if (!box.isEmpty()) box.getCenter(this.pivots[i])
    })
    return { fragments, glass }
  }
  // Ease into each new plastic deformation over ten physics ticks. A new hit
  // can interrupt a fold without snapping the geometry back to its rest pose.
  private fold(tick: number) {
    if (this.blend === 1) return
    const next = 1 - (1 - clamp((tick - this.lastStrike + 1) / 10)) ** 3
    if (next === this.blend) return
    const mix = (next - this.blend) / (1 - this.blend)
    this.blend = next
    for (const { obj, target } of this.surfaces) {
      if (!target || obj.parent?.parent !== this.root) continue
      const g = obj.geometry,
        pos = g.attributes.position
      for (let j = 0; j < target.length; j++) pos.array[j] += (target[j] - pos.array[j]) * mix
      pos.needsUpdate = true
      g.computeVertexNormals()
      if (next === 1) g.computeBoundingSphere()
    }
  }
  reset() {
    for (const group of [...this.body.groups, ...this.body.wheels]) {
      this.root.add(group)
      group.position.setScalar(0)
      group.quaternion.identity()
    }
    this.deform()
  }
  update(sim: Drive, scene: T.Scene) {
    this.fold(sim.tick)
    this.root.position.copy(sim.pos)
    this.root.quaternion.copy(sim.q)
    const assemblies = [...this.body.wheels, ...this.body.groups.slice(1)]
    assemblies.forEach((group, i) => {
      const part = sim.loose.get(i)
      if (part) {
        if (group.parent !== scene) scene.add(group)
        group.quaternion.copy(quat(part.rotation()))
        group.position.copy(vec(part.translation()))
        if (i >= 4) group.position.sub(this.pivots[i].clone().applyQuaternion(group.quaternion))
      } else if (i < 4) {
        const strain = sim.cage.mounts[i]
        group.position.copy(hubs[i]).addScaledVector(sim.cage.sample(hubs[i], new V()), 0.38)
        group.position.y += sim.springs[i]
        group.rotation.set(
          sim.rotation[i],
          i < 2 ? sim.steering : 0,
          strain * (Math.sign(hubs[i].x) * 0.51 + Math.sin(sim.rotation[i]) * 0.25),
          'YZX',
        )
      } else if (i <= 9) {
        // A failed latch lets a panel swing around its remaining hinge.
        const age = (sim.tick - this.lastStrike) / 120
        const flex = Number.isFinite(age) ? Math.exp(-age * 2.4) * Math.sin(age * 18) : 0
        const strain = clamp((sim.cage.mounts[i] / limit(i) - 0.29) / 0.71)
        const open = strain * (0.53 + flex * 0.41 + Math.min(0.27, sim.speed * 0.007))
        const pivot = parts[i].clone()
        if (i === 4 || i === 9) {
          pivot.z = i === 4 ? -0.8 : 1.6
          group.rotation.x = i === 4 ? open : -open
        } else if (i === 5 || i === 6) {
          pivot.z = -0.78
          group.rotation.y = Math.sign(pivot.x) * open
        } else {
          pivot.x = 0.77
          group.rotation.z = open * 0.23
        }
        group.position.copy(pivot).sub(pivot.applyQuaternion(group.quaternion))
      }
    })
  }
}
