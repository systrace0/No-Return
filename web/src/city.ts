import * as THREE from 'three'
import { createModels, type Model } from './buildings'
import { createMaterials, streetTexture } from './materials'
import { Fog, Kind, SIZE, TILES, type View } from './sim'

export const tileX = (tile: number) => (tile % SIZE) - SIZE / 2 + 0.5
export const tileZ = (tile: number) => Math.floor(tile / SIZE) - SIZE / 2 + 0.5

export function tileAt(x: number, z: number): number | null {
  const column = Math.floor(x + SIZE / 2)
  const row = Math.floor(z + SIZE / 2)
  return column < 0 || row < 0 || column >= SIZE || row >= SIZE ? null : row * SIZE + column
}

/** Repeatable per-tile randomness, so a tile looks the same every time. */
function hash(tile: number, salt: number): number {
  const n = Math.sin(tile * 127.1 + salt * 311.7) * 43758.5453
  return n - Math.floor(n)
}

type Lot = { mesh: THREE.InstancedMesh; slot: number; turn: number }

/** Streets and buildings. Each tile's instance colour is its light level, which is the fog of war. */
export class City {
  readonly group = new THREE.Group()
  private readonly materials = createMaterials()
  private readonly ground: THREE.InstancedMesh
  private readonly water: THREE.InstancedMesh
  private readonly meshes: Record<keyof ReturnType<typeof createModels>, THREE.InstancedMesh[]>
  private readonly lots: (Lot | null)[] = new Array(TILES).fill(null)
  private readonly light = new Float32Array(TILES)
  private readonly goal = new Float32Array(TILES)
  private readonly rise = new Float32Array(TILES).fill(1)
  private readonly pose = new THREE.Object3D()
  private readonly color = new THREE.Color()
  private view: View | null = null
  private settled = false

  constructor() {
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    const street = streetTexture()
    this.ground = this.instanced(flat, new THREE.MeshStandardMaterial({ map: street.map, bumpMap: street.bump, roughness: 0.8 }))
    this.water = this.instanced(flat, new THREE.MeshStandardMaterial({ color: 0x1b2632, roughness: 0.25, metalness: 0.3 }))
    this.ground.castShadow = this.water.castShadow = false
    const models = createModels()
    const place = (list: Model[]) => list.map(m => this.instanced(m.geometry, m.surfaces.map(s => this.materials[s])))
    this.meshes = {
      outline: place(models.outline), homes: place(models.homes), offices: place(models.offices),
      towers: place(models.towers), shops: place(models.shops), parks: place(models.parks), bridge: place(models.bridge),
    }
  }

  private instanced(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[]): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, TILES)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    // Create the colours now: adding them later would force every shader to compile again.
    mesh.setColorAt(0, this.color.setScalar(0))
    this.group.add(mesh)
    return mesh
  }

  reset(): void {
    this.view = null
    this.light.fill(0)
  }

  show(view: View): void {
    for (let t = 0; t < TILES; t++) {
      const fog = view.fog[t]
      if (this.view && this.view.fog[t] === Fog.Unseen && fog !== Fog.Unseen) this.rise[t] = 0.15
      this.goal[t] = fog === Fog.Visible ? 1 : fog === Fog.Explored ? 0.3 : 0.05
    }
    this.view = view
    this.settled = false
    this.assignLots(view)
  }

  private assignLots(view: View): void {
    for (const mesh of [this.ground, this.water, ...Object.values(this.meshes).flat()]) mesh.count = 0
    const based = new Set(view.bases.map(b => b.tile))
    for (let t = 0; t < TILES; t++) {
      const kind = view.kinds[t]
      this.lots[t] = null
      if (based.has(t)) continue
      let list: THREE.InstancedMesh[]
      let turn = Math.floor(hash(t, 3) * 4)
      if (kind === Kind.Water) list = [this.water]
      else if (kind === Kind.Bridge) {
        list = this.meshes.bridge
        turn = view.kinds[t - 1] !== Kind.Water && view.kinds[t + 1] !== Kind.Water ? 0 : 1
      }
      else if (view.fog[t] === Fog.Unseen) list = this.meshes.outline
      else if (kind === Kind.Tower) list = this.meshes.towers
      else if (kind === Kind.Offices) list = this.meshes.offices
      else if (kind === Kind.Park) list = this.meshes.parks
      else if (kind === Kind.Shop) list = this.meshes.shops
      else list = this.meshes.homes
      const mesh = list[Math.floor(hash(t, 7) * list.length)]
      this.lots[t] = { mesh, slot: mesh.count++, turn }
    }
  }

  update(seconds: number): void {
    if (!this.view || this.settled) return
    const ease = 1 - Math.exp(-seconds * 5)
    let change = 0
    let streets = 0
    for (let t = 0; t < TILES; t++) {
      change = Math.max(change, Math.abs(this.goal[t] - this.light[t]), 1 - this.rise[t])
      this.light[t] += (this.goal[t] - this.light[t]) * ease
      this.rise[t] += (1 - this.rise[t]) * ease
      this.color.setScalar(this.light[t])
      const kind = this.view.kinds[t]
      const water = kind === Kind.Water
      this.pose.position.set(tileX(t), water ? -0.25 : 0, tileZ(t))
      this.pose.rotation.y = 0
      this.pose.scale.setScalar(1)
      if (!water && kind !== Kind.Bridge) {
        this.pose.updateMatrix()
        this.ground.setMatrixAt(streets, this.pose.matrix)
        this.ground.setColorAt(streets++, this.color)
      }
      const lot = this.lots[t]
      if (!lot) continue
      if (!water) {
        this.pose.rotation.y = lot.turn * Math.PI / 2
        this.pose.scale.y = this.rise[t]
      }
      this.pose.updateMatrix()
      lot.mesh.setMatrixAt(lot.slot, this.pose.matrix)
      lot.mesh.setColorAt(lot.slot, this.color)
    }
    this.ground.count = streets
    this.settled = change < 0.002
    for (const mesh of [this.ground, this.water, ...Object.values(this.meshes).flat()]) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }
  }
}
