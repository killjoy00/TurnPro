import type { AthletePose } from './basketball-art.ts'

type Sport = 'basketball' | 'soccer' | 'hockey' | 'football'
type ActionArt = 'jump-release' | 'first-touch' | 'cross-swing' | 'pad-save' | 'secure-catch'
type Joint = readonly [at: number, horizontal: number, vertical: number, spread: number]
const floor: Joint = [131 / 144, 0, 0, 0]

// Keyed displacement of the head, shoulder, hips and free leg. The contact point is fixed.
const joints: Record<ActionArt, readonly Joint[]> = {
  'jump-release': [[0, -.018, -.07, 0], [.34, -.035, -.085, .03], [.57, -.028, -.066, 0], [.75, .012, -.028, .05], floor, [1, 0, 0, 0]],
  'first-touch': [[0, -.04, .055, 0], [.34, -.06, .04, -.05], [.54, -.034, .015, 0], [.72, .055, -.038, .16], floor, [1, 0, 0, 0]],
  'cross-swing': [[0, -.022, .028, 0], [.34, -.052, .03, .025], [.52, -.02, .019, 0], [.73, .075, -.025, .12], floor, [1, 0, 0, 0]],
  'pad-save': [[0, .022, .037, 0], [.39, .055, .032, .02], [.58, .042, .036, .12], [.76, .025, .015, .27], floor, [1, 0, 0, 0]],
  'secure-catch': [[0, .03, .074, 0], [.34, .064, .047, -.09], [.53, .023, .025, -.11], [.74, -.022, .014, .055], floor, [1, 0, 0, 0]],
}
const peaks: Record<ActionArt, readonly number[]> = {
  'jump-release': [0, -.2, -.4, -.58, .68, 1, .8, .54, .26, .1, 0],
  'first-touch': [0, .1, .25, .5, 1, .8, .54, .3, .2, .08, 0],
  'cross-swing': [0, -.15, -.4, -.62, .83, 1, .66, .37, .19, .08, 0],
  'pad-save': [0, .1, .2, .4, .67, 1, 1, .82, .58, .22, 0],
  'secure-catch': [0, 0, .12, .34, .56, 1, .85, .61, .35, .13, 0],
}

export function sportActionArt(sport: Sport, pose: AthletePose, keeper: boolean): ActionArt | undefined {
  if (sport === 'basketball' && pose === 'shoot') return 'jump-release'
  if (sport === 'soccer' && !keeper && pose === 'catch') return 'first-touch'
  if (sport === 'soccer' && !keeper && (pose === 'pass' || pose === 'shoot')) return 'cross-swing'
  if (sport === 'hockey' && keeper && pose === 'catch') return 'pad-save'
  if (sport === 'football' && pose === 'catch') return 'secure-catch'
}

export function actionArtAt(action: ActionArt, frame: number, y: number) {
  const points = joints[action]
  const after = Math.max(1, points.findIndex(([at]) => y <= at))
  const [from, x0, dy0, w0] = points[after - 1]
  const [to, x1, dy1, w1] = points[after]
  const t = (y - from) / (to - from)
  const k = peaks[action][frame] ?? 0
  return { x: (x0 + (x1 - x0) * t) * k, y: y + (dy0 + (dy1 - dy0) * t) * k, width: 1 + (w0 + (w1 - w0) * t) * k }
}

export function paintSportAction(ctx: CanvasRenderingContext2D, image: CanvasImageSource, source: readonly [number, number, number, number],
  destination: readonly [number, number, number, number], action: ActionArt, frame: number) {
  const [sx, sy, sw, sh] = source
  const [dx, dy, dw, dh] = destination
  const slices = 24
  for (let i = 0; i < slices; i++) {
    const top = actionArtAt(action, frame, i / slices)
    const bottom = actionArtAt(action, frame, (i + 1) / slices)
    const width = (top.width + bottom.width) * .5 * dw
    ctx.drawImage(image, sx, sy + sh * i / slices, sw, sh / slices,
      dx + (dw - width) / 2 + (top.x + bottom.x) * .5 * dw, dy + top.y * dh,
      width, (bottom.y - top.y) * dh)
  }
}
