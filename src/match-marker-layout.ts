import type { Point } from './math.ts'

export function setMarkerDepth(marker: HTMLElement, position: Point) {
  marker.style.setProperty('--depth', String(2 + Math.round(position.y * 240)))
}

interface Mark {
  tag: HTMLElement
  position: Point
  priority: number
}

export function placeJerseyTags(marks: readonly Mark[], width: number, height: number) {
  const feet = marks.map(({ position }) => ({ x: position.x * width, y: position.y * height }))
  const occupied: { x: number; y: number; halfWidth: number; halfHeight: number }[] = []
  const ordered = marks.map((mark, index) => ({ ...mark, foot: feet[index] }))
    .sort((first, second) => second.priority - first.priority)
  for (const { tag, foot } of ordered) {
    const halfWidth = Math.ceil(tag.offsetWidth / 2)
    const halfHeight = Math.ceil(tag.offsetHeight / 2)
    const pad = 4
    const offsets = [0, -halfWidth - 8, halfWidth + 8, -2 * halfWidth - 12, 2 * halfWidth + 12]
    const below = Math.max(14, halfHeight + 7)
    const candidates = [below, below + 16, below + 32, -below - 4, -below - 20].flatMap(dy => offsets.map(dx => ({
      x: Math.max(halfWidth + pad, Math.min(width - halfWidth - pad, foot.x + dx)),
      y: Math.max(halfHeight + 2, Math.min(height - halfHeight - 2, foot.y + dy)),
      halfWidth, halfHeight,
    })))
    const clearsTags = (point: typeof candidates[number]) => occupied.every(other =>
      Math.abs(point.y - other.y) >= halfHeight + other.halfHeight + 2
      || Math.abs(point.x - other.x) >= halfWidth + other.halfWidth + 3)
    const slot = candidates.find(point =>
      clearsTags(point) && feet.every(other => other === foot || Math.abs(other.y - point.y) >= halfHeight + 4
        || Math.abs(other.x - point.x) >= halfWidth + 9))
      ?? candidates.find(clearsTags)
      ?? candidates[0]
    occupied.push(slot)
    tag.style.setProperty('--tag-x', `${slot.x - foot.x}px`)
    tag.style.setProperty('--tag-y', `${slot.y - foot.y}px`)
  }
}
