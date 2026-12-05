import type { AthletePose } from './basketball-art.ts'

type Sport = 'basketball' | 'soccer' | 'hockey' | 'football'
type ActionArt = 'jump-release' | 'court-gather' | 'screen-brace' | 'contact-recoil'
  | 'first-touch' | 'cross-swing' | 'keeper-gather'
  | 'pad-save' | 'stick-release' | 'puck-cushion'
  | 'secure-catch' | 'set-pads' | 'throw-release' | 'handoff-reach' | 'handoff-tuck'
type Joint = readonly [at: number, horizontal: number, vertical: number, spread: number]
const floor: Joint = [131 / 144, 0, 0, 0]

// Keyed displacement of the head, shoulder, hips and free leg. The contact point is fixed.
const joints: Record<ActionArt, readonly Joint[]> = {
  'jump-release': [[0, -.018, -.07, 0], [.34, -.035, -.085, .03], [.57, -.028, -.066, 0], [.75, .012, -.028, .05], floor, [1, 0, 0, 0]],
  'court-gather': [[0, -.038, .017, 0], [.34, -.062, .026, -.11], [.57, -.029, .032, -.06], [.75, .013, .016, .08], floor, [1, 0, 0, 0]],
  'screen-brace': [[0, .016, .064, 0], [.34, .03, .068, .17], [.52, .019, .058, .11], [.73, -.013, .024, .17], floor, [1, 0, 0, 0]],
  'contact-recoil': [[0, -.109, .02, 0], [.34, -.104, .038, -.04], [.57, -.057, .038, .05], [.76, .026, .018, .14], floor, [1, 0, 0, 0]],
  'first-touch': [[0, -.04, .055, 0], [.34, -.06, .04, -.05], [.54, -.034, .015, 0], [.72, .055, -.038, .16], floor, [1, 0, 0, 0]],
  'cross-swing': [[0, -.022, .028, 0], [.34, -.052, .03, .025], [.52, -.02, .019, 0], [.73, .075, -.025, .12], floor, [1, 0, 0, 0]],
  'keeper-gather': [[0, .092, .052, .02], [.34, .104, .056, .15], [.55, .056, .038, .1], [.74, -.01, .015, .1], floor, [1, 0, 0, 0]],
  'pad-save': [[0, .022, .037, 0], [.39, .055, .032, .02], [.58, .042, .036, .12], [.76, .025, .015, .27], floor, [1, 0, 0, 0]],
  'stick-release': [[0, .022, .01, 0], [.34, .086, .026, .09], [.55, .079, .035, .15], [.74, .014, .015, .12], floor, [1, 0, 0, 0]],
  'puck-cushion': [[0, -.011, .03, 0], [.34, -.046, .055, -.025], [.58, -.055, .043, -.08], [.76, .005, .018, .17], floor, [1, 0, 0, 0]],
  'secure-catch': [[0, .03, .074, 0], [.34, .064, .047, -.09], [.53, .023, .025, -.11], [.74, -.022, .014, .055], floor, [1, 0, 0, 0]],
  'set-pads': [[0, .043, .064, 0], [.34, .095, .071, .15], [.57, .048, .048, .052], [.74, -.017, .026, .08], floor, [1, 0, 0, 0]],
  'throw-release': [[0, .027, -.028, 0], [.34, .11, -.039, .14], [.53, .061, -.027, .03], [.72, -.021, .02, .06], floor, [1, 0, 0, 0]],
  'handoff-reach': [[0, .024, .024, 0], [.34, .05, .022, .055], [.55, .083, .009, .095], [.76, .01, .016, .06], floor, [1, 0, 0, 0]],
  'handoff-tuck': [[0, -.007, .038, 0], [.34, -.026, .046, -.095], [.55, -.066, .027, -.16], [.75, .01, .012, .065], floor, [1, 0, 0, 0]],
}
const peaks: Record<ActionArt, readonly number[]> = {
  'jump-release': [0, -.2, -.4, -.58, .68, 1, .8, .54, .26, .1, 0],
  'court-gather': [0, 0, .14, .28, .59, 1, .89, .56, .26, .1, 0],
  'screen-brace': [0, .16, .31, .55, .78, 1, 1, .84, .63, .19, 0],
  'contact-recoil': [0, 0, .04, .16, .81, 1, .7, .45, .28, .11, 0],
  'first-touch': [0, .1, .25, .5, 1, .8, .54, .3, .2, .08, 0],
  'cross-swing': [0, -.15, -.4, -.62, .83, 1, .66, .37, .19, .08, 0],
  'keeper-gather': [0, 0, .08, .25, .64, 1, .87, .63, .46, .12, 0],
  'pad-save': [0, .1, .2, .4, .67, 1, 1, .82, .58, .22, 0],
  'stick-release': [0, -.16, -.41, -.63, .77, 1, .81, .43, .23, .09, 0],
  'puck-cushion': [0, 0, .12, .27, .6, 1, .85, .58, .27, .1, 0],
  'secure-catch': [0, 0, .12, .34, .56, 1, .85, .61, .35, .13, 0],
  'set-pads': [0, .21, .51, .67, .78, .94, 1, .93, .63, .3, 0],
  'throw-release': [0, -.16, -.33, -.6, .79, 1, .82, .51, .3, .12, 0],
  'handoff-reach': [0, .13, .31, .5, .81, 1, .82, .54, .39, .11, 0],
  'handoff-tuck': [0, 0, .12, .31, .62, 1, 1, .71, .42, .13, 0],
}

export function sportActionArt(sport: Sport, pose: AthletePose, keeper: boolean): ActionArt | undefined {
  if (sport === 'basketball') {
    if (pose === 'shoot') return 'jump-release'
    if (pose === 'catch') return 'court-gather'
    if (pose === 'brace') return 'screen-brace'
    if (pose === 'recoil') return 'contact-recoil'
  }
  if (sport === 'soccer') {
    if (pose === 'catch') return keeper ? 'keeper-gather' : 'first-touch'
    if (!keeper && (pose === 'pass' || pose === 'shoot')) return 'cross-swing'
  }
  if (sport === 'hockey') {
    if (pose === 'catch') return keeper ? 'pad-save' : 'puck-cushion'
    if (pose === 'pass' || pose === 'shoot') return 'stick-release'
  }
  if (sport === 'football') {
    if (pose === 'catch') return 'secure-catch'
    if (pose === 'brace') return 'set-pads'
    if (pose === 'pass') return 'throw-release'
    if (pose === 'handoff') return 'handoff-reach'
    if (pose === 'take-handoff') return 'handoff-tuck'
  }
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
