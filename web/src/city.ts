import * as THREE from 'three'
import { Fog, Kind, SIZE, TILES, type View } from './sim'

export const tileX = (tile: number) => (tile % SIZE) - SIZE / 2 + 0.5
export const tileZ = (tile: number) => Math.floor(tile / SIZE) - SIZE / 2 + 0.5

export function tileAt(x: number, z: number): number | null {
  const column = Math.floor(x + SIZE / 2)
  const row = Math.floor(z + SIZE / 2)
  return column < 0 || row < 0 || column >= SIZE || row >= SIZE ? null : row * SIZE + column
}

const MAX_BLOCKS = TILES * 4
const HOMES = [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]

/** Repeatable per-tile randomness, so a building looks the same every time. */
function hash(tile: number, salt: number): number {
  const n = Math.sin(tile * 127.1 + salt * 311.7) * 43758.5453
  return n - Math.floor(n)
}

function windowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 64
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#555'
  pen.fillRect(0, 0, 32, 64)
  for (let y = 2; y < 64; y += 6) {
    for (let x = 2; x < 32; x += 6) {
      pen.fillStyle = hash(x, y) > 0.8 ? '#fff' : '#1c1c1c'
      pen.fillRect(x, y, 3, 3)
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.magFilter = THREE.NearestFilter
  return texture
}

/** Buildings, ground and trees. Light is worked out per tile, so darkness is the fog of war. */
export class City {
  readonly group = new THREE.Group()
  private readonly ground: THREE.InstancedMesh
  private readonly blocks: THREE.InstancedMesh
  private readonly trees: THREE.InstancedMesh
  private readonly light = new Float32Array(TILES)
  private readonly goal = new Float32Array(TILES)
  private readonly rise = new Float32Array(TILES).fill(1)
  private view: View | null = null
  private settled = false
  private readonly pose = new THREE.Object3D()
  private readonly color = new THREE.Color()

  constructor() {
    const windows = windowTexture()
    const side = (shade: number) =>
      new THREE.MeshBasicMaterial({ map: windows, color: new THREE.Color(shade, shade, shade) })
    const snow = new THREE.MeshBasicMaterial({ color: 0xffffff })
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    this.blocks = new THREE.InstancedMesh(box, [side(0.5), side(0.85), snow, snow, side(0.7), side(0.4)], MAX_BLOCKS)
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    this.ground = new THREE.InstancedMesh(flat, new THREE.MeshBasicMaterial(), TILES)
    const cone = new THREE.ConeGeometry(0.11, 0.42, 5).translate(0, 0.21, 0)
    this.trees = new THREE.InstancedMesh(cone, new THREE.MeshBasicMaterial(), TILES * 4)
    for (const mesh of [this.blocks, this.ground, this.trees]) {
      mesh.frustumCulled = false
      this.group.add(mesh)
    }
  }

  reset(): void {
    this.view = null
    this.light.fill(0)
  }

  show(view: View): void {
    for (let t = 0; t < TILES; t++) {
      const fog = view.fog[t]
      if (this.view && this.view.fog[t] === Fog.Unseen && fog !== Fog.Unseen) this.rise[t] = 0.15
      let level = fog === Fog.Visible ? 0.52 : fog === Fog.Explored ? 0.2 : 0.075
      if (fog === Fog.Visible) {
        for (const lamp of [...view.units.filter(u => u.owner === 0), ...view.bases.filter(b => b.owner === 0)]) {
          const away = Math.hypot(tileX(t) - tileX(lamp.tile), tileZ(t) - tileZ(lamp.tile))
          level = Math.max(level, 0.95 - away * 0.2)
        }
      }
      this.goal[t] = level
    }
    this.view = view
    this.settled = false
  }

  update(seconds: number): void {
    if (!this.view || this.settled) return
    let change = 0
    const ease = 1 - Math.exp(-seconds * 5)
    let blocks = 0
    let trees = 0
    const based = new Set(this.view.bases.map(b => b.tile))
    for (let t = 0; t < TILES; t++) {
      change = Math.max(change, Math.abs(this.goal[t] - this.light[t]), 1 - this.rise[t])
      this.light[t] += (this.goal[t] - this.light[t]) * ease
      this.rise[t] += (1 - this.rise[t]) * ease
      const light = this.light[t]
      const kind = this.view.kinds[t]
      const x = tileX(t)
      const z = tileZ(t)
      const water = kind === Kind.Water
      const street = water ? 0 : kind === Kind.Park ? 0.85 : 0.5
      this.pose.position.set(x, water ? -0.25 : 0, z)
      this.pose.scale.set(0.97, 1, 0.97)
      this.pose.updateMatrix()
      this.ground.setMatrixAt(t, this.pose.matrix)
      this.ground.setColorAt(t, this.color.setScalar(water ? light * 0.12 : light * street))
      if (water || based.has(t)) continue

      const block = (dx: number, dz: number, w: number, h: number, d: number, shade = 1) => {
        this.pose.position.set(x + dx, 0, z + dz)
        this.pose.scale.set(w, h * this.rise[t], d)
        this.pose.updateMatrix()
        this.blocks.setMatrixAt(blocks, this.pose.matrix)
        this.blocks.setColorAt(blocks++, this.color.setScalar(Math.min(1, light * shade)))
      }
      if (kind === Kind.Bridge) {
        block(0, 0, 0.98, 0.05, 0.98, 1.5)
      } else if (kind === Kind.Park) {
        for (let i = 0; i < 4; i++) {
          this.pose.position.set(x + hash(t, i) * 0.8 - 0.4, 0, z + hash(t, i + 9) * 0.8 - 0.4)
          this.pose.scale.setScalar((0.7 + hash(t, i + 5) * 0.7) * this.rise[t])
          this.pose.updateMatrix()
          this.trees.setMatrixAt(trees, this.pose.matrix)
          this.trees.setColorAt(trees++, this.color.setScalar(light * 0.55))
        }
      } else if (kind === Kind.Tower) {
        const height = 1.1 + hash(t, 1) * 1.5
        block(0, 0, 0.72, height * 0.55, 0.72)
        block(0, 0, 0.44, height, 0.44)
      } else if (kind === Kind.Offices) {
        block(-0.2, 0, 0.36, 0.5 + hash(t, 1) * 0.6, 0.76)
        block(0.22, -0.14, 0.34, 0.35 + hash(t, 2) * 0.6, 0.46)
      } else if (kind === Kind.Shop) {
        block(0, 0.05, 0.74, 0.2, 0.5, 1.5)
        block(0.3, -0.34, 0.06, 0.55, 0.06, 2.2)
      } else {
        HOMES.forEach(([dx, dz], i) => block(dx, dz, 0.3, 0.16 + hash(t, i) * 0.22, 0.32))
      }
    }
    this.settled = change < 0.002
    this.blocks.count = blocks
    this.trees.count = trees
    for (const mesh of [this.blocks, this.ground, this.trees]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
}
