import type { AthletePose } from './basketball-art.ts'
import { clamp, distance, type Point } from './math.ts'
import type { Sport } from './league.ts'

export const STRIDE_FRAMES = 12

type Timing = { windup: number; release: number; recovery: number }
const pauses: Record<Sport, Partial<Record<AthletePose, Timing>>> = {
  basketball: {
    shoot: { windup: 120, release: 45, recovery: 104 },
    catch: { windup: 0, release: 30, recovery: 74 },
    rebound: { windup: 145, release: 53, recovery: 115 },
    brace: { windup: 76, release: 48, recovery: 92 },
    recoil: { windup: 76, release: 38, recovery: 108 },
  },
  soccer: {
    pass: { windup: 108, release: 41, recovery: 102 },
    shoot: { windup: 125, release: 42, recovery: 110 },
    catch: { windup: 94, release: 33, recovery: 86 },
    tackle: { windup: 105, release: 46, recovery: 105 },
    save: { windup: 136, release: 51, recovery: 146 },
  },
  hockey: {
    pass: { windup: 65, release: 35, recovery: 85 },
    shoot: { windup: 94, release: 33, recovery: 96 },
    catch: { windup: 84, release: 34, recovery: 85 },
    'puck-stop': { windup: 100, release: 49, recovery: 115 },
    save: { windup: 110, release: 61, recovery: 155 },
  },
  football: {
    pass: { windup: 138, release: 38, recovery: 100 },
    catch: { windup: 113, release: 52, recovery: 112 },
    brace: { windup: 0, release: 41, recovery: 82 },
    protect: { windup: 100, release: 48, recovery: 82 },
    handoff: { windup: 70, release: 32, recovery: 85 },
    'take-handoff': { windup: 96, release: 32, recovery: 82 },
  },
}

export function actionTiming(sport: Sport, pose: AthletePose, firstTime = false): Timing | undefined {
  if (firstTime && pose === 'shoot') return { windup: 36, release: 30, recovery: 78 }
  const timing = pauses[sport][pose]
  if (timing) return timing
  if (pose === 'pass' || pose === 'kick') return { windup: 84, release: 47, recovery: 92 }
}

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

export function movementTransition(elapsed: number, duration: number): { pose: 'push-off' | 'brake'; frame: number } | undefined {
  if (duration < 220) return
  const push = Math.min(102, duration * .24)
  const stop = Math.min(116, duration * .24)
  if (elapsed < push) return { pose: 'push-off', frame: Number(elapsed >= push / 2) }
  if (elapsed >= duration - stop) return { pose: 'brake', frame: Number(elapsed >= duration - stop * .42) }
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
  if (pose === 'celebrate') return { drawing: 'ready' as const, lean: 0, height: 1 }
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
