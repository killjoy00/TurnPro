import { goalFitsPosition, parseStatGoal, roleStatGoal, statRows, type MatchStats, type StatGoal } from './match-stats.ts'
import { addContribution, CONTRIBUTIONS, isContributionGoal, type ContributionGoal, type ContributionKind, type ContributionTotals } from './career-contributions.ts'
import type { Signature } from './athlete-abilities.ts'
import { seasonOutcome, seasonSchedule, SPORTS, type SeasonRecord, type Sport } from './league.ts'
import type { Specialty } from './progression.ts'

export const SPECIALIST_APPEARANCES = 3
export const CONTRIBUTION_FIXTURES = 3
export type GoalFocus = Sport | 'multi-sport' | ContributionGoal | StatGoal
export type DevelopmentGoal = { focus: GoalFocus; from: number; positionAware?: true }
export type MasteryMilestone = [specialty: Specialty, rank: 'Practiced' | 'Mastered' | 'Advanced' | 'Expert']
// Keep a season's match history compact. The fixture supplies the sport, opponent and result.
export type AthleteAppearance = [id: string, slot: number, orders: number, xp: number, mastery?: MasteryMilestone | null, contributions?: ContributionTotals, stats?: MatchStats]
export type CampMilestone =
  | [fixture: number, id: string, sport: Sport, kind: 'lesson', signature: Signature]
  | [fixture: number, id: string, sport: Sport, kind: 'mastery', mastery: MasteryMilestone]

export interface AthleteSeasonLog {
  from: number
  games: AthleteAppearance[][]
  goals?: Record<string, DevelopmentGoal>
  camp?: CampMilestone[]
}

export function athleteSeasonLog(record: SeasonRecord): AthleteSeasonLog {
  return record.athleteLog ?? { from: record.results.length, games: [] }
}

export function recordedFixtureRecap(record: SeasonRecord, sport: Sport, fixture: number) {
  const log = record.athleteLog
  return (log?.games[fixture - log.from] ?? []).map(([id, slot, , xp, , counts, stats]) =>
    ({ id, slot, xp, counts, stats: stats === undefined ? undefined : statRows(sport, stats, false) }))
}

export function fixtureRecap(before: SeasonRecord, after: SeasonRecord, season: number, sport: Sport) {
  const fixture = after.results.length - 1
  if (fixture !== before.results.length) return []
  return recordedFixtureRecap(after, sport, fixture).map(appearance => {
    const { id } = appearance
    const record = after.athleteLog?.goals?.[id] ? athleteSeason(after, season, id) : undefined
    const previous = record?.progress && athleteSeason(before, season, id).progress
    const progress = record?.progress
    const goal = record?.goal && progress && progress.count > (previous?.count ?? 0)
      ? { focus: record.goal.focus, ...progress } : undefined
    return { ...appearance, goal }
  }).sort((a, b) => Number(Boolean(b.goal)) - Number(Boolean(a.goal)) || b.xp - a.xp)
}

export function availableDevelopmentGoals(record: SeasonRecord, season: number, job?: Specialty): GoalFocus[] {
  const upcoming = seasonSchedule(record, season).slice(record.results.length)
  const available: GoalFocus[] = SPORTS.filter(sport =>
    upcoming.filter(fixture => fixture.sport === sport).length >= SPECIALIST_APPEARANCES)
  if (new Set(upcoming.map(fixture => fixture.sport)).size >= 2) available.push('multi-sport')
  if (upcoming.length >= CONTRIBUTION_FIXTURES) available.push(...Object.keys(CONTRIBUTIONS).filter(isContributionGoal))
  if (job) {
    available.push(...SPORTS.filter(sport => upcoming.filter(fixture => fixture.sport === sport).length >= CONTRIBUTION_FIXTURES)
      .map(sport => roleStatGoal(job, sport)))
  }
  return available
}

export function athleteSeason(record: SeasonRecord, season: number, id: string) {
  const log = record.athleteLog
  const schedule = seasonSchedule(record, season)
  const games = log?.games.flatMap((lineup, index) => {
    const played = lineup.find(([athlete]) => athlete === id)
    if (!played) return []
    const fixtureIndex = log.from + index
    const [, slot, orders, xp, mastery, contributions, stats] = played
    return [{ fixtureIndex, fixture: schedule[fixtureIndex], score: record.results[fixtureIndex], slot, orders, xp, mastery, contributions, stats }]
  }) ?? []
  const goal = log && Object.hasOwn(log.goals ?? {}, id) ? log.goals?.[id] : undefined
  const qualifying = goal ? games.filter(game => game.fixtureIndex >= goal.from) : []
  const sports = new Set(qualifying.map(game => game.fixture.sport))
  const goalFocus = goal?.focus
  const statGoal = parseStatGoal(goalFocus)
  const progress = goalFocus ? {
    count: statGoal ? qualifying.filter(game => game.fixture.sport === statGoal.sport && Boolean(game.stats?.[statGoal.stat])
      && (!goal?.positionAware || goalFitsPosition(statGoal.sport, statGoal.stat, game.slot))).length : isContributionGoal(goalFocus) ? qualifying.filter(game => Boolean(game.contributions?.[goalFocus])).length
      : goalFocus === 'multi-sport' ? sports.size : qualifying.filter(game => game.fixture.sport === goalFocus).length,
    target: statGoal || isContributionGoal(goalFocus) ? CONTRIBUTION_FIXTURES : goalFocus === 'multi-sport' ? 2 : SPECIALIST_APPEARANCES,
  } : undefined
  const contributions: ContributionTotals = {}
  for (const game of games) {
    for (const [kind, count] of Object.entries(game.contributions ?? {})) {
      addContribution(contributions, kind as ContributionKind, count)
    }
  }
  const sportStats = SPORTS.flatMap(sport => {
    const recorded = games.filter(game => game.fixture.sport === sport && game.stats !== undefined)
    if (!recorded.length) return []
    const totals: MatchStats = {}
    for (const game of recorded) for (const [stat, count] of Object.entries(game.stats!)) {
      const key = stat as keyof MatchStats
      totals[key] = (totals[key] ?? 0) + count
    }
    return [{ sport, totals, games: recorded.length }]
  })
  // Older saves already identified actual final participants. That is evidence of membership
  // in a title-winning season even when all other match appearances are unavailable.
  const recordedFinal = Object.entries(record.honorLineups ?? {}).some(([index, lineup]) =>
    schedule[Number(index)]?.stage === 'final' && lineup.includes(id))
  const champion = seasonOutcome(record, season) === 'Champion' && (games.length > 0 || recordedFinal)
  return {
    season, loggedFrom: log?.from, games, goal, progress, champion, contributions, sportStats,
    camp: log?.camp?.filter(([, athlete]) => athlete === id) ?? [],
    orders: games.reduce((sum, game) => sum + game.orders, 0),
    xp: games.reduce((sum, game) => sum + game.xp, 0),
  }
}
