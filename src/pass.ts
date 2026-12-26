import * as T from 'three'
import { V, mesh, box, cyl, paint, texture, batch, surface } from './mesh.ts'
import { hills, random, clamp, slabs, trees, rocks, rails, ramp, ground, hole, wall, lip } from './road.ts'

const rand = random(720)
const tau = 2 * Math.PI
const sunDirection = new V(-0.36, 0.63, -0.73).normalize()
function grain(road: boolean) {
  const size = 1024
  const map = texture(size, size, (c) => {
    const data = c.createImageData(size, size)
    const noise = Array.from({ length: 8 }, (_, j) => Float32Array.from({ length: 4 ** (j + 1) }, () => rand() - 0.5))
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        let n = 0
        for (let j = 0; j < 8; j++) {
          const s = 2 ** (j + 1),
            u = (x * s) / size,
            v = (y * s) / size,
            i = Math.floor(u),
            l = Math.floor(v),
            a = u - i,
            b = v - l
          const f = noise[j],
            i1 = (i + 1) % s,
            l1 = (l + 1) % s
          n +=
            ((f[i + l * s] * (1 - a) + f[i1 + l * s] * a) * (1 - b) +
              (f[i + l1 * s] * (1 - a) + f[i1 + l1 * s] * a) * b) *
            (road ? 9 : 26)
        }
        const grit = (rand() - 0.5) * (road ? 64 : 47)
        const h = (road ? 95 : 139) + grit + n
        const i = (x + y * size) * 4
        data.data.set([h + 3, h, h - (road ? 0 : 13), 255], i)
      }
    c.putImageData(data, 0, 0)
    if (road)
      for (let j = 0; j < 32; j++) {
        let x = rand() * size,
          y = rand() * size
        const a = rand() * tau
        c.strokeStyle = 'rgba(14,14,16,.38)'
        c.lineWidth = rand() * 1.7
        c.beginPath()
        c.moveTo(x, y)
        for (let i = 0; i < 19; i++)
          c.lineTo((x += Math.cos(a) * 6 + rand() * 10 - 5), (y += Math.sin(a) * 6 + rand() * 10 - 5))
        c.stroke()
      }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

function atmosphere(scene: T.Scene) {
  scene.fog = new T.FogExp2(0xf3ddbf, 0.00264)
  const sky = new T.Mesh(
    new T.SphereGeometry(840, 48, 28),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { sun: { value: sunDirection } },
      vertexShader: `varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `varying vec3 dir;uniform vec3 sun;
    float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    float noise(vec2 p){
      vec2 f=fract(p);f=f*f*(3.-2.*f);vec2 i=floor(p);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    void main(){
      vec3 d=normalize(dir);
      vec3 color=mix(vec3(1.,.834,.583),vec3(.122,.362,.615),smoothstep(-.06,.52,d.y));
      vec2 uv=d.xz/max(.01,d.y)*vec2(1.2,3.);
      float clouds=noise(uv)*.48+noise(uv*2.2)*.28+noise(uv*5.)*.14+noise(uv*11.)*.1;
      color=mix(color,vec3(1.,.92,.8),smoothstep(.5,.8,clouds)*smoothstep(.04,.3,d.y)*.65);
      float s=max(dot(d,sun),0.);
      color+=vec3(1.,.84,.57)*(.38*pow(s,6.)+1.1*pow(s,58.)+4.*pow(s,1500.));
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`,
    }),
  )
  sky.renderOrder = -10
  scene.add(sky)
  const env = texture(1024, 512, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, 512)
    for (const [offset, color] of [
      [0, '#85b4db'],
      [0.39, '#f6faff'],
      [0.49, '#ffe9b8'],
      [0.5, '#363935'],
      [0.7, '#666159'],
      [1, '#161718'],
    ] as const)
      grad.addColorStop(offset, color)
    c.fillStyle = grad
    c.fillRect(0, 0, 1024, 512)
    for (let i = 0; i < 290; i++) {
      const x = rand() * 1024
      const h = rand() * 95 * (x < 340 ? 0.26 : 1)
      c.fillStyle = rand() < 0.5 ? '#29322d' : '#1c2525'
      c.beginPath()
      c.moveTo(x - 8, 258)
      c.lineTo(x, 252 - h)
      c.lineTo(x + 8, 258)
      c.fill()
    }
    c.fillStyle = 'white'
    c.fillRect(180, 122, 139, 92)
  })
  env.mapping = T.EquirectangularReflectionMapping
  scene.environment = env
  scene.environmentIntensity = 0.78
  // Ridged granite massifs in three bands. Distant mountains move with the sky.
  const mountains = new T.Group()
  scene.add(mountains)
  for (let layer = 0; layer < 3; layer++) {
    const radius = [475, 322, 230][layer],
      count = 600
    const verts: number[] = [],
      ix: number[] = [],
      colors: number[] = []
    const base = new T.Color([0x627b91, 0x435e71, 0x2a4748][layer])
    const snow = new T.Color(0xf4eddf)
    const segments = 42
    for (let j = 0; j <= segments; j++)
      for (let i = 0; i <= count; i++) {
        const t = j / segments,
          a = (i / count) * tau,
          b = a + layer * 8.79,
          k = verts.length / 3
        const ridge = (n: number) => Math.abs(Math.sin(n * b + Math.cos(n * 0.59 * b) * t * n * 0.29))
        const relief =
          0.235 - 0.095 * ridge(3) - 0.056 * ridge(7) - 0.028 * ridge(13) - 0.011 * ridge(38) - 0.009 * ridge(82)
        const h = relief - layer * 0.068 - t * 0.36 - 0.12 * t * t + 0.007 * (rand() - 0.5)
        const r = radius * (1 - 0.69 * t + 0.023 * Math.sin(17 * b + t * 7) + 0.007 * rand())
        verts.push(r * Math.sin(a), radius * h, r * Math.cos(a))
        const c = base
          .clone()
          .lerp(snow, clamp((h - 0.104 + rand() * 0.016) * 25))
          .multiplyScalar(0.81 + 0.25 * rand())
        colors.push(...c.toArray())
        if (j * i) ix.push(k - count - 2, k - count - 1, k, k - count - 2, k, k - 1)
      }
    const geom = new T.BufferGeometry()
    geom.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geom.setIndex(ix)
    geom.computeVertexNormals()
    mesh(mountains, geom, new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true, flatShading: true }))
  }
  return { sky, mountains }
}

function forest(scene: T.Scene) {
  const pine = new T.BufferGeometry()
  const p: number[] = [],
    colors: number[] = []
  const col = new T.Color()
  for (let i = 0; i < 145; i++) {
    const a = i * 2.4 + rand() * 0.4,
      y = 0.19 + (0.803 * i) / 145
    const width = (1.14 - y) * (0.088 + rand() * 0.104)
    const at = (angle: number, length: number, dy: number) => [
      Math.cos(angle) * length,
      y + dy,
      Math.sin(angle) * length,
    ]
    const point = (v: number[], light: number) => {
      p.push(...v)
      col.setHex(0x40512d).multiplyScalar(light * (0.57 + y * 0.54))
      colors.push(...col.toArray())
    }
    const tint = 0.55 + rand() * 0.9
    for (let j = 0; j < 7; j++) {
      const f = j / 7,
        ang = a + rand() * 0.22 - 0.11,
        off = width * f
      const span = width * (0.22 + rand() * 0.19) * (1 - f * 0.73)
      const h = -off * 0.44
      const l = at(ang - 0.41, off + span, h - span * 0.34),
        r = at(ang + 0.41, off + span, h - span * 0.49)
      const top = at(ang, off, h + span * 0.96),
        end = at(ang, off + span * 1.8, h - span * 0.26)
      for (const u of [l, r]) {
        point(top, 0.67 * tint)
        point(u, tint)
        point(end, 1.28 * tint)
      }
    }
  }
  pine.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  pine.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  pine.computeVertexNormals()
  const foliage = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const bark = paint(0x50382b)
  function place(list: typeof trees) {
    const branches = new T.InstancedMesh(pine, foliage, list.length)
    const trunks = new T.InstancedMesh(new T.CylinderGeometry(0.42, 1, 1, 8), bark, list.length)
    const obj = new T.Object3D()
    list.forEach(({ x, y, s, r, h }, i) => {
      obj.position.set(x, y, -s)
      obj.rotation.y = rand() * tau
      obj.scale.set(h, h, h)
      obj.updateMatrix()
      branches.setMatrixAt(i, obj.matrix)
      branches.setColorAt(i, new T.Color().setRGB(0.54 + rand() * 0.5, 0.68 + rand() * 0.4, 0.68 + rand() * 0.4))
      obj.position.y += h * 0.46
      obj.scale.set(r, h * 0.92, r)
      obj.updateMatrix()
      trunks.setMatrixAt(i, obj.matrix)
    })
    trunks.castShadow = trunks.receiveShadow = branches.castShadow = branches.receiveShadow = true
    scene.add(trunks, branches)
  }
  const forest = [...trees]
  for (let i = 0; i < 370; i++) {
    const x = 12 + rand() * 86,
      s = rand() * 455 - 81
    if (x < 75 && s > 5) continue
    forest.push({ x, y: ground(x, s) - 2, s, r: 0.29, h: 8 + rand() * 26 })
  }
  for (let j = -90; j < 400; j += 35) place(forest.filter((t) => t.s >= j && t.s < j + 35))
}

function landscape(scene: T.Scene) {
  const dirt = grain(false)
  for (const hill of hills) {
    const g = new T.BufferGeometry(),
      uv: number[] = [],
      color: number[] = []
    g.setAttribute('position', new T.BufferAttribute(hill.points, 3))
    g.setIndex(new T.BufferAttribute(hill.indices, 1))
    for (let i = 0; i < hill.points.length; i += 3) {
      const [x, y, z] = hill.points.subarray(i, i + 3)
      uv.push((x + y) / 9, z / 10)
      color.push(...new T.Color(x < 0 ? 0xb1a665 : 0xd2c2a3).multiplyScalar(0.6 + rand() * 0.7).toArray())
    }
    g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.computeVertexNormals()
    mesh(
      scene,
      g,
      new T.MeshStandardMaterial({ map: dirt, flatShading: true, vertexColors: true, side: T.DoubleSide }),
    ).receiveShadow = true
  }
  const granite = new T.IcosahedronGeometry(1, 1)
  const vert = granite.attributes.position
  for (let i = 0; i < vert.count; i++) {
    const p = new V().fromBufferAttribute(vert, i)
    p.multiplyScalar(1 + 0.115 * Math.sin(p.x * 25 + p.z * 14 + p.y * 37))
    vert.setXYZ(i, p.x, p.y, p.z)
  }
  granite.computeVertexNormals()
  const stones = new T.InstancedMesh(
    granite,
    new T.MeshLambertMaterial({ map: dirt, color: 0xcabfb2, flatShading: true }),
    rocks.length + 650,
  )
  const obj = new T.Object3D()
  for (let i = 0; i < stones.count; i++) {
    const { x, y, s, r, h } = rocks[i] ?? {
      x: (i % 2 ? -1 : 1) * (5.3 + rand() * 1.66),
      y: 0,
      s: rand() * 201 - 47,
      r: rand() ** 2 * 0.19,
      h: rand() ** 2 * 0.09,
    }
    obj.position.set(x, y, -s)
    obj.rotation.y = rand() * tau
    obj.scale.set(r, h, r * 1.05)
    obj.updateMatrix()
    stones.setMatrixAt(i, obj.matrix)
    stones.setColorAt(i, new T.Color().setScalar(0.53 + rand() * 0.69))
  }
  stones.castShadow = stones.receiveShadow = true
  scene.add(stones)
  const p: number[] = [],
    colors: number[] = []
  for (let i = 0; i < 18400; i++) {
    const sign = i % 2 ? 1 : -1,
      x = sign * (5.35 + rand() ** 0.7 * (sign > 0 ? 1.72 : 4.6)),
      s = rand() * 213 - 57
    const h = (0.05 + rand() ** 3 * 0.39) * clamp((Math.abs(x) - 5.35) * 1.4)
    const color = new T.Color(rand() > 0.45 ? 0xc08a35 : 0x77702d).multiplyScalar(0.43 + rand() * 0.65)
    const y = ground(x, s) - 0.035
    for (let j = 0; j < 3; j++) {
      const dx = rand() * 0.19
      p.push(
        x + dx,
        y,
        -s,
        x + dx + 0.043,
        y,
        -s + 0.032,
        x + dx + rand() * 0.22 - 0.11,
        y + h * rand(),
        -s + rand() * 0.1,
      )
      colors.push(...color.toArray(), ...color.toArray(), ...color.clone().multiplyScalar(1.86).toArray())
    }
  }
  const grass = new T.BufferGeometry()
  grass.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  grass.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  grass.computeVertexNormals()
  mesh(scene, grass, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })).receiveShadow = true
}

function road(scene: T.Scene) {
  const g = new T.Group()
  const asphalt = grain(true),
    gravel = grain(false)
  scene.add(g)
  const tarmac = paint(0xeeeeef, 0, 0.92)
  tarmac.map = asphalt
  tarmac.bumpMap = asphalt
  tarmac.bumpScale = 0.009
  const rock = paint(0xbeb1a2)
  rock.map = gravel
  const dirty = paint(0xb6a17d)
  dirty.map = gravel
  const white = paint(0xe4dfcc),
    yellow = paint(0xffb11d),
    black = paint(0x212225),
    metal = paint(0x919490, 0.62, 0.44)
  for (const b of slabs) {
    const mat = b.kind === 'asphalt' ? tarmac : rock
    const o = box(g, mat, b.x, b.y, -b.s, b.width, b.height, b.length)
    o.rotation.x = b.pitch
    const uv = o.geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      const axis = Math.floor(i / 8)
      uv.setXY(
        i,
        (uv.getX(i) * (axis === 0 ? b.length : b.width)) / 7,
        (uv.getY(i) * (axis === 1 ? b.length : b.height)) / 7,
      )
    }
  }
  const stripe = (x: number, w: number, start: number, end: number, m: T.Material, h = 0.012) => {
    const plane = surface(g, m, 1, Math.ceil((end - start) / 0.96), (u, v) => {
      const s = start + (end - start) * v
      return new V(x + w * (u - 0.5), h + (x < 0 && start < lip ? ramp(s) : 0), -s)
    })
    if (m instanceof T.MeshStandardMaterial && m.map) {
      const uv = plane.geometry.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), (uv.getY(i) * (end - start)) / 4)
    }
  }
  for (const s of [-1, 1]) {
    const end = s < 0 ? lip : hole
    stripe(s * 6.18, 1.63, -59, end, dirty, 0.009)
    stripe(s * 5.06, 0.124, -59, end, white)
    stripe(s * 0.119, 0.116, -59, 141, yellow)
    stripe(s * 0.55, 0.126, 141, end, yellow)
    stripe(s * 6.18, 1.63, wall, 397, dirty, 0.009)
    stripe(s * 5.06, 0.124, wall, 397, white)
    stripe(s * 0.119, 0.116, wall, 397, yellow)
    for (let i = wall + 3; i < 397; i += 7) box(g, yellow, s * 0.237, 0.022, -i, 0.064, 0.03, 0.104)
    for (let i = -54; i < 139; i += 7) box(g, yellow, s * 0.237, 0.022, -i, 0.064, 0.03, 0.104)
    for (let i = -48; i < 397; i += 11) {
      if (i >= 163 && i < wall) continue
      if (i === 7 && s < 0) continue
      const y = s < 0 && i < lip ? ramp(i) : 0
      box(g, white, s * 5.55, y + 0.386, -i, 0.113, 0.772, 0.093)
      box(g, black, s * 5.55, y + 0.612, -i, 0.118, 0.209, 0.106)
      box(g, yellow, s * 5.55, y + 0.624, -i, 0.085, 0.096, 0.116)
    }
  }
  for (const s of rails) {
    for (let i = -3; i <= 3; i += 2) box(g, metal, 6.05, 0.408, i - s, 0.115, 0.816, 0.114)
    box(g, metal, 5.956, 0.601, -s, 0.1, 0.309, 6.5)
    for (const y of [0.51, 0.698]) box(g, metal, 5.88, y, -s, 0.085, 0.081, 6.5).rotation.z = 0.49
    for (const z of [3.26, -3.26]) box(g, yellow, 5.909, 0.601, z - s, 0.236, 0.285, 0.032)
  }
  for (let j = 0; j < 7; j++) {
    for (const s of [-1, 1]) {
      const d = 158 + j * 3.38
      const bar = surface(g, yellow, 6, 4, (u, v) => {
        const z = d + u * 1.32 + v
        return new V(-2.78 + s * (1 - u) * 1.94, ramp(z) + 0.038, -z)
      })
      bar.receiveShadow = true
    }
  }
  // Striped edges make the break in the asphalt readable at speed.
  for (const [x, y, z, width] of [
    [3.5, -0.34, wall, 7],
    [0, 0.83, 397, 14],
  ]) {
    box(g, black, x, y, -z + 0.012, width, 0.64, 0.034)
    for (let i = 0.5; i < width; i++)
      box(g, yellow, x - width / 2 + i, y, -z + 0.036, 0.36, 0.64, 0.022).rotation.z = -0.51
  }
  for (let i = 0; i < 5; i++) stripe(2.82, 4.32, hole - 1 - i * 1.78, hole - 0.55 - i * 1.78, yellow)
  batch(g)
  function sign(x: number, s: number, type: 'turn' | 'fork' | 'drop') {
    const board = new T.Group()
    const large = type === 'fork',
      w = large ? 6.6 : 1.04,
      h = large ? 1.33 : 1.04
    const map = texture(large ? 1024 : 256, 256, (c) => {
      c.fillStyle = '#ffb315'
      c.fillRect(0, 0, c.canvas.width, 256)
      c.lineWidth = 9
      c.strokeStyle = c.fillStyle = '#171b1f'
      c.strokeRect(9, 9, c.canvas.width - 18, 238)
      if (large) {
        c.font = '900 108px Arial'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText('↖ JUMP', 262, 132)
        c.fillText('PIT ↗', 765, 132)
        c.fillRect(508, 0, 8, 256)
      } else {
        c.fill(
          new Path2D(
            type === 'drop'
              ? 'M110 40H145L140 150H115ZM110 170H145V209H110Z'
              : 'M44 23H126L216 128L126 233H44L134 128Z',
          ),
        )
      }
    })
    const mat = new T.MeshStandardMaterial({ map })
    const y = large ? 5.9 : 1.94
    if (large) box(board, metal, 0, y, -0.13, 11.24, 0.18, 0.19)
    for (const u of large ? [-1, 1] : [0]) cyl(board, metal, u * 5.57, y * 0.5, 0, 0.052, y, 'y', 8)
    box(board, black, 0, y, 0, w + 0.04, h + 0.04, 0.076)
    for (const side of [-1, 1])
      mesh(board, new T.PlaneGeometry(w, h), mat, 0, y, 0.041 * side).rotation.y = side > 0 ? 0 : Math.PI
    board.position.set(x, 0, -s)
    scene.add(board)
    board.traverse((o) => (o.castShadow = true))
  }
  sign(0, 111, 'fork')
  sign(5.58, 126, 'drop')
  sign(-5.5, 82, 'turn')
  sign(5.56, -24, 'drop')
}
export class Pass {
  sun = new T.DirectionalLight(0xffdfaf, 3.04)
  sky: T.Mesh
  mountains: T.Group
  shadow: T.Mesh
  constructor(scene: T.Scene) {
    const { sky, mountains } = atmosphere(scene)
    this.sky = sky
    this.mountains = mountains
    scene.add(this.sun, this.sun.target, new T.HemisphereLight(0xfffaf0, 0xb6a79c, 1.2))
    this.sun.castShadow = true
    Object.assign(this.sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 104 })
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.00023
    this.sun.shadow.normalBias = 0.017
    this.sun.shadow.radius = 2
    landscape(scene)
    road(scene)
    forest(scene)
    const map = texture(256, 256, (c) => {
      const grad = c.createRadialGradient(128, 128, 30, 128, 128, 129)
      grad.addColorStop(0, '#100b0aff')
      grad.addColorStop(0.58, '#0d0a09bb')
      grad.addColorStop(1, '#0d0a0900')
      c.fillStyle = grad
      c.fillRect(0, 0, 256, 256)
    })
    this.shadow = mesh(
      scene,
      new T.PlaneGeometry(3.36, 6.73),
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    )
    this.shadow.rotation.x = -Math.PI / 2
  }
  move(pos: T.Vector3, cam: T.Camera, q: T.Quaternion) {
    this.sky.position.copy(cam.position)
    this.mountains.position.copy(cam.position)
    this.mountains.position.y = 0
    this.sun.position.copy(pos).addScaledVector(sunDirection, 56)
    this.sun.target.position.copy(pos)
    this.shadow.visible = pos.y < 1.05 && pos.y > 0.18 && Math.abs(pos.x) < 6 && (-pos.z < 155 || -pos.z > wall + 3.4)
    this.shadow.position.set(pos.x, 0.047, pos.z)
    this.shadow.rotation.order = 'YXZ'
    this.shadow.rotation.y = new T.Euler().setFromQuaternion(q, 'YXZ').y
  }
}
