import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const V = T.Vector3
export const paint = (color: number, metalness = 0, roughness = 0.8) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide })
export function texture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}
export function mesh(parent: T.Object3D, g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(g, m)
  o.position.set(x, y, z)
  parent.add(o)
  return o
}
export function box(
  parent: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  seg = 1,
) {
  return mesh(parent, new T.BoxGeometry(w, h, d, seg, seg, seg), m, x, y, z)
}
export function cyl(
  parent: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  r: number,
  l: number,
  axis = 'x',
  sides = 32,
) {
  const obj = mesh(parent, new T.CylinderGeometry(r, r, l, sides), m, x, y, z)
  if (axis === 'x') obj.rotation.z = Math.PI / 2
  if (axis === 'z') obj.rotation.x = Math.PI / 2
  return obj
}
export function tube(parent: T.Object3D, m: T.Material, r: number, points: T.Vector3[], closed = false) {
  return mesh(
    parent,
    new T.TubeGeometry(new T.CatmullRomCurve3(points, closed), Math.max(8, points.length * 2), r, 6, closed),
    m,
  )
}
export function surface(
  parent: T.Object3D,
  m: T.Material,
  nu: number,
  nv: number,
  point: (u: number, v: number) => T.Vector3,
) {
  const verts: number[] = [],
    ix: number[] = [],
    uv: number[] = []
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = i / nu,
        v = j / nv,
        k = verts.length / 3
      verts.push(...point(u, v).toArray())
      uv.push(u, v)
      if (i * j) ix.push(k - nu - 2, k - nu - 1, k, k - nu - 2, k, k - 1)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(ix)
  g.computeVertexNormals()
  return mesh(parent, g, m)
}
// Bake the local frame of each assembly for a single draw per material.
export function batch(group: T.Group, offset = new V()) {
  const sets = new Map<T.Material, T.BufferGeometry[]>()
  for (const obj of [...group.children]) {
    if (!(obj instanceof T.Mesh)) continue
    obj.updateMatrix()
    const g: T.BufferGeometry = obj.geometry
    g.applyMatrix4(obj.matrix).translate(offset.x, offset.y, offset.z)
    let list = sets.get(obj.material)
    if (!list) sets.set(obj.material, (list = []))
    list.push(g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()]))
    group.remove(obj)
  }
  for (const [m, gs] of sets) {
    const obj = mesh(group, mergeGeometries(gs), m)
    obj.castShadow = obj.receiveShadow = true
    for (const g of gs) g.dispose()
  }
}
