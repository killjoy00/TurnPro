import { addContribution, CONTRIBUTIONS, isContributionGoal, type ContributionGoal, type ContributionKind, type ContributionTotals } from './career-contributions.ts'
import type { Signature } from './athlete-abilities.ts'
import { seasonOutcome, seasonSchedule, SPORTS, type SeasonRecord, type Sport } from './league.ts'
import type { Specialty } from './progression.ts'

export const SPECIALIST_APPEARANCES = 3
export const CONTRIBUTION_FIXTURES = 3
export type GoalFocus = Sport | 'multi-sport' | ContributionGoal
export type DevelopmentGoal = { focus: GoalFocus; from: number }
export type MasteryMilestone = [specialty: Specialty, rank: 'Practiced' | 'Mastered' | 'Advanced' | 'Expert']
// Keep a season's match history compact. The fixture supplies the sport, opponent and result.
export type AthleteAppearance = [id: string, slot: number, orders: number, xp: number, mastery?: MasteryMilestone | null, contributions?: ContributionTotals]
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

export function availableDevelopmentGoals(record: SeasonRecord, season: number): GoalFocus[] {
  const upcoming = seasonSchedule(record, season).slice(record.results.length)
  const available: GoalFocus[] = SPORTS.filter(sport =>
    upcoming.filter(fixture => fixture.sport === sport).length >= SPECIALIST_APPEARANCES)
  if (new Set(upcoming.map(fixture => fixture.sport)).size >= 2) available.push('multi-sport')
  if (upcoming.length >= CONTRIBUTION_FIXTURES) available.push(...Object.keys(CONTRIBUTIONS).filter(isContributionGoal))
  return available
}

export function athleteSeason(record: SeasonRecord, season: number, id: string) {
  const log = record.athleteLog
  const schedule = seasonSchedule(record, season)
  const games = log?.games.flatMap((lineup, index) => {
    const played = lineup.find(([athlete]) => athlete === id)
    if (!played) return []
    const fixtureIndex = log.from + index
    const [, slot, orders, xp, mastery, contributions] = played
    return [{ fixtureIndex, fixture: schedule[fixtureIndex], score: record.results[fixtureIndex], slot, orders, xp, mastery, contributions }]
  }) ?? []
  const goal = log && Object.hasOwn(log.goals ?? {}, id) ? log.goals?.[id] : undefined
  const qualifying = goal ? games.filter(game => game.fixtureIndex >= goal.from) : []
  const sports = new Set(qualifying.map(game => game.fixture.sport))
  const goalFocus = goal?.focus
  const progress = goalFocus ? {
    count: isContributionGoal(goalFocus) ? qualifying.filter(game => Boolean(game.contributions?.[goalFocus])).length
      : goalFocus === 'multi-sport' ? sports.size : qualifying.filter(game => game.fixture.sport === goalFocus).length,
    target: isContributionGoal(goalFocus) ? CONTRIBUTION_FIXTURES : goalFocus === 'multi-sport' ? 2 : SPECIALIST_APPEARANCES,
  } : undefined
  const contributions: ContributionTotals = {}
  for (const game of games) {
    for (const [kind, count] of Object.entries(game.contributions ?? {})) {
      addContribution(contributions, kind as ContributionKind, count)
    }
  }
  // Older saves already identified actual final participants. That is evidence of membership
  // in a title-winning season even when all other match appearances are unavailable.
  const recordedFinal = Object.entries(record.honorLineups ?? {}).some(([index, lineup]) =>
    schedule[Number(index)]?.stage === 'final' && lineup.includes(id))
  const champion = seasonOutcome(record, season) === 'Champion' && (games.length > 0 || recordedFinal)
  return {
    season, loggedFrom: log?.from, games, goal, progress, champion, contributions,
    camp: log?.camp?.filter(([, athlete]) => athlete === id) ?? [],
    orders: games.reduce((sum, game) => sum + game.orders, 0),
    xp: games.reduce((sum, game) => sum + game.xp, 0),
  }
}
