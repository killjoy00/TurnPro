type Color = readonly [number, number, number]

const complexions: readonly Color[] = [
  [206, 151, 120], [185, 125, 96], [161, 103, 79], [138, 89, 68], [110, 73, 66],
]
const sourceComplexion: readonly Color[] = [[166, 108, 80], [185, 119, 95], [142, 94, 75]]
const rivalKits: Readonly<Record<string, Color>> = {
  Forge: [165, 70, 53],
  Breakers: [133, 68, 120],
  Rovers: [179, 112, 36],
}
const visitorKit: Color = [169, 86, 45]
const featured: Readonly<Record<string, number>> = { reed: 0, vale: 1, okafor: 2 }

export function spriteLook(name: string, id: string | undefined, away: boolean, rival?: string) {
  const key = id ?? name.toLowerCase()
  const exemplar = Object.hasOwn(featured, key) ? featured[key] : undefined
  let seed = 2166136261
  for (const letter of key) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619) >>> 0
  const row = exemplar ?? (seed % 3)
  return {
    row,
    skin: exemplar === undefined ? complexions[(seed >>> 4) % complexions.length] : undefined,
    kit: away ? (rival && Object.hasOwn(rivalKits, rival) ? rivalKits[rival] : visitorKit) : undefined,
    width: exemplar === undefined ? .91 + ((seed >>> 8) % 8) * .026 : 1,
    height: exemplar === undefined ? .94 + ((seed >>> 13) % 5) * .024 : 1,
  }
}

export type SpriteLook = ReturnType<typeof spriteLook>

export function paintSpriteColors(pixels: Uint8ClampedArray, look: SpriteLook, keeper?: 'soccer' | 'hockey') {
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
    } else if (look.skin && r > g + 14 && g > b + 5 && r > 79 && r < 244) {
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
