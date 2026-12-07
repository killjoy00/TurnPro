import { ATHLETIC_TRAITS, UNTRAINED, type Athletics } from './athletics.ts'
import { SPORTS, type Sport } from './league.ts'
import { TECHNICAL_SKILLS, type TechnicalSkill } from './progression.ts'
import type { Profile } from './prospects.ts'

type Potential = NonNullable<Profile['technicalPotential']>

interface LegacyIdentity {
  version: 1
  base: Athletics & { awareness: number }
  potential?: Sport
  technicalPotential: Potential
}

export const APTITUDES = {
  distribution: { label: 'Distributor', passing: 2, finishing: -2, defense: 0, keeping: 0 },
  finishing: { label: 'Finisher', passing: -2, finishing: 2, defense: 0, keeping: 0 },
  coverage: { label: 'Coverage specialist', passing: -1, finishing: -1, defense: 2, keeping: 0 },
  keeping: { label: 'Shot stopper', passing: -2, finishing: 0, defense: 0, keeping: 2 },
  balanced: { label: 'All-rounder', passing: 0, finishing: 0, defense: 0, keeping: 0 },
} as const

type Aptitude = keyof typeof APTITUDES
interface SportProfile { skill: number; aptitude: Aptitude }

export type AthleteIdentity = LegacyIdentity | (Omit<LegacyIdentity, 'version'> & {
  version: 2
  keeper: boolean
  sports: Record<Sport, SportProfile>
})

const secondaryTraits: Readonly<Record<string, Partial<Athletics>>> = {
  vale: { composure: 1 }, blake: { endurance: 1 }, diaz: { strength: 1 }, mora: { composure: 1 },
  chen: { endurance: 1 }, santos: { strength: 1 }, ito: { endurance: 1 }, rowan: { composure: 1 },
  imani: { endurance: 1 }, cruz: { speed: 1 }, foster: { composure: 1 }, sato: { endurance: 1 },
}

const authoredAptitudes: Readonly<Partial<Record<string, readonly [Aptitude, Aptitude, Aptitude, Aptitude]>>> = {
  reed: ['distribution', 'balanced', 'distribution', 'distribution'],
  vale: ['finishing', 'finishing', 'finishing', 'finishing'],
  blake: ['coverage', 'coverage', 'coverage', 'coverage'],
  diaz: ['balanced', 'coverage', 'distribution', 'coverage'],
  okafor: ['coverage', 'coverage', 'finishing', 'finishing'],
  shaw: ['balanced', 'keeping', 'keeping', 'coverage'],
  mora: ['coverage', 'balanced', 'coverage', 'balanced'],
  chen: ['distribution', 'coverage', 'distribution', 'coverage'],
  santos: ['balanced', 'distribution', 'finishing', 'finishing'],
  adeyemi: ['finishing', 'finishing', 'balanced', 'coverage'],
  ito: ['finishing', 'balanced', 'finishing', 'finishing'],
  rowan: ['distribution', 'balanced', 'distribution', 'coverage'],
  imani: ['balanced', 'distribution', 'distribution', 'coverage'],
  cruz: ['finishing', 'coverage', 'coverage', 'finishing'],
  lin: ['distribution', 'balanced', 'distribution', 'distribution'],
  foster: ['coverage', 'keeping', 'keeping', 'balanced'],
  sato: ['balanced', 'finishing', 'finishing', 'finishing'],
  miles: ['distribution', 'distribution', 'balanced', 'distribution'],
}

export function baseSkill(entry: Profile, sport: Sport): number {
  return entry[sport] ?? (sport === 'hockey' ? (entry.keeper || entry.soccer === 3 ? 3 : 2)
    : entry.basketball === 3 || entry.specialty === 'Defender' ? 3 : 2)
}

function sportAptitude(profile: Profile, sport: Sport, index: number): Aptitude {
  const authored = authoredAptitudes[profile.id]?.[index]
  if (authored) return authored
  const drill = profile.technicalPotential?.find(([game]) => game === sport)?.[1]
  if (drill === 'timing' || drill === 'passing') return 'distribution'
  if (drill === 'footwork' || drill === 'finishing') return 'finishing'
  if (drill === 'contact' || drill === 'defense') return 'coverage'
  return profile.keeper && (sport === 'soccer' || sport === 'hockey') ? 'keeping' : 'balanced'
}

export function initialIdentity(profile: Profile, version: 1 | 2 = 2): AthleteIdentity {
  const base = { ...UNTRAINED, ...(Object.hasOwn(secondaryTraits, profile.id) ? secondaryTraits[profile.id] : {}), [profile.naturalTrait]: 1, awareness: profile.awareness }
  const legacy: LegacyIdentity = {
    version: 1, base, ...(profile.potential ? { potential: profile.potential } : {}),
    technicalPotential: profile.technicalPotential?.map(([sport, skill]) => [sport, skill]) ?? [],
  }
  if (version === 1) return legacy
  const sports = Object.fromEntries(SPORTS.map((sport, index) => [sport, {
    skill: baseSkill(profile, sport), aptitude: sportAptitude(profile, sport, index),
  }])) as Record<Sport, SportProfile>
  return { ...legacy, version: 2, keeper: Boolean(profile.keeper), sports }
}

export function intrinsicRatings(identity: AthleteIdentity, sport: Sport, legacy = false) {
  return APTITUDES[!legacy && identity.version === 2 ? identity.sports[sport].aptitude : 'balanced']
}

export function validIdentity(input: unknown): input is AthleteIdentity {
  if (!input || typeof input !== 'object') return false
  const entry = input as Partial<AthleteIdentity>
  const base = entry.base
  if (!((entry.version === 1 || entry.version === 2) && base && Number.isInteger(base.awareness)
    && base.awareness >= 1 && base.awareness <= 12 && (Object.keys(ATHLETIC_TRAITS) as (keyof Athletics)[]).every(trait =>
      Number.isInteger(base[trait]) && base[trait] >= 0 && base[trait] <= 2)
    && (entry.potential === undefined || SPORTS.includes(entry.potential))
    && Array.isArray(entry.technicalPotential) && entry.technicalPotential.length <= 2
    && entry.technicalPotential.every(p => Array.isArray(p) && p.length === 2
      && SPORTS.includes(p[0] as Sport) && TECHNICAL_SKILLS.includes(p[1] as TechnicalSkill))
    && new Set(entry.technicalPotential.map(p => p.join('/'))).size === entry.technicalPotential.length)) return false
  if (entry.version !== 2) return entry.version === 1
  const sports = entry.sports
  return typeof entry.keeper === 'boolean' && Boolean(sports && Object.keys(sports).length === SPORTS.length
    && SPORTS.every(sport => {
      const profile = sports[sport]
      return profile && Number.isInteger(profile.skill) && profile.skill >= 1 && profile.skill <= 5
        && Object.hasOwn(APTITUDES, profile.aptitude) && (profile.aptitude !== 'keeping'
          || entry.keeper && (sport === 'soccer' || sport === 'hockey'))
    }))
}
