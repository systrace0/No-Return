import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { REPEAT, type Surface } from './materials'

export type Model = { geometry: THREE.BufferGeometry; surfaces: Surface[] }
type Random = () => number

/** Collects parts by surface, then merges them so a whole building is one instanced mesh. */
class Kit {
  private readonly parts = new Map<Surface, THREE.BufferGeometry[]>()

  add(surface: Surface, geometry: THREE.BufferGeometry): this {
    const plain = geometry.index ? geometry.toNonIndexed() : geometry
    this.parts.set(surface, [...(this.parts.get(surface) ?? []), plain])
    return this
  }

  /** A box standing on `y`, textured at world scale so bricks and floors line up everywhere. */
  box(surface: Surface, x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0): this {
    const box = new THREE.BoxGeometry(w, h, d)
    const uv = box.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      const face = Math.floor(i / 4)
      const across = face < 2 ? d : w
      const up = face === 2 || face === 3 ? d : h
      uv.setXY(i, (uv.getX(i) * across) / REPEAT, (uv.getY(i) * up + (up === h ? y : 0)) / REPEAT)
    }
    return this.add(surface, box.rotateX(tilt).translate(x, y + h / 2, z))
  }

  tube(surface: Surface, x: number, y: number, z: number, bottom: number, top: number, h: number, sides = 8): this {
    return this.add(surface, new THREE.CylinderGeometry(top, bottom, h, sides).translate(x, y + h / 2, z))
  }

  bar(surface: Surface, from: THREE.Vector3, to: THREE.Vector3, bottom: number, top = bottom, sides = 4): this {
    const way = to.clone().sub(from)
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())
    const bar = new THREE.CylinderGeometry(top, bottom, way.length(), sides).applyQuaternion(turn)
    return this.add(surface, bar.translate(...from.clone().add(to).multiplyScalar(0.5).toArray()))
  }

  build(): Model {
    const surfaces = [...this.parts.keys()]
    const geometry = mergeGeometries(surfaces.map(s => mergeGeometries(this.parts.get(s)!)), true)
    return { geometry, surfaces }
  }
}

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Walls with a parapet, snow lying inside it, and a moulded cornice under the roof line. */
function shell(kit: Kit, wall: Surface, x: number, y: number, z: number, w: number, h: number, d: number): void {
  kit.box(wall, x, y, z, w, h, d)
  const top = y + h
  kit.box('trim', x, top - 0.022, z, w + 0.022, 0.012, d + 0.022)
  kit.box('trim', x, top - 0.01, z, w + 0.036, 0.012, d + 0.036)
  for (const side of [-1, 1]) {
    kit.box('trim', x + side * (w / 2 - 0.006), top, z, 0.014, 0.022, d)
    kit.box('trim', x, top, z + side * (d / 2 - 0.006), w, 0.022, 0.014)
  }
  kit.box('snow', x, top, z, w - 0.024, 0.014, d - 0.024)
}

function waterTower(kit: Kit, x: number, y: number, z: number, size = 1): void {
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    kit.bar('metal', at(x + dx * 0.034 * size, y, z + dz * 0.034 * size), at(x + dx * 0.026 * size, y + 0.07 * size, z + dz * 0.026 * size), 0.004)
  }
  kit.tube('wood', x, y + 0.07 * size, z, 0.044 * size, 0.041 * size, 0.09 * size, 14)
  for (const band of [0.085, 0.115, 0.145]) kit.tube('metal', x, y + band * size, z, 0.0455 * size, 0.0455 * size, 0.004, 14)
  kit.tube('snow', x, y + 0.16 * size, z, 0.05 * size, 0.002, 0.04 * size, 14)
}

function roofClutter(kit: Kit, random: Random, x: number, y: number, z: number, w: number, d: number): void {
  kit.box('brick', x - w * 0.22, y, z - d * 0.2, 0.07, 0.06, 0.08).box('snow', x - w * 0.22, y + 0.06, z - d * 0.2, 0.074, 0.008, 0.084)
  for (let i = 0; i < 3; i++) {
    const px = x + (random() - 0.5) * w * 0.6
    const pz = z + (random() - 0.1) * d * 0.4
    kit.box('metal', px, y + 0.008, pz, 0.05, 0.028, 0.036).box('snow', px, y + 0.036, pz, 0.048, 0.006, 0.034)
  }
}

function fireEscape(kit: Kit, x: number, z: number, bottom: number, top: number): void {
  let turn = 1
  for (let y = bottom; y < top; y += 0.125) {
    kit.box('metal', x, y, z + 0.02, 0.13, 0.004, 0.04)
    kit.box('metal', x, y + 0.03, z + 0.039, 0.13, 0.003, 0.003).box('metal', x, y + 0.016, z + 0.039, 0.13, 0.002, 0.002)
    for (let i = 0; i < 7; i++) kit.box('metal', x - 0.063 + i * 0.021, y, z + 0.039, 0.002, 0.032, 0.002)
    if (y + 0.125 < top) {
      for (const rail of [0.012, 0.028]) kit.bar('metal', at(x - turn * 0.045, y, z + rail), at(x + turn * 0.045, y + 0.125, z + rail), 0.002)
      turn = -turn
    }
  }
}

function car(kit: Kit, x: number, z: number, along: boolean): void {
  const size = (l: number, w: number): [number, number] => (along ? [w, l] : [l, w])
  const place = (surface: Surface, y: number, l: number, h: number, w: number, shift = 0) => {
    const [sx, sz] = size(l, w)
    kit.box(surface, x + (along ? 0 : shift), y, z + (along ? shift : 0), sx, h, sz)
  }
  place('paint', 0.01, 0.105, 0.018, 0.044)
  place('storefront', 0.028, 0.058, 0.014, 0.038, -0.004)
  place('paint', 0.042, 0.05, 0.003, 0.037, -0.004)
  place('snow', 0.045, 0.048, 0.007, 0.035, -0.004)
  place('snow', 0.028, 0.024, 0.004, 0.04, 0.038)
  for (const l of [-0.032, 0.032]) {
    for (const w of [-0.02, 0.02]) {
      const wheel = new THREE.CylinderGeometry(0.011, 0.011, 0.008, 10).rotateZ(Math.PI / 2)
      if (!along) wheel.rotateY(Math.PI / 2)
      kit.add('metal', wheel.translate(x + (along ? w : l), 0.011, z + (along ? l : w)))
    }
  }
}

function lampPost(kit: Kit, x: number, z: number, reach: number): void {
  kit.tube('metal', x, 0, z, 0.006, 0.0035, 0.2, 6)
  kit.bar('metal', at(x, 0.198, z), at(x + reach, 0.21, z), 0.003)
  kit.box('metal', x + reach, 0.203, z, 0.03, 0.007, 0.013).box('snow', x + reach, 0.21, z, 0.028, 0.004, 0.012)
}

/** Pavement, ploughed snow banks, parked cars and a dead street lamp around every block. */
function pavement(kit: Kit, random: Random): void {
  kit.box('concrete', 0, 0, 0, 0.84, 0.014, 0.84)
  kit.box('snow', 0, 0.01, 0, 0.8, 0.007, 0.8)
  lampPost(kit, 0.4, 0.4, 0.06)
  lampPost(kit, -0.4, -0.4, -0.06)
  for (let i = 0; i < 5; i++) {
    const along = random() > 0.5
    const edge = random() > 0.5 ? 0.448 : -0.448
    const spot = (random() - 0.5) * 0.6
    if (random() > 0.45) car(kit, along ? edge : spot, along ? spot : edge, along)
    else {
      const bank = new THREE.SphereGeometry(0.045, 9, 5).scale(along ? 0.55 : 1.8, 0.5, along ? 1.8 : 0.55)
      kit.add('snow', bank.translate(along ? edge * 0.95 : spot, 0.005, along ? spot : edge * 0.95))
    }
  }
}

/** Two back-to-back rows of town houses with stoops, bay fronts and chimneys. */
function townHouses(random: Random): Model {
  const kit = new Kit()
  pavement(kit, random)
  for (const face of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      const wall: Surface = random() > 0.45 ? 'brownstone' : 'brick'
      const h = random() > 0.5 ? 0.5 : 0.375
      const x = (i - 1) * 0.25
      const z = face * 0.2
      const front = z + face * 0.14
      shell(kit, wall, x, 0.014, z, 0.246, h, 0.28)
      kit.box('trim', x, h - 0.012, front + face * 0.006, 0.236, 0.026, 0.024)
      for (let b = 0; b < 6; b++) kit.box('trim', x - 0.1 + b * 0.04, h - 0.03, front + face * 0.008, 0.008, 0.02, 0.018)
      const door = x + (i % 2 ? 0.0625 : -0.0625)
      kit.box('wood', door, 0.05, front, 0.042, 0.078, 0.008)
      kit.box('trim', door, 0.128, front + face * 0.006, 0.06, 0.012, 0.022).box('snow', door, 0.14, front + face * 0.006, 0.058, 0.005, 0.02)
      for (let step = 0; step < 4; step++) {
        kit.box('trim', door, 0.014, front + face * (0.012 + step * 0.013), 0.05, 0.036 - step * 0.009, 0.013)
        kit.box('snow', door, 0.05 - step * 0.009, front + face * (0.012 + step * 0.013), 0.05, 0.003, 0.012)
      }
      if (random() > 0.55) {
        const bay = x + (i % 2 ? -0.055 : 0.055)
        kit.box(wall, bay, 0.02, front + face * 0.014, 0.1, h * 0.72, 0.03)
        kit.box('trim', bay, 0.02 + h * 0.72, front + face * 0.016, 0.11, 0.01, 0.04).box('snow', bay, 0.03 + h * 0.72, front + face * 0.016, 0.106, 0.006, 0.036)
      }
      kit.box('brick', x + 0.09, h, z - face * 0.05, 0.03, 0.07, 0.045).box('snow', x + 0.09, h + 0.07, z - face * 0.05, 0.032, 0.006, 0.047)
    }
  }
  return kit.build()
}

/** Walk-up apartment blocks with iron fire escapes and wooden water tanks. */
function tenements(random: Random): Model {
  const kit = new Kit()
  pavement(kit, random)
  for (const side of [-1, 1]) {
    const h = 0.625 + Math.floor(random() * 3) * 0.125
    const w = 0.37
    const x = side * 0.195
    shell(kit, side > 0 ? 'brick' : 'brownstone', x, 0.014, 0, w, h, 0.72)
    fireEscape(kit, x, 0.36, 0.15, h - 0.05)
    kit.box('storefront', x, 0.016, 0.361, w - 0.04, 0.09, 0.008)
    kit.box('metal', x, 0.104, 0.385, w - 0.03, 0.005, 0.055, 0.35).box('snow', x, 0.109, 0.385, w - 0.03, 0.005, 0.053, 0.35)
    roofClutter(kit, random, x, h + 0.02, 0.05, w, 0.7)
    if (random() > 0.3 || side > 0) waterTower(kit, x + 0.07, h + 0.02, -0.22, 1.1)
  }
  return kit.build()
}

/** Pre-war offices: heavy stone base, brick shaft, crowned top. */
function offices(random: Random): Model {
  const kit = new Kit()
  pavement(kit, random)
  const h = 0.5 + Math.floor(random() * 3) * 0.125
  shell(kit, 'limestone', 0, 0.014, 0, 0.76, 0.25, 0.76)
  shell(kit, random() > 0.5 ? 'limestone' : 'brick', 0, 0.264, 0, 0.66, h, 0.62)
  for (const side of [-1, 1]) {
    kit.box('storefront', 0, 0.018, side * 0.381, 0.6, 0.085, 0.008)
    for (let i = 0; i < 5; i++) kit.box('trim', -0.32 + i * 0.16, 0.014, side * 0.385, 0.03, 0.22, 0.022)
    kit.box('trim', 0, 0.264 + h * 0.86, side * 0.312, 0.67, 0.012, 0.012)
  }
  const roof = 0.27 + h
  shell(kit, 'brick', -0.12, roof, -0.08, 0.26, 0.12, 0.22)
  roofClutter(kit, random, 0.14, roof, 0.1, 0.3, 0.3)
  waterTower(kit, 0.2, roof, -0.17, 1.5)
  return kit.build()
}

/** Art deco skyscraper: stone setbacks, vertical piers and a needle. */
function decoTower(random: Random): Model {
  const kit = new Kit()
  pavement(kit, random)
  const tiers = [[0.76, 0.375], [0.62, 0.5], [0.48, 0.75 + Math.floor(random() * 3) * 0.125], [0.34, 0.25], [0.2, 0.125]]
  let y = 0.014
  for (const [w, h] of tiers) {
    shell(kit, 'limestone', 0, y, 0, w, h, w)
    const count = Math.round(w / 0.125)
    for (let i = 0; i <= count; i++) {
      const offset = -w / 2 + (i * w) / count
      for (const side of [-1, 1]) {
        kit.box('trim', offset, y, side * (w / 2 + 0.004), 0.018, h + 0.03, 0.014)
        kit.box('trim', side * (w / 2 + 0.004), y, offset, 0.014, h + 0.03, 0.018)
      }
    }
    y += h
  }
  kit.tube('metal', 0, y, 0, 0.075, 0.035, 0.12, 12).tube('metal', 0, y + 0.12, 0, 0.016, 0.002, 0.4, 8)
  kit.box('storefront', 0, 0.018, 0.383, 0.4, 0.1, 0.008).box('storefront', 0, 0.018, -0.383, 0.4, 0.1, 0.008)
  return kit.build()
}

/** Post-war glass slab on a stone podium. */
function glassTower(random: Random): Model {
  const kit = new Kit()
  pavement(kit, random)
  const h = 1.75 + Math.floor(random() * 4) * 0.125
  shell(kit, 'limestone', 0, 0.014, 0, 0.74, 0.125, 0.74)
  kit.box('glass', -0.04, 0.14, 0, 0.5, h, 0.4)
  for (let i = 0; i <= 8; i++) {
    for (const side of [-1, 1]) kit.box('metal', -0.29 + i * 0.0625, 0.14, side * 0.202, 0.006, h, 0.008)
  }
  kit.box('metal', -0.04, 0.14 + h, 0, 0.51, 0.03, 0.41).box('snow', -0.04, 0.17 + h, 0, 0.48, 0.01, 0.38)
  kit.box('metal', -0.08, 0.17 + h, 0, 0.26, 0.08, 0.2).box('snow', -0.08, 0.25 + h, 0, 0.26, 0.01, 0.2)
  kit.tube('metal', 0.1, 0.17 + h, 0.08, 0.005, 0.002, 0.34, 6)
  return kit.build()
}

/** Corner grocery with an awning, a painted sign and crates outside. */
function grocery(random: Random): Model {
  const kit = new Kit()
  pavement(kit, random)
  shell(kit, 'brick', -0.04, 0.014, -0.1, 0.66, 0.25, 0.46)
  kit.box('storefront', -0.04, 0.02, 0.132, 0.6, 0.095, 0.012)
  kit.box('metal', -0.04, 0.12, 0.172, 0.64, 0.006, 0.1, 0.4).box('snow', -0.04, 0.126, 0.172, 0.63, 0.006, 0.096, 0.4)
  kit.box('wood', -0.04, 0.165, 0.136, 0.4, 0.05, 0.012).box('glow', -0.04, 0.178, 0.143, 0.3, 0.022, 0.004)
  for (let i = 0; i < 6; i++) kit.box('wood', -0.3 + i * 0.075, 0.014, 0.2 + random() * 0.02, 0.05, 0.026, 0.036)
  roofClutter(kit, random, -0.04, 0.27, -0.1, 0.6, 0.4)
  car(kit, 0.2, 0.3, false)
  car(kit, -0.05, 0.31, false)
  return kit.build()
}

/** Gas station: lit canopy over two pump islands, a kiosk and a tall price sign. */
function gasStation(random: Random): Model {
  const kit = new Kit()
  kit.box('asphalt', 0, 0, 0, 0.86, 0.012, 0.86)
  lampPost(kit, -0.4, -0.4, -0.06)
  shell(kit, 'brick', -0.24, 0.012, -0.24, 0.32, 0.14, 0.28)
  kit.box('storefront', -0.24, 0.018, -0.098, 0.28, 0.085, 0.01)
  kit.box('trim', 0.1, 0.21, 0.12, 0.56, 0.035, 0.4).box('snow', 0.1, 0.245, 0.12, 0.55, 0.012, 0.39)
  for (const x of [-0.06, 0.26]) {
    kit.box('glow', x, 0.206, 0.12, 0.05, 0.005, 0.28)
    for (const z of [-0.02, 0.26]) kit.tube('metal', x, 0.012, z, 0.009, 0.009, 0.2, 8)
    kit.box('concrete', x, 0.012, 0.12, 0.05, 0.01, 0.3)
    for (const z of [0.05, 0.19]) kit.box('paint', x, 0.022, z, 0.028, 0.058, 0.02).box('glow', x + 0.0145, 0.056, z, 0.002, 0.014, 0.014)
  }
  car(kit, 0.1, 0.12, true)
  kit.tube('metal', 0.36, 0.012, -0.34, 0.008, 0.008, 0.36, 8)
  kit.box('metal', 0.36, 0.35, -0.34, 0.12, 0.09, 0.02).box('glow', 0.36, 0.368, -0.329, 0.095, 0.05, 0.003)
  if (random() > 0.4) car(kit, 0.2, -0.28, false)
  return kit.build()
}

function branch(kit: Kit, random: Random, from: THREE.Vector3, way: THREE.Vector3, length: number, width: number, depth: number): void {
  const to = from.clone().addScaledVector(way, length)
  kit.bar('bark', from, to, width, width * 0.62, depth > 1 ? 5 : 3)
  if (depth === 0) return
  for (let i = 0; i < 3; i++) {
    const bend = at(random() - 0.5, random() * 0.45, random() - 0.5).multiplyScalar(1.7)
    branch(kit, random, to, way.clone().add(bend).normalize(), length * (0.6 + random() * 0.2), width * 0.6, depth - 1)
  }
}

/** Bare winter trees, a trodden path, benches and lamps on deep snow. */
function park(random: Random): Model {
  const kit = new Kit()
  kit.box('snow', 0, 0, 0, 0.94, 0.02, 0.94)
  kit.box('concrete', 0, 0.012, 0, 0.09, 0.01, 0.94).box('concrete', 0, 0.012, 0.1, 0.94, 0.0095, 0.07)
  for (const [x, z] of [[-0.29, -0.28], [0.26, -0.32], [0.33, -0.05], [-0.33, 0.3], [0.24, 0.33], [-0.18, -0.02]]) {
    branch(kit, random, at(x + random() * 0.06, 0.015, z), at((random() - 0.5) * 0.2, 1, (random() - 0.5) * 0.2).normalize(), 0.09 + random() * 0.04, 0.011, 3)
    kit.add('snow', new THREE.SphereGeometry(0.05, 9, 5).scale(1, 0.3, 1).translate(x, 0.02, z))
  }
  for (const z of [-0.15, 0.25]) {
    kit.box('wood', 0.075, 0.036, z, 0.022, 0.004, 0.08).box('wood', 0.087, 0.042, z, 0.004, 0.022, 0.08)
    for (const end of [-0.03, 0.03]) kit.box('metal', 0.077, 0.02, z + end, 0.018, 0.018, 0.004)
  }
  lampPost(kit, -0.065, 0.17, 0.02)
  return kit.build()
}

/** Steel truss bridge running along x. */
function bridge(): Model {
  const kit = new Kit()
  kit.box('asphalt', 0, -0.03, 0, 1, 0.045, 0.62)
  for (const side of [-1, 1]) {
    const z = side * 0.32
    kit.box('concrete', 0, 0.012, side * 0.26, 1, 0.014, 0.09).box('snow', 0, 0.026, side * 0.27, 1, 0.008, 0.06)
    kit.box('metal', 0, -0.06, z, 1, 0.05, 0.03).box('metal', 0, 0.38, z, 1, 0.03, 0.03).box('snow', 0, 0.41, z, 1, 0.006, 0.03)
    for (const x of [-0.5, -0.25, 0, 0.25]) {
      kit.box('metal', x, 0, z, 0.02, 0.39, 0.022)
      const up = Math.round(x * 4) % 2 === 0
      kit.bar('metal', at(x, up ? 0 : 0.39, z), at(x + 0.25, up ? 0.39 : 0, z), 0.009)
    }
    for (const y of [0.06, 0.09]) kit.box('metal', 0, y, side * 0.3, 1, 0.004, 0.004)
  }
  for (const x of [-0.5, 0]) kit.box('metal', x, 0.385, 0, 0.02, 0.02, 0.64)
  kit.bar('metal', at(-0.5, 0.395, -0.32), at(0, 0.395, 0.32), 0.006).bar('metal', at(0, 0.395, 0.32), at(0.5, 0.395, -0.32), 0.006)
  for (const z of [-0.2, 0.2]) kit.box('concrete', 0, -0.4, z, 0.13, 0.36, 0.15)
  car(kit, -0.2, 0.1, false)
  return kit.build()
}

/** Unknown city: plain rooftops, the same for every hidden tile so it gives nothing away. */
function outline(): Model {
  const kit = new Kit()
  for (const [x, z, h] of [[-0.21, -0.2, 0.34], [0.2, -0.21, 0.26], [-0.2, 0.2, 0.28], [0.21, 0.2, 0.38]]) {
    kit.box('trim', x, 0, z, 0.36, h, 0.36).box('snow', x, h, z, 0.33, 0.01, 0.33)
  }
  return kit.build()
}

/** Small repeatable generator, so the same models are built on every load. */
function generator(seed: number): Random {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

export function createModels() {
  const variants = (make: (random: Random) => Model, count: number, seed: number) =>
    Array.from({ length: count }, (_, i) => make(generator(seed * 97 + i * 31 + 5)))
  return {
    outline: [outline()],
    homes: [...variants(townHouses, 4, 1), ...variants(tenements, 3, 2)],
    offices: variants(offices, 4, 3),
    towers: [...variants(decoTower, 3, 4), ...variants(glassTower, 2, 5)],
    shops: [...variants(grocery, 2, 6), ...variants(gasStation, 2, 7)],
    parks: variants(park, 3, 8),
    bridge: [bridge()],
  }
}
