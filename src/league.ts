import * as basketball from './basketball.ts'
import * as soccer from './soccer.ts'
import * as hockey from './hockey.ts'
import * as football from './football.ts'
import { planTurn as basketballAI, planTurnV1 as basketballV1, type DefenseStyle } from './opponent.ts'
import { planTurn as soccerAI, planTurnV1 as soccerV1 } from './soccer-opponent.ts'
import { planTurn as hockeyAI, planTurnV1 as hockeyV1, type HockeyStyle } from './hockey-opponent.ts'
import { planTurn as footballAI, planTurnV1 as footballV1, type FootballStyle } from './football-opponent.ts'

export const SPORTS = ['basketball', 'soccer', 'hockey', 'football'] as const
export type Sport = typeof SPORTS[number]
export type SeasonMode = Sport | 'both' | 'all'
export type Score = [number, number]
export const TURN_LIMITS: Record<Sport, number> = {
  basketball: basketball.TURN_LIMIT, soccer: soccer.TURN_LIMIT, hockey: hockey.TURN_LIMIT, football: football.TURN_LIMIT,
}

export function seasonSports(mode: SeasonMode): readonly Sport[] {
  return mode === 'all' ? SPORTS : mode === 'both' ? ['basketball', 'soccer'] : [mode]
}

export const RIVALS = [
  { rival: 'Forge', basketball: 'switch', soccer: 'press', hockey: 'pressure', football: 'pressure' },
  { rival: 'Breakers', basketball: 'help', soccer: 'compact', hockey: 'slot', football: 'shell' },
  { rival: 'Rovers', basketball: 'stay', soccer: 'balanced', hockey: 'balanced', football: 'balanced' },
] as const satisfies readonly { rival: string; basketball: DefenseStyle; soccer: soccer.DefenseShape; hockey: HockeyStyle; football: FootballStyle }[]

export type Rival = typeof RIVALS[number]['rival']
export type Team = 'Comets' | Rival
const TEAMS: readonly Team[] = ['Comets', ...RIVALS.map(club => club.rival)]

export interface Fixture {
  week: number
  sport: Sport
  seed: number
  rival: Rival
  basketball: DefenseStyle
  soccer: soccer.DefenseShape
  hockey: HockeyStyle
  football: FootballStyle
  stage: 'regular' | 'cup' | 'final'
  day?: 'Tue' | 'Thu' | 'Sat'
}

export function rivalSignature(fixture: Pick<Fixture, 'rival' | 'sport'> & Partial<Pick<Fixture, 'stage'>>) {
  const { rival, sport } = fixture
  if (sport === 'hockey' && fixture.stage === 'cup') return { signature: 'seal-boards', slot: 0 } as const
  if (sport === 'football' && fixture.stage === 'cup') return { signature: 'cutback-run', slot: 1 } as const
  if (sport === 'hockey') return rival === 'Forge' ? undefined : { signature: rival === 'Breakers' ? 'walk-point' : 'crash-crease', slot: 0 } as const
  if (sport === 'football') return rival === 'Forge' ? undefined
    : { signature: rival === 'Breakers' ? 'chip-release' : 'alert-pass', slot: rival === 'Breakers' ? 10 : 0 } as const
  if (rival === 'Breakers') return { signature: 'cut-and-finish', slot: sport === 'basketball' ? 1 : 9 } as const
  if (rival === 'Rovers') return { signature: 'jump-lane', slot: sport === 'basketball' ? 2 : 7 } as const
}

export interface LeagueProgress {
  seedOffset: number
  otherResults: Score[]
}

export interface SeasonRecord {
  mode: SeasonMode
  calendar?: 'cups'
  results: Score[]
  league: LeagueProgress | null
}

export function schedule(mode: SeasonMode, seedOffset = 0): Fixture[] {
  const makeFixture = (rival: typeof RIVALS[number], sport: Sport, index: number, leg: number): Fixture => ({
    ...rival, week: index + 1, sport, seed: (2026 + seedOffset + index * 17 + leg) >>> 0, stage: 'regular',
  })
  if (mode === 'both') {
    return RIVALS.flatMap((rival, index) => (['basketball', 'soccer'] as const)
      .map((sport, leg) => makeFixture(rival, sport, index, leg)))
  }
  if (mode === 'all') {
    return RIVALS.flatMap((rival, index) => SPORTS.map((sport, leg) => makeFixture(rival, sport, index * 2 + Math.floor(leg / 2), leg % 2)))
  }
  return [...RIVALS, RIVALS[0]].map((rival, index) => makeFixture(rival, mode, index, 0))
}

export const SAME_WEEK_RECOVERY = 6
export const BETWEEN_WEEK_RECOVERY = 24

const CUP_FIXTURES = [
  { week: 1, sport: 'soccer', rival: RIVALS[1] },
  { week: 2, sport: 'hockey', rival: RIVALS[2] },
  { week: 4, sport: 'football', rival: RIVALS[0] },
  { week: 5, sport: 'basketball', rival: RIVALS[1] },
] as const

export function seasonCalendar(record: SeasonRecord): Fixture[] {
  const offset = record.league?.seedOffset ?? 0
  const regular = schedule(record.mode, offset)
  if (record.calendar !== 'cups') return regular
  return regular.flatMap((game, index): Fixture[] => {
    if (index % 2 === 0) return [{ ...game, day: 'Tue' }]
    const cup = CUP_FIXTURES.find(entry => entry.week === game.week)
    return [{ ...game, day: 'Thu' }, ...(cup ? [{ ...cup.rival, week: cup.week, sport: cup.sport,
      seed: (4027 + offset + cup.week * 31) >>> 0, stage: 'cup', day: 'Sat' } as const] : [])]
  })
}

export function cupTrophies(record: SeasonRecord): Sport[] {
  return seasonCalendar(record).flatMap((fixture, index) => {
    const score = record.results[index]
    return fixture.stage === 'cup' && score && score[0] > score[1] ? [fixture.sport] : []
  })
}

export function rivalPair(fixture: Fixture): readonly [Rival, Rival] {
  const [home, away] = RIVALS.filter(club => club.rival !== fixture.rival)
  return [home.rival, away.rival]
}

export function simulateRivals(fixture: Fixture, options?: { rulesVersion: number; previousPolicy?: boolean }): Score {
  const [home, away] = RIVALS.filter(club => club.rival !== fixture.rival)
  const seed = (fixture.seed + 4127) >>> 0
  const openingTeam = (seed % 2) as 0 | 1
  if (fixture.sport === 'basketball') {
    let match = basketball.createMatch(seed, openingTeam)
    if (options?.rulesVersion === basketball.PREVIOUS_RULES_VERSION) match.rulesVersion = basketball.PREVIOUS_RULES_VERSION
    const planner = options?.previousPolicy ? basketballV1 : basketballAI
    while (!basketball.finished(match)) {
      match = basketball.resolveTurn(match, [
        planner(match, 0, home.basketball), planner(match, 1, away.basketball),
      ]).match
    }
    return match.score
  }
  if (fixture.sport === 'hockey') {
    let match = hockey.createMatch(seed, openingTeam)
    const planner = options?.previousPolicy ? hockeyV1 : hockeyAI
    while (!hockey.finished(match)) match = hockey.resolveTurn(match, [planner(match, 0, home.hockey), planner(match, 1, away.hockey)]).match
    return match.score
  }
  if (fixture.sport === 'football') {
    let match = football.createMatch(seed, openingTeam)
    if (options?.rulesVersion === football.PREVIOUS_RULES_VERSION) match.rulesVersion = football.PREVIOUS_RULES_VERSION
    const planner = options?.previousPolicy ? footballV1 : footballAI
    while (!football.finished(match)) match = football.resolveTurn(match, [planner(match, 0, home.football), planner(match, 1, away.football)]).match
    return match.score
  }
  let match = soccer.createMatch(seed, openingTeam, 3, away.soccer)
  if (options?.rulesVersion === soccer.PREVIOUS_RULES_VERSION) match.rulesVersion = soccer.PREVIOUS_RULES_VERSION
  match.shapes[0] = home.soccer
  const planner = options?.previousPolicy ? soccerV1 : soccerAI
  while (!soccer.finished(match)) {
    match = soccer.resolveTurn(match, [planner(match, 0), planner(match, 1)]).match
  }
  return match.score
}

export interface LeagueRow {
  team: Team
  played: number
  wins: number
  draws: number
  losses: number
  points: number
}

function seasonPoints([a, b]: Score): number {
  return a > b ? 3 : a === b ? 1 : 0
}

export function leagueTable(record: SeasonRecord, season: number): LeagueRow[] {
  const rows = new Map(TEAMS.map(team => [team, { team, played: 0, wins: 0, draws: 0, losses: 0, points: 0 }]))
  const headToHead = new Map(TEAMS.map(team => [team, new Map<Team, number>()]))
  function add(home: Team, away: Team, score: Score) {
    const row = rows.get(home)!
    row.played += 1
    row.points += seasonPoints(score)
    if (score[0] > score[1]) row.wins += 1
    else if (score[0] === score[1]) row.draws += 1
    else row.losses += 1
    const totals = headToHead.get(home)!
    totals.set(away, (totals.get(away) ?? 0) + seasonPoints(score))
  }
  let leagueIndex = 0
  seasonCalendar(record).forEach((fixture, index) => {
    if (fixture.stage !== 'regular') return
    const played = record.results[index]
    const other = record.league?.otherResults[leagueIndex++]
    if (!played || !other) return
    const [home, away] = rivalPair(fixture)
    add('Comets', fixture.rival, played)
    add(fixture.rival, 'Comets', [played[1], played[0]])
    add(home, away, other)
    add(away, home, [other[1], other[0]])
  })
  const standings = [...rows.values()]
  const tiedPoints = new Map(standings.map(row => [row.team, standings
    .filter(peer => peer.points === row.points && peer.wins === row.wins && peer.team !== row.team)
    .reduce((sum, peer) => sum + (headToHead.get(row.team)?.get(peer.team) ?? 0), 0)]))
  const preseasonRank = (team: Team) => (TEAMS.indexOf(team) - ((season - 1) % TEAMS.length) + TEAMS.length) % TEAMS.length
  return standings.sort((a, b) => b.points - a.points || b.wins - a.wins
    || tiedPoints.get(b.team)! - tiedPoints.get(a.team)! || preseasonRank(a.team) - preseasonRank(b.team))
}

export function seasonSchedule(record: SeasonRecord, season: number): Fixture[] {
  const regular = seasonCalendar(record)
  if (!record.league || record.results.length < regular.length) return regular
  const finalists = leagueTable(record, season).slice(0, 2)
  if (!finalists.some(row => row.team === 'Comets')) return regular
  const opponent = RIVALS.find(club => finalists.some(row => row.team === club.rival))!
  const sports = seasonSports(record.mode)
  return [...regular, ...sports.map((sport, leg): Fixture => ({
    ...opponent, sport, week: regular.at(-1)!.week + 1 + Math.floor(leg / 2),
    seed: (2599 + record.league!.seedOffset + leg * 17) >>> 0, stage: 'final',
    ...(record.calendar === 'cups' ? { day: leg % 2 === 0 ? 'Tue' : 'Thu' } as const : {}),
  }))]
}

export type SeasonOutcome = 'Finished' | 'Missed the final' | 'Champion' | 'Runner-up'

export function seasonOutcome(record: SeasonRecord, season: number): SeasonOutcome | undefined {
  const seasonFixtures = seasonSchedule(record, season)
  if (record.results.length < seasonFixtures.length) return undefined
  if (!record.league) return 'Finished'
  const regular = seasonCalendar(record).length
  if (seasonFixtures.length === regular) return 'Missed the final'
  const final = record.results.slice(regular)
  const earned = final.reduce((sum, score) => sum + seasonPoints(score), 0)
  const allowed = final.reduce((sum, [home, away]) => sum + seasonPoints([away, home]), 0)
  const topSeed = leagueTable(record, season)[0].team === 'Comets'
  return earned > allowed || (earned === allowed && topSeed) ? 'Champion' : 'Runner-up'
}

export function rivalryRecords(seasons: readonly SeasonRecord[]) {
  const totals = RIVALS.map(({ rival }) => ({ rival, wins: 0, draws: 0, losses: 0 }))
  seasons.forEach((record, index) => seasonSchedule(record, index + 1).forEach((fixture, position) => {
    const score = record.results[position]
    if (!score || fixture.stage === 'cup') return
    const row = totals.find(total => total.rival === fixture.rival)!
    if (score[0] > score[1]) row.wins += 1
    else if (score[0] === score[1]) row.draws += 1
    else row.losses += 1
  }))
  return totals
}
