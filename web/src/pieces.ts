import * as THREE from 'three'
import { tileX, tileZ } from './city'
import type { Layout } from './layout'
import type { View } from './sim'

const RED = new THREE.MeshBasicMaterial({ color: 0xff0818 })
const cloth = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.95 })
const WHITES = cloth(0xc9ced6)
const DARK_COAT = cloth(0x2d3036)
const GEAR = cloth(0x4a4b45)
const SKIN = cloth(0xa9826c)
const STEEL = new THREE.MeshStandardMaterial({ color: 0x25272a, roughness: 0.45, metalness: 0.7 })
const CANVAS = new THREE.MeshStandardMaterial({ color: 0x74735f, roughness: 1, side: THREE.DoubleSide })
const SAND = cloth(0x8d8064)
const SNOW = cloth(0xdfe6f0)
const BONE_MARK = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true })
const RED_MARK = new THREE.MeshBasicMaterial({ color: 0xff0818, depthTest: false, transparent: true })

const MARKER_HEIGHT = 0.26
const GROUND = 0.012
const WALK_SPEED = 1.7

function part(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

/** Winter infantry about 0.13 high: helmet, padded coat, pack, boots and a rifle held ready. */
function soldier(friendly: boolean, stride: number): THREE.Group {
  const body = new THREE.Group()
  const coat = friendly ? WHITES : DARK_COAT
  for (const side of [-1, 1]) {
    const leg = part(new THREE.CapsuleGeometry(0.0095, 0.034, 3, 8), coat, side * 0.012, 0.031, side * stride)
    leg.rotation.x = -side * stride * 14
    body.add(leg, part(new THREE.BoxGeometry(0.016, 0.012, 0.028), STEEL, side * 0.012, 0.006, side * stride * 1.9 + 0.004))
    const arm = part(new THREE.CapsuleGeometry(0.0075, 0.03, 3, 8), coat, side * 0.022, 0.082, 0.014)
    arm.rotation.set(-1, 0, side * -0.45)
    body.add(arm)
  }
  body.add(part(new THREE.CapsuleGeometry(0.0195, 0.03, 4, 10).scale(1.05, 1, 0.8), coat, 0, 0.08, 0))
  body.add(part(new THREE.CylinderGeometry(0.0205, 0.0205, 0.007, 10).scale(1.05, 1, 0.85), GEAR, 0, 0.062, 0))
  body.add(part(new THREE.CapsuleGeometry(0.014, 0.018, 3, 8), GEAR, 0, 0.088, -0.024))
  body.add(part(new THREE.SphereGeometry(0.0115, 10, 8), SKIN, 0, 0.12, 0.002))
  body.add(part(new THREE.SphereGeometry(0.0155, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), friendly ? WHITES : STEEL, 0, 0.121, 0))
  const rifle = new THREE.Group()
  rifle.add(part(new THREE.BoxGeometry(0.005, 0.009, 0.045), STEEL, 0, 0, 0))
  rifle.add(part(new THREE.CylinderGeometry(0.0017, 0.0017, 0.04, 6).rotateX(Math.PI / 2), STEEL, 0, 0.002, 0.04))
  rifle.add(part(new THREE.BoxGeometry(0.004, 0.016, 0.007), STEEL, 0, -0.01, 0.004))
  rifle.position.set(0.006, 0.08, 0.034)
  rifle.rotation.set(0.25, -0.5, 0)
  body.add(rifle)
  if (!friendly) body.add(part(new THREE.CylinderGeometry(0.0085, 0.0085, 0.008, 8), RED, 0.024, 0.09, 0.008))
  return body
}

/** Four soldiers in loose file on the street at the front edge of their tile. */
function squad(friendly: boolean): THREE.Group {
  const group = new THREE.Group()
  for (const [x, z, turn] of [[-0.05, 0.035, 0.3], [0.045, 0.05, 0.1], [-0.035, -0.05, -0.2], [0.055, -0.035, 0.2]]) {
    const trooper = soldier(friendly, 0.012)
    trooper.position.set(x, 0, z)
    trooper.rotation.y = turn
    group.add(trooper)
  }
  // The marker ignores depth so a squad is never lost behind a tower.
  const marker = part(new THREE.ConeGeometry(0.045, 0.075, 4).rotateX(Math.PI), friendly ? BONE_MARK : RED_MARK, 0, MARKER_HEIGHT, 0)
  marker.renderOrder = 2
  marker.castShadow = false
  group.add(marker)
  if (friendly) {
    const lamp = new THREE.PointLight(0xffc88a, 0.35, 2.2, 1.6)
    lamp.position.set(0, 0.24, 0.05)
    group.add(lamp)
  }
  return group
}

function tent(x: number, z: number, turn: number): THREE.Group {
  const group = new THREE.Group()
  const shape = new THREE.Shape([[-0.1, 0], [-0.09, 0.06], [0, 0.12], [0.09, 0.06], [0.1, 0]].map(([a, b]) => new THREE.Vector2(a, b)))
  group.add(part(new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: false }), CANVAS, 0, 0, -0.13))
  for (const side of [-1, 1]) {
    const drift = part(new THREE.BoxGeometry(0.1, 0.006, 0.25), SNOW, side * 0.046, 0.094, 0)
    drift.rotation.z = -side * 0.588
    group.add(drift)
  }
  group.add(part(new THREE.BoxGeometry(0.05, 0.075, 0.004), STEEL, 0, 0.038, 0.132))
  group.position.set(x, 0.022, z)
  group.rotation.y = turn
  return group
}

/** A field camp: sandbag wall, tents, generator, crates and a radio mast with a red beacon. */
function camp(friendly: boolean): THREE.Group {
  const group = new THREE.Group()
  group.add(part(new THREE.CylinderGeometry(0.44, 0.47, 0.03, 24).scale(1.06, 1, 0.98), SNOW, 0, 0.007, 0))
  const bag = new THREE.CapsuleGeometry(0.014, 0.034, 3, 7).rotateZ(Math.PI / 2)
  const bags = new THREE.InstancedMesh(bag, SAND, 200)
  bags.castShadow = bags.receiveShadow = true
  const pose = new THREE.Object3D()
  let count = 0
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 40; i++) {
      const turn = ((i + (row % 2) / 2) / 40) * Math.PI * 2
      if (Math.abs(turn - Math.PI / 2) < 0.2) continue
      const radius = 0.415 + Math.sin(turn * 3 + 1) * 0.018
      pose.position.set(Math.cos(turn) * radius * 1.06, 0.034 + row * 0.023, Math.sin(turn) * radius)
      pose.rotation.y = Math.PI / 2 - turn + Math.sin(i * 7 + row) * 0.08
      pose.updateMatrix()
      bags.setMatrixAt(count++, pose.matrix)
    }
  }
  bags.count = count
  group.add(bags, tent(-0.17, -0.16, 0.25), tent(0.06, -0.2, -0.12), tent(-0.24, 0.12, 1.2))
  group.add(part(new THREE.BoxGeometry(0.12, 0.06, 0.07), STEEL, 0.27, 0.052, 0.08))
  group.add(part(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 8), STEEL, 0.31, 0.1, 0.08))
  for (const [x, y, z] of [[0.2, 0.044, 0.22], [0.255, 0.044, 0.2], [0.225, 0.088, 0.21]]) group.add(part(new THREE.BoxGeometry(0.046, 0.044, 0.046), SAND, x, y, z))
  // Lattice mast.
  for (const [x, z] of [[-0.02, -0.02], [0.02, -0.02], [0, 0.022]]) group.add(part(new THREE.CylinderGeometry(0.0025, 0.004, 0.95, 5), STEEL, 0.27 + x, 0.48, -0.19 + z))
  for (let y = 0.08; y < 0.94; y += 0.07) group.add(part(new THREE.TorusGeometry(0.022, 0.0018, 4, 3), STEEL, 0.27, y, -0.19).rotateX(Math.PI / 2))
  group.add(part(new THREE.SphereGeometry(0.015, 10, 8), RED, 0.27, 0.97, -0.19))
  if (friendly) {
    const fire = new THREE.PointLight(0xffb066, 0.7, 4, 1.5)
    fire.position.set(0, 0.35, 0.05)
    group.add(fire)
  }
  return group
}

/** Everything that stands on the map: squads, camps, and the marks for the selected squad. */
export class Pieces {
  readonly group = new THREE.Group()
  private readonly squads = new Map<number, THREE.Group>()
  private readonly stands = new Map<number, number>()
  private readonly camps = new Map<number, THREE.Group>()
  /** Remaining walk of each squad, as points on the ground. */
  private readonly walks = new Map<number, THREE.Vector3[]>()

  reset(): void {
    for (const model of [...this.squads.values(), ...this.camps.values()]) this.group.remove(model)
    this.squads.clear()
    this.camps.clear()
    this.walks.clear()
    this.stands.clear()
  }

  show(view: View, layout: Layout): void {
    for (const [id, model] of this.squads) {
      if (!view.units.some(u => u.id === id)) {
        this.group.remove(model)
        this.squads.delete(id)
      }
    }
    for (const unit of view.units) {
      // Inside a camp the squad gathers at the gate instead of out on the street.
      const inCamp = view.bases.some(b => b.tile === unit.tile)
      const [x, z] = inCamp ? [tileX(unit.tile), tileZ(unit.tile) + 0.26] : layout.spot(unit.tile)
      const model = this.squads.get(unit.id)
      if (!model) {
        const added = squad(unit.owner === 0)
        added.position.set(x, GROUND, z)
        this.squads.set(unit.id, added)
        this.group.add(added)
      } else if (this.stands.get(unit.id) !== unit.tile) {
        const steps = layout.path([model.position.x, model.position.z], [x, z])
        this.walks.set(unit.id, steps.map(([px, pz]) => new THREE.Vector3(px, GROUND, pz)))
      }
      this.stands.set(unit.id, unit.tile)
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
    return model ? model.position.clone().add(new THREE.Vector3(0, MARKER_HEIGHT, 0)) : null
  }

  update(seconds: number): void {
    for (const [id, steps] of this.walks) {
      const model = this.squads.get(id)
      if (!model) {
        this.walks.delete(id)
        continue
      }
      // Longer walks go faster, so no move keeps the player waiting.
      let left = seconds * WALK_SPEED * Math.max(1, steps.length / 14)
      while (steps.length && left > 0) {
        const way = steps[0].clone().sub(model.position)
        const far = way.length()
        if (far > 0.001) {
          const turn = Math.atan2(way.x, way.z) - model.rotation.y
          model.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, seconds * 10)
        }
        if (far <= left) {
          model.position.copy(steps.shift()!)
          left -= far
        } else {
          model.position.addScaledVector(way, left / far)
          left = 0
        }
      }
      if (!steps.length) this.walks.delete(id)
    }
  }
}
