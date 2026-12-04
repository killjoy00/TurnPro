import { prospectSeason } from './prospects.ts'

type Color = readonly [number, number, number]

const sourceComplexion: readonly Color[] = [[166, 108, 80], [185, 119, 95], [142, 94, 75]]
const rivalKits: Readonly<Record<string, Color>> = {
  Forge: [165, 70, 53],
  Breakers: [133, 68, 120],
  Rovers: [179, 112, 36],
}
const visitorKit: Color = [169, 86, 45]
const featured: Readonly<Record<string, number>> = { reed: 0, vale: 1, okafor: 2 }

type Hair = 'band' | 'undercut' | 'crop' | 'braids' | 'bob' | 'ponytail' | 'shaved' | 'buzz'
type Portrait = { skin: Color; hair: Color; style: Hair; shoulders: number }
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
]

// The original portrait pool stays fixed when new illustrations are added.
const ASSIGNED_PORTRAITS = 9

// Cast art for named Comets. Generated athletes use the same reusable portrait families.
const cast: Readonly<Record<string, number>> = {
  blake: 7, diaz: 3, shaw: 5, mora: 1, chen: 4, santos: 0, adeyemi: 6, ito: 8, rowan: 2,
  imani: 3, cruz: 7, lin: 4, foster: 5, sato: 1, miles: 0,
}
const shells: Readonly<Record<string, Color>> = {
  Forge: [176, 87, 58], Breakers: [82, 120, 176], Rovers: [164, 134, 73],
}
const homeShell: Color = [204, 214, 207]
const awayShell: Color = [177, 114, 81]

export function spriteLook(name: string, id: string | undefined, away: boolean, rival?: string) {
  const key = id ?? name.toLowerCase()
  const exemplar = !away && Object.hasOwn(featured, key) ? featured[key] : undefined
  let seed = 2166136261
  for (const letter of key) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619) >>> 0
  const season = prospectSeason(key)
  // Rotate within the fixed atlas without duplicating faces inside a four-player class.
  const variation = season === undefined ? (seed >>> 8) : (season % ASSIGNED_PORTRAITS + Number(key.at(-1))) * 2
  const portrait = exemplar !== undefined ? undefined
    : !away && Object.hasOwn(cast, key) ? cast[key] : variation % ASSIGNED_PORTRAITS
  const traits = portrait === undefined ? undefined : portraits[portrait]
  const row = exemplar ?? Math.floor((portrait ?? 0) / 3)
  return {
    row, portrait,
    skin: traits?.skin,
    hair: traits?.hair,
    hairStyle: traits?.style,
    shoulders: traits?.shoulders ?? 1,
    helmet: away ? (rival && Object.hasOwn(shells, rival) ? shells[rival] : awayShell) : homeShell,
    kit: away ? (rival && Object.hasOwn(rivalKits, rival) ? rivalKits[rival] : visitorKit) : undefined,
    width: traits ? .91 + ((seed >>> 16) % 8) * .024 : 1,
    height: traits ? .92 + ((seed >>> 22) % 7) * .025 : 1,
  }
}

export type SpriteLook = ReturnType<typeof spriteLook>

export function paintSpriteColors(pixels: Uint8ClampedArray, look: SpriteLook, keeper?: 'soccer' | 'hockey', shadeSkin = true) {
  const from = keeper ? sourceComplexion[0] : sourceComplexion[look.row]
  for (let pixel = 0; pixel < pixels.length; pixel += 4) {
    if (!pixels[pixel + 3]) continue
    const r = pixels[pixel], g = pixels[pixel + 1], b = pixels[pixel + 2]
    let base: Color | undefined
    let light = 0
    let coverage = 0
    // Teal fabric and neutral edges use separate colors in the source illustrations.
    const gold = keeper === 'soccer' && r > g + 10 && r > 75 && g > b + 21 && g / r > .62 && g - b > (r - g) * .84
    if (gold) {
      if (!look.kit) continue
      base = [132, 94, 167]
      light = (r * .23 + g * .56 + b * .21 - 133) * .85
      coverage = Math.min(1, (g - b - 21) / 12)
    } else if (look.kit && g > r + 6 && b > r + 7 && b >= g * .85 && b < g * 1.5 + 10) {
      base = look.kit
      light = (r * .24 + g * .54 + b * .22 - 73) * .93
      coverage = Math.min(1, (Math.min(g, b) - r - 6) / 12)
    } else if (shadeSkin && look.skin && r > g + 14 && g > b + 5 && r > 79 && r < 244) {
      const warm = (r - b) / r
      if (warm > .19 && warm < .61) {
        base = look.skin
        light = (.36 * (r - from[0]) + .47 * (g - from[1]) + .17 * (b - from[2])) * .87
        coverage = Math.min(1, (r - g - 14) / 12, (g - b - 5) / 7)
      }
    }
    if (!base) continue
    for (let channel = 0; channel < 3; channel++) {
      pixels[pixel + channel] = pixels[pixel + channel] * (1 - coverage) + (base[channel] + light) * coverage
    }
  }
}
