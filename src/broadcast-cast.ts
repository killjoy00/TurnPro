import type { AthleteSnapshot, MatchSnapshot, Team, TurnEvent } from './match.ts'
import type { Stat } from './match-stats.ts'
import { seasonOutcome, type Fixture, type SeasonRecord } from './league.ts'

export function openingCast(match: MatchSnapshot, featuredRival?: string) {
  const select = (team: Team) => {
    const unit = match.athletes.filter(player => player.team === team)
    return (team === 1 && featuredRival ? unit.find(player => player.rivalId === featuredRival) : undefined)
      ?? unit.find(player => player.id === match.holder)
      ?? unit.find(player => player.signature)
      ?? unit[0]
  }
  return [select(0), select(1)] as const
}

export function eventAthlete(event: TurnEvent, lineup: readonly AthleteSnapshot[], fallback?: AthleteSnapshot) {
  const byResult: Partial<Record<TurnEvent['kind'], readonly Stat[]>> = {
    score: ['makes', 'goals', 'touchdowns'], save: ['saves'],
    turnover: ['interceptions', 'steals', 'tackles', 'recoveries'],
  }
  const kinds = byResult[event.kind] ?? []
  const home = event.stats?.find(credit => kinds.includes(credit.stat))
  const away = event.rivalStats?.find(credit => kinds.includes(credit.stat))
  const explicit = home?.athlete ?? (event.kind !== 'score' ? event.ability?.athlete : undefined)
  const credited = explicit ? lineup.find(player => player.id === explicit)
    : away ? lineup.find(player => player.rivalId === away.id) : undefined
  if (event.kind !== 'score') return credited ?? fallback
  return credited?.team === event.team ? credited : fallback?.team === event.team ? fallback : undefined
}

export function broadcastHonor(fixture: Fixture | undefined, record: SeasonRecord, season: number) {
  const score = record.results.at(-1)
  if (fixture?.stage === 'cup' && score && score[0] > score[1]) return 'cup' as const
  if (fixture?.stage === 'final' && seasonOutcome(record, season) === 'Champion') return 'championship' as const
}
