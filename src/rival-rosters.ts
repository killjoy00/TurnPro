import { MAX_TRAIT, UNTRAINED, type AthleticTrait } from './athletics.ts'
import { signatureAvailable, SIGNATURES, type Signature } from './athlete-abilities.ts'
import type { Rival, Sport } from './league.ts'
import type { AthleteSnapshot, MatchSnapshot, Team } from './match.ts'
import type { Specialty } from './progression.ts'

type Role = readonly [name: string, number: string, assignment: string, job: Specialty]
// Version 1 uses the prototype's original Forge names and shirt numbers. A player's template index
// stays with them when they move to a new assignment; the assignment is read from the lineup slot.
const templates = {
  basketball: [
    ['Quinn', '03', 'PG', 'Playmaker'], ['Park', '14', 'SG', 'Finisher'], ['Silva', '22', 'SF', 'Defender'],
    ['Wells', '32', 'PF', 'Enforcer'], ['Grant', '45', 'C', 'Tactician'],
  ],
  soccer: [
    ['Hart', '01', 'GK', 'Defender'], ['Silva', '02', 'LB', 'Speedster'], ['Wells', '03', 'CB', 'Enforcer'],
    ['Grant', '04', 'CB', 'Defender'], ['Fraser', '05', 'RB', 'Speedster'], ['Khan', '06', 'DM', 'Tactician'],
    ['Quinn', '07', 'CM', 'Playmaker'], ['Bell', '08', 'AM', 'Playmaker'], ['Park', '09', 'LW', 'Speedster'],
    ['Duarte', '10', 'ST', 'Finisher'], ['Bauer', '11', 'RW', 'Finisher'],
  ],
  hockey: [
    ['Quinn', '10', 'C', 'Playmaker'], ['Park', '11', 'LW', 'Finisher'], ['Grant', '12', 'RW', 'Speedster'],
    ['Silva', '13', 'LD', 'Tactician'], ['Wells', '14', 'RD', 'Defender'], ['James', '30', 'C', 'Enforcer'],
    ['Vega', '31', 'LW', 'Tactician'], ['Ford', '32', 'RW', 'Finisher'], ['Roy', '33', 'LD', 'Enforcer'],
    ['Lane', '34', 'RD', 'Defender'], ['Hart', '01', 'GK', 'Defender'],
  ],
  football: [
    ['Quinn', '8', 'QB', 'Playmaker'], ['Park', '22', 'RB', 'Speedster'], ['Sato', '71', 'LT', 'Enforcer'],
    ['Wells', '63', 'LG', 'Enforcer'], ['James', '54', 'C', 'Tactician'], ['Ford', '66', 'RG', 'Enforcer'],
    ['Roy', '75', 'RT', 'Defender'], ['Vega', '11', 'WR', 'Finisher'], ['Grant', '81', 'WR', 'Playmaker'],
    ['Silva', '15', 'WR', 'Speedster'], ['Lane', '87', 'TE', 'Tactician'],
    ['Pike', '94', 'DE', 'Enforcer'], ['Jensen', '98', 'DT', 'Enforcer'], ['Mills', '95', 'DT', 'Enforcer'],
    ['Solis', '91', 'DE', 'Speedster'], ['Perry', '53', 'LB', 'Tactician'], ['Price', '55', 'LB', 'Defender'],
    ['Stone', '59', 'LB', 'Tactician'], ['Lewis', '25', 'CB', 'Defender'], ['Reid', '29', 'CB', 'Speedster'],
    ['Dunn', '31', 'S', 'Defender'], ['Marin', '36', 'S', 'Defender'],
  ],
} as const satisfies Record<Sport, readonly Role[]>

const clubs: Rival[] = ['Forge', 'Breakers', 'Rovers']
const sports = Object.keys(templates) as Sport[]
const surnames: Record<Exclude<Rival, 'Forge'>, readonly string[]> = {
  Breakers: ['Kade', 'Marsh', 'Cordova', 'Hunt', 'Mendez', 'King', 'Ives', 'Mercer', 'Reed', 'Morales', 'Serrano',
    'Hale', 'Parks', 'Rush', 'Gale', 'Porter', 'Noel', 'Owens', 'Chen', 'Gray', 'Banks', 'Lowe'],
  Rovers: ['Ames', 'Cruz', 'Hatch', 'Snow', 'Flint', 'Clark', 'Ramos', 'Nash', 'Holt', 'Weaver', 'Reyes',
    'Green', 'Hood', 'Rhodes', 'Benson', 'Voss', 'Murphy', 'Baker', 'Hicks', 'West', 'Sharpe', 'Lynn'],
}
const academy = ['Maddox', 'Keller', 'Nouri', 'Ito', 'Santos', 'Gibbs', 'Flores', 'Dawes', 'Rojas', 'Okada', 'Frost', 'Zane']

// These assignments belong to the version 1 roster templates, including after a slot change.
const signatures: Record<Rival, Partial<Record<Sport, readonly [number, Signature]>>> = {
  Forge: { hockey: [3, 'walk-point'], football: [0, 'hot-read'] },
  Breakers: { basketball: [1, 'cut-and-finish'], soccer: [9, 'cut-and-finish'], hockey: [1, 'backdoor-tip'], football: [7, 'comeback'] },
  Rovers: { basketball: [2, 'jump-lane'], soccer: [7, 'jump-lane'], hockey: [4, 'read-the-boards'], football: [10, 'chip-release'] },
}

const trait: Record<Specialty, AthleticTrait> = {
  Playmaker: 'composure', Finisher: 'composure', Defender: 'strength',
  Speedster: 'speed', Enforcer: 'strength', Tactician: 'endurance',
}
const academyJob: Record<Sport, Specialty> = { basketball: 'Enforcer', soccer: 'Defender', hockey: 'Speedster', football: 'Finisher' }

// [Original roster slot, training rank, academy season, academy surname]
type RosterEntry = [source: number, rank: number, joined?: number, name?: string]
type LeagueSquads = Record<Rival, Record<Sport, RosterEntry[]>>
export type RivalRosters = { version: 1; squads: LeagueSquads }

export interface RivalPlayer {
  rivalId: string
  name: string
  number: string
  role: string
  specialty: Specialty
  training: number
  joined: number
  signature?: Signature
}

export type RivalMatchLineups = readonly [readonly RivalPlayer[] | null, readonly RivalPlayer[] | null]
export type FixtureRival = { version: 1; lineup: RivalPlayer[]; otherScore?: [number, number] }

export function initialRivalRosters(): RivalRosters {
  const squad = () => Object.fromEntries(sports.map(sport => [sport,
    templates[sport].map((_, slot): RosterEntry => [slot, 0])])) as LeagueSquads[Rival]
  return { version: 1, squads: { Forge: squad(), Breakers: squad(), Rovers: squad() } }
}

function rivalRoles(sport: Sport, slot: number) {
  return templates[sport][slot][2]
}

export function rivalLineup(rosters: RivalRosters, rival: Rival, sport: Sport): RivalPlayer[] {
  const signature = signatures[rival][sport]
  return rosters.squads[rival][sport].map(([source, training, joined, rookie], slot) => {
    const [originalName, number, , job] = templates[sport][source]
    const equipped = signature?.[0] === source ? signature[1] : undefined
    const name = rookie ?? (rival === 'Forge' ? originalName : surnames[rival][source])
    return {
      rivalId: `${rival.toLowerCase()}-${sport}-${source}-${joined ?? 1}`,
      name, number, role: rivalRoles(sport, slot),
      specialty: equipped ? SIGNATURES[equipped].specialty : rookie ? academyJob[sport] : job,
      training, joined: joined ?? 1, ...(equipped ? { signature: equipped } : {}),
    }
  })
}

const swapSlots = { basketball: [2, 3], soccer: [8, 10], hockey: [1, 6], football: [7, 8] } as const
const academySlot = { basketball: 4, soccer: 1, hockey: 7, football: 9 } as const
type Form = { wins: number; draws: number; losses: number }

export function developRivals(previous: RivalRosters, season: number, form: (club: Rival, sport: Sport) => Form): RivalRosters {
  const next = structuredClone(previous)
  for (const [clubIndex, club] of clubs.entries()) {
    const played = sports.map(sport => ({ sport, ...form(club, sport) })).filter(result => result.wins + result.draws + result.losses > 0)
    const recruiting = played.filter(({ sport, wins, losses }) => {
      const recruit = next.squads[club][sport].find(([source]) => source === academySlot[sport])
      return losses > wins && (!recruit?.[2] || season - recruit[2] >= 2)
    })
      .sort((a, b) => (b.losses - b.wins) - (a.losses - a.wins))[0]?.sport
    for (const { sport, wins, losses } of played) {
      const lineup = next.squads[club][sport]
      if (sport === recruiting) {
        const source = academySlot[sport]
        const slot = lineup.findIndex(player => player[0] === source)
        lineup[slot] = [source, 1, season, academy[(season * 5 + clubIndex * 3 + sports.indexOf(sport)) % academy.length]]
      }
      const eligible = lineup.filter(([source, rank, joined]) => rank < MAX_TRAIT && joined !== season && rivalRoles(sport, source) !== 'GK')
      const target = eligible.find(([source]) => source === signatures[club][sport]?.[0]) ?? eligible[0]
      if (target) target[1]++
      if (losses > wins) {
        const [a, b] = swapSlots[sport]
        const original = lineup[a]
        lineup[a] = lineup[b]
        lineup[b] = original
      }
    }
  }
  return next
}

export function rivalAttributes(player: RivalPlayer): Pick<AthleteSnapshot, 'rivalId' | 'name' | 'number' | 'signature' | 'athletics'> {
  return { rivalId: player.rivalId, name: player.name, number: player.number,
    ...(player.signature ? { signature: player.signature } : {}),
    ...(player.training ? { athletics: { ...UNTRAINED, [rivalTrainingTrait(player)]: player.training } } : {}),
  }
}

export function rivalTrainingTrait(player: RivalPlayer): AthleticTrait {
  return trait[player.specialty]
}

export function applyRivalLineup(match: MatchSnapshot, team: Team, players: readonly RivalPlayer[]) {
  match.athletes.filter(player => player.team === team).forEach((player, slot) =>
    Object.assign(player, rivalAttributes(players[slot])))
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const count = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
const surname = (value: unknown): value is string => typeof value === 'string' && /^[\p{L}’'-]{1,25}$/u.test(value)

export function validRivalRosters(value: unknown, season: number): value is RivalRosters {
  if (!record(value) || value.version !== 1 || !record(value.squads) || Object.keys(value.squads).length !== clubs.length) return false
  const { squads } = value
  return clubs.every(club => {
    const entry = squads[club]
    return record(entry) && Object.keys(entry).length === sports.length && sports.every(sport => {
      const squad = entry[sport]
      const size = templates[sport].length
      return Array.isArray(squad) && squad.length === size && squad.every(player => Array.isArray(player)
        && (player.length === 2 || player.length === 4) && count(player[0], 0, size - 1) && count(player[1], 0, MAX_TRAIT)
        && (player.length === 2 || (player[0] === academySlot[sport] && count(player[2], 2, season) && surname(player[3]))))
        && new Set(squad.map(player => player[0])).size === size
        && squad.every(([source], slot) => {
          const [a, b] = swapSlots[sport]
          return source === slot || (source === a && slot === b) || (source === b && slot === a)
        })
    })
  })
}

export function validFixtureRival(value: unknown, rival: Rival, sport: Sport): value is FixtureRival {
  if (!record(value) || value.version !== 1 || !Array.isArray(value.lineup) || value.lineup.length !== templates[sport].length
    || (value.otherScore !== undefined && (!Array.isArray(value.otherScore) || value.otherScore.length !== 2
      || !value.otherScore.every(score => count(score, 0, sport === 'football' ? 168 : 54))))) return false
  const prefix = `${rival.toLowerCase()}-${sport}-`
  return value.lineup.every((player, slot) => {
    if (!record(player) || typeof player.rivalId !== 'string' || !player.rivalId.startsWith(prefix)
      || player.role !== rivalRoles(sport, slot) || !surname(player.name) || !count(player.training, 0, MAX_TRAIT)
      || !count(player.joined, 1, Number.MAX_SAFE_INTEGER)) return false
    const source = Number(player.rivalId.slice(prefix.length).split('-')[0])
    const original = templates[sport][source]
    const signature = player.signature
    const validSignature = typeof signature === 'string' && Object.hasOwn(SIGNATURES, signature)
      && signatureAvailable(signature as Signature, sport)
    const rookie = player.joined > 1
    return original && (!rookie || source === academySlot[sport])
      && player.rivalId === `${prefix}${source}-${player.joined}` && player.number === original[1]
      && (signature === undefined || validSignature)
      && player.specialty === (validSignature ? SIGNATURES[signature as Signature].specialty : rookie ? academyJob[sport] : original[3])
  }) && new Set(value.lineup.map(player => player.number)).size === value.lineup.length
}
