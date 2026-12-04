import { drawAuthoredPortrait } from './authored-athletes.ts'
import type { Point } from './math.ts'

const complexions = [
  ['#edbf9b', '#ad7466'], ['#dca176', '#a6664f'], ['#bf835e', '#835044'],
  ['#a4684d', '#6c413b'], ['#845642', '#523837'],
] as const
const hairColors = ['#25253a', '#513337', '#733d31', '#d39b68', '#393347'] as const
const hairShapes = ['crop', 'sweep', 'curls', 'braids', 'crest', 'shaved'] as const
type Hair = typeof hairShapes[number]
type Design = readonly [number, number, Hair, number, number, boolean?]

// These are art choices for named fictional characters, independent of ratings, skin-tone assumptions, and roles.
const designs: Readonly<Record<string, Design>> = {
  Reed: [2, 0, 'sweep', .97, .93, true],
  Vale: [0, 2, 'crest', 1.02, .89],
  Blake: [1, 1, 'crop', 1.07, 1.16],
  Diaz: [1, 4, 'braids', .94, 1.05],
  Okafor: [4, 0, 'curls', 1.12, 1.12],
  Shaw: [0, 3, 'sweep', .99, 1.04],
  Mora: [3, 1, 'shaved', .91, .94],
  Chen: [2, 0, 'crop', .96, .88],
  Santos: [2, 2, 'curls', 1.00, 1.01, true],
  Adeyemi: [3, 4, 'braids', 1.08, .91, true],
  Ito: [1, 0, 'crest', .91, .86],
  Rowan: [0, 2, 'curls', 1.04, 1.09],
  Imani: [4, 1, 'sweep', .94, 1.08],
  Cruz: [3, 2, 'crop', 1.04, 1.17],
  Lin: [2, 4, 'shaved', .97, .86, true],
  Foster: [1, 3, 'braids', 1.1, 1.08],
  Sato: [0, 4, 'sweep', .93, .94],
  Miles: [4, 0, 'crest', 1.05, 1.02, true],
}
const profiles = new Map<string, ReturnType<typeof createAppearance>>()

function createAppearance([skin, color, hair, stature, build, headband = false]: Design) {
  const [complexion, shade] = complexions[skin]
  return { complexion, shade, hair, hairColor: hairColors[color], stature, build, headband }
}

export function appearanceFor(name: string, clubId?: string) {
  const key = clubId ? `club/${clubId}` : name
  const existing = profiles.get(key)
  if (existing) return existing
  // Legacy fixtures already store names. A shared fallback gives every generated rival a stable profile.
  const seed = [...key].reduce((hash, letter) => Math.imul(hash ^ letter.charCodeAt(0), 16777619) >>> 0, 2166136261)
  const design = (!clubId || clubId === name.toLowerCase()) && Object.hasOwn(designs, name) ? designs[name] : [
    seed % complexions.length, (seed >>> 5) % hairColors.length, hairShapes[(seed >>> 9) % hairShapes.length],
    .93 + ((seed >>> 14) % 14) / 100, .9 + ((seed >>> 19) % 21) / 100, (seed & 7) === 0,
  ] as const
  const profile = createAppearance(design)
  profiles.set(key, profile)
  return profile
}

type Appearance = ReturnType<typeof appearanceFor>
const ink = '#201e35'
const silhouettes: Record<Hair, readonly [number, number][]> = {
  crop: [[-11,3],[-12,-9],[-8,-14],[6,-15],[12,-9],[10,-5],[-3,-7],[-9,-2]],
  sweep: [[-11,3],[-13,-9],[-9,-15],[1,-18],[14,-14],[10,-6],[4,-8],[-7,-3]],
  curls: [[-12,2],[-14,-7],[-12,-13],[-8,-16],[-2,-15],[2,-18],[9,-17],[13,-13],[15,-7],[10,-5],[4,-7],[-3,-6],[-8,-3]],
  braids: [[-12,7],[-15,12],[-16,-4],[-11,-13],[-3,-17],[7,-16],[12,-10],[9,-5],[6,-8],[-4,-9],[-8,-1]],
  crest: [[-11,3],[-12,-8],[-6,-10],[-4,-20],[5,-22],[11,-16],[12,-9],[8,-5],[-7,-5]],
  shaved: [[-11,-4],[-10,-9],[-5,-12],[5,-12],[10,-9],[10,-7],[-6,-8]],
}

export function drawAthleteHead(ctx: CanvasRenderingContext2D, center: Point, look: number, back: boolean,
  identity: Appearance, portrait = false) {
  const profile = look < -.2 ? -1 : 1
  const direction = Math.abs(look) * 3
  const polygon = (points: readonly [number, number][], fill: string, outline = false) => {
    ctx.beginPath()
    points.forEach(([x, y], index) => index === 0
      ? ctx.moveTo(center.x + x * profile, center.y + y)
      : ctx.lineTo(center.x + x * profile, center.y + y))
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
    if (outline) {
      ctx.strokeStyle = ink
      ctx.lineWidth = 2.7
      ctx.lineJoin = 'round'
      ctx.stroke()
    }
  }
  polygon([[-10,-10],[-3,-14],[6,-13],[11 + direction,-5],[11 + direction,5],
    [4 + direction,13],[-7,11],[-11,1]], identity.complexion, true)
  if (back) {
    polygon([[-11,-3],[-8,-12],[6,-12],[11,-4],[7,8],[-5,10],[-10,6]], identity.hairColor)
  } else {
    polygon([[-8,4],[10 + direction,4],[3 + direction,12],[-6,10]], identity.shade)
  }
  polygon(silhouettes[identity.hair], identity.hairColor, true)
  if (identity.headband) polygon([[-11,-7],[10,-9],[10,-5],[-11,-3]], '#f8da8a')
  if (portrait) {
    polygon([[-5,-1],[-1,-2],[-1,0],[-5,1]], ink)
    polygon([[5,-2],[9,-3],[9,-1],[5,0]], ink)
    polygon([[1,7],[6,5],[6,7],[1,9]], identity.shade)
  }
}

export function drawAthletePortrait(canvas: HTMLCanvasElement, name: string, away = false, clubId?: string, rival?: string) {
  if (drawAuthoredPortrait(canvas, name, away, clubId, rival)) return
  canvas.width = 96
  canvas.height = 96
  const ctx = canvas.getContext('2d')!
  const identity = appearanceFor(name, clubId)
  ctx.scale(2.32, 2.32)
  ctx.fillStyle = away ? '#593752' : '#233d61'
  ctx.fillRect(0, 0, 42, 42)
  ctx.fillStyle = away ? '#82526b' : '#346389'
  ctx.beginPath()
  ctx.moveTo(0, 39)
  ctx.lineTo(36, 0)
  ctx.lineTo(42, 0)
  ctx.lineTo(42, 42)
  ctx.lineTo(0, 42)
  ctx.fill()
  ctx.fillStyle = away ? '#eac5a6' : '#61cbd9'
  ctx.beginPath()
  ctx.ellipse(21, 45, 16 * identity.build, 14, 0, 0, Math.PI * 2)
  ctx.fill()
  drawAthleteHead(ctx, { x: 20, y: 23 }, .45, false, identity, true)
}
