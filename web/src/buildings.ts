import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { LotSize } from './layout'
import { REPEAT, type Surface } from './materials'

export type Model = { geometry: THREE.BufferGeometry; surfaces: Surface[] }
type Random = () => number

/** Collects parts by surface, then merges them so a whole building is one instanced mesh. */
class Kit {
  private readonly parts = new Map<Surface, THREE.BufferGeometry[]>()
  private place: THREE.Matrix4 | null = null

  /** Runs `build` once per listed side of a block, in a frame whose +z points out of that wall. */
  sides(x: number, z: number, w: number, d: number, list: number[], build: (width: number) => void): this {
    for (const side of list) {
      const turned = side % 2 === 1
      this.place = new THREE.Matrix4().makeTranslation(x, 0, z)
        .multiply(new THREE.Matrix4().makeRotationY(side * Math.PI / 2))
        .multiply(new THREE.Matrix4().makeTranslation(0, 0, (turned ? w : d) / 2))
      build(turned ? d : w)
    }
    this.place = null
    return this
  }

  add(surface: Surface, geometry: THREE.BufferGeometry): this {
    const plain = geometry.index ? geometry.toNonIndexed() : geometry
    if (this.place) plain.applyMatrix4(this.place)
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

const ALL_SIDES = [0, 1, 2, 3]
const FLOOR = 0.125
const REVEAL = 0.013

/**
 * One wall with real depth: glazing set back behind brick piers and floor bands, with a stone
 * sill and lintel at every opening. Sizes match the openings painted in the glazing texture.
 */
function wallFace(kit: Kit, wall: Surface, y: number, width: number, h: number, seed: number): void {
  const bays = Math.max(1, Math.round(width / FLOOR))
  const floors = Math.max(1, Math.round(h / FLOOR))
  const bay = width / bays
  const floor = h / floors
  const glass = new THREE.PlaneGeometry(width, h)
  const uv = glass.attributes.uv
  const shift = Math.floor(Math.abs(Math.sin(seed * 91.7)) * 4) / 4
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * bays / 4 + shift, uv.getY(i) * floors / 4 + shift)
  kit.add('glazing', glass.translate(0, y + h / 2, -REVEAL))
  for (let i = 0; i <= bays; i++) {
    const end = i === 0 ? 1 : i === bays ? -1 : 0
    const w = end ? bay * 0.27 : bay * 0.52
    kit.box(wall, -width / 2 + i * bay + end * w / 2, y, -REVEAL / 2, w, h, REVEAL)
  }
  for (let f = 0; f <= floors; f++) {
    const low = f === 0
    const high = f === floors
    const band = floor * (low || high ? 0.19 : 0.38)
    const from = y + f * floor - (low ? 0 : high ? band : band / 2)
    kit.box(wall, 0, from, -REVEAL / 2 - 0.0012, width, band, REVEAL - 0.0024)
    if (high) continue
    for (let i = 0; i < bays; i++) {
      const x = -width / 2 + (i + 0.5) * bay
      const sill = y + f * floor + floor * 0.19
      kit.box('trim', x, sill - 0.004, 0.002, bay * 0.56, 0.005, 0.013)
      kit.box('snow', x, sill + 0.001, 0.0025, bay * 0.52, 0.003, 0.011)
      kit.box('trim', x, sill + floor * 0.62, 0.0005, bay * 0.56, 0.009, 0.005)
    }
  }
}

/** Snow blown against the parapet and scoured thin in the middle, where tar shows through. */
function snowRoof(kit: Kit, x: number, y: number, z: number, w: number, d: number): void {
  kit.box('asphalt', x, y, z, w, 0.006, d)
  const across = Math.max(3, Math.round(w / 0.045))
  const deep = Math.max(3, Math.round(d / 0.045))
  const sheet = new THREE.PlaneGeometry(w, d, across, deep).rotateX(-Math.PI / 2)
  const { position, uv } = sheet.attributes
  for (let i = 0; i < position.count; i++) {
    const px = position.getX(i)
    const pz = position.getZ(i)
    const edge = Math.min(w / 2 - Math.abs(px), d / 2 - Math.abs(pz))
    const a = px + x + y * 3
    const b = pz + z - y * 2
    const swell = Math.sin(a * 17 + Math.sin(b * 13) * 2) * Math.cos(b * 19 + a * 7)
    position.setY(i, 0.0085 + 0.015 * Math.exp(-edge / 0.035) + swell * 0.0065)
    uv.setXY(i, a / REPEAT, b / REPEAT)
  }
  sheet.computeVertexNormals()
  kit.add('snow', sheet.translate(x, y, z))
}

/** A block with recessed windows, a bracketed cornice, a parapet and a drifted roof. */
function shell(kit: Kit, wall: Surface, x: number, y: number, z: number, w: number, h: number, d: number, sides = ALL_SIDES): void {
  const top = y + h
  if (h < FLOOR) kit.box(wall, x, y, z, w, h, d)
  else kit.sides(x, z, w, d, sides, width => wallFace(kit, wall, y, width, h, x * 5 + z * 3 + width + y))
  kit.sides(x, z, w, d, sides, width => {
    kit.box('trim', 0, top - 0.026, 0.004, width + 0.008, 0.007, 0.012)
    kit.box('trim', 0, top - 0.008, 0.011, width + 0.034, 0.009, 0.026)
    kit.box('snow', 0, top + 0.001, 0.013, width + 0.034, 0.004, 0.02)
    const brackets = Math.round(width / 0.042)
    for (let i = 0; i < brackets; i++) kit.box('trim', -width / 2 + (i + 0.5) * width / brackets, top - 0.02, 0.009, 0.008, 0.013, 0.015)
    kit.box(wall, 0, top, -0.007, width, 0.026, 0.014)
    kit.box('trim', 0, top + 0.026, -0.007, width + 0.004, 0.005, 0.019)
    kit.box('snow', 0, top + 0.031, -0.007, width, 0.004, 0.014)
  })
  snowRoof(kit, x, top, z, w - 0.028, d - 0.028)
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
  // Stair head with a sloping roof and a door.
  const sx = x - w * 0.22
  const sz = z - d * 0.2
  kit.box('brick', sx, y, sz, 0.07, 0.06, 0.09).box('metal', sx, y + 0.004, sz + 0.046, 0.03, 0.045, 0.003)
  kit.box('snow', sx, y + 0.062, sz, 0.078, 0.007, 0.1, 0.12)
  for (let i = 0; i < 3; i++) {
    const px = x + (random() - 0.5) * w * 0.6
    const pz = z + (random() - 0.1) * d * 0.4
    const pick = random()
    if (pick < 0.4) {
      // Cooling unit on feet, with a round fan.
      kit.box('metal', px, y + 0.016, pz, 0.052, 0.03, 0.038).tube('metal', px, y + 0.046, pz, 0.014, 0.014, 0.007, 12)
      kit.tube('snow', px, y + 0.053, pz, 0.0125, 0.008, 0.003, 12)
      for (const foot of [-0.02, 0.02]) kit.box('metal', px + foot, y, pz, 0.004, 0.018, 0.034)
    } else if (pick < 0.7) {
      // Bent vent pipes.
      for (let pipe = 0; pipe < 3; pipe++) kit.tube('metal', px + pipe * 0.02, y, pz, 0.005, 0.005, 0.045 + pipe * 0.012, 8).tube('metal', px + pipe * 0.02, y + 0.045 + pipe * 0.012, pz, 0.009, 0.002, 0.007, 8)
    } else {
      // Pitched skylight.
      kit.box('trim', px, y, pz, 0.07, 0.016, 0.05)
      kit.box('glass', px, y + 0.022, pz + 0.012, 0.064, 0.003, 0.028, 0.5).box('glass', px, y + 0.022, pz - 0.012, 0.064, 0.003, 0.028, -0.5)
    }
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

function car(kit: Kit, x: number, z: number, along: boolean, paint: 'paint' | 'cab' = 'paint'): void {
  const size = (l: number, w: number): [number, number] => (along ? [w, l] : [l, w])
  const place = (surface: Surface, y: number, l: number, h: number, w: number, shift = 0) => {
    const [sx, sz] = size(l, w)
    kit.box(surface, x + (along ? 0 : shift), y, z + (along ? shift : 0), sx, h, sz)
  }
  place(paint, 0.01, 0.105, 0.018, 0.044)
  place('storefront', 0.028, 0.058, 0.014, 0.038, -0.004)
  place(paint, 0.042, 0.05, 0.003, 0.037, -0.004)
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

/** Front and back walls with windows between plain party walls, ready to join its neighbours. */
function terrace(kit: Kit, wall: Surface, w: number, h: number, d: number): void {
  kit.box(wall, 0, 0.014, 0, w, h, d - 0.03)
  shell(kit, wall, 0, 0.014, 0, w, h, d, [0, 2])
}

/** One town house: stoop, panelled door, bay front, sometimes a slate mansard. */
function townHouse(random: Random, w: number, d: number): Model {
  const kit = new Kit()
  const h = random() > 0.5 ? 0.5 : 0.375
  const wall: Surface = random() > 0.4 ? 'brownstone' : 'brick'
  const front = d / 2
  terrace(kit, wall, w, h, d)
  const door = -w / 2 + w / Math.max(1, Math.round(w / FLOOR)) / 2
  kit.box('wood', door, 0.05, front, 0.042, 0.078, 0.01)
  kit.box('trim', door, 0.128, front + 0.006, 0.062, 0.012, 0.024).box('snow', door, 0.14, front + 0.006, 0.058, 0.005, 0.02)
  for (let step = 0; step < 4; step++) {
    kit.box('trim', door, 0.014, front + 0.012 + step * 0.013, 0.05, 0.036 - step * 0.009, 0.013)
    kit.box('snow', door, 0.05 - step * 0.009, front + 0.012 + step * 0.013, 0.05, 0.003, 0.012)
  }
  for (const side of [-0.03, 0.03]) kit.bar('metal', at(door + side, 0.09, front), at(door + side, 0.05, front + 0.055), 0.0022)
  if (random() > 0.4) {
    // Three-sided bay window.
    const bay = new THREE.CylinderGeometry(0.062, 0.062, h * 0.76, 8, 1, false, -Math.PI / 2, Math.PI)
    kit.add('glazing', bay.translate(w / 2 - 0.085, 0.014 + h * 0.38, front - 0.012))
    for (const y of [0.014, 0.12, 0.245, 0.014 + h * 0.74]) kit.add('trim', new THREE.CylinderGeometry(0.067, 0.067, 0.026, 8, 1, false, -Math.PI / 2, Math.PI).translate(w / 2 - 0.085, y + 0.013, front - 0.012))
    kit.add('snow', new THREE.SphereGeometry(0.064, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.25, 1).translate(w / 2 - 0.085, 0.04 + h * 0.74, front - 0.012))
  }
  if (random() > 0.55) {
    const slope = new THREE.CylinderGeometry(0.52, 0.7, 0.085, 4).rotateY(Math.PI / 4).scale(w * 0.98, 1, d * 0.96)
    kit.add('metal', slope.translate(0, h + 0.075, 0))
    kit.box('snow', 0, h + 0.117, 0, w * 0.7, 0.007, d * 0.68)
    for (const dx of [-w * 0.22, w * 0.22]) kit.box('trim', dx, h + 0.04, front - 0.05, 0.036, 0.046, 0.05).box('glazing', dx, h + 0.045, front - 0.024, 0.024, 0.034, 0.003).box('snow', dx, h + 0.086, front - 0.048, 0.042, 0.006, 0.056)
  } else roofClutter(kit, random, 0, h + 0.02, 0, w, d)
  kit.box('brick', w / 2 - 0.03, h, -d * 0.2, 0.032, 0.11, 0.05).box('snow', w / 2 - 0.03, h + 0.11, -d * 0.2, 0.034, 0.006, 0.052)
  return kit.build()
}

/** Walk-up flats over shops, with an iron fire escape and often a water tank. */
function tenement(random: Random, w: number, d: number): Model {
  const kit = new Kit()
  const h = 0.625 + Math.floor(random() * 3) * FLOOR
  terrace(kit, random() > 0.35 ? 'brick' : 'brownstone', w, h, d)
  fireEscape(kit, (random() - 0.5) * (w - 0.16), d / 2, 0.15, h - 0.05)
  kit.box('storefront', 0, 0.016, d / 2 + 0.001, w - 0.03, 0.09, 0.01)
  kit.box('metal', 0, 0.104, d / 2 + 0.024, w - 0.03, 0.005, 0.05, 0.35).box('snow', 0, 0.109, d / 2 + 0.024, w - 0.03, 0.005, 0.048, 0.35)
  roofClutter(kit, random, 0, h + 0.02, 0.03, w, d)
  if (random() > 0.4) waterTower(kit, w * 0.2, h + 0.02, -d * 0.2, 1.1)
  return kit.build()
}

/** Low shop with a painted sign, awning and crates on the pavement. */
function shop(random: Random, w: number, d: number): Model {
  const kit = new Kit()
  const h = random() > 0.5 ? 0.25 : 0.2
  terrace(kit, 'brick', w, h, d)
  const front = d / 2
  kit.box('storefront', 0, 0.018, front + 0.002, w - 0.03, 0.1, 0.012)
  kit.box('metal', 0, 0.124, front + 0.03, w - 0.02, 0.006, 0.07, 0.4).box('snow', 0, 0.13, front + 0.03, w - 0.03, 0.006, 0.066, 0.4)
  kit.box('wood', 0, 0.15, front + 0.004, w * 0.72, 0.042, 0.014).box('glow', 0, 0.161, front + 0.012, w * 0.52, 0.02, 0.004)
  for (let i = 0; i < 3; i++) kit.box('wood', -w * 0.3 + i * 0.055, 0.014, front + 0.03, 0.046, 0.026, 0.032)
  roofClutter(kit, random, 0, h + 0.02, 0, w, d)
  return kit.build()
}

/** Narrow office block that steps back near the top. */
function loft(random: Random, w: number, d: number, floors: number): Model {
  const kit = new Kit()
  const h = (floors + Math.floor(random() * 3)) * FLOOR
  const wall: Surface = random() > 0.45 ? 'limestone' : 'brick'
  shell(kit, wall, 0, 0.014, 0, w - 0.004, h, d)
  shell(kit, wall, 0, 0.014 + h, -0.02, w * 0.74, 0.25, d * 0.72)
  kit.box('storefront', 0, 0.018, d / 2 + 0.002, w - 0.06, 0.095, 0.01)
  for (const side of [-1, 1]) kit.box('trim', side * (w / 2 - 0.02), 0.014, d / 2 + 0.006, 0.032, 0.15, 0.018)
  kit.box('trim', 0, 0.15, d / 2 + 0.006, w, 0.016, 0.024).box('snow', 0, 0.166, d / 2 + 0.008, w, 0.004, 0.022)
  roofClutter(kit, random, 0, h + 0.28, 0, w * 0.6, d * 0.5)
  if (random() > 0.4) waterTower(kit, w * 0.16, h + 0.28, -d * 0.14, 1.1)
  return kit.build()
}

/** Large L-shaped apartment house around a snowy yard. */
function courtHouse(random: Random): Model {
  const kit = new Kit()
  const h = 0.625 + Math.floor(random() * 2) * FLOOR
  const wall: Surface = random() > 0.5 ? 'brick' : 'brownstone'
  shell(kit, wall, 0, 0.014, 0.19, 0.71, h, 0.38)
  shell(kit, wall, -0.2, 0.014, -0.19, 0.31, h - FLOOR, 0.38, [1, 2, 3])
  fireEscape(kit, 0.2, 0.38, 0.15, h - 0.05)
  fireEscape(kit, -0.18, 0.38, 0.15, h - 0.05)
  kit.box('snow', 0.16, 0.014, -0.19, 0.38, 0.012, 0.36)
  for (const x of [0.08, 0.27]) branch(kit, random, at(x, 0.02, -0.2), at(0, 1, 0), 0.09, 0.01, 3)
  roofClutter(kit, random, 0.1, h + 0.02, 0.2, 0.5, 0.3)
  waterTower(kit, -0.2, h - FLOOR + 0.02, -0.2, 1.3)
  return kit.build()
}

/** Brick church with a steep snow roof and a corner steeple. */
function church(): Model {
  const kit = new Kit()
  kit.box('limestone', 0.05, 0.014, 0, 0.36, 0.26, 0.72)
  const gable = new THREE.CylinderGeometry(0.21, 0.21, 0.74, 3).rotateX(Math.PI / 2).rotateZ(Math.PI)
  gable.rotateZ(Math.PI)
  kit.add('snow', gable.scale(1.12, 1, 1).translate(0.05, 0.38, 0))
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      kit.box('trim', 0.05 + side * 0.19, 0.014, -0.3 + i * 0.12, 0.03, 0.22, 0.022)
      if (i < 5) kit.box('glazing', 0.05 + side * 0.181, 0.07, -0.24 + i * 0.12, 0.004, 0.14, 0.05)
    }
  }
  kit.tube('glass', 0.05, 0.24, 0.361, 0.05, 0.05, 0.004, 16)
  shell(kit, 'limestone', -0.2, 0.014, 0.27, 0.16, 0.5, 0.16)
  kit.tube('metal', -0.2, 0.53, 0.27, 0.105, 0.002, 0.42, 4)
  kit.box('wood', 0.05, 0.014, 0.362, 0.08, 0.13, 0.008)
  return kit.build()
}

function tree(random: Random): Model {
  const kit = new Kit()
  branch(kit, random, at(0, 0, 0), at((random() - 0.5) * 0.2, 1, (random() - 0.5) * 0.2).normalize(), 0.1 + random() * 0.05, 0.012, 3)
  return kit.build()
}

/** Street furniture. Each is modelled along x and placed by the street plan. */
function parkedCar(paint: 'paint' | 'cab'): Model {
  const kit = new Kit()
  car(kit, 0, 0, false, paint)
  return kit.build()
}

function streetLamp(): Model {
  const kit = new Kit()
  lampPost(kit, 0, 0, 0.07)
  return kit.build()
}

function snowBank(): Model {
  return new Kit().add('snow', new THREE.SphereGeometry(0.05, 10, 5).scale(1.7, 0.42, 0.5)).build()
}

function stripe(): Model {
  return new Kit().box('trim', 0, 0, 0, 0.014, 0.003, 0.075).build()
}

/** A low, uneven patch of deep snow. Many overlap to make one continuous park. */
function parkSnow(): Model {
  const shape = new THREE.CircleGeometry(0.86, 30).rotateX(-Math.PI / 2)
  const { position, uv } = shape.attributes
  for (let i = 1; i < position.count; i++) {
    const turn = Math.atan2(position.getZ(i), position.getX(i))
    const k = 1 + Math.sin(turn * 3) * 0.08 + Math.sin(turn * 7 + 1) * 0.04
    position.setXYZ(i, position.getX(i) * k, 0.008, position.getZ(i) * k)
  }
  position.setY(0, 0.03)
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / REPEAT, position.getZ(i) / REPEAT)
  shape.computeVertexNormals()
  return new Kit().add('snow', shape).build()
}

/** Pre-war offices: heavy stone base, brick shaft, crowned top. */
function offices(random: Random): Model {
  const kit = new Kit()
  const h = 0.5 + Math.floor(random() * 3) * 0.125
  shell(kit, 'limestone', 0, 0.014, 0, 0.71, 0.25, 0.76)
  const wall: Surface = random() > 0.5 ? 'limestone' : 'brick'
  // Two wings around a light court, joined at the back.
  shell(kit, wall, -0.215, 0.264, 0, 0.25, h, 0.66)
  shell(kit, wall, 0.215, 0.264, 0, 0.25, h, 0.66)
  shell(kit, wall, 0, 0.264, -0.12, 0.18, h, 0.34, [0, 2])
  for (const side of [-1, 1]) {
    kit.box('storefront', 0, 0.018, side * 0.381, 0.6, 0.085, 0.008)
    for (let i = 0; i < 5; i++) kit.box('trim', -0.32 + i * 0.16, 0.014, side * 0.385, 0.03, 0.22, 0.022)
  }
  const roof = 0.27 + h
  shell(kit, 'brick', -0.215, roof, -0.16, 0.17, 0.125, 0.2)
  roofClutter(kit, random, 0.215, roof, 0.1, 0.2, 0.4)
  waterTower(kit, 0.215, roof, -0.2, 1.4)
  return kit.build()
}

/** Art deco skyscraper: stone setbacks, vertical piers and a needle. */
function decoTower(random: Random): Model {
  const kit = new Kit()
  const tiers = [[0.71, 0.375], [0.62, 0.5], [0.48, 0.75 + Math.floor(random() * 3) * 0.125], [0.34, 0.25], [0.2, 0.125]]
  let y = 0.014
  for (const [w, h] of tiers) {
    if (w > 0.7) shell(kit, 'limestone', 0, y, 0, w, h, w)
    else {
      shell(kit, 'limestone', 0, y, 0, w, h, w * 0.72)
      shell(kit, 'limestone', 0, y, 0, w * 0.72, h + 0.03, w)
    }
    const count = Math.round(w / 0.125)
    for (let i = 0; i <= count; i++) {
      const offset = -w / 2 + (i * w) / count
      for (const side of [-1, 1]) {
        if (w < 0.7 && Math.abs(offset) > w * 0.361) continue
        kit.box('trim', offset, y, side * (w / 2 + 0.006), 0.016, h + 0.055, 0.02)
        kit.box('trim', side * (w / 2 + 0.006), y, offset, 0.02, h + 0.055, 0.016)
      }
    }
    y += h
  }
  kit.tube('metal', 0, y, 0, 0.075, 0.035, 0.12, 12).tube('metal', 0, y + 0.12, 0, 0.016, 0.002, 0.4, 8)
  kit.box('storefront', 0, 0.018, 0.358, 0.4, 0.1, 0.008).box('storefront', 0, 0.018, -0.358, 0.4, 0.1, 0.008)
  return kit.build()
}

/** Post-war glass slab on a stone podium. */
function glassTower(random: Random): Model {
  const kit = new Kit()
  const h = 1.75 + Math.floor(random() * 4) * 0.125
  shell(kit, 'limestone', 0, 0.014, 0, 0.71, 0.125, 0.74)
  for (const [w, d, height] of [[0.56, 0.36, h], [0.42, 0.48, h - 0.25]]) {
    kit.box('glass', 0, 0.14, 0, w, height, d)
    kit.sides(0, 0, w, d, ALL_SIDES, width => {
      const bays = Math.round(width / 0.0625)
      for (let i = 0; i <= bays; i++) kit.box('metal', -width / 2 + i * width / bays, 0.14, 0.006, 0.006, height, 0.014)
      for (let f = 0; f * 0.125 <= height; f++) kit.box('metal', 0, 0.14 + f * 0.125, 0.003, width, 0.011, 0.007)
      kit.box('metal', 0, 0.14 + height, 0.001, width + 0.016, 0.03, 0.02)
    })
    snowRoof(kit, 0, 0.14 + height, 0, w - 0.01, d - 0.01)
  }
  // Louvred plant room.
  kit.box('metal', -0.06, 0.14 + h, 0, 0.26, 0.09, 0.2)
  for (let i = 0; i < 7; i++) kit.box('metal', -0.06, 0.15 + h + i * 0.011, 0, 0.268, 0.004, 0.208)
  snowRoof(kit, -0.06, 0.23 + h, 0, 0.25, 0.19)
  kit.tube('metal', 0.1, 0.17 + h, 0.08, 0.005, 0.002, 0.34, 6)
  return kit.build()
}

/** Gas station: lit canopy over two pump islands, a kiosk and a tall price sign. */
function gasStation(random: Random): Model {
  const kit = new Kit()
  kit.box('asphalt', 0, 0.01, 0, 0.72, 0.006, 0.78)
  shell(kit, 'brick', -0.18, 0.012, -0.24, 0.32, 0.14, 0.28)
  kit.box('storefront', -0.18, 0.018, -0.098, 0.28, 0.085, 0.01)
  kit.box('trim', 0.1, 0.21, 0.12, 0.56, 0.035, 0.4).box('snow', 0.1, 0.245, 0.12, 0.55, 0.012, 0.39)
  for (const x of [-0.06, 0.26]) {
    kit.box('glow', x, 0.206, 0.12, 0.05, 0.005, 0.28)
    for (const z of [-0.02, 0.26]) kit.tube('metal', x, 0.012, z, 0.009, 0.009, 0.2, 8)
    kit.box('concrete', x, 0.012, 0.12, 0.05, 0.01, 0.3)
    for (const z of [0.05, 0.19]) kit.box('paint', x, 0.022, z, 0.028, 0.058, 0.02).box('glow', x + 0.0145, 0.056, z, 0.002, 0.014, 0.014)
  }
  car(kit, 0.1, 0.12, true)
  kit.tube('metal', 0.31, 0.012, -0.34, 0.008, 0.008, 0.36, 8)
  kit.box('metal', 0.29, 0.35, -0.34, 0.12, 0.09, 0.02).box('glow', 0.29, 0.368, -0.329, 0.095, 0.05, 0.003)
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

/**
 * Unknown city: a rough block for each lot size, picked by position alone. What really stands there
 * plays no part, so the outline gives nothing away.
 */
function outline(random: Random, w: number, d: number): Model {
  const kit = new Kit()
  const h = 0.25 + Math.floor(random() * 5) * FLOOR
  kit.box('farWall', 0, 0, 0, w, h, d).box('trim', 0, h - 0.012, 0, w + 0.016, 0.012, d + 0.02)
  kit.sides(0, 0, w, d, ALL_SIDES, width => { kit.box('farWall', 0, h, -0.007, width, 0.022, 0.014) })
  kit.box('snow', 0, h, 0, w - 0.025, 0.01, d - 0.025)
  kit.box('farWall', w * 0.15, h, -d * 0.2, 0.07, 0.06, 0.08)
  if (random() > 0.6) waterTower(kit, -w * 0.2, h, d * 0.1, 1.1)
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

const FOOTPRINT: Record<LotSize, [number, number]> = { narrow: [0.3, 0.38], wide: [0.42, 0.38], full: [0.72, 0.78] }

export type LotUse = 'outline' | 'homes' | 'offices' | 'towers' | 'shops'

/** Every building type for every lot size, several variants of each. */
export function createBuildings(): Record<LotUse, Record<LotSize, Model[]>> {
  const variants = (seed: number, count: number, ...makes: ((random: Random) => Model)[]) =>
    makes.flatMap((make, m) => Array.from({ length: count }, (_, i) => make(generator(seed * 97 + m * 53 + i * 31 + 5))))
  const small = (seed: number, count: number, ...makes: ((random: Random, w: number, d: number) => Model)[]) => ({
    narrow: variants(seed, count, ...makes.map(make => (random: Random) => make(random, ...FOOTPRINT.narrow))),
    wide: variants(seed + 1, count, ...makes.map(make => (random: Random) => make(random, ...FOOTPRINT.wide))),
  })
  return {
    outline: { ...small(1, 4, outline), full: variants(3, 4, random => outline(random, ...FOOTPRINT.full)) },
    homes: { ...small(4, 3, townHouse, tenement), full: [...variants(6, 3, courtHouse), church()] },
    offices: { ...small(7, 3, (random, w, d) => loft(random, w, d, 4)), full: variants(9, 4, offices) },
    towers: { ...small(10, 3, (random, w, d) => loft(random, w, d, 9)), full: variants(12, 3, decoTower, glassTower) },
    shops: { ...small(14, 3, shop), full: variants(16, 3, gasStation) },
  }
}

export function createFurniture() {
  return {
    car: parkedCar('paint'), cab: parkedCar('cab'), lamp: streetLamp(), bank: snowBank(), stripe: stripe(),
    parkSnow: parkSnow(), bridge: bridge(),
    trees: [1, 2, 3, 4].map(seed => tree(generator(seed * 131))),
  }
}
