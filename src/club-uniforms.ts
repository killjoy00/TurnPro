import type { Sport, Team } from './league.ts'

type Color = readonly [number, number, number]
type Pattern = 'sash' | 'yoke' | 'wave' | 'chevron'
type Uniform = {
  name: string
  pattern: Pattern
  cloth: Color
  panel: Color
  trim: Color
  helmet: Color
}

export const CLUB_UNIFORMS: Record<Team, Uniform> = {
  Comets: { name: 'Comets', pattern: 'sash', cloth: [31, 111, 119], panel: [40, 152, 153], trim: [186, 237, 218], helmet: [218, 228, 222] },
  Forge: { name: 'Forge', pattern: 'yoke', cloth: [157, 64, 58], panel: [89, 37, 51], trim: [251, 174, 105], helmet: [180, 73, 54] },
  Breakers: { name: 'Breakers', pattern: 'wave', cloth: [63, 76, 157], panel: [102, 145, 213], trim: [196, 226, 250], helmet: [86, 119, 186] },
  Rovers: { name: 'Rovers', pattern: 'chevron', cloth: [186, 117, 49], panel: [64, 105, 65], trim: [242, 222, 148], helmet: [183, 147, 78] },
}
const visitor: Uniform = {
  name: 'Visitors', pattern: 'yoke', cloth: [168, 78, 55], panel: [99, 49, 63], trim: [239, 194, 143], helmet: [185, 107, 76],
}

export function clubUniform(away: boolean, rival?: string) {
  if (!away) return CLUB_UNIFORMS.Comets
  return rival && rival !== 'Comets' && Object.hasOwn(CLUB_UNIFORMS, rival) ? CLUB_UNIFORMS[rival as Team] : visitor
}

export function jerseyInk(uniform: Uniform, sport: Sport | 'portrait', u: number, v: number, keeper?: 'soccer' | 'hockey'): Color {
  const arm = Math.abs(u - .5)
  const offShoulder = arm > .33
  const rib = arm > .41
  const trim = uniform.trim
  const panel = uniform.panel
  const cloth = keeper === 'soccer' ? uniform.name === 'Comets' ? [201, 139, 52] as const : [153, 78, 170] as const : uniform.cloth
  // The pattern is painted on detected cloth. v = 0 is the collar, v = 1 is the hem.
  if (v < 0 || v > 1) {
    if (sport === 'hockey' && v > 1.25 && v < 1.8) return (v * 18) % 2.4 < .8 ? trim : panel
    if (sport === 'basketball' && v > .96 && v < 1.73 && rib) return panel
    return cloth
  }
  if (sport === 'football' && v < .34 && offShoulder) return v > .24 && v < .31 ? trim : panel
  if (sport === 'hockey' && v > .77 && v < .94) return v < .84 ? trim : panel
  if (sport === 'basketball' && rib) return v < .76 ? panel : trim
  if (uniform.pattern === 'sash') {
    const diagonal = u - .2 - v * .7
    return Math.abs(diagonal) < .032 ? trim : diagonal > 0 && diagonal < .19 ? panel : cloth
  }
  if (uniform.pattern === 'yoke') {
    const edge = .27 + .13 * (1 - 2 * arm)
    return Math.abs(v - edge) < .048 ? trim : v < edge ? panel : cloth
  }
  if (uniform.pattern === 'wave') {
    const edge = .56 + Math.sin(u * 4.4) * .16
    return Math.abs(v - edge) < .061 || Math.abs(v - edge - .18) < .023 ? trim : v > edge ? panel : cloth
  }
  const edge = .34 + (.5 - arm) * .56
  return Math.abs(v - edge) < .065 ? trim : v > edge ? panel : cloth
}
