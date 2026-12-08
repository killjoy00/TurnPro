import type { AthleteSeasonLog } from './athlete-season.ts'
import { applyRivalLineup, rivalLineup, type RivalMatchLineups, type RivalRosters } from './rival-rosters.ts'
import * as basketball from './basketball.ts'
import * as soccer from './soccer.ts'
import * as hockey from './hockey.ts'
import * as football from './football.ts'
import { planTurn as basketballAI, planTurnV3 as basketballV3, type DefenseStyle } from './opponent.ts'
import { planTurn as soccerAI, planTurnV1 as soccerV1, planTurnV2 as soccerV2, planTurnV4 as soccerV4, planTurnV5 as soccerV5 } from './soccer-opponent.ts'
import { planTurn as hockeyAI, planTurnV1 as hockeyV1, planTurnV4 as hockeyV4, type HockeyStyle } from './hockey-opponent.ts'
import { planTurn as footballAI, planTurnV1 as footballV1, type FootballStyle } from './football-opponent.ts'
import { basketballRivalPlan, soccerRivalPlan, hockeyRivalPlan, footballRivalPlan, PERSONNEL_POLICY } from './rival-policy.ts'
import { basketballEndgamePlan, soccerEndgamePlan, hockeyEndgamePlan, footballEndgamePlan, ENDGAME_POLICY } from './rival-endgames.ts'

export const SPORTS = ['basketball', 'soccer', 'hockey', 'football'] as const
export const SPORT_NAMES = { basketball: 'Basketball', soccer: 'Soccer', hockey: 'Ice hockey', football: 'American football' } as const
export type Sport = typeof SPORTS[number]
export type SeasonMode = Sport | 'both' | 'all'
export type Score = [number, number]
export const TURN_LIMITS: Record<Sport, number> = {
  basketball: basketball.FULL_TURN_LIMIT, soccer: soccer.TURN_LIMIT, hockey: hockey.TURN_LIMIT, football: football.TURN_LIMIT,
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

type Defenses = Pick<Fixture, Sport>
type AlternateDefenses = Partial<Record<Sport, Rival[]>>

// Each club keeps its signature personnel when it switches to its second defensive system.
const SECOND_DEFENSE: Record<Rival, Defenses> = {
  Forge: { basketball: 'pressure', soccer: 'compact', hockey: 'slot', football: 'shell' },
  Breakers: { basketball: 'stay', soccer: 'balanced', hockey: 'balanced', football: 'balanced' },
  Rovers: { basketball: 'help', soccer: 'press', hockey: 'pressure', football: 'pressure' },
}

export function rivalDefenses(rival: Rival, alternates?: AlternateDefenses): Defenses & { rival: Rival } {
  const base = RIVALS.find(team => team.rival === rival)!
  if (!alternates) return base
  const second = SECOND_DEFENSE[rival]
  return {
    rival,
    basketball: alternates.basketball?.includes(rival) ? second.basketball : base.basketball,
    soccer: alternates.soccer?.includes(rival) ? second.soccer : base.soccer,
    hockey: alternates.hockey?.includes(rival) ? second.hockey : base.hockey,
    football: alternates.football?.includes(rival) ? second.football : base.football,
  }
}

export interface Fixture {
  week: number
  sport: Sport
  seed: number
  rival: Rival
  venueHost: Team
  basketball: DefenseStyle
  soccer: soccer.DefenseShape
  hockey: HockeyStyle
  football: FootballStyle
  stage: 'regular' | 'cup' | 'final'
  day?: 'Tue' | 'Thu' | 'Sat'
}

export function rivalSignature(fixture: Pick<Fixture, 'rival' | 'sport'>) {
  const { rival, sport } = fixture
  if (sport === 'hockey') {
    const signature = ({ Forge: 'walk-point', Breakers: 'backdoor-tip', Rovers: 'read-the-boards' } as const)[rival]
    return { sport, signature, slot: hockey.RIVAL_SIGNATURE_SLOTS[signature] } as const
  }
  if (sport === 'football') {
    const signature = ({ Forge: 'hot-read', Breakers: 'comeback', Rovers: 'chip-release' } as const)[rival]
    return { sport, signature, slot: football.RIVAL_SIGNATURE_SLOTS[signature] } as const
  }
  if (rival === 'Breakers') return { sport, signature: 'cut-and-finish', slot: sport === 'basketball' ? 1 : 9 } as const
  if (rival === 'Rovers') return { sport, signature: 'jump-lane', slot: sport === 'basketball' ? 2 : 7 } as const
}

export interface LeagueProgress {
  seedOffset: number
  otherResults: Score[]
  alternateDefenses?: AlternateDefenses
  rivals?: RivalRosters
}

export interface SeasonRecord {
  objective?: import('./season-objectives.ts').SeasonObjective
  mode: SeasonMode
  calendar?: CupCalendar
  honorLineups?: Record<number, string[]>
  athleteLog?: AthleteSeasonLog
  results: Score[]
  league: LeagueProgress | null
}

export type CupCalendar = 'cups' | 'cup-fortnight-v1'

export function isCupCalendar(value: unknown): value is CupCalendar {
  return value === 'cups' || value === 'cup-fortnight-v1'
}

export function schedule(mode: SeasonMode, seedOffset = 0, alternates?: AlternateDefenses): Fixture[] {
  const makeFixture = (rival: typeof RIVALS[number], sport: Sport, index: number, leg: number, home: boolean): Fixture => ({
    ...rivalDefenses(rival.rival, alternates), week: index + 1, sport,
    seed: (2026 + seedOffset + index * 17 + leg) >>> 0, stage: 'regular',
    venueHost: home ? 'Comets' : rival.rival,
  })
  if (mode === 'both') {
    return RIVALS.flatMap((rival, index) => (['basketball', 'soccer'] as const)
      .map((sport, leg) => makeFixture(rival, sport, index, leg, (index + leg) % 2 === 0)))
  }
  if (mode === 'all') {
    return RIVALS.flatMap((rival, index) => SPORTS.map((sport, leg) =>
      makeFixture(rival, sport, index * 2 + Math.floor(leg / 2), leg % 2, (index + leg) % 2 === 0)))
  }
  return [...RIVALS, RIVALS[0]].map((rival, index) => makeFixture(rival, mode, index, 0, index % 2 === 0))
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
  const regular = schedule(record.mode, offset, record.league?.alternateDefenses)
  if (!record.calendar) return regular
  const cupFixture = (cup: typeof CUP_FIXTURES[number], week: number, day: Fixture['day']): Fixture => ({
    ...rivalDefenses(cup.rival.rival, record.league?.alternateDefenses),
    week, sport: cup.sport, venueHost: cup.rival.rival,
    seed: (4027 + offset + cup.week * 31) >>> 0, stage: 'cup', day,
  })
  if (record.calendar === 'cup-fortnight-v1') {
    const firstCupWeek = regular.at(-1)!.week + 1
    return [
      ...regular.map((game, index): Fixture => ({ ...game, day: index % 2 ? 'Thu' : 'Tue' })),
      ...CUP_FIXTURES.map((cup, index) => cupFixture(cup, firstCupWeek + Math.floor(index / 2), index % 2 ? 'Sat' : 'Tue')),
    ]
  }
  return regular.flatMap((game, index): Fixture[] => {
    if (index % 2 === 0) return [{ ...game, day: 'Tue' }]
    const cup = CUP_FIXTURES.find(entry => entry.week === game.week)
    return [{ ...game, day: 'Thu' }, ...(cup ? [cupFixture(cup, cup.week, 'Sat')] : [])]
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

export function simulateRivals(fixture: Fixture, options?: {
  rulesVersion: number; opponentPolicy?: number; alternateDefenses?: AlternateDefenses; rivals?: RivalRosters
}): Score {
  const [home, away] = rivalPair(fixture).map(team => rivalDefenses(team, options?.alternateDefenses))
  const lineups: RivalMatchLineups | undefined = options?.rivals ? [
    rivalLineup(options.rivals, home.rival, fixture.sport), rivalLineup(options.rivals, away.rival, fixture.sport),
  ] : undefined
  const seed = (fixture.seed + 4127) >>> 0
  const openingTeam = (seed % 2) as 0 | 1
  if (fixture.sport === 'basketball') {
    const rules = options?.rulesVersion ?? basketball.RULES_VERSION
    let match = basketball.fullCourtRules(rules)
      ? basketball.createMatch(seed, openingTeam, rules) : basketball.createHalfCourtMatch(seed, openingTeam, rules)
    if (lineups) {
      applyRivalLineup(match, 0, lineups[0]!)
      applyRivalLineup(match, 1, lineups[1]!)
    }
    const plan = options?.opponentPolicy === ENDGAME_POLICY ? basketballEndgamePlan
      : options?.opponentPolicy === PERSONNEL_POLICY ? basketballRivalPlan : rules === basketball.RULES_VERSION ? basketballAI : basketballV3
    while (!basketball.finished(match)) {
      match = basketball.resolveTurn(match, [
        plan(match, 0, home.basketball), plan(match, 1, away.basketball),
      ]).match
    }
    return match.score
  }
  if (fixture.sport === 'hockey') {
    let match = hockey.createMatch(seed, openingTeam, undefined, undefined, lineups)
    const plan = options?.opponentPolicy === ENDGAME_POLICY ? hockeyEndgamePlan
      : options?.opponentPolicy === PERSONNEL_POLICY ? hockeyRivalPlan : options?.opponentPolicy === 1 ? hockeyV1 : options?.opponentPolicy === 4 ? hockeyV4 : hockeyAI
    while (!hockey.finished(match)) match = hockey.resolveTurn(match, [plan(match, 0, home.hockey), plan(match, 1, away.hockey)]).match
    return match.score
  }
  if (fixture.sport === 'football') {
    let match = football.createMatch(seed, openingTeam, undefined, undefined, lineups)
    if (options) match.rulesVersion = options.rulesVersion
    const plan = options?.opponentPolicy === ENDGAME_POLICY ? footballEndgamePlan
      : options?.opponentPolicy === PERSONNEL_POLICY ? footballRivalPlan : options?.opponentPolicy === 1 ? footballV1 : footballAI
    while (!football.finished(match)) match = football.resolveTurn(match, [plan(match, 0, home.football), plan(match, 1, away.football)]).match
    return match.score
  }
  let match = soccer.createMatch(seed, openingTeam, 3, away.soccer)
  if (lineups) {
    applyRivalLineup(match, 0, lineups[0]!)
    applyRivalLineup(match, 1, lineups[1]!)
  }
  if (options) match.rulesVersion = options.rulesVersion
  match.shapes[0] = home.soccer
  const plan = options?.opponentPolicy === ENDGAME_POLICY ? soccerEndgamePlan
    : options?.opponentPolicy === PERSONNEL_POLICY ? soccerRivalPlan : options?.opponentPolicy === 1 ? soccerV1 : options?.opponentPolicy === 2 ? soccerV2
    : options?.opponentPolicy === 4 ? soccerV4 : match.rulesVersion === soccer.RULES_VERSION ? soccerAI : soccerV5
  while (!soccer.finished(match)) {
    match = soccer.resolveTurn(match, [plan(match, 0), plan(match, 1)]).match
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

interface LeagueGame { sport: Sport; home: Team; away: Team; score: Score }

function* leagueResults(record: SeasonRecord): Generator<LeagueGame> {
  let round = 0
  for (const [index, fixture] of seasonCalendar(record).entries()) {
    if (fixture.stage !== 'regular') continue
    const other = record.league?.otherResults[round++]
    const score = record.results[index]
    if (!score || !other) continue
    const [home, away] = rivalPair(fixture)
    yield { sport: fixture.sport, home: 'Comets', away: fixture.rival, score }
    yield { sport: fixture.sport, home, away, score: other }
  }
}

function formAgainstLeague(games: Iterable<LeagueGame>, rival: Rival, sport: Sport) {
  let wins = 0
  let draws = 0
  let losses = 0
  for (const game of games) {
    if (game.sport !== sport || (game.home !== rival && game.away !== rival)) continue
    const margin = (game.score[0] - game.score[1]) * (game.home === rival ? 1 : -1)
    if (margin > 0) wins++
    else if (margin < 0) losses++
    else draws++
  }
  return { wins, draws, losses }
}

export function rivalSportForm(record: SeasonRecord, rival: Rival, sport: Sport) {
  return formAgainstLeague(leagueResults(record), rival, sport)
}

export function rivalSportPerformance(record: SeasonRecord, rival: Rival, sport: Sport) {
  const games = [...leagueResults(record)].filter(game => game.sport === sport)
  const played = games.filter(game => game.home === rival || game.away === rival)
  const average = games.length ? games.reduce((sum, game) => sum + game.score[0] + game.score[1], 0) / (games.length * 2) : 0
  const scores = played.map(game => game.home === rival ? game.score : [game.score[1], game.score[0]])
  const scoring = scores.length ? scores.reduce((sum, score) => sum + score[0], 0) / scores.length - average : 0
  const conceding = scores.length ? scores.reduce((sum, score) => sum + score[1], 0) / scores.length - average : 0
  return { ...formAgainstLeague(games, rival, sport), scoring, conceding }
}

export function nextRivalDefenses(record: SeasonRecord): AlternateDefenses {
  const games = [...leagueResults(record)]
  const next: AlternateDefenses = {}
  for (const sport of SPORTS) {
    const usingAlternate = RIVALS.filter(({ rival }) => {
      const { wins, losses } = formAgainstLeague(games, rival, sport)
      const usingSecond = record.league?.alternateDefenses?.[sport]?.includes(rival) ?? false
      return losses > wins ? !usingSecond : usingSecond
    })
    if (usingAlternate.length) next[sport] = usingAlternate.map(club => club.rival)
  }
  return next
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
  for (const game of leagueResults(record)) {
    const [a, b] = game.score
    add(game.home, game.away, [a, b])
    add(game.away, game.home, [b, a])
  }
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
  const opponent = finalists.find(row => row.team !== 'Comets')!.team as Rival
  const sports = seasonSports(record.mode)
  return [...regular, ...sports.map((sport, leg): Fixture => ({
    ...rivalDefenses(opponent, record.league?.alternateDefenses), sport, week: regular.at(-1)!.week + 1 + Math.floor(leg / 2),
    seed: (2599 + record.league!.seedOffset + leg * 17) >>> 0, stage: 'final',
    venueHost: finalists[leg % 2].team,
    ...(record.calendar ? { day: leg % 2 === 0 ? 'Tue' : 'Thu' } as const : {}),
  }))]
}

export type SeasonOutcome = 'Finished' | 'Missed the final' | 'Champion' | 'Runner-up'

export function finalSeries(record: SeasonRecord, season: number) {
  const firstLeg = seasonCalendar(record).length
  if (!record.league || record.results.length < firstLeg) return undefined
  const finalists = leagueTable(record, season).slice(0, 2).map(row => row.team)
  if (!finalists.includes('Comets')) return undefined
  const rival = finalists.find(team => team !== 'Comets')!
  const tiebreak = finalists[0]
  const points: Score = [0, 0]
  for (const [a, b] of record.results.slice(firstLeg)) {
    points[0] += seasonPoints([a, b])
    points[1] += seasonPoints([b, a])
  }
  const legs = seasonSports(record.mode).length
  const remaining = legs - (record.results.length - firstLeg)
  const lead = points[0] - points[1]
  const cometsWin = (margin: number) => margin > 0 || (margin === 0 && tiebreak === 'Comets')
  const clinched = cometsWin(lead - 3 * remaining) ? 'Comets' : !cometsWin(lead + 3 * remaining) ? rival : undefined
  const needed = remaining === 1 && !clinched ? (cometsWin(lead) ? 'draw' : 'win') : undefined
  return { rival, tiebreak, points, legs, remaining, clinched, needed }
}

export function seasonOutcome(record: SeasonRecord, season: number): SeasonOutcome | undefined {
  if (record.results.length < seasonCalendar(record).length) return undefined
  if (!record.league) return 'Finished'
  const series = finalSeries(record, season)
  if (!series) return 'Missed the final'
  if (series.remaining) return undefined
  return series.clinched === 'Comets' ? 'Champion' : 'Runner-up'
}

export function fixtureHonor(fixture: Fixture, score: Score) {
  if (fixture.stage === 'final') return 'Finals appearance'
  if (fixture.stage === 'cup' && score[0] > score[1]) return 'Cup winner'
}

export function athleteHonors(seasons: readonly SeasonRecord[], id: string) {
  return seasons.flatMap((record, index) => {
    if (!record.honorLineups) return []
    const fixtures = seasonSchedule(record, index + 1)
    return Object.entries(record.honorLineups).flatMap(([key, lineup]) => {
      if (!lineup.includes(id)) return []
      const game = fixtures[Number(key)]
      const honor = fixtureHonor(game, record.results[Number(key)])
      return honor ? [{ season: index + 1, sport: game.sport, rival: game.rival, honor }] : []
    })
  }).reverse()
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
