import { athleteSeason } from './athlete-season.ts'
import type { Club, ClubAthlete } from './club.ts'
import { SPORTS, type Sport } from './league.ts'
import type { Stat } from './match-stats.ts'
import type { TechnicalSkill } from './progression.ts'

export const TRANSFER_LEVEL = 2
export const TRANSFER_STATS = {
  timing: { basketball: 'assists', soccer: 'chances', hockey: 'assists', football: 'completions' },
  footwork: { basketball: 'makes', soccer: 'goals', hockey: 'goals', football: 'catches' },
  contact: { basketball: 'rebounds', soccer: 'tackles', hockey: 'recoveries', football: 'stops' },
} as const satisfies Partial<Record<TechnicalSkill, Record<Sport, Stat>>>
export type TransferSkill = keyof typeof TRANSFER_STATS
export type TechniqueProof = [season: number, fixture: number]

export interface TransferSyllabus {
  version: 1
  source: Sport
  destination: Sport
  skill: TransferSkill
  sourceProof: TechniqueProof
  destinationProof: TechniqueProof
}

export interface AthleteTransfer extends TransferSyllabus {
  earnedSeason: number
  equipped: boolean
}

export function transferSkill(skill: unknown): skill is TransferSkill {
  return typeof skill === 'string' && Object.hasOwn(TRANSFER_STATS, skill)
}

function latestProof(club: Club, id: string, sport: Sport, stat: Stat): TechniqueProof | undefined {
  const seasons = [...club.history, club]
  for (let index = seasons.length - 1; index >= 0; index--) {
    const played = athleteSeason(seasons[index], index + 1, id).games
      .findLast(game => game.fixture.sport === sport && (game.stats?.[stat] ?? 0) > 0)
    if (played) return [index + 1, played.fixtureIndex]
  }
}

export function transferSyllabus(club: Club, player: ClubAthlete, source: Sport, destination: Sport | undefined, skill: TechnicalSkill) {
  if (!destination || destination === source || !transferSkill(skill)) {
    return { reason: 'Select two sports and a timing, footwork or contact skill.' } as const
  }
  if (!player.technical[source][skill]) return { reason: 'Train this skill in the source sport before transferring it.' } as const
  if (player.technical[destination][skill] >= TRANSFER_LEVEL) {
    return { reason: 'The target sport already uses this skill at rank 2 or higher.' } as const
  }
  if (player.transfer?.source === source && player.transfer.destination === destination && player.transfer.skill === skill) {
    return { reason: 'This athlete already holds this transfer.' } as const
  }
  const stats = TRANSFER_STATS[skill]
  const sourceProof = latestProof(club, player.id, source, stats[source])
  const destinationProof = latestProof(club, player.id, destination, stats[destination])
  if (!sourceProof || !destinationProof) return { reason: 'Record a related play with this athlete in both sports.' } as const
  return { transfer: { version: 1, source, destination, skill, sourceProof, destinationProof } as TransferSyllabus } as const
}

function isObject(input: unknown): input is Record<string, unknown> {
  return Boolean(input) && typeof input === 'object' && !Array.isArray(input)
}

function validProof(club: Club, id: string, proof: unknown, sport: Sport, stat: Stat, maxSeason: number) {
  if (!Array.isArray(proof) || proof.length !== 2) return false
  const [season, fixture] = proof
  if (!Number.isSafeInteger(season) || season < 1 || season > maxSeason || !Number.isSafeInteger(fixture) || fixture < 0) return false
  const record = season === club.season ? club : club.history[season - 1]
  if (!record) return false
  return athleteSeason(record, season, id).games.some(game =>
    game.fixtureIndex === fixture && game.fixture.sport === sport && (game.stats?.[stat] ?? 0) > 0)
}

export function validTransferSyllabus(input: unknown, club: Club, player: ClubAthlete, maxSeason = club.season): input is TransferSyllabus {
  if (!isObject(input) || input.version !== 1 || !SPORTS.includes(input.source as Sport)
    || !SPORTS.includes(input.destination as Sport) || input.source === input.destination || !transferSkill(input.skill)) return false
  const source = input.source as Sport
  const destination = input.destination as Sport
  const stats = TRANSFER_STATS[input.skill]
  return Boolean(player.technical[source][input.skill])
    && validProof(club, player.id, input.sourceProof, source, stats[source], maxSeason)
    && validProof(club, player.id, input.destinationProof, destination, stats[destination], maxSeason)
}

export function validAthleteTransfer(input: unknown, club: Club, player: ClubAthlete): input is AthleteTransfer {
  return isObject(input) && typeof input.equipped === 'boolean' && typeof input.earnedSeason === 'number'
    && Number.isSafeInteger(input.earnedSeason) && input.earnedSeason >= 1 && input.earnedSeason <= club.season
    && validTransferSyllabus(input, club, player, input.earnedSeason)
}

export function equippedTransfer(player: ClubAthlete, sport: Sport) {
  return player.transfer?.equipped && player.transfer.destination === sport ? player.transfer : undefined
}
