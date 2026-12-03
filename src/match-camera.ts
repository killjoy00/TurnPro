import { clamp, type Point } from './math.ts'
import type { TurnEvent } from './match.ts'

export interface CameraFrame {
  zoom: number
  offset: Point
}

export interface SurfaceBounds {
  left: number
  right: number
  top: number
  bottom: number
}

export function boundsOf(first: Point, second: Point): SurfaceBounds {
  return {
    left: Math.min(first.x, second.x), right: Math.max(first.x, second.x),
    top: Math.min(first.y, second.y), bottom: Math.max(first.y, second.y),
  }
}

export function projectCamera(point: Point, frame: CameraFrame): Point {
  return { x: point.x * frame.zoom + frame.offset.x, y: point.y * frame.zoom + frame.offset.y }
}

function axisOffset(center: number, low: number, high: number, zoom: number, leading: number, trailing: number) {
  const min = 1 - high * zoom - trailing
  const max = leading - low * zoom
  return min > max ? (1 - (low + high) * zoom) / 2 : clamp(.5 - center * zoom, min, max)
}

export function closeUp(bounds: SurfaceBounds, subjects: readonly Point[], maxZoom: number): CameraFrame {
  let area = boundsOf(subjects[0], subjects[0])
  for (const point of subjects.slice(1)) {
    area = {
      left: Math.min(area.left, point.x), right: Math.max(area.right, point.x),
      top: Math.min(area.top, point.y), bottom: Math.max(area.bottom, point.y),
    }
  }
  const zoom = Math.max(1, Math.min(maxZoom, .77 / (area.right - area.left), .68 / (area.bottom - area.top)))
  if (zoom < 1.04) return { zoom: 1, offset: { x: 0, y: 0 } }
  return { zoom, offset: {
    x: axisOffset((area.left + area.right) / 2, bounds.left, bounds.right, zoom, .105, .105),
    y: axisOffset((area.top + area.bottom) / 2, bounds.top, bounds.bottom, zoom, .17, .09),
  } }
}

// Use one stable frame for the decisive recorded action. Wide plays get extra room.
export function replaySubjects(events: readonly TurnEvent[], fallback: Point,
  startingPlayers: readonly { id: string; position: Point }[] = []): readonly Point[] {
  const timeline = events.flatMap(event => event.cue ? [event.cue] : [])
  const shot = timeline.findIndex(cue => cue.type === 'ball' && (cue.action === 'shot' || cue.action === 'kick'))
  const firstPlay = timeline.findIndex(cue => cue.type === 'ball' || cue.type === 'drive')
  if (firstPlay < 0) return [fallback]
  const first = Math.max(0, shot >= 0 ? shot : firstPlay)
  let start = first
  let end = first
  const endsSequence = (index: number) => {
    const cue = timeline[index]
    return cue.type === 'reset' || cue.type === 'inbound' || cue.type === 'formation'
      || cue.type === 'ball' && (cue.action === 'interception' || cue.action === 'strip')
  }
  while (start > 0 && !endsSequence(start - 1)) start--
  while (shot < 0 && end + 1 < timeline.length && !endsSequence(end + 1)) end++
  const rebound = timeline[end + 1]
  if (shot >= 0 && rebound?.type === 'ball' && rebound.action === 'rebound') end++
  const positions = new Map(startingPlayers.map(player => [player.id, player.position]))
  const points: Point[] = []
  function include(athlete: string) {
    const position = positions.get(athlete)
    if (position) points.push(position)
  }
  for (let index = 0; index <= end; index++) {
    const cue = timeline[index]
    if ('moves' in cue) for (const move of cue.moves) positions.set(move.athlete, move.to)
    if ('athletes' in cue) for (const athlete of cue.athletes) positions.set(athlete.id, athlete.position)
    if (cue.type === 'drive') {
      positions.set(cue.result.athlete, cue.result.path.at(-1)!)
      if (index < start) continue
      points.push(...cue.result.path)
      if (cue.result.blocker) include(cue.result.blocker)
    } else if (cue.type === 'ball') {
      if (cue.receive) positions.set(cue.receive.athlete, cue.receive.to)
      if (index < start) continue
      points.push(cue.from, ...(cue.via ? [cue.via] : []), ...(cue.receive ? [cue.receive.from] : []), cue.to)
    } else if (index >= start && cue.type === 'contact') {
      include(cue.athlete)
      include(cue.opponent)
    } else if (index >= start && (cue.type === 'screen-coverage' || cue.type === 'box-coverage')) {
      include(cue.defender)
      include(cue.receiver)
    }
  }
  return points.length ? points : [fallback]
}

export function inCamera(point: Point, inset: Point) {
  return point.x >= inset.x && point.x <= 1 - inset.x && point.y >= inset.y && point.y <= 1 - inset.y
}

type MapAthlete = { position: Point; team: number; selected: boolean; holder: boolean }

export function paintCameraMap(canvas: HTMLCanvasElement, bounds: SurfaceBounds, frame: CameraFrame,
  athletes: readonly MapAthlete[], aspect: number) {
  const { width, height } = canvas
  const context = canvas.getContext('2d')!
  const worldWidth = (bounds.right - bounds.left) * aspect
  const worldHeight = bounds.bottom - bounds.top
  const scale = Math.min((width - 14) / worldWidth, (height - 14) / worldHeight)
  const spanX = worldWidth * scale
  const spanY = worldHeight * scale
  const left = (width - spanX) / 2
  const top = (height - spanY) / 2
  const project = (point: Point) => ({
    x: left + (point.x - bounds.left) * aspect * scale,
    y: top + (point.y - bounds.top) * scale,
  })

  context.clearRect(0, 0, width, height)
  context.fillStyle = '#254458'
  context.fillRect(left, top, spanX, spanY)
  context.strokeStyle = '#7da4b4'
  context.lineWidth = 1.1
  context.strokeRect(left, top, spanX, spanY)
  context.beginPath()
  if (spanX >= spanY) {
    context.moveTo(width / 2, top)
    context.lineTo(width / 2, top + spanY)
  } else {
    context.moveTo(left, height / 2)
    context.lineTo(left + spanX, height / 2)
  }
  context.stroke()

  const from = project({
    x: clamp(-frame.offset.x / frame.zoom, bounds.left, bounds.right),
    y: clamp(-frame.offset.y / frame.zoom, bounds.top, bounds.bottom),
  })
  const to = project({
    x: clamp((1 - frame.offset.x) / frame.zoom, bounds.left, bounds.right),
    y: clamp((1 - frame.offset.y) / frame.zoom, bounds.top, bounds.bottom),
  })
  context.fillStyle = '#a6e7eb28'
  context.fillRect(from.x, from.y, to.x - from.x, to.y - from.y)
  context.strokeStyle = '#c7fbff'
  context.strokeRect(from.x, from.y, to.x - from.x, to.y - from.y)
  for (const athlete of athletes) {
    const { x, y } = project(athlete.position)
    context.fillStyle = athlete.team === 0 ? '#89e5eb' : '#ffb074'
    if (athlete.team === 1) context.fillRect(x - 2.8, y - 2.8, 5.6, 5.6)
    else {
      context.beginPath()
      context.arc(x, y, 2.9, 0, Math.PI * 2)
      context.fill()
    }
    if (athlete.selected || athlete.holder) {
      context.beginPath()
      context.arc(x, y, 5.1, 0, Math.PI * 2)
      context.strokeStyle = athlete.holder ? '#ffe6a6' : '#fff'
      context.stroke()
    }
  }
}
