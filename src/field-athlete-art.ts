import type { AthletePose } from './basketball-art.ts'
import type { AthleteSnapshot } from './match.ts'
import type { Point } from './math.ts'

export type FieldSport = 'soccer' | 'hockey' | 'football'

const ink = '#182037'
const palettes = {
  soccer: [
    { top: '#5cdef0', shade: '#2585ae', trim: '#d6fffe', pants: '#29486f' },
    { top: '#fff2d4', shade: '#efac8c', trim: '#b64748', pants: '#a13e51' },
  ],
  hockey: [
    { top: '#354b9c', shade: '#293163', trim: '#a8e9ff', pants: '#253659' },
    { top: '#dc554c', shade: '#953c55', trim: '#ffdec2', pants: '#51354e' },
  ],
  football: [
    { top: '#537ae3', shade: '#3c52a2', trim: '#ddedff', pants: '#263c75' },
    { top: '#ffc36a', shade: '#dc814f', trim: '#fff3c9', pants: '#854751' },
  ],
}
const gloves = ['#b47859', '#8f593f', '#ecb18a', '#d69972', '#f0c39d']
const hair = ['#2f2633', '#52343a', '#242b40', '#793e38']
const frames = new Map<string, HTMLCanvasElement>()

export function drawFieldAthlete(
  canvas: HTMLCanvasElement, sport: FieldSport, athlete: AthleteSnapshot, portrait: boolean,
  facing: number, pose: AthletePose, phase = 0,
) {
  const key = [sport, athlete.name, athlete.role, athlete.team, portrait, facing, pose, phase].join('/')
  let art = frames.get(key)
  if (!art) {
    art = makeFrame(sport, athlete, portrait, facing, pose, phase)
    if (frames.size >= 560) frames.delete(frames.keys().next().value!)
    frames.set(key, art)
  }
  if (canvas.width !== art.width) canvas.width = art.width
  if (canvas.height !== art.height) canvas.height = art.height
  const output = canvas.getContext('2d')!
  output.clearRect(0, 0, art.width, art.height)
  output.drawImage(art, 0, 0)
}

function makeFrame(sport: FieldSport, athlete: AthleteSnapshot, portrait: boolean, facing: number, pose: AthletePose, phase: number) {
  const art = document.createElement('canvas')
  art.width = portrait ? 96 : 100
  art.height = portrait ? 96 : 122
  const ctx = art.getContext('2d')!
  const seed = [...athlete.name].reduce((sum, character) => (sum * 31 + character.charCodeAt(0)) >>> 0, 7)
  const skate = sport === 'hockey'
  const pads = sport === 'football'
  const keeper = athlete.role === 'GK'
  const skin = gloves[seed % gloves.length]
  const kit = sport === 'soccer' && keeper
    ? athlete.team === 0 ? { top: '#ffe270', shade: '#c68c40', trim: '#fff8cd', pants: '#343d59' }
      : { top: '#e5b2ff', shade: '#aa71c8', trim: '#f8e9ff', pants: '#643c70' }
    : palettes[sport][athlete.team]
  const yaw = facing * Math.PI / 4
  const forward = { x: Math.cos(yaw), y: Math.sin(yaw) }
  const across = -forward.y
  const profile = forward.x < -.35 ? -1 : 1
  const moving = pose === 'run' || pose === 'dribble'
  const bracing = pose === 'brace' || pose === 'guard' || pose === 'recoil'
  const release = pose === 'pass' || pose === 'shoot'
  const reach = release || pose === 'catch'
  const lean = pose === 'recoil' ? -8 : release ? 8 : moving || skate ? 6 : 2
  const stride = moving ? [3, 12, -11][phase] : 3
  const height = (seed % 9 - 4) * .7
  const crouch = bracing ? 6 : moving || skate ? 3 : 0
  const build = .95 + ((seed >>> 6) % 13) / 100
  const width = (pads ? 21 : skate ? keeper ? 20 : 16 : 14) * build
  const joint = (x: number, y: number): Point => ({ x: 50 + x, y })
  const polygon = (points: readonly Point[], color: string, outline = true) => {
    const [first, ...rest] = points
    ctx.beginPath()
    ctx.moveTo(first.x, first.y)
    for (const point of rest) ctx.lineTo(point.x, point.y)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    if (outline) {
      ctx.strokeStyle = ink
      ctx.lineWidth = 3
      ctx.stroke()
    }
  }
  const stroke = (from: Point, to: Point, width: number, color: string) => {
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(to.x, to.y)
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke()
  }
  const limb = (from: Point, to: Point, width: number, color: string) => {
    stroke(from, to, width + 4, ink)
    stroke(from, to, width, color)
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (portrait) {
    ctx.scale(1.55, 1.55)
    ctx.translate(-19, -8)
  }

  const upper = 44 + crouch - height
  const chest = lean * forward.x
  const hip = 68 + crouch * .38
  const headX = chest + forward.x * 3
  for (const side of [-1, 1]) {
    const knee = joint(side * (bracing ? 10 : 7) + stride * side * forward.x * .55, 86)
    const shoe = joint(side * 9 + stride * side * forward.x, 102 + stride * side * forward.y * .26)
    const thigh = joint(side * 6, hip)
    limb(thigh, knee, skate && keeper ? 14 : 9, kit.pants)
    limb(knee, shoe, skate && keeper ? 13 : 6, skate ? kit.top : pads ? kit.pants : kit.trim)
    const toe = joint(shoe.x - 50 + profile * 6, shoe.y + 1)
    limb(shoe, toe, 5, kit.trim)
    if (skate) stroke({ x: shoe.x - 2, y: shoe.y + 5 }, { x: toe.x + profile, y: toe.y + 5 }, 2, '#c6e9ff')
  }

  const hand = (side: number) => joint(
    chest + side * (width + (bracing ? 13 : 6)) + (reach ? forward.x * 9 : moving ? stride * side * .42 : 0),
    upper + (reach ? pads && pose === 'pass' ? 0 : 15 : 24),
  )
  const drawArm = (side: number) => {
    const shoulder = joint(chest + side * width * .81, upper + 5)
    const end = hand(side)
    const elbow = { x: (shoulder.x + end.x) / 2 + side * 2, y: (shoulder.y + end.y) / 2 + 2 }
    limb(shoulder, elbow, pads ? 10 : skate ? 9 : 7, kit.shade)
    limb(elbow, end, skate && keeper ? 11 : 6, skate || keeper ? kit.trim : skin)
  }
  const near = across < 0 ? -1 : 1
  drawArm(-near)
  const sides = .83 + Math.abs(across) * .17
  const left = joint(chest - width * sides, upper + 1)
  const right = joint(chest + width * sides, upper + 1)
  const hem = joint(width * .61, hip + 3)
  polygon([left, joint(chest - width * .5, upper - 7), joint(chest + width * .57, upper - 7), right,
    hem, joint(-width * .61, hip + 3)], kit.top)
  polygon([joint(chest + width * .56, upper - 6), right, hem, joint(width * .09, hip + 2)], kit.shade, false)
  // Team silhouettes differ even when the kit colors are hard to distinguish.
  if (!athlete.team) {
    stroke(joint(chest - 3, upper - 3), joint(-2, hip), 4, kit.trim)
  } else {
    stroke(joint(chest - width * .69, upper + 9), joint(chest + width * .69, upper + 9), 4, kit.trim)
  }
  if (pads) {
    stroke(left, joint(chest - width * .55, upper + 3), 5, kit.trim)
    stroke(right, joint(chest + width * .55, upper + 3), 5, kit.trim)
  }

  const headY = upper - (pads ? 17 : 16)
  const head = (x: number, y: number) => joint(headX + x * profile, headY + y)
  const face = [head(-10, -8), head(-4, -13), head(8, -12), head(13, -3),
    head(12, 8), head(5, 13), head(-7, 10), head(-11, 3)]
  polygon(face, pads || skate ? kit.top : skin)
  if (pads || skate) {
    stroke(head(-4, -9), head(5, -8), 3, kit.trim)
    const visor = forward.y < -.55 && !portrait ? kit.shade : '#2a3651'
    polygon([head(1, -1), head(13, -3), head(12, 7), head(6, 9), head(1, 5)], visor, false)
    if (pads || keeper) {
      stroke(head(3, 4), head(12, 3), 2, kit.trim)
      stroke(head(5, 7), head(11, 6), 2, kit.trim)
    }
  } else {
    const back = forward.y < -.55 && !portrait
    polygon([head(-11, 3), head(-11, -8), head(-5, -13 - (seed % 4)), head(7, -13), head(12, -5),
      head(4, back ? 9 : -3), head(-4, back ? 10 : -4), head(-8, 5)], hair[(seed >>> 3) % hair.length])
    if (portrait) stroke(head(4, 0), head(7, 0), 2, ink)
  }
  drawArm(near)
  if (skate && !portrait) {
    const grip = hand(near)
    const side = release ? profile : near
    const end = joint(chest + side * (keeper ? 22 : 29), 98)
    limb(grip, end, 3, '#d0d9ed')
    limb(end, { x: end.x + side * 8, y: end.y + 1 }, 3, '#333c61')
  }
  return art
}
