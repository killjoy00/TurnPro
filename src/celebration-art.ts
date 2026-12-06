import { silhouetteWidth, type SpriteLook } from './sprite-look.ts'

type Joint = readonly [number, number]
type Limb = { pivot: Joint; outline: Joint[]; angle: number }
const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value))

// Presentation-only motion. These keyframes keep the original painted
// silhouettes and kit colors; the pivoted arm layers do not change field positions.
const sequences = {
  basketball: [0, .08, .42, .91, 1, .67, .94, .58, .28, .08, 0],
  soccer: [0, .10, .36, .67, .90, 1, 1, .85, .60, .27, 0],
  hockey: [0, .05, .28, .56, .84, 1, 1, .81, .55, .25, 0],
  football: [0, .05, .27, .64, .94, 1, 1, .79, .49, .19, 0],
} as const
export const celebrationDurations = { basketball: 680, soccer: 820, hockey: 760, football: 820 } as const

export function celebrationStrength(sport: keyof typeof sequences, phase: number) {
  return sequences[sport][Math.round(clamp(phase, 10))]
}

function limbs(sport: keyof typeof sequences, row: number): Limb[] {
  const heavy = row === 2
  if (sport === 'hockey') {
    // The wide shooting illustration has the gloves and shaft extended.
    return [{ pivot: [heavy ? 124 : 118, 51], outline: [[heavy ? 120 : 113, 41], [146, 37], [239, 38], [239, 91], [151, 88], [heavy ? 128 : 120, 67]], angle: -.46 }]
  }
  const pads = sport === 'football'
  const right: Limb = {
    pivot: [heavy ? 92 : 85, pads ? 56 : 49],
    outline: [[heavy ? 90 : 83, pads ? 49 : 41], [heavy ? 108 : 97, 50], [121, 98], [heavy ? 98 : 91, 99], [heavy ? 90 : 84, 73], [heavy ? 87 : 80, 60]],
    angle: sport === 'soccer' ? -1.56 : -2.05,
  }
  const left: Limb = {
    pivot: [heavy ? 49 : 56, pads ? 57 : 49],
    outline: [[heavy ? 48 : 54, pads ? 48 : 40], [heavy ? 37 : 46, 48], [20, 101], [heavy ? 45 : 51, 99], [heavy ? 51 : 58, 72], [heavy ? 57 : 62, 59]],
    angle: sport === 'soccer' ? 1.42 : 2.03,
  }
  return sport === 'basketball' ? [right] : [left, right]
}

export function paintCelebration(ctx: CanvasRenderingContext2D, source: CanvasImageSource, sport: keyof typeof sequences,
  look: SpriteLook, width: number, feet: number, phase: number) {
  const strength = celebrationStrength(sport, phase)
  const parts = limbs(sport, look.row)
  const at = ([x, y]: Joint): Joint => [(x - width / 2) * silhouetteWidth(look, sport, y / 144), y - feet]
  const outline = (part: Limb) => {
    const points = part.outline.map(at)
    ctx.moveTo(...points[0])
    for (const point of points.slice(1)) ctx.lineTo(...point)
    ctx.closePath()
  }
  const draw = () => ctx.drawImage(source, -width / 2, -feet, width, 144)
  if (!strength) {
    draw()
    return
  }
  // Paint the body once, omitting only the articulated arm/equipment areas.
  ctx.save()
  ctx.beginPath()
  ctx.rect(-width / 2, -feet, width, 144)
  for (const part of parts) outline(part)
  ctx.clip('evenodd')
  draw()
  ctx.restore()
  for (const part of parts) {
    const [x, y] = at(part.pivot)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(part.angle * strength)
    ctx.translate(-x, -y)
    ctx.beginPath()
    outline(part)
    ctx.clip()
    draw()
    ctx.restore()
  }
}
