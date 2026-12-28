/** Typed wrapper around the Blood simulation. The only file that touches WebAssembly memory. */
export const SIZE = 40
export const TILES = SIZE * SIZE

export const Kind = { Water: 0, Homes: 1, Offices: 2, Tower: 3, Park: 4, Bridge: 5, Shop: 6 } as const
export const Fog = { Unseen: 0, Explored: 1, Visible: 2 } as const
export const OUT_OF_REACH = 255

export type Unit = { id: number; owner: number; tile: number; moves: number }
export type Base = { owner: number; tile: number }
export type View = { round: number; kinds: Uint8Array; boroughs: Uint8Array; fog: Uint8Array; units: Unit[]; bases: Base[] }

type Exports = {
  memory: WebAssembly.Memory
  __wasm_call_ctors?: () => void
  blood_alloc(size: number, align: number): number
  sim_new(seed: number, bots: number): bigint
  sim_free(game: bigint): number
  sim_round(game: bigint): number
  sim_tiles(game: bigint, out: number, len: number): number
  sim_units(game: bigint, out: number, len: number): number
  sim_bases(game: bigint, out: number, len: number): number
  sim_reach(game: bigint, unit: number, out: number, len: number): number
  sim_move(game: bigint, unit: number, tile: number): number
  sim_end_turn(game: bigint): number
}

const BUFFER = 8192

export class Sim {
  private game = 0n
  private constructor(private readonly wasm: Exports, private readonly buffer: number) {}

  static async load(): Promise<Sim> {
    const response = await fetch('/sim.wasm')
    if (!response.ok) throw new Error('sim.wasm is missing. Run "npm run sim" first.')
    const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {})
    const wasm = instance.exports as unknown as Exports
    wasm.__wasm_call_ctors?.()
    const buffer = wasm.blood_alloc(BUFFER, 16) >>> 0
    if (buffer === 0) throw new Error('The simulation could not reserve memory.')
    return new Sim(wasm, buffer)
  }

  start(seed: number, bots: number): void {
    if (this.game !== 0n) this.wasm.sim_free(this.game)
    this.game = this.wasm.sim_new(seed, bots)
    if (this.game === 0n) throw new Error('The simulation could not start a match.')
  }

  view(): View {
    if (!this.wasm.sim_tiles(this.game, this.buffer, BUFFER)) throw new Error('The simulation lost the match.')
    const raw = this.bytes(TILES * 2)
    const kinds = new Uint8Array(TILES)
    const boroughs = new Uint8Array(TILES)
    const fog = new Uint8Array(TILES)
    for (let t = 0; t < TILES; t++) {
      kinds[t] = raw[t * 2] & 15
      boroughs[t] = raw[t * 2] >> 4
      fog[t] = raw[t * 2 + 1]
    }
    const units = this.records(this.wasm.sim_units(this.game, this.buffer, BUFFER), 4)
      .map(([id, owner, tile, moves]) => ({ id, owner, tile, moves }))
    const bases = this.records(this.wasm.sim_bases(this.game, this.buffer, BUFFER), 2)
      .map(([owner, tile]) => ({ owner, tile }))
    return { round: this.wasm.sim_round(this.game), kinds, boroughs, fog, units, bases }
  }

  /** Movement cost to every tile, or null if the unit is not the player's. */
  reach(unit: number): Uint8Array | null {
    return this.wasm.sim_reach(this.game, unit, this.buffer, BUFFER) ? this.bytes(TILES) : null
  }

  move(unit: number, tile: number): boolean {
    return this.wasm.sim_move(this.game, unit, tile) === 1
  }

  endTurn(): void {
    this.wasm.sim_end_turn(this.game)
  }

  /** Copies out: memory can move whenever the simulation allocates. */
  private bytes(length: number): Uint8Array {
    return new Uint8Array(this.wasm.memory.buffer, this.buffer, length).slice()
  }

  private records(count: number, fields: number): number[][] {
    const data = new DataView(this.bytes(count * fields * 4).buffer)
    return Array.from({ length: count }, (_, row) =>
      Array.from({ length: fields }, (_, field) => data.getUint32((row * fields + field) * 4, true)))
  }
}
