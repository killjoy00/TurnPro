import { MAX_TRAIT, UNTRAINED, type AthleticTrait } from './athletics.ts'
import { ADVANCED_SIGNATURES, signatureAvailable, SIGNATURES, type Signature } from './athlete-abilities.ts'
import type { Rival, Sport } from './league.ts'
import type { AthleteBuild, AthleteSnapshot, MatchSnapshot, Team, Technique } from './match.ts'
import { canChooseBranch, type Specialty } from './progression.ts'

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
export type RivalNeed = 'attack' | 'defense' | 'depth'
type NeedReport = Partial<Record<Rival, Partial<Record<Sport, RivalNeed>>>>
type RivalBranches = { version: 1; byId: Record<string, Technique> }
export type RivalRosters = { version: 1 | 2; squads: LeagueSquads; needs?: NeedReport; branches?: RivalBranches }
type RivalBuild = Omit<AthleteBuild, 'name' | 'clubId' | 'stamina' | 'signature'>

export interface RivalPlayer {
  rivalId: string
  name: string
  number: string
  role: string
  specialty: Specialty
  training: number
  joined: number
  signature?: Signature
  build?: RivalBuild
}

export type RivalMatchLineups = readonly [readonly RivalPlayer[] | null, readonly RivalPlayer[] | null]
export type FixtureRival = { version: 1 | 2; lineup: RivalPlayer[]; otherScore?: [number, number] }

export function initialRivalRosters(version: 1 | 2 = 1): RivalRosters {
  const squad = () => Object.fromEntries(sports.map(sport => [sport,
    templates[sport].map((_, slot): RosterEntry => [slot, 0])])) as LeagueSquads[Rival]
  return { version, squads: { Forge: squad(), Breakers: squad(), Rovers: squad() } }
}

function rivalRoles(sport: Sport, slot: number) {
  return templates[sport][slot][2]
}

// Version 2 is a frozen roster recipe. Future revisions must get their own
// version rather than changing archived athletes. Match starts store the entire
// built player independently of this recipe, including inactive lines and units.
const techniqueByJob: Record<Specialty, Technique> = {
  Playmaker: 'thread-pass', Finisher: 'clean-look', Defender: 'read-play',
  Speedster: 'lane-runner', Enforcer: 'hold-ground', Tactician: 'combination-play',
}
const attackingRoles = {
  basketball: [0, 1, 2], soccer: [6, 7, 8, 9, 10], hockey: [0, 1, 2, 5, 6, 7],
  football: [0, 1, 7, 8, 9, 10],
} as const
const defensiveRoles = {
  basketball: [2, 3, 4], soccer: [0, 1, 2, 3, 4, 5], hockey: [3, 4, 8, 9, 10],
  football: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
} as const
const exchangeGroups: Record<Sport, readonly (readonly number[])[]> = {
  basketball: [[0, 1], [2, 3, 4]],
  soccer: [[1, 2, 3, 4], [5, 6, 7], [8, 9, 10]],
  hockey: [[0, 1, 2, 5, 6, 7], [3, 4, 8, 9]],
  football: [[2, 3, 4, 5, 6], [7, 8, 9, 10], [11, 12, 13, 14], [15, 16, 17], [18, 19, 20, 21]],
}
const inSlots = (slots: readonly number[], slot: number) => slots.includes(slot)
const allowedExchange = (sport: Sport, a: number, b: number) => a === b || exchangeGroups[sport].some(group => group.includes(a) && group.includes(b))
function academyEligible(sport: Sport, source: number) {
  return rivalRoles(sport, source) !== 'GK' && !(sport === 'football' && source === 0)
}
function advancedFor(sport: Sport, job: Specialty, source: number): Signature | undefined {
  // Keeper actions are intentionally not treated as outfield mastery orders.
  if (rivalRoles(sport, source) === 'GK') return
  if (sport === 'football' && ((job === 'Playmaker' && source !== 0)
    || (job === 'Finisher' && !inSlots([7, 8, 9, 10], source))
    || (job === 'Defender' && source < 11)
    || (job === 'Tactician' && source < 11)
    || (job === 'Enforcer' && source < 11)
    || (job === 'Speedster' && !inSlots([1, 7, 8, 9, 10], source)))) return
  return (Object.keys(ADVANCED_SIGNATURES) as Signature[]).find(signature =>
    SIGNATURES[signature].specialty === job && signatureAvailable(signature, sport))
}

function distributorRole(sport: Sport, role: string) {
  return role === 'PG' || role === 'QB' || ['DM', 'CM', 'AM'].includes(role) || sport === 'hockey' && role === 'C'
}

function version2Build(rival: Rival, sport: Sport, source: number, job: Specialty, training: number, signature?: Signature, branch?: Technique): RivalBuild {
  const role = rivalRoles(sport, source)
  const keeper = role === 'GK'
  const distributor = distributorRole(sport, role)
  const scoring = inSlots(attackingRoles[sport], source)
  const defensive = inSlots(defensiveRoles[sport], source)
  const athletics = { ...UNTRAINED, [trait[job]]: training }
  // Club identity is an intrinsic secondary trait, not another training rank.
  const clubTrait: AthleticTrait = rival === 'Forge' ? 'strength' : rival === 'Breakers' ? 'speed' : 'composure'
  if (!keeper && source % 3 === 0 && clubTrait !== trait[job]) athletics[clubTrait] = 1
  const advanced = signature && ADVANCED_SIGNATURES[signature]
  const technique = training && !keeper ? branch ?? techniqueByJob[job] : undefined
  const pass = (distributor ? 8 : 7) + (job === 'Playmaker' ? 1 : job === 'Finisher' || job === 'Enforcer' ? -1 : 0)
  const finish = keeper ? 0 : (scoring ? 8 : 6) + (job === 'Finisher' ? 1 : job === 'Tactician' ? -1 : 0)
  return {
    awareness: 6 + Number(distributor || job === 'Tactician') + Number(rival === 'Rovers' && source % 2 === 0),
    passing: pass, finishing: finish, defense: Number(defensive) + Number(job === 'Defender'),
    keeping: keeper ? 8 + Number(rival === 'Rovers') + training : 0, athletics,
    ...(job === 'Speedster' && !keeper ? { speedster: true as const } : {}),
    ...(job === 'Enforcer' && !keeper ? { enforcer: true as const } : {}),
    ...(technique ? { technique } : {}),
    ...(training === MAX_TRAIT && !keeper ? job === 'Playmaker' || job === 'Tactician' ? { timing: 1 }
      : job === 'Defender' || job === 'Enforcer' ? { contact: 1 } : { footwork: 1 } : {}),
    ...(advanced ? { signatureVariant: advanced.alternate === technique ? 'alternate' as const : 'primary' as const } : {}),
  }
}

export function rivalLineup(rosters: RivalRosters, rival: Rival, sport: Sport): RivalPlayer[] {
  const signature = signatures[rival][sport]
  return rosters.squads[rival][sport].map(([source, training, joined, rookie], slot) => {
    const [originalName, number, , job] = templates[sport][source]
    const originalSignature = signature?.[0] === source ? signature[1] : undefined
    const specialty = originalSignature ? SIGNATURES[originalSignature].specialty
      : rookie && (rosters.version === 1 || source === academySlot[sport]) ? academyJob[sport] : job
    const equipped = originalSignature ?? (rosters.version === 2 && training === MAX_TRAIT ? advancedFor(sport, specialty, source) : undefined)
    const name = rookie ?? (rival === 'Forge' ? originalName : surnames[rival][source])
    const rivalId = `${rival.toLowerCase()}-${sport}-${source}-${joined ?? 1}`
    return {
      rivalId,
      name, number, role: rivalRoles(sport, slot),
      specialty,
      training, joined: joined ?? 1, ...(equipped ? { signature: equipped } : {}),
      ...(rosters.version === 2 ? { build: version2Build(rival, sport, source, specialty, training, equipped, rosters.branches?.byId[rivalId]) } : {}),
    }
  })
}

export function trainRival(rosters: RivalRosters, rival: Rival, sport: Sport, id: string): RivalRosters {
  if (rosters.version !== 2) return rosters
  const slot = rivalLineup(rosters, rival, sport).findIndex(player => player.rivalId === id && player.training < MAX_TRAIT)
  if (slot === -1) return rosters
  const next = structuredClone(rosters)
  next.squads[rival][sport][slot][1]++
  return next
}

export function changeRivalBranch(rosters: RivalRosters, rival: Rival, sport: Sport, id: string, branch: Technique): RivalRosters {
  if (rosters.version !== 2) return rosters
  const athlete = rivalLineup(rosters, rival, sport).find(player => player.rivalId === id)
  if (!athlete?.build?.technique || athlete.build.technique === branch || !canChooseBranch(athlete.specialty, branch)) return rosters
  return { ...rosters, branches: { version: 1, byId: { ...rosters.branches?.byId, [id]: branch } } }
}

const swapSlots = { basketball: [2, 3], soccer: [8, 10], hockey: [1, 6], football: [7, 8] } as const
const academySlot = { basketball: 4, soccer: 1, hockey: 7, football: 9 } as const
type Form = { wins: number; draws: number; losses: number; scoring?: number; conceding?: number }

export function developRivals(previous: RivalRosters, season: number, form: (club: Rival, sport: Sport) => Form): RivalRosters {
  if (previous.version === 2) return developVersion2(previous, season, form)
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

function developmentNeed(result: Form): RivalNeed {
  if (result.losses <= result.wins) return 'depth'
  // scoring/conceding are per-game performance relative to the same sport's
  // league average: positive means better offense / more conceded, respectively.
  if (result.scoring !== undefined && result.conceding !== undefined) {
    const offenseGap = Math.max(0, -result.scoring)
    const defenseGap = Math.max(0, result.conceding)
    if (offenseGap || defenseGap) return offenseGap >= defenseGap ? 'attack' : 'defense'
  }
  return 'depth'
}

function needSlots(sport: Sport, need: RivalNeed): readonly number[] {
  return need === 'attack' ? attackingRoles[sport] : need === 'defense' ? defensiveRoles[sport]
    : sport === 'hockey' ? [5, 6, 7, 8, 9] : templates[sport].map((_, slot) => slot).filter(slot => academyEligible(sport, slot))
}

function slotFit(sport: Sport, slot: number, player: RivalPlayer): number {
  const build = player.build!
  const role = rivalRoles(sport, slot)
  let fit = 0
  if (role === 'GK') return build.keeping * 3 + build.awareness
  if (distributorRole(sport, role)) {
    fit = build.passing * 2 + build.awareness
  } else if (inSlots(defensiveRoles[sport], slot) && (!inSlots(attackingRoles[sport], slot) || slot > 2)) {
    fit = build.defense * 3 + (build.athletics?.strength ?? 0) * 2 + build.awareness
  } else {
    fit = build.finishing * 2 + (build.athletics?.speed ?? 0) * 2 + build.passing
  }
  return fit * (sport === 'hockey' && slot >= 5 && slot < 10 ? .8 : 1)
}

function developVersion2(previous: RivalRosters, season: number, form: (club: Rival, sport: Sport) => Form): RivalRosters {
  const next = structuredClone(previous)
  next.needs = {}
  for (const [clubIndex, club] of clubs.entries()) {
    const played = sports.map(sport => ({ sport, ...form(club, sport) }))
      .filter(result => result.wins + result.draws + result.losses > 0)
    const plans = next.needs[club] = {} as Partial<Record<Sport, RivalNeed>>
    const candidates = (sport: Sport, need: RivalNeed) => {
      const players = rivalLineup(next, club, sport)
      return needSlots(sport, need).map(slot => ({ slot, player: players[slot], entry: next.squads[club][sport][slot] }))
    }
    const recruiting = played.filter(result => result.losses > result.wins
      && candidates(result.sport, developmentNeed(result)).some(({ entry }) =>
        academyEligible(result.sport, entry[0]) && entry[0] !== signatures[club][result.sport]?.[0] && (!entry[2] || season - entry[2] >= 2)))
      .sort((a, b) => (b.losses - b.wins) - (a.losses - a.wins) || sports.indexOf(a.sport) - sports.indexOf(b.sport))[0]?.sport
    for (const result of played) {
      const { sport } = result
      const need = plans[sport] = developmentNeed(result)
      const lineup = next.squads[club][sport]
      if (sport === recruiting) {
        const candidate = candidates(sport, need).filter(({ entry }) =>
          academyEligible(sport, entry[0]) && entry[0] !== signatures[club][sport]?.[0] && (!entry[2] || season - entry[2] >= 2))
          .sort((a, b) => a.entry[1] - b.entry[1] || slotFit(sport, a.slot, a.player) - slotFit(sport, b.slot, b.player) || a.slot - b.slot)[0]
        if (candidate) {
          const source = candidate.entry[0]
          lineup[candidate.slot] = [source, 1, season, academy[(season * 5 + clubIndex * 3 + sports.indexOf(sport)) % academy.length]]
        }
      }
      const trained = candidates(sport, need).filter(({ entry }) => entry[1] < MAX_TRAIT && entry[2] !== season)
        .sort((a, b) => b.entry[1] - a.entry[1] || slotFit(sport, b.slot, b.player) - slotFit(sport, a.slot, a.player) || a.slot - b.slot)[0]
      if (trained) trained.entry[1]++
      // Only make a role-compatible exchange that improves the actual lineup.
      // Unlike v1, consecutive losing seasons cannot simply toggle two slots.
      if (result.losses > result.wins) {
        const players = rivalLineup(next, club, sport)
        const swaps = needSlots(sport, need).flatMap(a => players.flatMap((_, b) =>
          a !== b && allowedExchange(sport, a, b) ? [{ a, b, gain:
            slotFit(sport, a, players[b]) + slotFit(sport, b, players[a])
            - slotFit(sport, a, players[a]) - slotFit(sport, b, players[b]) }] : []))
          .filter(swap => swap.gain > .01).sort((a, b) => b.gain - a.gain || a.a - b.a || a.b - b.b)
        if (swaps[0]) {
          const { a, b } = swaps[0]
          ;[lineup[a], lineup[b]] = [lineup[b], lineup[a]]
        }
      }
    }
  }
  if (next.branches) {
    const live = new Set(clubs.flatMap(club => sports.flatMap(sport => rivalLineup(next, club, sport).map(player => player.rivalId))))
    for (const id of Object.keys(next.branches.byId)) if (!live.has(id)) delete next.branches.byId[id]
  }
  return next
}

export function rivalAttributes(player: RivalPlayer): Pick<AthleteSnapshot, 'rivalId' | 'name' | 'number' | 'signature' | 'athletics'>
  & Partial<RivalBuild> & { shooting?: number } {
  return { rivalId: player.rivalId, name: player.name, number: player.number,
    ...(player.signature ? { signature: player.signature } : {}),
    ...(player.build ? { ...player.build, ...(player.rivalId.includes('-basketball-') ? { shooting: player.build.finishing } : {}) }
      : player.training ? { athletics: { ...UNTRAINED, [rivalTrainingTrait(player)]: player.training } } : {}),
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
  if (!record(value) || (value.version !== 1 && value.version !== 2) || !record(value.squads) || Object.keys(value.squads).length !== clubs.length) return false
  if (value.needs !== undefined && (value.version !== 2 || !record(value.needs) || Object.entries(value.needs).some(([club, needs]) =>
    !clubs.includes(club as Rival) || !record(needs) || Object.entries(needs).some(([sport, need]) =>
      !sports.includes(sport as Sport) || !['attack', 'defense', 'depth'].includes(String(need)))))) return false
  const { squads } = value
  const validSquads = clubs.every(club => {
    const entry = squads[club]
    return record(entry) && Object.keys(entry).length === sports.length && sports.every(sport => {
      const squad = entry[sport]
      const size = templates[sport].length
      return Array.isArray(squad) && squad.length === size && squad.every(player => Array.isArray(player)
        && (player.length === 2 || player.length === 4) && count(player[0], 0, size - 1) && count(player[1], 0, MAX_TRAIT)
        && (player.length === 2 || ((value.version === 1 ? player[0] === academySlot[sport] : academyEligible(sport, player[0])) && count(player[2], 2, season) && surname(player[3]))))
        && new Set(squad.map(player => player[0])).size === size
        && squad.every(([source], slot) => {
          const [a, b] = swapSlots[sport]
          return value.version === 2 ? allowedExchange(sport, source, slot) : source === slot || (source === a && slot === b) || (source === b && slot === a)
        })
    })
  })
  if (!validSquads || value.branches === undefined) return validSquads
  if (value.version !== 2 || !record(value.branches) || value.branches.version !== 1 || !record(value.branches.byId)) return false
  const players = new Map(clubs.flatMap(club => sports.flatMap(sport =>
    rivalLineup(value as RivalRosters, club, sport).map(player => [player.rivalId, player] as const))))
  return Object.entries(value.branches.byId).every(([id, branch]) => {
    const player = players.get(id)
    return Boolean(player?.training && player.role !== 'GK' && canChooseBranch(player.specialty, branch as Technique))
  })
}

function validRivalBuild(value: unknown, job: Specialty, signature?: Signature): value is RivalBuild {
  if (!record(value) || Object.keys(value).some(key => !['awareness', 'passing', 'finishing', 'defense', 'keeping',
    'athletics', 'technique', 'speedster', 'enforcer', 'contact', 'timing', 'footwork', 'signatureVariant'].includes(key))) return false
  return ['awareness', 'passing', 'finishing', 'defense', 'keeping'].every(key => count(value[key], 0, 12))
    && record(value.athletics) && Object.keys(value.athletics).length === 4
    && Object.keys(UNTRAINED).every(key => count((value.athletics as Record<string, unknown>)[key], 0, MAX_TRAIT))
    && (value.technique === undefined || canChooseBranch(job, value.technique as Technique))
    && ['speedster', 'enforcer'].every(key => value[key] === undefined || value[key] === true)
    && ['contact', 'timing', 'footwork'].every(key => value[key] === undefined || count(value[key], 1, 2))
    && (signature && ADVANCED_SIGNATURES[signature] ? ['primary', 'alternate', 'both'].includes(String(value.signatureVariant))
      : value.signatureVariant === undefined)
}

export function sameRivalData(a: unknown, b: unknown): boolean {
  if (a === b) return true
  return record(a) && record(b) && Object.keys(a).length === Object.keys(b).length
    && Object.entries(a).every(([key, value]) => Object.hasOwn(b, key) && sameRivalData(value, b[key]))
}

export function validFixtureRival(value: unknown, rival: Rival, sport: Sport): value is FixtureRival {
  if (!record(value) || (value.version !== 1 && value.version !== 2) || !Array.isArray(value.lineup) || value.lineup.length !== templates[sport].length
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
    if (!original) return false
    const job = validSignature ? SIGNATURES[signature as Signature].specialty
      : rookie && (value.version === 1 || source === academySlot[sport]) ? academyJob[sport] : original[3]
    return original && (!rookie || (value.version === 1 ? source === academySlot[sport] : academyEligible(sport, source)))
      && (value.version === 1 ? player.build === undefined : allowedExchange(sport, source, slot) && validRivalBuild(player.build, job, validSignature ? signature as Signature : undefined))
      && player.rivalId === `${prefix}${source}-${player.joined}` && player.number === original[1]
      && (signature === undefined || validSignature)
      && player.specialty === job
  }) && new Set(value.lineup.map(player => player.number)).size === value.lineup.length
}
