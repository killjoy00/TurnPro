import type { AthleticTrait } from './athletics.ts'
import type { Sport } from './league.ts'
import { seededRandom } from './math.ts'
import type { Specialty } from './progression.ts'

export interface Profile {
  id: string
  name: string
  awareness: number
  basketball: number
  soccer: number
  hockey?: number
  football?: number
  specialty: Specialty
  naturalTrait: AthleticTrait
  keeper?: boolean
  potential?: Sport
}

const firstNames = ['Ari', 'Nico', 'Remy', 'Jules', 'Mika', 'Toni', 'Alex', 'Ren',
  'Kit', 'Dani', 'Sam', 'Cami', 'Lou', 'Noor', 'Rory', 'Koa'] as const
const lastNames = ['Avery', 'Ríos', 'Bello', 'Kovač', 'Nouri', 'Han', 'Marin', 'Duarte',
  'Patel', 'Mori', 'Diallo', 'Reyes', 'Osei', 'Voss', 'Dunn', 'Kerr'] as const
const SPORTS = ['basketball', 'soccer', 'hockey', 'football'] as const satisfies readonly Sport[]
const traits = ['speed', 'strength', 'endurance', 'composure'] as const
const roles = ['Defender', 'Playmaker', 'Finisher'] as const
const CLASS_SIZE = 4

export function prospectSeason(id: string): number | undefined {
  const match = /^prospect-([1-9]\d*)-([0-3])$/.exec(id)
  const season = Number(match?.[1])
  return Number.isSafeInteger(season) && season >= 2 ? season : undefined
}

export function generatedProspect(id: string): Profile | undefined {
  const season = prospectSeason(id)
  if (season === undefined) return
  // Recruited profiles are reconstructed from their IDs. Keep this generation stable for existing IDs.
  const slot = Number(id.at(-1))
  const random = seededRandom(Math.imul(season, 0x85ebca6b) ^ Math.imul(slot + 1, 0x9e3779b1))
  const pick = (n: number) => Math.floor(random.next() * n)
  const name = `${firstNames[slot * 4 + pick(4)]} ${lastNames[pick(lastNames.length)]}`
  const awareness = 6 + pick(3)
  const naturalTrait = traits[pick(traits.length)]
  const specialty = roles[pick(roles.length)]
  const skills: Record<Sport, number> = { basketball: 2, soccer: 2, hockey: 2, football: 2 }
  if (slot === 0) return { id, name, awareness, ...skills, basketball: 1, soccer: 3, hockey: 3,
    specialty: 'Defender', naturalTrait, keeper: true }
  if (slot === 1) {
    const first = season % SPORTS.length
    skills[SPORTS[first]] = 3
    skills[SPORTS[(first + 2) % SPORTS.length]] = 3
    return { id, name, awareness, ...skills, specialty, naturalTrait }
  }
  const sportIndex = (season % SPORTS.length + slot) % SPORTS.length
  const potential = SPORTS[sportIndex]
  skills[SPORTS[(sportIndex + 2) % SPORTS.length]] = 1
  return { id, name, awareness, ...skills, specialty, naturalTrait, potential }
}

export function prospectClass(season: number): Profile[] {
  if (!Number.isSafeInteger(season) || season < 2) return []
  return Array.from({ length: CLASS_SIZE }, (_, slot) => generatedProspect(`prospect-${season}-${slot}`)!)
}
