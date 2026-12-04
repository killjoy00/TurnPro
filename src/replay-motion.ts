import type { AthletePose } from './basketball-art.ts'
import { clamp, distance, type Point } from './math.ts'

export const STRIDE_FRAMES = 12

export function flightFrames(from: Point, to: Point, launch: number, peak: number, landing: number) {
  // The ground path stays on the resolver's segment. Lift is a separate screen-space layer.
  return Array.from({ length: 9 }, (_, frame) => {
    const t = frame / 8
    return { point: { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t },
      offset: t, lift: launch * (1 - t) + landing * t + 4 * peak * t * (1 - t) }
  })
}

export function strideCycle(duration: number, pixels: number) {
  return clamp(duration * 56 / Math.max(pixels, 28), 245, 520)
}

export function strideFrame(elapsed: number, cycle: number, carrying = false) {
  return Math.floor(elapsed * STRIDE_FRAMES / cycle) % STRIDE_FRAMES + Number(carrying)
}

export function timedPath(points: readonly Point[]) {
  let traveled = 0
  const path = points.map((point, index) => {
    if (index) traveled += distance(points[index - 1], point)
    return { point, traveled }
  })
  return { length: traveled, waypoints: path.map(({ point, traveled: at }, index) =>
    ({ point, offset: traveled ? at / traveled : index / Math.max(1, points.length - 1) })) }
}

export function actionPose(pose: AthletePose, frame: number) {
  const neutral = { drawing: pose, lean: 0, height: 1 }
  if (pose === 'run' || pose === 'dribble' || pose === 'ready' || pose === 'guard') return neutral
  const anticipation = frame < 4
  const settling = frame >= 8
  const strength = [0, .36, .72, 1, 1, .84, .62, .45, .3, .15, 0][clamp(frame, 0, 10)]
  const drawing = anticipation || settling ? 'ready' : pose
  if (pose === 'recoil') return { drawing, lean: .16 * strength, height: 1 - .06 * strength }
  if (pose === 'brace' || pose === 'catch') return { drawing, lean: -.035 * strength, height: 1 - .075 * strength }
  if (pose === 'shoot') return { drawing, lean: anticipation ? .06 * strength : -.045 * strength,
    height: 1 + (anticipation ? -.08 : .025) * strength }
  return { drawing, lean: (anticipation ? .115 : -.086) * strength, height: 1 - .025 * strength }
}
