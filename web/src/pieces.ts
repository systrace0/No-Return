import * as THREE from 'three'
import { tileX, tileZ } from './city'
import { OUT_OF_REACH, TILES, type View } from './sim'

const BONE = new THREE.MeshBasicMaterial({ color: 0xffffff })
const RED = new THREE.MeshBasicMaterial({ color: 0xff3344 })
const BONE_MARK = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true })
const RED_MARK = new THREE.MeshBasicMaterial({ color: 0xff3344, depthTest: false, transparent: true })
const SHADE = new THREE.MeshBasicMaterial({ color: 0x777777 })

const MARKER_HEIGHT = 0.75

function part(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  return mesh
}

/** Three soldiers standing in the street at the front edge of their tile. */
function squad(friendly: boolean): THREE.Group {
  const group = new THREE.Group()
  const coat = friendly ? BONE : RED
  for (const [x, z] of [[-0.18, 0.4], [0, 0.46], [0.18, 0.4]]) {
    group.add(part(new THREE.BoxGeometry(0.1, 0.2, 0.08), coat, x, 0.14, z))
    group.add(part(new THREE.SphereGeometry(0.055, 6, 5), coat, x, 0.3, z))
    group.add(part(new THREE.BoxGeometry(0.03, 0.03, 0.2), SHADE, x + 0.05, 0.18, z + 0.07))
  }
  // The marker ignores depth so a squad is never lost behind a tower.
  const marker = part(new THREE.OctahedronGeometry(0.13).scale(1, 1.5, 1), friendly ? BONE_MARK : RED_MARK, 0, MARKER_HEIGHT, 0.4)
  marker.renderOrder = 2
  group.add(marker)
  return group
}

/** A camp: low wall, one tent, a radio mast. */
function camp(friendly: boolean): THREE.Group {
  const group = new THREE.Group()
  const mark = friendly ? BONE : RED
  for (const side of [-0.44, 0.44]) {
    group.add(part(new THREE.BoxGeometry(0.94, 0.12, 0.06), SHADE, 0, 0.06, side))
    group.add(part(new THREE.BoxGeometry(0.06, 0.12, 0.94), SHADE, side, 0.06, 0))
  }
  const tent = part(new THREE.ConeGeometry(0.27, 0.32, 4), mark, -0.12, 0.16, -0.05)
  tent.rotation.y = Math.PI / 4
  group.add(tent, part(new THREE.BoxGeometry(0.03, 1.3, 0.03), mark, 0.27, 0.65, -0.25))
  group.add(part(new THREE.SphereGeometry(0.06, 6, 5), RED, 0.27, 1.33, -0.25))
  return group
}

/** Everything that stands on the map: squads, camps, and the marks for the selected squad. */
export class Pieces {
  readonly group = new THREE.Group()
  private readonly squads = new Map<number, THREE.Group>()
  private readonly camps = new Map<number, THREE.Group>()
  private readonly goals = new Map<number, THREE.Vector3>()
  private readonly reach = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.3, 0.36, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }), TILES)

  constructor() {
    this.reach.count = 0
    this.reach.frustumCulled = false
    this.reach.renderOrder = 1
    this.group.add(this.reach)
  }

  reset(): void {
    for (const model of [...this.squads.values(), ...this.camps.values()]) this.group.remove(model)
    this.squads.clear()
    this.camps.clear()
    this.goals.clear()
    this.mark(null, -1)
  }

  show(view: View): void {
    for (const [id, model] of this.squads) {
      if (!view.units.some(u => u.id === id)) {
        this.group.remove(model)
        this.squads.delete(id)
      }
    }
    for (const unit of view.units) {
      const goal = new THREE.Vector3(tileX(unit.tile), 0, tileZ(unit.tile))
      this.goals.set(unit.id, goal)
      if (!this.squads.has(unit.id)) {
        const model = squad(unit.owner === 0)
        model.position.copy(goal)
        this.squads.set(unit.id, model)
        this.group.add(model)
      }
    }
    for (const base of view.bases) {
      if (this.camps.has(base.owner)) continue
      const model = camp(base.owner === 0)
      model.position.set(tileX(base.tile), 0, tileZ(base.tile))
      this.camps.set(base.owner, model)
      this.group.add(model)
    }
  }

  /** Where a squad's marker floats, for picking it on screen. */
  markerOf(unit: number): THREE.Vector3 | null {
    const model = this.squads.get(unit)
    return model ? model.position.clone().add(new THREE.Vector3(0, MARKER_HEIGHT, 0.4)) : null
  }

  /** Marks where the selected squad can go. */
  mark(costs: Uint8Array | null, standing: number): void {
    const pose = new THREE.Object3D()
    let count = 0
    costs?.forEach((cost, tile) => {
      if (cost === OUT_OF_REACH || tile === standing) return
      pose.position.set(tileX(tile), 0.03, tileZ(tile))
      pose.updateMatrix()
      this.reach.setMatrixAt(count++, pose.matrix)
    })
    this.reach.count = count
    this.reach.instanceMatrix.needsUpdate = true
  }

  update(seconds: number): void {
    for (const [id, model] of this.squads) model.position.lerp(this.goals.get(id)!, 1 - Math.exp(-seconds * 6))
  }
}
