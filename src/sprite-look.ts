import { prospectSeason } from './prospects.ts'
import { clubUniform, jerseyInk } from './club-uniforms.ts'
import type { Sport } from './league.ts'

type Color = readonly [number, number, number]

const sourceComplexion: readonly Color[] = [[166, 108, 80], [185, 119, 95], [142, 94, 75]]
const featured: Readonly<Record<string, number>> = { reed: 0, vale: 1, okafor: 2 }

type Hair = 'band' | 'undercut' | 'crop' | 'braids' | 'bob' | 'ponytail' | 'shaved' | 'buzz'
type Portrait = { skin: Color; hair: Color; style: Hair; shoulders: number; row?: number; cut?: BodyCut }
const portraits: readonly Portrait[] = [
  { skin: [188, 120, 81], hair: [53, 37, 32], style: 'band', shoulders: 1.03 },
  { skin: [178, 110, 73], hair: [61, 39, 32], style: 'undercut', shoulders: .94 },
  { skin: [211, 145, 111], hair: [114, 55, 34], style: 'crop', shoulders: 1.09 },
  { skin: [155, 92, 62], hair: [47, 33, 31], style: 'braids', shoulders: 1.08 },
  { skin: [193, 122, 84], hair: [52, 36, 32], style: 'bob', shoulders: .93 },
  { skin: [220, 149, 100], hair: [151, 111, 64], style: 'ponytail', shoulders: 1.02 },
  { skin: [117, 70, 53], hair: [70, 40, 31], style: 'shaved', shoulders: 1.13 },
  { skin: [170, 103, 67], hair: [49, 33, 30], style: 'buzz', shoulders: 1.11 },
  { skin: [190, 122, 83], hair: [44, 29, 25], style: 'crop', shoulders: .96 },
  { skin: [145, 87, 59], hair: [42, 31, 28], style: 'band', shoulders: .95, row: 1, cut: 'rangy' },
  { skin: [193, 125, 82], hair: [58, 39, 32], style: 'undercut', shoulders: 1.08, row: 2, cut: 'stocky' },
  { skin: [194, 125, 83], hair: [53, 35, 28], style: 'band', shoulders: .95, row: 0, cut: 'compact' },
  { skin: [146, 89, 61], hair: [50, 35, 30], style: 'braids', shoulders: 1.08, row: 2, cut: 'power' },
  { skin: [209, 142, 100], hair: [42, 32, 31], style: 'bob', shoulders: 1.03, row: 1, cut: 'balanced' },
  { skin: [225, 155, 115], hair: [127, 81, 54], style: 'crop', shoulders: .93, row: 1, cut: 'rangy' },
  { skin: [156, 94, 65], hair: [47, 32, 27], style: 'crop', shoulders: 1.06, row: 2, cut: 'power' },
  { skin: [176, 113, 76], hair: [59, 38, 30], style: 'shaved', shoulders: 1.09, row: 2, cut: 'stocky' },
  { skin: [146, 89, 60], hair: [52, 35, 29], style: 'braids', shoulders: .92, row: 0, cut: 'compact' },
  { skin: [193, 121, 82], hair: [48, 35, 31], style: 'band', shoulders: 1.07, row: 1, cut: 'stocky' },
  { skin: [227, 156, 108], hair: [141, 74, 41], style: 'crop', shoulders: .96, row: 1, cut: 'rangy' },
  { skin: [177, 111, 73], hair: [49, 37, 31], style: 'ponytail', shoulders: .95, row: 0, cut: 'balanced' },
]

// The original portrait pool stays fixed when new illustrations are added.
export const ASSIGNED_PORTRAITS = 9
const namedRivalPortraits: Readonly<Record<string, number>> = {
  'forge-basketball-0-1': 0, 'forge-hockey-0-1': 1, 'forge-soccer-9-1': 2, 'forge-football-1-1': 3,
  'breakers-basketball-1-1': 4, 'breakers-football-7-1': 5, 'rovers-soccer-7-1': 6, 'forge-hockey-10-1': 7,
}

// Cast art for named Comets. Generated athletes use the same reusable portrait families.
const cast: Readonly<Record<string, number>> = {
  blake: 7, diaz: 3, shaw: 5, mora: 1, chen: 4, santos: 0, adeyemi: 6, ito: 8, rowan: 2,
  imani: 3, cruz: 7, lin: 4, foster: 5, sato: 1, miles: 0,
}
const bodyCuts = {
  balanced: { shoulders: 1, waist: 1, thighs: 1, stature: 1 },
  rangy: { shoulders: .94, waist: .88, thighs: .91, stature: 1.075 },
  stocky: { shoulders: 1.14, waist: 1.09, thighs: 1.12, stature: .94 },
  compact: { shoulders: .91, waist: .94, thighs: 1.05, stature: .94 },
  power: { shoulders: 1.19, waist: 1.02, thighs: 1.16, stature: 1.015 },
} as const
type BodyCut = keyof typeof bodyCuts
const namedCuts: Readonly<Record<string, BodyCut>> = {
  reed: 'balanced', vale: 'rangy', okafor: 'power', blake: 'stocky', diaz: 'rangy', shaw: 'power',
  mora: 'compact', chen: 'balanced', santos: 'stocky', adeyemi: 'power', ito: 'compact', rowan: 'balanced',
}
const cuts = Object.keys(bodyCuts) as BodyCut[]

export function spriteLook(name: string, id: string | undefined, away: boolean, rival?: string) {
  const key = id ?? name.toLowerCase()
  const exemplar = !away && Object.hasOwn(featured, key) ? featured[key] : undefined
  let seed = 2166136261
  for (const letter of key) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619) >>> 0
  const season = prospectSeason(key)
  // Rotate within the fixed atlas without duplicating faces inside a four-player class.
  const variation = season === undefined ? (seed >>> 8) : (season % ASSIGNED_PORTRAITS + Number(key.at(-1))) * 2
  const namedRival = away && Object.hasOwn(namedRivalPortraits, key) ? namedRivalPortraits[key] : undefined
  const rivalClass = away ? /^(forge|breakers|rovers)-(basketball|soccer|hockey|football)-\d+-(\d+)$/.exec(key) : null
  const careerPortrait = namedRival !== undefined ? namedRival
    : rivalClass && Number(rivalClass[3]) >= 3 ? (seed >>> 8) % 8
      : season !== undefined && season >= 3 ? 8 + (season + Number(key.at(-1))) % 4 : undefined
  const portrait = exemplar !== undefined ? undefined
    : !away && Object.hasOwn(cast, key) ? cast[key]
      : careerPortrait !== undefined ? ASSIGNED_PORTRAITS + careerPortrait : variation % ASSIGNED_PORTRAITS
  const traits = portrait === undefined ? undefined : portraits[portrait]
  const row = exemplar ?? traits?.row ?? Math.floor((portrait ?? 0) / 3)
  const cut = !away && Object.hasOwn(namedCuts, key) ? namedCuts[key] : traits?.cut ?? cuts[(seed >>> 13) % cuts.length]
  const uniform = clubUniform(away, rival)
  return {
    row, portrait,
    skin: traits?.skin,
    hair: traits?.hair,
    hairStyle: traits?.style,
    keeperBody: key === 'shaw' || cut === 'balanced' || cut === 'rangy' ? 'long' as const : 'wide' as const,
    cut, fit: bodyCuts[cut], uniform,
    shoulders: traits?.shoulders ?? 1,
    helmet: uniform.helmet, kit: uniform.cloth,
    width: traits ? .965 + ((seed >>> 16) % 6) * .017 : 1,
    height: bodyCuts[cut].stature * (traits ? .97 + ((seed >>> 22) % 5) * .014 : 1),
  }
}

export type SpriteLook = ReturnType<typeof spriteLook>

export function fabricPixel(r: number, g: number, b: number) {
  return g > r + 6 && b > r + 7 && b >= g * .85 && b < g * 1.5 + 10
}

function clothBounds(pixels: Uint8ClampedArray, width: number, height: number, sport: Sport | 'portrait', keeper?: 'soccer' | 'hockey') {
  const rows: { y: number; lo: number; hi: number }[] = []
  const start = sport === 'portrait' ? .52 : .285
  const stop = sport === 'portrait' ? .96 : .66
  for (let y = Math.floor(height * start); y < height * stop; y++) {
    let lo = width, hi = 0, hits = 0
    for (let x = Math.ceil(width * .13); x < width * .87; x++) {
      const i = (y * width + x) * 4
      if (pixels[i + 3] < 150) continue
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2]
      if (keeper === 'soccer' ? goldFabric(r, g, b) : fabricPixel(r, g, b)) {
        lo = Math.min(lo, x)
        hi = Math.max(hi, x)
        hits++
      }
    }
    if (hits >= height * .09 && hi > lo) rows.push({ y, lo, hi })
  }
  if (!rows.length) return { center: width / 2, span: height * .31, top: height * start, depth: height * (stop - start) }
  const top = rows[0].y
  const middle = rows.filter(row => row.y <= top + height * .2)
  const center = middle.reduce((sum, row) => sum + (row.lo + row.hi) / 2, 0) / middle.length
  const span = middle.map(row => row.hi - row.lo).sort((a, b) => a - b)[Math.floor(middle.length * .7)]
  return { center, span: Math.max(height * .21, span), top, depth: Math.max(height * .19, Math.min(height * .31, rows.at(-1)!.y - top)) }
}

function goldFabric(r: number, g: number, b: number) {
  return r > g + 10 && r > 75 && g > b + 21 && g / r > .62 && g - b > (r - g) * .84
}

export function paintSpriteColors(pixels: Uint8ClampedArray, look: SpriteLook, keeper?: 'soccer' | 'hockey', shadeSkin = true,
  tile?: { width: number; height: number; sport: Sport | 'portrait' }, sharedSource = false, sourceSkin?: Color,
) {
  const from = sourceSkin ?? sourceComplexion[keeper || sharedSource ? 0 : look.row]
  const complexion = look.skin ?? (sharedSource ? sourceComplexion[look.row] : undefined)
  const fabric = tile ? clothBounds(pixels, tile.width, tile.height, tile.sport, keeper) : undefined
  for (let pixel = 0; pixel < pixels.length; pixel += 4) {
    if (!pixels[pixel + 3]) continue
    const r = pixels[pixel], g = pixels[pixel + 1], b = pixels[pixel + 2]
    let base: Color | undefined
    let light = 0
    let coverage = 0
    // Teal fabric and neutral edges use separate colors in the source illustrations.
    const gold = keeper === 'soccer' && goldFabric(r, g, b)
    const teal = fabricPixel(r, g, b)
    if (gold) {
      base = look.uniform.name === 'Comets' ? [201, 139, 52] : [153, 78, 170]
      light = (r * .23 + g * .56 + b * .21 - 133) * .85
      coverage = Math.min(1, (g - b - 21) / 12)
    } else if (teal) {
      base = look.kit
      light = (r * .24 + g * .54 + b * .22 - 73) * .93
      coverage = Math.min(1, (Math.min(g, b) - r - 6) / 12)
    } else if (shadeSkin && complexion && r > g + 14 && g > b + 5 && r > 79 && r < 244) {
      const warm = (r - b) / r
      if (warm > .19 && warm < .61) {
        base = complexion
        light = (.36 * (r - from[0]) + .47 * (g - from[1]) + .17 * (b - from[2])) * .87
        coverage = Math.min(1, (r - g - 14) / 12, (g - b - 5) / 7)
      }
    }
    if ((gold || teal) && tile && fabric) {
      const x = pixel / 4 % tile.width, y = Math.floor(pixel / 4 / tile.width)
      const u = .5 + (x - fabric.center) / fabric.span
      const v = (y - fabric.top) / fabric.depth
      base = jerseyInk(look.uniform, tile.sport, u, v, gold ? keeper : undefined)
    }
    if (!base) continue
    for (let channel = 0; channel < 3; channel++) {
      pixels[pixel + channel] = pixels[pixel + channel] * (1 - coverage) + (base[channel] + light) * coverage
    }
  }
}

export function silhouetteWidth(look: SpriteLook, sport: Sport, y: number) {
  const { fit } = look
  const weight = (center: number, size: number) => Math.max(0, 1 - Math.abs(y - center) / size)
  const padding = sport === 'football' || sport === 'hockey' ? .95 : 1
  return 1 + (fit.shoulders * look.shoulders - 1) * weight(.385, .16) * padding
    + (fit.waist - 1) * weight(.555, .1)
    + (fit.thighs - 1) * weight(.675, .18)
}
