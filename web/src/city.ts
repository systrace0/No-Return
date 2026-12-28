import * as THREE from 'three'
import { createBuildings, createFurniture, type LotUse, type Model } from './buildings'
import { Layout, type LotSize, type Prop } from './layout'
import { createMaterials, REPEAT, TileMap } from './materials'
import { Fog, Kind, OUT_OF_REACH, SIZE, TILES, type View } from './sim'

export const tileX = (tile: number) => (tile % SIZE) - SIZE / 2 + 0.5
export const tileZ = (tile: number) => Math.floor(tile / SIZE) - SIZE / 2 + 0.5

export function tileAt(x: number, z: number): number | null {
  const column = Math.floor(x + SIZE / 2)
  const row = Math.floor(z + SIZE / 2)
  return column < 0 || row < 0 || column >= SIZE || row >= SIZE ? null : row * SIZE + column
}

const LIGHT = { [Fog.Unseen]: 0.05, [Fog.Explored]: 0.3, [Fog.Visible]: 1 }
const CAMP_CLEARING = 0.84
const WATER_LEVEL = -0.16
const TREES_PER_TILE = 9

function hash(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return n - Math.floor(n)
}

/** Draws the street plan and fills its lots. Knows nothing about rules, only what the player may see. */
export class City {
  readonly group = new THREE.Group()
  layout!: Layout
  private readonly tiles = new TileMap()
  private readonly materials = createMaterials(this.tiles)
  private readonly buildings: Record<LotUse, Record<LotSize, THREE.InstancedMesh[]>>
  private readonly furniture: Record<Prop['kind'] | 'parkSnow' | 'bridge', THREE.InstancedMesh>
  private readonly trees: THREE.InstancedMesh[]
  private readonly instanced: THREE.InstancedMesh[] = []
  private readonly light = new Float32Array(TILES)
  private readonly goal = new Float32Array(TILES)
  private readonly pose = new THREE.Object3D()
  private settled = false

  constructor() {
    const place = (model: Model, limit: number) => this.instance(model, limit)
    const lots = (sizes: Record<LotSize, Model[]>) => ({
      narrow: sizes.narrow.map(m => place(m, 2500)),
      wide: sizes.wide.map(m => place(m, 2500)),
      full: sizes.full.map(m => place(m, 900)),
    })
    const models = createBuildings()
    this.buildings = {
      outline: lots(models.outline), homes: lots(models.homes), offices: lots(models.offices),
      towers: lots(models.towers), shops: lots(models.shops),
    }
    const extra = createFurniture()
    this.furniture = {
      car: place(extra.car, 9000), cab: place(extra.cab, 3000), lamp: place(extra.lamp, 6000),
      bank: place(extra.bank, 9000), stripe: place(extra.stripe, 12000),
      parkSnow: place(extra.parkSnow, TILES), bridge: place(extra.bridge, 40),
    }
    this.trees = extra.trees.map(m => place(m, TILES * TREES_PER_TILE))
  }

  private instance(model: Model, limit: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(model.geometry, model.surfaces.map(s => this.materials[s]), limit)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    this.instanced.push(mesh)
    this.group.add(mesh)
    return mesh
  }

  reset(): void {
    this.light.fill(0)
  }

  show(view: View): void {
    if (!this.layout) {
      this.layout = new Layout(view.kinds, view.boroughs)
      this.group.add(this.ground(), this.pavements(), this.water())
    }
    for (let t = 0; t < TILES; t++) this.goal[t] = LIGHT[view.fog[t] as keyof typeof LIGHT]
    this.settled = false
    this.fill(view)
  }

  /** Outlines the tiles a squad can reach, or clears the outline. */
  showReach(costs: Uint8Array | null): void {
    this.tiles.showReach.value = costs ? 1 : 0
    if (costs) for (let t = 0; t < TILES; t++) this.tiles.data[t * 4 + 1] = costs[t] === OUT_OF_REACH ? 0 : 255
    this.tiles.texture.needsUpdate = true
  }

  update(seconds: number): void {
    if (this.settled) return
    const ease = 1 - Math.exp(-seconds * 5)
    let change = 0
    for (let t = 0; t < TILES; t++) {
      const step = this.goal[t] - this.light[t]
      change = Math.max(change, Math.abs(step))
      this.light[t] += step * ease
      this.tiles.data[t * 4] = this.light[t] * 255
    }
    this.tiles.texture.needsUpdate = true
    this.settled = change < 0.002
  }

  private put(mesh: THREE.InstancedMesh, x: number, y: number, z: number, turn: number, scale = 1): void {
    if (mesh.count >= mesh.instanceMatrix.count) return
    this.pose.position.set(x, y, z)
    this.pose.rotation.y = turn
    this.pose.scale.setScalar(scale)
    this.pose.updateMatrix()
    mesh.setMatrixAt(mesh.count++, this.pose.matrix)
  }

  private fill(view: View): void {
    for (const mesh of this.instanced) mesh.count = 0
    const inCamp = (x: number, z: number, room: number) =>
      view.bases.some(b => Math.hypot(tileX(b.tile) - x, tileZ(b.tile) - z) < room)

    for (const lot of this.layout.lots) {
      const kind = view.kinds[lot.tile]
      const known = view.fog[lot.tile] !== Fog.Unseen
      if (known && kind === Kind.Park) continue
      if (inCamp(lot.x, lot.z, lot.size === 'full' ? CAMP_CLEARING + 0.16 : CAMP_CLEARING)) {
        // Lots cleared for the camp are left as snowy waste ground with a few trees.
        if (!inCamp(lot.x, lot.z, 0.58)) this.put(this.trees[Math.floor(lot.pick * 4)], lot.x, 0.012, lot.z, lot.pick * 6, 0.7 + lot.pick * 0.5)
        continue
      }
      const use: LotUse = !known ? 'outline'
        : kind === Kind.Tower ? 'towers'
          : kind === Kind.Offices ? 'offices'
            : kind === Kind.Shop && (lot.size === 'full' || lot.pick < 0.7) ? 'shops' : 'homes'
      const list = this.buildings[use][lot.size]
      this.put(list[Math.floor(lot.pick * 7919) % list.length], lot.x, 0, lot.z, lot.turn)
    }
    for (const prop of this.layout.props) {
      if (view.fog[prop.tile] === Fog.Unseen || inCamp(prop.x, prop.z, 0.5)) continue
      if (view.kinds[prop.tile] === Kind.Park && prop.kind !== 'lamp') continue
      this.put(this.furniture[prop.kind], prop.x, prop.kind === 'lamp' ? 0.012 : 0.002, prop.z, prop.turn, prop.kind === 'bank' ? 0.6 + prop.pick * 0.7 : 1)
    }
    for (let t = 0; t < TILES; t++) {
      if (view.kinds[t] === Kind.Bridge) this.put(this.furniture.bridge, tileX(t), 0, tileZ(t), this.layout.runsAcross(t) ? 0 : Math.PI / 2)
      if (view.kinds[t] !== Kind.Park || view.fog[t] === Fog.Unseen || inCamp(tileX(t), tileZ(t), 0.1)) continue
      this.put(this.furniture.parkSnow, tileX(t), 0.012 + hash(t, 1) * 0.004, tileZ(t), hash(t, 2) * 6)
      for (let i = 0; i < TREES_PER_TILE; i++) {
        const x = tileX(t) + (hash(t, i + 10) - 0.5) * 1.3
        const z = tileZ(t) + (hash(t, i + 30) - 0.5) * 1.3
        const tile = tileAt(x, z)
        // Trees may stray over a tile edge, but only into more park.
        if (tile === null || view.kinds[tile] !== Kind.Park || view.fog[tile] === Fog.Unseen || inCamp(x, z, 0.52)) continue
        this.put(this.trees[i % this.trees.length], x, 0.01, z, hash(t, i) * 6, 0.75 + hash(t, i + 50) * 0.7)
      }
    }
    for (const mesh of this.instanced) mesh.instanceMatrix.needsUpdate = true
  }

  /** Land as one sheet that dips under the water along curved shores. */
  private ground(): THREE.Mesh {
    const steps = SIZE * 7
    const sheet = new THREE.PlaneGeometry(SIZE, SIZE, steps, steps).rotateX(-Math.PI / 2)
    const { position, uv } = sheet.attributes
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i)
      const z = position.getZ(i)
      const inland = THREE.MathUtils.smoothstep(this.layout.shore(x + SIZE / 2, z + SIZE / 2), 0.38, 0.54)
      position.setY(i, (inland - 1) * 0.4)
      uv.setXY(i, x / 1.3, z / 1.3)
    }
    sheet.computeVertexNormals()
    const mesh = new THREE.Mesh(sheet, this.materials.street)
    mesh.receiveShadow = true
    return mesh
  }

  /** Raised pavements with kerbs. The gaps between them are the streets. */
  private pavements(): THREE.Mesh {
    const top = 0.014
    const points: number[] = []
    const uvs: number[] = []
    const quad = (...corners: [number, number, number][]) => {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        const [x, y, z] = corners[i]
        points.push(x, y, z)
        uvs.push((x + y) / REPEAT, (z + y) / REPEAT)
      }
    }
    for (const slab of this.layout.slabs) {
      for (let i = 0; i + 1 < slab.length; i++) {
        const [a, b] = [slab[i], slab[i + 1]]
        quad([a.left[0], top, a.left[1]], [a.right[0], top, a.right[1]], [b.right[0], top, b.right[1]], [b.left[0], top, b.left[1]])
        quad([b.left[0], top, b.left[1]], [b.left[0], -0.01, b.left[1]], [a.left[0], -0.01, a.left[1]], [a.left[0], top, a.left[1]])
        quad([a.right[0], top, a.right[1]], [a.right[0], -0.01, a.right[1]], [b.right[0], -0.01, b.right[1]], [b.right[0], top, b.right[1]])
      }
      const [first, last] = [slab[0], slab[slab.length - 1]]
      quad([first.left[0], top, first.left[1]], [first.left[0], -0.01, first.left[1]], [first.right[0], -0.01, first.right[1]], [first.right[0], top, first.right[1]])
      quad([last.right[0], top, last.right[1]], [last.right[0], -0.01, last.right[1]], [last.left[0], -0.01, last.left[1]], [last.left[0], top, last.left[1]])
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, this.materials.concrete)
    mesh.receiveShadow = true
    return mesh
  }

  private water(): THREE.Mesh {
    const sheet = new THREE.PlaneGeometry(SIZE * 3, SIZE * 3).rotateX(-Math.PI / 2)
    const mesh = new THREE.Mesh(sheet, new THREE.MeshStandardMaterial({ color: 0x03060a, roughness: 0.35, metalness: 0.2 }))
    mesh.position.y = WATER_LEVEL
    return mesh
  }
}
