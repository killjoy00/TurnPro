import type { Point } from './math.ts'

export function setMarkerDepth(marker: HTMLElement, position: Point) {
  marker.style.setProperty('--depth', String(2 + Math.round(position.y * 240)))
}

interface Mark {
  tag: HTMLElement
  position: Point
  named: boolean
}

export function placeJerseyTags(marks: readonly Mark[], width: number, height: number) {
  const feet = marks.map(({ position }) => ({ x: position.x * width, y: position.y * height }))
  const occupied: { x: number; y: number; half: number }[] = []
  const priority = marks.map((mark, index) => ({ ...mark, foot: feet[index] }))
    .sort((first, second) => Number(second.named) - Number(first.named))
  for (const { tag, foot } of priority) {
    const half = Math.ceil(tag.offsetWidth / 2)
    const pad = 4
    const offsets = [0, -half - 8, half + 8, -2 * half - 12, 2 * half + 12]
    const candidates = [14, 29, 44].flatMap(dy => offsets.map(dx => ({
      x: Math.max(half + pad, Math.min(width - half - pad, foot.x + dx)),
      y: Math.max(8, Math.min(height - 8, foot.y + dy)),
      half,
    })))
    const slot = candidates.find(point =>
      occupied.every(other => Math.abs(point.y - other.y) >= 14 || Math.abs(point.x - other.x) >= half + other.half + 3)
      && feet.every(other => other === foot || Math.abs(other.y - point.y) >= 10 || Math.abs(other.x - point.x) >= half + 9))
      ?? candidates.find(point => occupied.every(other =>
        Math.abs(point.y - other.y) >= 14 || Math.abs(point.x - other.x) >= half + other.half + 3))
      ?? candidates[0]
    occupied.push(slot)
    tag.style.setProperty('--tag-x', `${slot.x - foot.x}px`)
    tag.style.setProperty('--tag-y', `${slot.y - foot.y}px`)

  }
}
