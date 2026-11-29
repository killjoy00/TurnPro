import type { AthleteSnapshot } from './match.ts'
import type { Point } from './math.ts'

export type BasketballPose = 'ready' | 'guard' | 'run' | 'dribble' | 'pass' | 'shoot' | 'brace' | 'recoil' | 'catch'

const skinTones = [
  ['#b87753', '#754739'], ['#d59769', '#9b5b47'], ['#e5aa7c', '#ab6e58'],
  ['#f3c6a0', '#c0846e'], ['#916248', '#593b36'],
]
const hairTones = ['#25263b', '#482e36', '#282336', '#713c35', '#24243a']
const ink = '#201e35'
const uniforms = [
  { body: '#28c8d5', shade: '#197caa', trim: '#d2fff0', number: '#152842', shorts: '#23547c', shoe: '#a7f2e9' },
  { body: '#fff2d8', shade: '#e7ad8e', trim: '#b7314d', number: '#61263c', shorts: '#9f3450', shoe: '#ffe8c4' },
]
const frames = new Map<string, HTMLCanvasElement>()

export function basketballDirection(from: Point, to: Point): number {
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  return (Math.round(angle / (Math.PI / 4)) + 8) % 8
}

function drawFrame(athlete: AthleteSnapshot, portrait: boolean, facing: number, pose: BasketballPose, phase: number) {
  const key = [athlete.name, athlete.number, athlete.team, portrait, facing, pose, phase].join('/')
  const saved = frames.get(key)
  if (saved) return saved
  const seed = [...athlete.name].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) >>> 0, 7)
  const canvas = document.createElement('canvas')
  canvas.width = portrait ? 100 : 120
  canvas.height = portrait ? 100 : 170
  const ctx = canvas.getContext('2d')!
  const kit = uniforms[athlete.team]
  const [skin, shade] = skinTones[seed % skinTones.length]
  const hair = hairTones[(seed >>> 4) % hairTones.length]
  const stature = .94 + (seed % 11) / 100
  const build = .89 + ((seed >>> 6) % 26) / 100
  const heading = facing * Math.PI / 4
  const angle = heading + Math.cos(heading) * .61
  const forward = { x: Math.cos(angle), y: Math.sin(angle) }
  const side = { x: -forward.y, y: forward.x }
  const movement = pose === 'run' || pose === 'dribble'
  const stride = movement ? (phase === 1 ? 17 : phase === 2 ? -17 : 0) : 0
  const rise = pose === 'shoot' ? 7 : 0
  const planted = pose === 'brace' || pose === 'guard'
  const crouch = pose === 'brace' || pose === 'recoil' ? 11 : pose === 'guard' ? 8 : movement ? 5 : 3
  const lean = pose === 'recoil' ? -12 : pose === 'brace' ? -4 : movement ? 9 : 1

  // The floor origin stays fixed through every facing and pose. Only the silhouette moves around it.
  const joint = (lateral: number, depth: number, height: number) => ({
    x: 60 + lateral * side.x + depth * forward.x,
    y: 147 + (lateral * side.y + depth * forward.y) * .29 - height * stature,
  })
  const offset = (point: Point, x: number, y: number) => ({ x: point.x + x, y: point.y + y })
  const trace = (points: readonly Point[]) => {
    ctx.beginPath()
    ctx.moveTo(points[0].x, points[0].y)
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y)
  }
  const polygon = (points: readonly Point[], color: string, outline = false) => {
    trace(points)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    if (outline) {
      ctx.lineWidth = 3.1
      ctx.strokeStyle = ink
      ctx.stroke()
    }
  }
  const line = (points: readonly Point[], width: number, color: string) => {
    trace(points)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  const limbStroke = (points: readonly Point[], width: number, color: string) => {
    line(points, width + 5, ink)
    line(points, width, color)
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (portrait) {
    ctx.scale(1.8, 1.8)
    ctx.translate(-32, -18)
  }

  const limbs = side.y < 0 ? [1, -1] : [-1, 1]
  const [farSide, nearSide] = limbs
  const hip = joint(0, lean * .4, 65 - crouch + rise)
  const torso = joint(0, lean * .65, 86 - crouch + rise)
  const head = joint(0, lean + 1, 114 - crouch + rise)
  const shoulderWidth = 17 * build

  for (const limb of limbs) {
    const step = movement ? stride * limb : 5 * limb
    const highFoot = movement && step < -1 ? 9 : 0
    const foot = joint(limb * (planted ? 15 : 10) * build, step + limb * 2, highFoot + rise)
    const knee = joint(limb * 9 * build, step * .67 + (movement ? 7 : 4), 29 - crouch * .28 + highFoot + rise)
    const thigh = joint(limb * 7 * build, lean * .45, 61 - crouch + rise)
    limbStroke([knee, foot], 8 * build, limb === nearSide ? skin : shade)
    const hem = { x: knee.x * .77 + thigh.x * .23, y: knee.y * .77 + thigh.y * .23 }
    limbStroke([thigh, hem], 14 * build, kit.shorts)
    line([offset(hem, -2, -1), offset(hem, 3, -1)], 2, kit.trim)
    const toe = offset(foot, forward.x * 10 + side.x * limb, forward.y * 2 + 1.3)
    limbStroke([foot, toe], 7.5, kit.shoe)
    line([offset(foot, 0, 2.7), offset(toe, 0, 2.7)], 2.3, kit.trim)
  }

  function arm(limb: number) {
    const shoulder = joint(limb * shoulderWidth, lean * .72, 97 - crouch + rise)
    const reaching = pose === 'shoot' || pose === 'pass' || pose === 'catch'
    const elbowSide = pose === 'brace' ? 25 : pose === 'guard' ? 23 : reaching ? 13 : 19
    const elbowDepth = reaching ? 14 : -stride * limb * .45 + lean
    const elbowHeight = pose === 'shoot' ? 109 : reaching || pose === 'brace' ? 89 : 77
    const dribblingHand = pose === 'dribble' && limb === nearSide
    const handDepth = pose === 'shoot' ? 17 : pose === 'pass' ? 29 : pose === 'catch' ? 21
      : dribblingHand ? (phase === 1 ? 22 : 13) : elbowDepth + 6
    const handHeight = pose === 'shoot' ? 132 : reaching ? 98 : pose === 'brace' ? 87
      : dribblingHand ? (phase === 1 ? 57 : 75) : pose === 'guard' ? 77 : 72
    const handSide = pose === 'brace' ? 30 : reaching ? 10 : elbowSide + 2
    const elbow = joint(limb * elbowSide * build, elbowDepth, elbowHeight - crouch + rise)
    const hand = joint(limb * handSide * build, handDepth, handHeight - crouch + rise)
    const tone = limb === nearSide ? skin : shade
    limbStroke([shoulder, elbow, hand], 8.5 * build, tone)
    polygon([offset(hand, -4, -3), offset(hand, 2, -4), offset(hand, 5, 0), offset(hand, 1, 5), offset(hand, -4, 3)], tone, true)
  }

  arm(farSide)
  const chest = (13.8 + Math.abs(side.x) * 7.2) * build
  const left = offset(torso, -chest, -8)
  const collar = offset(torso, 0, -15)
  const right = offset(torso, chest, -9)
  const waist = offset(hip, chest * .63, 3)
  polygon([left, offset(torso, -chest * .55, -15), collar, offset(torso, chest * .62, -15), right,
    waist, offset(hip, -chest * .67, 3)], kit.body, true)
  polygon([offset(torso, chest * .61, -14), offset(right, -1, 1), offset(waist, -1, -1),
    offset(hip, chest * .15, 2)], kit.shade)
  line([offset(right, -2, 2), offset(waist, -2, -2)], 2.7, kit.trim)
  line([offset(hip, -chest * .53, 0), offset(hip, chest * .52, 0)], 2.2, kit.trim)

  if (!portrait && Math.abs(forward.y) > .45) {
    ctx.fillStyle = kit.number
    ctx.font = '900 14px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(athlete.number, torso.x - forward.x * 3, torso.y + 9)
  }
  limbStroke([offset(head, -forward.x * 2, 10), offset(collar, 0, 1)], 10, skin)
  const profile = forward.x < -.2 ? -1 : 1
  const faceShift = Math.abs(forward.x) * 3
  const face = (x: number, y: number) => offset(head, x * profile, y)
  const temple = face(-10, -10)
  const crown = face(5, -13)
  const brow = face(11 + faceShift, -6)
  const cheek = face(11 + faceShift, 5)
  const chin = face(4 + faceShift, 13)
  const jaw = face(-7, 11)
  polygon([temple, face(-3, -14), crown, brow, cheek, chin, jaw, face(-11, 1)], skin, true)
  polygon([face(-8, 4), face(10 + faceShift, 4), face(3 + faceShift, 12), face(-6, 10)], shade)
  const hairHeight = ((seed >>> 5) % 5) * 1.45
  const back = forward.y < -.55
  polygon([face(-11, -9), face(-6, -16 - hairHeight), face(4, -17 - hairHeight),
    face(9, -13), face(10 + faceShift, -5), face(5 + faceShift, back ? 6 : -6),
    face(-4, back ? 10 : -5), face(-9, back ? 8 : 3)], hair, true)
  if ((seed & 3) === 0) line([face(-9, -6), face(8 + faceShift, -7)], 3, kit.trim)
  if (portrait) {
    line([face(-4, -1), face(-1, -1)], 1.8, ink)
    line([face(5, -2), face(8, -2)], 1.8, ink)
    line([face(1, 7), face(5, 6)], 1.5, ink)
  }
  arm(nearSide)
  if (frames.size >= 260) frames.delete(frames.keys().next().value!)
  frames.set(key, canvas)
  return canvas
}

export function drawBasketballAthlete(
  canvas: HTMLCanvasElement, athlete: AthleteSnapshot, portrait = false,
  facing = portrait ? 1 : 0, pose: BasketballPose = 'ready', phase = 0,
) {
  const art = drawFrame(athlete, portrait, facing, pose, phase)
  if (canvas.width !== art.width) canvas.width = art.width
  if (canvas.height !== art.height) canvas.height = art.height
  const brush = canvas.getContext('2d')!
  brush.clearRect(0, 0, canvas.width, canvas.height)
  brush.drawImage(art, 0, 0)
}
