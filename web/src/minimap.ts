import { Fog, Kind, SIZE, type View } from './sim'

const INK = ['#0b0b0c', '#1f1f1f', '#4a4945', '#a9a598']

/** Top-down map with a draggable outline of what the camera shows. */
export class Minimap {
  private readonly pen: CanvasRenderingContext2D
  private readonly step: number

  constructor(private readonly canvas: HTMLCanvasElement, onMove: (x: number, z: number) => void) {
    this.pen = canvas.getContext('2d')!
    this.step = canvas.width / SIZE
    const go = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect()
      onMove(((event.clientX - box.left) / box.width - 0.5) * SIZE, ((event.clientY - box.top) / box.height - 0.5) * SIZE)
    }
    canvas.addEventListener('pointerdown', event => {
      canvas.setPointerCapture(event.pointerId)
      go(event)
    })
    canvas.addEventListener('pointermove', event => {
      if (canvas.hasPointerCapture(event.pointerId)) go(event)
    })
  }

  /** `corners` are the ground points under the four screen corners. */
  draw(view: View, corners: { x: number; z: number }[]): void {
    const { pen, step } = this
    pen.fillStyle = INK[0]
    pen.fillRect(0, 0, this.canvas.width, this.canvas.height)
    view.kinds.forEach((kind, tile) => {
      if (kind === Kind.Water) return
      const fog = view.fog[tile]
      pen.fillStyle = fog === Fog.Visible ? INK[3] : fog === Fog.Explored ? INK[2] : INK[1]
      pen.fillRect((tile % SIZE) * step, Math.floor(tile / SIZE) * step, step - 1, step - 1)
    })
    for (const { owner, tile } of [...view.bases, ...view.units]) {
      pen.fillStyle = owner === 0 ? '#fff' : '#f54052'
      pen.fillRect((tile % SIZE) * step - 1, Math.floor(tile / SIZE) * step - 1, step + 1, step + 1)
    }
    pen.strokeStyle = '#f54052'
    pen.lineWidth = 1.5
    pen.beginPath()
    for (const { x, z } of corners) pen.lineTo((x + SIZE / 2) * step, (z + SIZE / 2) * step)
    pen.closePath()
    pen.stroke()
  }
}
