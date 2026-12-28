import * as THREE from 'three'
import { SIZE, TILES } from './sim'

/** World size of one texture repeat: four windows wide and four floors high. */
export const REPEAT = 0.5

export type Surface =
  | 'brick' | 'brownstone' | 'limestone' | 'glass' | 'trim' | 'snow' | 'metal'
  | 'wood' | 'concrete' | 'asphalt' | 'bark' | 'storefront' | 'glow' | 'paint' | 'glazing' | 'farWall' | 'cab' | 'street'

type Pen = CanvasRenderingContext2D
type Sheet = { color: Pen; height: Pen; glow: Pen }
const PX = 1024

function pen(): Pen {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = PX
  return canvas.getContext('2d')!
}

const fill = (p: Pen, style: string, x = 0, y = 0, w = PX, h = PX) => {
  p.fillStyle = style
  p.fillRect(x, y, w, h)
}
const rgb = (r: number, g: number, b: number, k = 1) => `rgb(${r * k | 0},${g * k | 0},${b * k | 0})`
const between = (a: number, b: number) => a + Math.random() * (b - a)

/** Soft stains and speckle, so no surface looks freshly printed. */
function weather(p: Pen, marks: number, strength: number, light = false): void {
  for (let i = 0; i < marks; i++) {
    const x = Math.random() * PX
    const y = Math.random() * PX
    const r = between(8, 130)
    const stain = p.createRadialGradient(x, y, 0, x, y, r)
    const tone = light && Math.random() > 0.5 ? '255,255,255' : '0,0,0'
    stain.addColorStop(0, `rgba(${tone},${strength * Math.random()})`)
    stain.addColorStop(1, `rgba(${tone},0)`)
    p.fillStyle = stain
    p.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < marks * 60; i++) fill(p, `rgba(0,0,0,${strength * Math.random()})`, Math.random() * PX, Math.random() * PX, 2, 2)
}

function masonry(sheet: Sheet, tone: [number, number, number], rows: number, columns: number, joint: string): void {
  fill(sheet.color, joint)
  fill(sheet.height, '#555')
  const h = PX / rows
  const w = PX / columns
  for (let row = 0; row < rows; row++) {
    for (let column = -1; column < columns; column++) {
      const x = (column + (row % 2) / 2) * w
      fill(sheet.color, rgb(...tone, between(0.72, 1.18)), x + 1, row * h + 1, w - 2, h - 2)
      fill(sheet.height, rgb(150, 150, 150, between(0.85, 1.1)), x + 1, row * h + 1, w - 2, h - 2)
    }
  }
}

/** Sash windows with a stone lintel, a snowy sill and dark glass set back into the wall. */
function windows(sheet: Sheet, stone: string): void {
  const cell = PX / 4
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const x = column * cell + cell * 0.27
      const y = row * cell + cell * 0.2
      const w = cell * 0.46
      const h = cell * 0.6
      fill(sheet.color, stone, x - 14, y - 26, w + 28, 24)
      fill(sheet.height, '#ddd', x - 14, y - 26, w + 28, 24)
      fill(sheet.color, stone, x - 16, y + h, w + 32, 14)
      fill(sheet.color, '#e9eef5', x - 16, y + h - 7, w + 32, 9)
      fill(sheet.height, '#fff', x - 16, y + h - 7, w + 32, 21)
      fill(sheet.color, '#1a1a1c', x, y, w, h)
      fill(sheet.height, '#000', x, y, w, h)
      const pane = sheet.color.createLinearGradient(x, y, x + w, y + h)
      pane.addColorStop(0, '#39424f')
      pane.addColorStop(0.45, '#12161c')
      pane.addColorStop(1, '#242b35')
      sheet.color.fillStyle = pane
      sheet.color.fillRect(x + 7, y + 7, w - 14, h - 14)
      if (Math.random() > 0.5) fill(sheet.color, '#6f6a60', x + 7, y + 7, w - 14, h * between(0.12, 0.45))
      fill(sheet.glow, '#ffb765', x + 7, y + 7, w - 14, h - 14)
      for (const p of [sheet.color, sheet.glow]) {
        fill(p, p === sheet.color ? '#8d887d' : '#000', x + w / 2 - 3, y + 7, 6, h - 14)
        fill(p, p === sheet.color ? '#8d887d' : '#000', x + 7, y + h / 2 - 4, w - 14, 8)
      }
    }
  }
}

function curtainWall(sheet: Sheet): void {
  fill(sheet.color, '#59636d')
  fill(sheet.height, '#fff')
  const w = PX / 8
  const h = PX / 4
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 8; column++) {
      const x = column * w + 5
      const y = row * h + 40
      const pane = sheet.color.createLinearGradient(x, y, x + w, y + h)
      const k = between(0.6, 1.3)
      pane.addColorStop(0, rgb(120, 146, 174, k))
      pane.addColorStop(1, rgb(44, 58, 76, k))
      sheet.color.fillStyle = pane
      sheet.color.fillRect(x, y, w - 10, h - 46)
      fill(sheet.height, '#777', x, y, w - 10, h - 46)
      fill(sheet.glow, '#ffd9a0', x, y, w - 10, h - 46)
    }
  }
}

function noise(sheet: Sheet, tone: [number, number, number], spread: number, grain: number): void {
  fill(sheet.color, rgb(...tone))
  fill(sheet.height, '#888')
  for (let i = 0; i < 26000; i++) {
    const k = between(1 - spread, 1 + spread)
    const x = Math.random() * PX
    const y = Math.random() * PX
    const s = between(1, grain)
    fill(sheet.color, rgb(...tone, k), x, y, s, s)
    fill(sheet.height, rgb(136, 136, 136, k), x, y, s, s)
  }
}

function snowfield(sheet: Sheet): void {
  fill(sheet.color, '#dfe6f0')
  fill(sheet.height, '#808080')
  for (let i = 0; i < 500; i++) {
    const x = Math.random() * PX
    const y = Math.random() * PX
    const r = between(15, 110)
    for (const [p, tone] of [[sheet.color, Math.random() > 0.5 ? '255,255,255' : '176,190,212'], [sheet.height, Math.random() > 0.5 ? '255,255,255' : '40,40,40']] as const) {
      const drift = p.createRadialGradient(x, y, 0, x, y, r)
      drift.addColorStop(0, `rgba(${tone},0.3)`)
      drift.addColorStop(1, `rgba(${tone},0)`)
      p.fillStyle = drift
      p.fillRect(x - r, y - r, r * 2, r * 2)
    }
  }
}

function planks(sheet: Sheet): void {
  fill(sheet.height, '#333')
  for (let i = 0; i < 16; i++) {
    const k = between(0.65, 1.15)
    fill(sheet.color, rgb(108, 82, 58, k), i * 64, 0, 64, PX)
    fill(sheet.height, '#bbb', i * 64 + 4, 0, 56, PX)
    for (let j = 0; j < 14; j++) fill(sheet.color, `rgba(30,20,12,${Math.random() * 0.4})`, i * 64 + between(4, 58), 0, 2, PX)
  }
}

function storefront(sheet: Sheet): void {
  fill(sheet.color, '#23262a')
  fill(sheet.height, '#999')
  for (let i = 0; i < 4; i++) {
    fill(sheet.color, '#4d5962', i * 256 + 16, 150, 224, 700)
    fill(sheet.height, '#222', i * 256 + 16, 150, 224, 700)
    for (let shelf = 0; shelf < 4; shelf++) {
      for (let item = 0; item < 9; item++) {
        fill(sheet.color, rgb(150, 130, 105, between(0.3, 1)), i * 256 + 24 + item * 23, 320 + shelf * 135 - between(30, 80), 18, 80)
      }
    }
    fill(sheet.glow, '#7a5a34', i * 256 + 16, 150, 224, 700)
  }
}

/** Ploughed asphalt: grit, trodden slush and leftover snow. */
function street(sheet: Sheet): void {
  noise(sheet, [58, 61, 68], 0.35, 4)
  weather(sheet.color, 90, 0.3, true)
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * PX
    const y = Math.random() * PX
    const near = 0.5 + 0.5 * Math.sin((x / PX) * 12.566) * Math.cos((y / PX) * 18.85)
    if (Math.random() > near) continue
    for (const [p, tone] of [[sheet.color, '208,218,232'], [sheet.height, '255,255,255']] as const) {
      p.fillStyle = `rgba(${tone},${between(0.08, 0.4)})`
      p.beginPath()
      p.ellipse(x, y, between(3, 18), between(2, 9), between(0, 3), 0, 7)
      p.fill()
    }
  }
}

function texture(p: Pen, color: boolean): THREE.CanvasTexture {
  const made = new THREE.CanvasTexture(p.canvas)
  made.wrapS = made.wrapT = THREE.RepeatWrapping
  made.anisotropy = 8
  if (color) made.colorSpace = THREE.SRGBColorSpace
  return made
}

/** Turns painted heights into a normal map, and darkens the colour where the surface is low. */
function relief(sheet: Sheet, strength: number): THREE.CanvasTexture {
  const height = sheet.height.getImageData(0, 0, PX, PX).data
  const color = sheet.color.getImageData(0, 0, PX, PX)
  const out = sheet.height.createImageData(PX, PX)
  const at = (x: number, y: number) => height[(((y + PX) % PX) * PX + ((x + PX) % PX)) * 4] / 255
  for (let y = 0; y < PX; y++) {
    for (let x = 0; x < PX; x++) {
      const i = (y * PX + x) * 4
      const nx = (at(x - 1, y) - at(x + 1, y)) * strength
      const ny = (at(x, y + 1) - at(x, y - 1)) * strength
      const length = Math.hypot(nx, ny, 1)
      out.data[i] = (nx / length * 0.5 + 0.5) * 255
      out.data[i + 1] = (ny / length * 0.5 + 0.5) * 255
      out.data[i + 2] = (1 / length * 0.5 + 0.5) * 255
      out.data[i + 3] = 255
      const crevice = 0.6 + 0.4 * Math.min(1, height[i] / 150)
      for (let c = 0; c < 3; c++) color.data[i + c] *= crevice
    }
  }
  sheet.color.putImageData(color, 0, 0)
  sheet.height.putImageData(out, 0, 0)
  return texture(sheet.height, false)
}

/** Glass, frames, blinds and curtains that sit behind a real opening in the wall. */
function glazing(sheet: Sheet): void {
  fill(sheet.color, '#15171a')
  fill(sheet.height, '#444')
  const cell = PX / 4
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const x = column * cell + cell * 0.25
      const y = row * cell + cell * 0.18
      const w = cell * 0.5
      const h = cell * 0.64
      const pane = sheet.color.createLinearGradient(x, y, x + w, y + h)
      const k = between(0.7, 1.4)
      pane.addColorStop(0, rgb(66, 80, 98, k))
      pane.addColorStop(0.5, rgb(16, 21, 28, k))
      pane.addColorStop(1, rgb(40, 50, 62, k))
      sheet.color.fillStyle = pane
      sheet.color.fillRect(x, y, w, h)
      fill(sheet.glow, '#ffb765', x, y, w, h)
      const dressing = Math.random()
      if (dressing > 0.6) {
        const drop = h * between(0.15, 0.6)
        fill(sheet.color, '#8b8474', x, y, w, drop)
        for (let slat = 0; slat < drop; slat += 7) fill(sheet.color, 'rgba(0,0,0,.35)', x, y + slat, w, 2)
        fill(sheet.glow, 'rgba(60,30,8,.55)', x, y, w, drop)
      } else if (dressing > 0.3) {
        for (const side of [x, x + w * 0.74]) {
          fill(sheet.color, '#6d5a52', side, y, w * 0.26, h)
          fill(sheet.glow, 'rgba(70,28,12,.6)', side, y, w * 0.26, h)
        }
      }
      for (const [fx, fy, fw, fh] of [[x, y, w, 9], [x, y + h - 9, w, 9], [x, y, 9, h], [x + w - 9, y, 9, h], [x, y + h / 2 - 6, w, 12], [x + w / 2 - 3, y, 6, h]]) {
        fill(sheet.color, '#a19b8d', fx, fy, fw, fh)
        fill(sheet.height, '#fff', fx, fy, fw, fh)
        fill(sheet.glow, '#000', fx, fy, fw, fh)
      }
    }
  }
}

type Finish = { roughness: number; metalness?: number; bump?: number; glow?: number; cells?: [number, number]; lit?: number }

/**
 * One small picture of the whole map, a pixel per tile: red is light (the fog of war), green marks tiles
 * the selected squad can reach. Every material reads it by world position, so light flows smoothly
 * across buildings and streets instead of stopping at tile edges.
 */
export class TileMap {
  readonly data = new Uint8Array(TILES * 4)
  readonly texture = new THREE.DataTexture(this.data, SIZE, SIZE)
  readonly showReach = { value: 0 }

  constructor() {
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter
    this.texture.needsUpdate = true
  }

  apply(material: THREE.MeshStandardMaterial, glow?: { cells: [number, number]; lit: number }): void {
    material.onBeforeCompile = shader => {
      shader.uniforms.tileMap = { value: this.texture }
      shader.uniforms.showReach = this.showReach
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorldAt; varying vec2 vPlace; varying vec2 vCell;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 worldAt = vec4(transformed, 1.0);
          vPlace = vec2(0.0);
          #ifdef USE_INSTANCING
            worldAt = instanceMatrix * worldAt;
            vPlace = instanceMatrix[3].xz;
          #endif
          vWorldAt = (modelMatrix * worldAt).xyz;
          vCell = uv * vec2(${(glow?.cells[0] ?? 1).toFixed(1)}, ${(glow?.cells[1] ?? 1).toFixed(1)});`)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWorldAt; varying vec2 vPlace; varying vec2 vCell;
          uniform sampler2D tileMap; uniform float showReach;
          float reachAt(ivec2 tile) { return step(0.5, texelFetch(tileMap, clamp(tile, ivec2(0), ivec2(${SIZE - 1})), 0).g); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 onMap = vWorldAt.xz + ${(SIZE / 2).toFixed(1)};
          float tileLight = texture2D(tileMap, onMap / ${SIZE.toFixed(1)}).r;
          diffuseColor.rgb *= tileLight;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          ${glow ? `float pick = fract(sin(dot(floor(vCell) + vPlace * 7.31, vec2(12.9898, 78.233))) * 43758.5453);
          totalEmissiveRadiance *= step(pick, ${glow.lit.toFixed(3)}) * (0.45 + pick / ${glow.lit.toFixed(3)} * 0.55);` : ''}
          totalEmissiveRadiance *= tileLight * tileLight;
          if (showReach > 0.5 && vWorldAt.y < 0.045 && vWorldAt.y > -0.06) {
            ivec2 tile = ivec2(floor(onMap));
            vec2 inside = fract(onMap);
            float here = reachAt(tile);
            // A bright line around the whole reachable area, and faint dashes between its tiles.
            float rim = 0.0;
            rim = max(rim, step(inside.x, 0.028) * abs(here - reachAt(tile - ivec2(1, 0))));
            rim = max(rim, step(0.972, inside.x) * abs(here - reachAt(tile + ivec2(1, 0))));
            rim = max(rim, step(inside.y, 0.028) * abs(here - reachAt(tile - ivec2(0, 1))));
            rim = max(rim, step(0.972, inside.y) * abs(here - reachAt(tile + ivec2(0, 1))));
            vec2 edge = min(inside, 1.0 - inside);
            float dash = step(edge.x, 0.011) * step(0.5, fract(onMap.y * 8.0)) + step(edge.y, 0.011) * step(0.5, fract(onMap.x * 8.0));
            totalEmissiveRadiance += vec3(0.95, 0.93, 0.88) * (rim * 1.6 + here * min(dash, 1.0) * 0.13) + here * vec3(0.03, 0.029, 0.026);
          }`)
    }
    material.customProgramCacheKey = () => JSON.stringify(glow ?? null)
  }
}

function finished(tiles: TileMap, draw: (sheet: Sheet) => void, finish: Finish): THREE.MeshStandardMaterial {
  const sheet = { color: pen(), height: pen(), glow: pen() }
  fill(sheet.glow, '#000')
  draw(sheet)
  const normalMap = relief(sheet, (finish.bump ?? 1) * 2)
  const glows = finish.glow !== undefined
  const material = new THREE.MeshStandardMaterial({
    map: texture(sheet.color, true),
    normalMap,
    roughness: finish.roughness,
    metalness: finish.metalness ?? 0,
  })
  if (glows) {
    material.emissiveMap = texture(sheet.glow, true)
    material.emissive.set(0xffffff)
    material.emissiveIntensity = finish.glow!
  }
  tiles.apply(material, glows ? { cells: finish.cells ?? [4, 4], lit: finish.lit ?? 0.1 } : undefined)
  return material
}

export function createMaterials(tiles: TileMap): Record<Surface, THREE.MeshStandardMaterial> {
  const surface = (draw: (sheet: Sheet) => void, finish: Finish) => finished(tiles, draw, finish)
  const glow = new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xffc27a, emissiveIntensity: 2.4 })
  tiles.apply(glow)
  return {
    brick: surface(s => { masonry(s, [134, 74, 58], 64, 24, '#77695f'); weather(s.color, 90, 0.35) }, { roughness: 0.92, bump: 2 }),
    brownstone: surface(s => { masonry(s, [112, 82, 66], 24, 10, '#4d3b31'); weather(s.color, 90, 0.35) }, { roughness: 0.9, bump: 2 }),
    limestone: surface(s => { masonry(s, [160, 152, 136], 20, 8, '#857d70'); weather(s.color, 120, 0.4) }, { roughness: 0.85, bump: 2 }),
    glazing: surface(glazing, { roughness: 0.22, metalness: 0.25, bump: 2, glow: 1.9, lit: 0.09 }),
    farWall: surface(s => { masonry(s, [134, 118, 106], 32, 12, '#6a6058'); weather(s.color, 90, 0.35); windows(s, '#a39a8a') }, { roughness: 0.92, bump: 3 }),
    glass: surface(curtainWall, { roughness: 0.3, metalness: 0.05, bump: 2, glow: 1.3, cells: [8, 4], lit: 0.05 }),
    trim: surface(s => { noise(s, [150, 142, 128], 0.18, 5); weather(s.color, 80, 0.35) }, { roughness: 0.85 }),
    snow: surface(snowfield, { roughness: 0.95, bump: 3 }),
    metal: surface(s => { noise(s, [58, 60, 63], 0.3, 5); weather(s.color, 60, 0.3) }, { roughness: 0.55, metalness: 0.6 }),
    wood: surface(planks, { roughness: 0.9, bump: 2 }),
    concrete: surface(s => { noise(s, [122, 122, 124], 0.14, 4); for (let i = 0; i < 4; i++) { fill(s.color, '#555', 0, i * 256, PX, 5); fill(s.color, '#555', i * 256, 0, 5, PX) } weather(s.color, 160, 0.5, true) }, { roughness: 0.95 }),
    asphalt: surface(s => { noise(s, [58, 61, 67], 0.3, 4); weather(s.color, 60, 0.35, true) }, { roughness: 0.85 }),
    bark: surface(s => { noise(s, [70, 58, 48], 0.4, 7) }, { roughness: 1, bump: 2 }),
    storefront: surface(storefront, { roughness: 0.35, bump: 2, glow: 1, cells: [4, 1], lit: 0.45 }),
    cab: surface(s => { noise(s, [196, 142, 38], 0.08, 3) }, { roughness: 0.4, metalness: 0.2 }),
    street: surface(street, { roughness: 0.75, bump: 1 }),
    paint: surface(s => { noise(s, [84, 92, 104], 0.08, 3) }, { roughness: 0.4, metalness: 0.4 }),
    glow,
  }
}
