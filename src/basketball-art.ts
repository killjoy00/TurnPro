import type { AthleteSnapshot } from './match.ts'
import type { Point } from './math.ts'

export type BasketballPose = 'ready' | 'guard' | 'run' | 'dribble' | 'pass' | 'shoot' | 'brace' | 'recoil' | 'catch'

const skinTones = ['#996043', '#bd805a', '#d69e77', '#ecbb99', '#794c35']
const hairTones = ['#222122', '#422c25', '#25232a', '#6a3f2e', '#201b1b']
const uniforms = [
  { fabric: ['#63c7d5', '#216a7a', '#123946'], trim: '#d8f5f2', number: '#f4fbfc', band: '#a6e8e4' },
  { fabric: ['#fbecdf', '#cfbeb2', '#a0867e'], trim: '#922d2f', number: '#672524', band: '#bb4442' },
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
  const skin = skinTones[seed % skinTones.length]
  const hair = hairTones[(seed >>> 4) % hairTones.length]
  const stature = .94 + (seed % 11) / 100
  const build = .88 + ((seed >>> 6) % 22) / 100
  const heading = facing * Math.PI / 4
  const angle = heading + Math.cos(heading) * .59
  const forward = { x: Math.cos(angle), y: Math.sin(angle) }
  const side = { x: -forward.y, y: forward.x }
  const movement = pose === 'run' || pose === 'dribble'
  const stride = movement ? (phase === 1 ? 13 : phase === 2 ? -13 : 0) : 0
  const rise = pose === 'shoot' ? 5 : 0
  const crouch = pose === 'brace' || pose === 'recoil' ? 10 : pose === 'guard' ? 7 : movement ? 5 : 3
  const lean = pose === 'recoil' ? -8 : pose === 'brace' ? -3 : movement ? 6 : 1

  // The rig has a fixed floor origin. Yaw and limb poses never alter the engine's position.
  const joint = (lateral: number, depth: number, height: number) => ({
    x: 60 + lateral * side.x + depth * forward.x,
    y: 147 + (lateral * side.y + depth * forward.y) * .29 - height * stature,
  })
  const gradient = (x: number, y: number, span: number, colors: readonly string[]) => {
    const fill = ctx.createLinearGradient(x - span, y - span * .4, x + span, y + span)
    colors.forEach((color, index) => fill.addColorStop(index / (colors.length - 1), color))
    return fill
  }
  const ellipse = (at: Point, w: number, h: number, color: string | CanvasGradient, turn = 0) => {
    ctx.beginPath()
    ctx.ellipse(at.x, at.y, w, h, turn, 0, 2 * Math.PI)
    ctx.fillStyle = color
    ctx.fill()
  }
  const line = (points: readonly Point[], width: number, color: string | CanvasGradient) => {
    ctx.beginPath()
    points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y))
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.stroke()
  }

  if (portrait) {
    ctx.scale(2.25, 2.25)
    ctx.translate(-38, -24)
  }

  const limbs = [-1, 1].sort((a, b) => a * side.y - b * side.y)
  const hip = joint(0, lean * .4, 67 - crouch + rise)
  const torso = joint(0, lean * .65, 87 - crouch + rise)
  const head = joint(0, lean + 1, 114 - crouch + rise)
  const fabric = gradient(torso.x, torso.y, 15, kit.fabric)
  const flesh = gradient(head.x, head.y, 18, ['#f1b693', skin, '#573a34'])
  const darkFlesh = gradient(torso.x, torso.y, 19, [skin, '#64463b'])
  const shoulderWidth = 13 * build
  const nearSide = limbs[1]

  for (const limb of limbs) {
    const step = movement ? stride * limb : 4 * limb
    const highFoot = movement && step < -1 ? 8 : 0
    const leg = joint(limb * (pose === 'brace' || pose === 'guard' ? 12 : 8) * build, step + limb * 1.7, highFoot + rise)
    const knee = joint(limb * 7 * build, step * .67 + (movement ? 6 : 3), 29 - crouch * .28 + highFoot + rise)
    const thigh = joint(limb * 6 * build, lean * .45, 63 - crouch + rise)
    line([thigh, knee], 10.5 * build, fabric)
    line([knee, leg], 6.4 * build, limb === nearSide ? flesh : darkFlesh)
    const toe = { x: leg.x + forward.x * 8 + side.x * limb, y: leg.y + forward.y * 1.9 + 1.3 }
    const sock = { x: leg.x + (knee.x - leg.x) * .12, y: leg.y + (knee.y - leg.y) * .12 }
    line([sock, leg], 7, '#d1ddd9')
    line([leg, toe], 7, '#242e39')
    line([{ x: leg.x, y: leg.y + 2.5 }, { x: toe.x, y: toe.y + 2.5 }], 2.5, kit.band)
  }

  function arm(limb: number) {
    const shoulder = joint(limb * shoulderWidth, lean * .72, 98 - crouch + rise)
    const elbowSide = pose === 'brace' ? 22 : pose === 'guard' ? 18 : pose === 'shoot' || pose === 'pass' || pose === 'catch' ? 10 : 15
    const elbowDepth = pose === 'shoot' || pose === 'pass' || pose === 'catch' ? 13 : -stride * limb * .45 + lean
    const elbowHeight = pose === 'shoot' ? 109 : pose === 'pass' || pose === 'catch' || pose === 'brace' ? 89 : 77
    const handDepth = pose === 'shoot' ? 16 : pose === 'pass' ? 27 : pose === 'catch' ? 19
      : pose === 'dribble' && limb === nearSide ? (phase === 1 ? 20 : 11) : elbowDepth + 5
    const handHeight = pose === 'shoot' ? 133 : pose === 'pass' || pose === 'catch' ? 98 : pose === 'brace' ? 87
      : pose === 'dribble' && limb === nearSide ? (phase === 1 ? 58 : 75) : 73
    const handSide = pose === 'brace' ? 27 : pose === 'shoot' || pose === 'pass' ? 7 : elbowSide + 1
    const elbow = joint(limb * elbowSide * build, elbowDepth, elbowHeight - crouch + rise)
    const hand = joint(limb * handSide * build, handDepth, handHeight - crouch + rise)
    const tone = limb === nearSide ? flesh : darkFlesh
    line([shoulder, elbow], 7.2 * build, tone)
    line([elbow, hand], 5.8 * build, tone)
    ellipse(hand, 3.2 * build, 3.6 * build, tone)
  }

  arm(limbs[0])
  const chestWidth = (10.5 + Math.abs(side.x) * 6.5) * build
  const leanShift = torso.x - hip.x
  ctx.beginPath()
  ctx.moveTo(torso.x - chestWidth, torso.y - 8)
  ctx.quadraticCurveTo(torso.x - chestWidth * .75, torso.y - 16, torso.x, torso.y - 15)
  ctx.quadraticCurveTo(torso.x + chestWidth * .76, torso.y - 15, torso.x + chestWidth, torso.y - 9)
  ctx.lineTo(hip.x + chestWidth * .72, hip.y + 1)
  ctx.quadraticCurveTo(hip.x, hip.y + 5, hip.x - chestWidth * .73, hip.y + 1)
  ctx.closePath()
  ctx.fillStyle = fabric
  ctx.fill()
  line([{ x: torso.x + chestWidth * .84, y: torso.y - 8 },
    { x: hip.x + chestWidth * .61, y: hip.y + 1 }], 1.8, kit.trim)
  line([{ x: hip.x - chestWidth * .55, y: hip.y + 1 }, { x: hip.x + chestWidth * .52, y: hip.y + 1 }], 1.3, kit.band)

  if (!portrait && Math.abs(forward.y) > .45) {
    ctx.fillStyle = kit.number
    ctx.font = '800 12px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(athlete.number, torso.x - leanShift * .12, torso.y + 6)
  }
  const neck = { x: head.x - forward.x * 2, y: head.y + 12 }
  line([neck, { x: torso.x, y: torso.y - 13 }], 8.5, flesh)
  const skull = { x: head.x - forward.x * 1.9, y: head.y - 1 }
  ellipse(skull, (7.5 + ((seed >>> 9) % 3) * .4) * build, 9.9, flesh, forward.x * .16)
  const jaw = { x: head.x + forward.x * 3.2, y: head.y + 3.7 }
  ellipse(jaw, 5.4, 5.7, flesh, forward.x * -.24)
  const crown = { x: skull.x - forward.x * 1.7, y: skull.y - 4.4 }
  ellipse(crown, (7.7 + (seed % 4) * .45) * build, 6.2 + ((seed >>> 5) % 4), hair, -forward.x * .25)
  if ((seed & 3) === 0) {
    line([{ x: crown.x - 6.8, y: crown.y + 5 }, { x: crown.x + 6.7, y: crown.y + 5.2 }], 2.6, kit.trim)
  }
  if (forward.y > -.65) {
    ellipse({ x: head.x + forward.x * 5.2, y: head.y + 1.2 }, 1.05, .8, '#30262a')
    ellipse({ x: head.x - forward.x * 4, y: head.y + 3.6 }, 2.3, 2.9, skin)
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
