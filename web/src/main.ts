import '@fontsource/departure-mono'
import * as THREE from 'three'
import { MapControls } from 'three/examples/jsm/controls/MapControls.js'
import { City, tileAt, tileX, tileZ } from './city'
import { DitherPass } from './dither'
import { Minimap } from './minimap'
import { Pieces } from './pieces'
import { OUT_OF_REACH, SIZE, Sim, type View } from './sim'
import './style.css'

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const canvas = el<HTMLCanvasElement>('city')
const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.shadowMap.enabled = true
const dither = new DitherPass(renderer)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x04060a)
scene.fog = new THREE.Fog(0x04060a, 22, 60)
scene.add(new THREE.HemisphereLight(0x8fa9d6, 0x2c2a30, 0.7))
const moon = new THREE.DirectionalLight(0xb4caff, 1.35)
moon.castShadow = true
moon.shadow.mapSize.set(4096, 4096)
moon.shadow.bias = -0.0006
moon.shadow.normalBias = 0.008
Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 })
scene.add(moon, moon.target)
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200)
const controls = new MapControls(camera, canvas)
controls.enableDamping = true
controls.minDistance = 2
controls.maxDistance = 34
controls.minPolarAngle = 0.35
controls.maxPolarAngle = 1.2

const city = new City()
const pieces = new Pieces()
scene.add(city.group, pieces.group)

const MOON_OFFSET = new THREE.Vector3(-10, 15, 9)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const flakes = new Float32Array(900 * 3).map(() => Math.random())
const snow = new THREE.Points(
  new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(flakes, 3)),
  new THREE.PointsMaterial({ color: 0x9fb0c8, size: 2, sizeAttenuation: false, transparent: true, opacity: 0.7 }))
snow.scale.set(26, 9, 26)
snow.frustumCulled = false
scene.add(snow)

const sim = await Sim.load()
let view: View
let selected: number | null = null
let playing = false
let bots = 2

const minimap = new Minimap(el<HTMLCanvasElement>('minimap'), (x, z) => lookAt(x, z))

function lookAt(x: number, z: number): void {
  const shift = new THREE.Vector3(x, 0, z).sub(controls.target)
  controls.target.add(shift)
  camera.position.add(shift)
}

function refresh(): void {
  view = sim.view()
  city.show(view)
  pieces.show(view)
  const unit = view.units.find(u => u.id === selected)
  pieces.mark(unit ? sim.reach(unit.id) : null, unit?.tile ?? -1)
  el('round').textContent = String(view.round)
  const moves = view.units.find(u => u.owner === 0)?.moves ?? 0
  el('squad-text').innerHTML = unit
    ? `squad: <b>${moves} ${moves === 1 ? 'move' : 'moves'} left</b>`
    : 'squad: <b>waiting</b>'
}

function startMatch(seed: number, count: number): void {
  selected = null
  city.reset()
  pieces.reset()
  sim.start(seed, count)
  refresh()
  const home = view.bases.find(b => b.owner === 0)!
  controls.target.set(tileX(home.tile), 0, tileZ(home.tile))
  camera.position.set(tileX(home.tile) + 1.7, 5.6, tileZ(home.tile) + 3.3)
}

function endRound(): void {
  if (!playing) return
  sim.endTurn()
  refresh()
}

function groundAt(x: number, y: number): THREE.Vector3 | null {
  const ray = new THREE.Raycaster()
  ray.setFromCamera(new THREE.Vector2(x, y), camera)
  return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0)), new THREE.Vector3())
}

function markerIsNear(unit: number, x: number, y: number): boolean {
  const spot = pieces.markerOf(unit)?.project(camera)
  return spot !== undefined && Math.hypot(((spot.x + 1) / 2) * innerWidth - x, ((1 - spot.y) / 2) * innerHeight - y) < 18
}

let pressed = { x: 0, y: 0 }
canvas.addEventListener('pointerdown', event => { pressed = { x: event.clientX, y: event.clientY } })
canvas.addEventListener('pointerup', event => {
  const dragged = Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 5
  if (!playing || dragged || event.button !== 0) return
  const point = groundAt((event.clientX / innerWidth) * 2 - 1, 1 - (event.clientY / innerHeight) * 2)
  const tile = point && tileAt(point.x, point.z)
  if (tile === null) return
  const own = view.units.find(u => u.owner === 0 && (u.tile === tile || markerIsNear(u.id, event.clientX, event.clientY)))
  if (own) {
    selected = selected === own.id ? null : own.id
  } else if (selected !== null) {
    const costs = sim.reach(selected)
    if (costs && costs[tile] !== OUT_OF_REACH) sim.move(selected, tile)
    else selected = null
  }
  refresh()
})

const held = new Set<string>()
addEventListener('keydown', event => {
  if (event.code === 'Space' && playing) {
    event.preventDefault()
    if (!event.repeat) endRound()
  }
  held.add(event.code)
})
addEventListener('keyup', event => held.delete(event.code))
addEventListener('blur', () => held.clear())

function panWithKeys(seconds: number): void {
  const right = Number(held.has('KeyD')) - Number(held.has('KeyA'))
  const ahead = Number(held.has('KeyW')) - Number(held.has('KeyS'))
  if (!right && !ahead) return
  const forward = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize()
  const step = forward.clone().multiplyScalar(ahead).add(new THREE.Vector3(-forward.z, 0, forward.x).multiplyScalar(right))
  step.multiplyScalar(seconds * camera.position.y)
  const edge = SIZE / 2
  lookAt(
    THREE.MathUtils.clamp(controls.target.x + step.x, -edge, edge),
    THREE.MathUtils.clamp(controls.target.z + step.z, -edge, edge))
}

for (const count of [1, 2, 3, 4]) {
  const button = document.createElement('button')
  button.textContent = String(count)
  button.setAttribute('aria-pressed', String(count === bots))
  button.onclick = () => {
    bots = count
    for (const other of el('bots').children) other.setAttribute('aria-pressed', String(other === button))
  }
  el('bots').append(button)
}
el('begin').onclick = () => {
  el('menu').hidden = true
  el('hud').hidden = false
  startMatch(crypto.getRandomValues(new Uint32Array(1))[0], bots)
  playing = true
}
el('end').onclick = event => {
  (event.currentTarget as HTMLElement).blur()
  endRound()
}

function resize(): void {
  renderer.setSize(innerWidth, innerHeight, false)
  dither.resize()
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()

// The menu looks out over a real, still-dark city.
startMatch(20, 1)

let last = performance.now()
renderer.setAnimationLoop(now => {
  const seconds = Math.min((now - last) / 1000, 0.1)
  last = now
  if (playing) panWithKeys(seconds)
  controls.enabled = playing
  controls.update()
  city.update(seconds)
  pieces.update(seconds)
  // Whole steps keep shadow edges from crawling while the camera moves.
  moon.target.position.set(Math.round(controls.target.x), 0, Math.round(controls.target.z))
  moon.position.copy(moon.target.position).add(MOON_OFFSET)
  snow.position.set(controls.target.x - 13, 0, controls.target.z - 13)
  if (!calm) {
    for (let i = 1; i < flakes.length; i += 3) flakes[i] = (flakes[i] - seconds * 0.07 + 1) % 1
    snow.geometry.attributes.position.needsUpdate = true
  }
  dither.render(scene, camera)
  if (playing) {
    const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => groundAt(x, y))
    minimap.draw(view, corners.filter(c => c !== null))
  }
})
