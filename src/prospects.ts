import type { AthleticTrait } from './athletics.ts'
import type { Sport } from './league.ts'
import { seededRandom } from './math.ts'
import { PROSPECT_TECHNICAL_RANK, STANDARD_TECHNICAL_RANK, type Specialty, type TechnicalSkill } from './progression.ts'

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
  technicalPotential?: readonly (readonly [Sport, TechnicalSkill])[]
}

export const PROSPECTS: readonly Profile[] = [
  { id: 'imani', name: 'Imani', awareness: 8, basketball: 1, soccer: 3, specialty: 'Defender', naturalTrait: 'composure', keeper: true,
    technicalPotential: [['soccer', 'passing'], ['hockey', 'passing']] },
  { id: 'cruz', name: 'Cruz', awareness: 6, basketball: 3, soccer: 2, specialty: 'Finisher', naturalTrait: 'strength',
    technicalPotential: [['basketball', 'finishing'], ['basketball', 'contact']] },
  { id: 'lin', name: 'Lin', awareness: 9, basketball: 2, soccer: 2, specialty: 'Playmaker', naturalTrait: 'composure',
    technicalPotential: [['basketball', 'timing'], ['football', 'passing']] },
  { id: 'foster', name: 'Foster', awareness: 7, basketball: 2, soccer: 3, specialty: 'Defender', naturalTrait: 'endurance', keeper: true,
    technicalPotential: [['soccer', 'defense'], ['hockey', 'contact']] },
  { id: 'sato', name: 'Sato', awareness: 8, basketball: 1, soccer: 3, specialty: 'Finisher', naturalTrait: 'speed',
    technicalPotential: [['soccer', 'finishing'], ['soccer', 'footwork']] },
  { id: 'miles', name: 'Miles', awareness: 8, basketball: 3, soccer: 1, specialty: 'Playmaker', naturalTrait: 'endurance',
    technicalPotential: [['basketball', 'passing'], ['football', 'timing']] },
]

export function prospectProfile(id: string): Profile | undefined {
  return PROSPECTS.find(candidate => candidate.id === id) ?? generatedProspect(id)
}

export function technicalCeiling(entry: Pick<Profile, 'technicalPotential'> | undefined, sport: Sport, skill: TechnicalSkill) {
  return entry?.technicalPotential?.some(([game, drill]) => game === sport && drill === skill)
    ? PROSPECT_TECHNICAL_RANK : STANDARD_TECHNICAL_RANK
}

const firstNames = ['Ari', 'Nico', 'Remy', 'Jules', 'Mika', 'Toni', 'Alex', 'Ren',
  'Kit', 'Dani', 'Sam', 'Cami', 'Lou', 'Noor', 'Rory', 'Koa'] as const
const lastNames = ['Avery', 'Ríos', 'Bello', 'Kovač', 'Nouri', 'Han', 'Marin', 'Duarte',
  'Patel', 'Mori', 'Diallo', 'Reyes', 'Osei', 'Voss', 'Dunn', 'Kerr'] as const
const SPORTS = ['basketball', 'soccer', 'hockey', 'football'] as const satisfies readonly Sport[]
const traits = ['speed', 'strength', 'endurance', 'composure'] as const
const roles = ['Defender', 'Playmaker', 'Finisher'] as const
const CLASS_SIZE = 4
const coreDrill = { Defender: 'defense', Playmaker: 'passing', Finisher: 'finishing' } as const
const specialistDrill = { Defender: 'contact', Playmaker: 'timing', Finisher: 'footwork' } as const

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
    specialty: 'Defender', naturalTrait, keeper: true, technicalPotential: [['soccer', 'passing'], ['hockey', 'passing']] }
  if (slot === 1) {
    const first = season % SPORTS.length
    const second = (first + 2) % SPORTS.length
    skills[SPORTS[first]] = 3
    skills[SPORTS[second]] = 3
    return { id, name, awareness, ...skills, specialty, naturalTrait,
      technicalPotential: [[SPORTS[first], coreDrill[specialty]], [SPORTS[second], specialistDrill[specialty]]] }
  }
  const sportIndex = (season % SPORTS.length + slot) % SPORTS.length
  const potential = SPORTS[sportIndex]
  skills[SPORTS[(sportIndex + 2) % SPORTS.length]] = 1
  return { id, name, awareness, ...skills, specialty, naturalTrait, potential,
    technicalPotential: [[potential, coreDrill[specialty]], [potential, specialistDrill[specialty]]] }
}

export function prospectClass(season: number): Profile[] {
  if (!Number.isSafeInteger(season) || season < 2) return []
  return Array.from({ length: CLASS_SIZE }, (_, slot) => generatedProspect(`prospect-${season}-${slot}`)!)
}
