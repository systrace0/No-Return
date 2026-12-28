import { Kind, SIZE, TILES } from './sim'

/**
 * The street plan. Tiles decide rules; this decides what the city looks like, and ignores tile edges.
 * It depends only on public geography (land, water, bridges, boroughs), never on what a hidden tile
 * contains, so drawing it cannot give anything away.
 */
export type LotSize = 'narrow' | 'wide' | 'full'
export type Lot = { x: number; z: number; turn: number; size: LotSize; tile: number; pick: number }
export type Prop = { x: number; z: number; turn: number; tile: number; kind: 'car' | 'cab' | 'lamp' | 'bank' | 'stripe'; pick: number }
/** Outline of a raised pavement: pairs of left and right edge points along its length. */
export type Slab = { left: [number, number]; right: [number, number] }[]

type Plan = { angle: number; x: number; z: number; bend: number; wave: number }
const PLANS: Record<number, Plan> = {
  1: { angle: -0.125, x: 14, z: 15, bend: 0, wave: 1 },
  2: { angle: 0.16, x: 29.5, z: 4.5, bend: 0.5, wave: 0.42 },
  3: { angle: -0.3, x: 30, z: 18, bend: 0.6, wave: 0.3 },
  4: { angle: 0.42, x: 28, z: 30, bend: 0.45, wave: 0.34 },
  5: { angle: -0.55, x: 7, z: 35, bend: 0.7, wave: 0.5 },
}
const MODULE = 0.72
const NARROW = 0.3
const BLOCK_DEPTH = 0.92
const STREET = 0.24
const AVENUE = 0.32
const ROW = 0.38
/** Walking grid cells per world unit. */
const FINE = 12
const CELLS = SIZE * FINE
const ROAD = 0
const PAVEMENT = 1
const BLOCKED = 2

const random = (a: number, b: number, c: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453
  return n - Math.floor(n)
}

export class Layout {
  readonly lots: Lot[] = []
  readonly props: Prop[] = []
  readonly slabs: Slab[] = []
  private readonly walk = new Uint8Array(CELLS * CELLS).fill(BLOCKED)
  private readonly spots: [number, number][] = []

  constructor(private readonly kinds: Uint8Array, private readonly boroughs: Uint8Array) {
    for (let i = 0; i < CELLS * CELLS; i++) {
      const x = ((i % CELLS) + 0.5) / FINE
      const z = (Math.floor(i / CELLS) + 0.5) / FINE
      if (this.shore(x, z) > 0.56 || this.onBridge(x, z)) this.walk[i] = ROAD
    }
    for (const borough of [1, 2, 3, 4, 5]) this.layBorough(borough)
    for (let t = 0; t < TILES; t++) this.spots.push(this.findSpot(t))
  }

  /** 0 in open water, 1 inland, 0.5 on the waterline. Smooth, so shores curve. Tile units. */
  shore(x: number, z: number): number {
    const wobble = 0.16
    const wx = x + Math.sin(z * 2.1 + x * 0.7) * wobble + Math.sin(z * 5.3) * 0.05
    const wz = z + Math.sin(x * 1.9 - z * 0.6) * wobble + Math.sin(x * 4.7) * 0.05
    const cx = Math.floor(wx - 0.5)
    const cz = Math.floor(wz - 0.5)
    const fx = wx - 0.5 - cx
    const fz = wz - 0.5 - cz
    const land = (i: number, j: number) =>
      i < 0 || j < 0 || i >= SIZE || j >= SIZE ? 0 : Number(this.boroughs[j * SIZE + i] > 0)
    return (land(cx, cz) * (1 - fx) + land(cx + 1, cz) * fx) * (1 - fz)
      + (land(cx, cz + 1) * (1 - fx) + land(cx + 1, cz + 1) * fx) * fz
  }

  /** Where a squad stands on a tile: open street near the middle. World units. */
  spot(tile: number): [number, number] {
    return this.spots[tile]
  }

  /** A walk along streets and pavements between two world points. */
  path(from: [number, number], to: [number, number]): [number, number][] {
    const start = this.cell(from)
    const goal = this.cell(to)
    const came = new Map<number, number>([[start, start]])
    const queue = [start]
    for (let head = 0; head < queue.length && queue.length < 60000; head++) {
      const cell = queue[head]
      if (cell === goal) break
      const x = cell % CELLS
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const next = cell + dx + dz * CELLS
        if (x + dx < 0 || x + dx >= CELLS || next < 0 || next >= CELLS * CELLS) continue
        if (came.has(next) || (this.walk[next] === BLOCKED && next !== goal)) continue
        came.set(next, cell)
        queue.push(next)
      }
    }
    if (!came.has(goal)) return [to]
    const steps: [number, number][] = [to]
    for (let cell = came.get(goal)!, i = 0; cell !== start; cell = came.get(cell)!, i++) {
      if (i % 2 === 0) steps.push([((cell % CELLS) + 0.5) / FINE - SIZE / 2, (Math.floor(cell / CELLS) + 0.5) / FINE - SIZE / 2])
    }
    return steps.reverse()
  }

  private cell([x, z]: [number, number]): number {
    return Math.floor((z + SIZE / 2) * FINE) * CELLS + Math.floor((x + SIZE / 2) * FINE)
  }

  private findSpot(tile: number): [number, number] {
    const x0 = (tile % SIZE) * FINE
    const z0 = Math.floor(tile / SIZE) * FINE
    let best: [number, number] = [x0 + FINE / 2, z0 + FINE / 2]
    let score = Infinity
    for (let j = 1; j < FINE - 1; j++) {
      for (let i = 1; i < FINE - 1; i++) {
        let tight = 0
        for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) tight += this.walk[(z0 + j + dz) * CELLS + x0 + i + dx]
        const away = Math.hypot(i + 0.5 - FINE / 2, j + 0.5 - FINE / 2) + tight * 4
        if (away < score) {
          score = away
          best = [x0 + i + 0.5, z0 + j + 0.5]
        }
      }
    }
    return [best[0] / FINE - SIZE / 2, best[1] / FINE - SIZE / 2]
  }

  /** Bridge roadways run on a little way into the streets on both sides. */
  private onBridge(x: number, z: number): boolean {
    for (const [dx, dz] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const i = Math.floor(x) + dx
      const j = Math.floor(z) + dz
      if (i < 0 || j < 0 || i >= SIZE || j >= SIZE || this.kinds[j * SIZE + i] !== Kind.Bridge) continue
      const across = this.runsAcross(j * SIZE + i)
      const off = across ? Math.abs(z - j - 0.5) : Math.abs(x - i - 0.5)
      if (off < 0.27 && (across ? dz === 0 : dx === 0)) return true
    }
    return false
  }

  /** True for a bridge along x, false for one along z. */
  runsAcross(tile: number): boolean {
    return this.kinds[tile - 1] !== Kind.Water && this.kinds[tile + 1] !== Kind.Water
  }

  private buildable(borough: number, x: number, z: number): boolean {
    const i = Math.floor(x)
    const j = Math.floor(z)
    if (i < 0 || j < 0 || i >= SIZE || j >= SIZE) return false
    return this.boroughs[j * SIZE + i] === borough && this.shore(x, z) > 0.66 && !this.onBridge(x, z)
  }

  private layBorough(borough: number): void {
    const plan = PLANS[borough]
    const cos = Math.cos(plan.angle)
    const sin = Math.sin(plan.angle)
    const at = (u: number, v: number): [number, number] => {
      const w = v + Math.sin(u * plan.wave + borough) * plan.bend
      const s = u + Math.sin(v * plan.wave * 0.8) * plan.bend * 0.6
      return [plan.x + s * cos - w * sin, plan.z + s * sin + w * cos]
    }
    const heading = (u: number, v: number) => {
      const [ax, az] = at(u - 0.05, v)
      const [bx, bz] = at(u + 0.05, v)
      return Math.atan2(-(bz - az), bx - ax)
    }
    const fits = (u0: number, u1: number, v0: number, v1: number) =>
      [[u0, v0], [u1, v0], [u0, v1], [u1, v1], [(u0 + u1) / 2, (v0 + v1) / 2]].every(([u, v]) => this.buildable(borough, ...at(u, v)))
    const mark = (u0: number, u1: number, v0: number, v1: number, value: number) => {
      for (let u = u0; u <= u1; u += 0.03) {
        for (let v = v0; v <= v1; v += 0.03) {
          const [x, z] = at(u, v)
          this.walk[Math.floor(z * FINE) * CELLS + Math.floor(x * FINE)] = value
        }
      }
    }
    const world = (u: number, v: number) => {
      const [x, z] = at(u, v)
      return { x: x - SIZE / 2, z: z - SIZE / 2, tile: Math.floor(z) * SIZE + Math.floor(x) }
    }
    const addLot = (u0: number, u1: number, v0: number, v1: number, size: LotSize, back: boolean) => {
      if (!fits(u0, u1, v0, v1)) return
      const u = (u0 + u1) / 2
      const v = (v0 + v1) / 2
      const spot = world(u, v)
      mark(u0, u1, v0, v1, BLOCKED)
      this.lots.push({ ...spot, turn: heading(u, v) + (back ? Math.PI : 0), size, pick: random(spot.x, spot.z, 3) })
    }

    let u = -26
    for (let column = 0; u < 26; column++) {
      const modules = 2 + Math.floor(random(borough, column, 1) * 3)
      const length = modules * MODULE
      for (let row = 0; row < 48; row++) {
        const v = -26 + row * (BLOCK_DEPTH + STREET)
        this.laySlabs(u - 0.06, u + length + 0.06, v, borough, at, mark)
        for (let m = 0; m < modules; m++) {
          const m0 = u + m * MODULE
          const top = v + 0.07
          const bottom = v + BLOCK_DEPTH - 0.07
          const roll = random(borough * 7 + column, row, m)
          if (roll < (borough === 1 ? 0.5 : 0.22) && fits(m0, m0 + MODULE, top, bottom)) {
            addLot(m0, m0 + MODULE, top, bottom, 'full', roll * 50 % 1 > 0.5)
            continue
          }
          for (const back of [true, false]) {
            const v0 = back ? top : bottom - ROW
            const narrowFirst = random(column, row + m * 3, back ? 5 : 6) > 0.5
            const split = m0 + (narrowFirst ? NARROW : MODULE - NARROW)
            addLot(m0, split, v0, v0 + ROW, narrowFirst ? 'narrow' : 'wide', back)
            addLot(split, m0 + MODULE, v0, v0 + ROW, narrowFirst ? 'wide' : 'narrow', back)
          }
        }
        this.furnish(u, length, v, borough, at, heading, world)
      }
      u += length + (column % 3 === 0 ? AVENUE + 0.1 : AVENUE)
    }
  }

  private laySlabs(
    u0: number, u1: number, v: number, borough: number,
    at: (u: number, v: number) => [number, number],
    mark: (u0: number, u1: number, v0: number, v1: number, value: number) => void,
  ): void {
    // Each half of a block is followed along its length and cut where it meets shore, bridge or border.
    for (const half of [0, 1]) {
      const v0 = v + half * BLOCK_DEPTH / 2
      const v1 = v0 + BLOCK_DEPTH / 2
      let run: Slab = []
      const finish = () => {
        if (run.length > 2) this.slabs.push(run)
        run = []
      }
      const count = Math.round((u1 - u0) / 0.09)
      for (let i = 0; i <= count; i++) {
        const u = u0 + (i * (u1 - u0)) / count
        const left = at(u, v0)
        const right = at(u, v1)
        if (this.buildable(borough, ...left) && this.buildable(borough, ...right)) {
          // Rounded kerbs at the street corners.
          const end = Math.min(i, count - i)
          const cut = end === 0 ? 0.05 : 0
          const l = at(u, v0 + (half === 0 ? cut : 0))
          const r = at(u, v1 - (half === 1 ? cut : 0))
          run.push({ left: [l[0] - SIZE / 2, l[1] - SIZE / 2], right: [r[0] - SIZE / 2, r[1] - SIZE / 2] })
          mark(u - 0.045, u + 0.045, v0, v1, PAVEMENT)
        } else finish()
      }
      finish()
    }
  }

  private furnish(
    u0: number, length: number, v: number, borough: number,
    at: (u: number, v: number) => [number, number],
    heading: (u: number, v: number) => number,
    world: (u: number, v: number) => { x: number; z: number; tile: number },
  ): void {
    const put = (u: number, pv: number, kind: Prop['kind'], turn = 0) => {
      if (!this.buildable(borough, ...at(u, pv))) return
      const spot = world(u, pv)
      this.props.push({ ...spot, turn: heading(u, pv) + turn, kind, pick: random(spot.x, spot.z, 9) })
    }
    for (const [edge, side] of [[v - 0.035, 1], [v + BLOCK_DEPTH + 0.035, -1]]) {
      for (let u = u0 + 0.1; u < u0 + length - 0.05; u += 0.15) {
        const roll = random(u * 3.1, edge * 5.7, borough)
        if (roll < 0.36) put(u, edge, roll < 0.06 ? 'cab' : 'car', roll < 0.18 ? Math.PI : 0)
        else if (roll < 0.72) put(u, edge + side * 0.012, 'bank')
      }
      for (let u = u0 + 0.05; u < u0 + length; u += 0.7) put(u, edge + side * 0.06, 'lamp', side > 0 ? Math.PI / 2 : -Math.PI / 2)
    }
    // Crossings over the avenue, at both ends of the street.
    for (let i = 0; i < 6; i++) put(u0 + length + 0.09 + i * 0.03, v + 0.06, 'stripe')
    for (let i = 0; i < 6; i++) put(u0 + length + 0.09 + i * 0.03, v + BLOCK_DEPTH - 0.06, 'stripe')
  }
}
