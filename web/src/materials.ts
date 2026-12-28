import * as THREE from 'three'

/** World size of one texture repeat: four windows wide and four floors high. */
export const REPEAT = 0.5

export type Surface =
  | 'brick' | 'brownstone' | 'limestone' | 'glass' | 'trim' | 'snow' | 'metal'
  | 'wood' | 'concrete' | 'asphalt' | 'bark' | 'storefront' | 'glow' | 'paint'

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
      pane.addColorStop(0, rgb(74, 92, 112, k))
      pane.addColorStop(1, rgb(22, 29, 38, k))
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

/** One city tile seen from above: snowy asphalt on the rim, tyre tracks and crossings. */
export function streetTexture(): { map: THREE.Texture; bump: THREE.Texture } {
  const sheet = { color: pen(), height: pen(), glow: pen() }
  noise(sheet, [62, 65, 72], 0.35, 4)
  weather(sheet.color, 70, 0.3, true)
  for (let i = 0; i < 1500; i++) {
    const along = Math.random() * PX
    const across = Math.random() > 0.5 ? between(0, 26) : between(60, 90)
    const size = between(4, 22)
    for (const [x, y] of [[along, across], [along, PX - across], [across, along], [PX - across, along]]) {
      sheet.color.fillStyle = `rgba(214,224,238,${between(0.1, 0.5)})`
      sheet.color.beginPath()
      sheet.color.arc(x, y, size / 2, 0, 7)
      sheet.color.fill()
    }
  }
  for (const corner of [100, PX - 100]) {
    for (let i = 0; i < 5; i++) {
      for (const edge of [6, PX - 76]) {
        fill(sheet.color, 'rgba(225,228,232,.7)', corner - 6, edge + i * 14, 34, 7)
        fill(sheet.color, 'rgba(225,228,232,.7)', edge + i * 14, corner - 6, 7, 34)
      }
    }
  }
  return { map: texture(sheet.color, true), bump: texture(sheet.height, false) }
}

function texture(p: Pen, color: boolean): THREE.CanvasTexture {
  const made = new THREE.CanvasTexture(p.canvas)
  made.wrapS = made.wrapT = THREE.RepeatWrapping
  made.anisotropy = 8
  if (color) made.colorSpace = THREE.SRGBColorSpace
  return made
}

type Finish = { roughness: number; metalness?: number; bump?: number; glow?: number; cells?: [number, number]; lit?: number }

/**
 * Instance colour carries the fog of war. three.js already applies it to reflected light; this also
 * applies it to glowing windows, and picks which windows glow so that no two buildings match.
 */
function followFog(material: THREE.MeshStandardMaterial, cells: [number, number], lit: number): void {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPlace; varying vec2 vCell;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vCell = uv * vec2(${cells[0].toFixed(1)}, ${cells[1].toFixed(1)});
        #ifdef USE_INSTANCING
          vPlace = instanceMatrix[3].xz;
        #else
          vPlace = vec2(0.0);
        #endif`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPlace; varying vec2 vCell;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float pick = fract(sin(dot(floor(vCell) + vPlace * 7.31, vec2(12.9898, 78.233))) * 43758.5453);
        totalEmissiveRadiance *= step(pick, ${lit.toFixed(3)}) * (0.45 + pick / ${lit.toFixed(3)} * 0.55);
        #ifdef USE_INSTANCING_COLOR
          totalEmissiveRadiance *= vColor.rgb;
        #endif`)
  }
  material.customProgramCacheKey = () => `${cells}|${lit}`
}

function surface(draw: (sheet: Sheet) => void, finish: Finish): THREE.MeshStandardMaterial {
  const sheet = { color: pen(), height: pen(), glow: pen() }
  fill(sheet.glow, '#000')
  draw(sheet)
  const glows = finish.glow !== undefined
  const material = new THREE.MeshStandardMaterial({
    map: texture(sheet.color, true),
    bumpMap: texture(sheet.height, false),
    bumpScale: finish.bump ?? 1,
    roughness: finish.roughness,
    metalness: finish.metalness ?? 0,
  })
  if (glows) {
    material.emissiveMap = texture(sheet.glow, true)
    material.emissive.set(0xffffff)
    material.emissiveIntensity = finish.glow!
    followFog(material, finish.cells ?? [4, 4], finish.lit ?? 0.1)
  }
  return material
}

export function createMaterials(): Record<Surface, THREE.MeshStandardMaterial> {
  const glow = new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xffc27a, emissiveIntensity: 2.4 })
  followFog(glow, [1, 1], 1)
  return {
    brick: surface(s => { masonry(s, [134, 74, 58], 64, 24, '#77695f'); weather(s.color, 90, 0.3); windows(s, '#a39a8a') }, { roughness: 0.92, bump: 3, glow: 1.9 }),
    brownstone: surface(s => { masonry(s, [112, 82, 66], 24, 10, '#4d3b31'); weather(s.color, 90, 0.3); windows(s, '#8a6d5a') }, { roughness: 0.9, bump: 3, glow: 1.9 }),
    limestone: surface(s => { masonry(s, [160, 152, 136], 20, 8, '#857d70'); weather(s.color, 120, 0.32); windows(s, '#c1b9a8') }, { roughness: 0.85, bump: 3, glow: 1.7, lit: 0.07 }),
    glass: surface(curtainWall, { roughness: 0.18, metalness: 0.55, bump: 2, glow: 1.3, cells: [8, 4], lit: 0.05 }),
    trim: surface(s => { noise(s, [150, 142, 128], 0.18, 5); weather(s.color, 80, 0.35) }, { roughness: 0.85 }),
    snow: surface(snowfield, { roughness: 0.95, bump: 3 }),
    metal: surface(s => { noise(s, [58, 60, 63], 0.3, 5); weather(s.color, 60, 0.3) }, { roughness: 0.55, metalness: 0.6 }),
    wood: surface(planks, { roughness: 0.9, bump: 2 }),
    concrete: surface(s => { noise(s, [122, 122, 124], 0.14, 4); for (let i = 0; i < 4; i++) { fill(s.color, '#555', 0, i * 256, PX, 5); fill(s.color, '#555', i * 256, 0, 5, PX) } weather(s.color, 60, 0.25, true) }, { roughness: 0.95 }),
    asphalt: surface(s => { noise(s, [58, 61, 67], 0.3, 4); weather(s.color, 60, 0.35, true) }, { roughness: 0.85 }),
    bark: surface(s => { noise(s, [70, 58, 48], 0.4, 7) }, { roughness: 1, bump: 2 }),
    storefront: surface(storefront, { roughness: 0.35, bump: 2, glow: 1, cells: [4, 1], lit: 0.45 }),
    paint: surface(s => { noise(s, [84, 92, 104], 0.08, 3) }, { roughness: 0.4, metalness: 0.4 }),
    glow,
  }
}
