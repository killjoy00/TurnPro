import { ATHLETIC_TRAITS, UNTRAINED, type Athletics } from './athletics.ts'
import type { Sport } from './league.ts'
import { TECHNICAL_SKILLS, type TechnicalSkill } from './progression.ts'
import type { Profile } from './prospects.ts'

type Potential = NonNullable<Profile['technicalPotential']>

export interface AthleteIdentity {
  version: 1
  base: Athletics & { awareness: number }
  potential?: Sport
  technicalPotential: Potential
}

const sports: readonly Sport[] = ['basketball', 'soccer', 'hockey', 'football']

const secondaryTraits: Readonly<Record<string, Partial<Athletics>>> = {
  vale: { composure: 1 }, blake: { endurance: 1 }, diaz: { strength: 1 }, mora: { composure: 1 },
  chen: { endurance: 1 }, santos: { strength: 1 }, ito: { endurance: 1 }, rowan: { composure: 1 },
  imani: { endurance: 1 }, cruz: { speed: 1 }, foster: { composure: 1 }, sato: { endurance: 1 },
}

export function initialIdentity(profile: Profile): AthleteIdentity {
  const base = { ...UNTRAINED, ...(Object.hasOwn(secondaryTraits, profile.id) ? secondaryTraits[profile.id] : {}), [profile.naturalTrait]: 1, awareness: profile.awareness }
  return {
    version: 1, base, ...(profile.potential ? { potential: profile.potential } : {}),
    technicalPotential: profile.technicalPotential?.map(([sport, skill]) => [sport, skill]) ?? [],
  }
}

export function validIdentity(input: unknown): input is AthleteIdentity {
  if (!input || typeof input !== 'object') return false
  const entry = input as Partial<AthleteIdentity>
  const base = entry.base
  return entry.version === 1 && Boolean(base && Number.isInteger(base.awareness) && base.awareness >= 1 && base.awareness <= 12
    && (Object.keys(ATHLETIC_TRAITS) as (keyof Athletics)[]).every(trait =>
      Number.isInteger(base[trait]) && base[trait] >= 0 && base[trait] <= 2))
    && (entry.potential === undefined || sports.includes(entry.potential))
    && Array.isArray(entry.technicalPotential) && entry.technicalPotential.length <= 2
    && entry.technicalPotential.every(p => Array.isArray(p) && p.length === 2
      && sports.includes(p[0] as Sport) && TECHNICAL_SKILLS.includes(p[1] as TechnicalSkill))
    && new Set(entry.technicalPotential.map(p => p.join('/'))).size === entry.technicalPotential.length
}
