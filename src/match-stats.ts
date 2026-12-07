import type { Sport } from './league.ts'
import type { AthleteSnapshot, Team, TurnEvent } from './match.ts'
import type { Specialty } from './progression.ts'

const labels = {
  shots: 'Shots', makes: 'Made shots', goals: 'Goals', assists: 'Assists', chances: 'Chances created',
  screens: 'Effective screens', rebounds: 'Rebounds', steals: 'Steals', tackles: 'Tackles won',
  interceptions: 'Interceptions', saves: 'Saves', recoveries: 'Puck recoveries',
  passes: 'Throws', completions: 'Completions', targets: 'Targets', catches: 'Catches', pickups: 'Edge pickups',
  sacks: 'Sacks', stops: 'Run stops', touchdowns: 'Touchdowns',
} as const
export type Stat = keyof typeof labels
export type MatchStats = Partial<Record<Stat, number>>
export type StatCredit = { athlete: string; stat: Stat }
export type RivalDuel = { rival: string; athlete: string; stat: Stat; winner: Team }
export type StatGoal = `stat/${Sport}/${Stat}`

export const SPORT_STATS: Record<Sport, readonly Stat[]> = {
  basketball: ['shots', 'makes', 'assists', 'screens', 'rebounds', 'steals'],
  soccer: ['shots', 'goals', 'assists', 'chances', 'tackles', 'interceptions', 'saves'],
  hockey: ['shots', 'goals', 'assists', 'screens', 'saves', 'recoveries'],
  football: ['passes', 'completions', 'targets', 'catches', 'pickups', 'sacks', 'interceptions', 'stops', 'touchdowns'],
}

const goals: Record<Specialty, Record<Sport, Stat>> = {
  Playmaker: { basketball: 'assists', soccer: 'chances', hockey: 'assists', football: 'completions' },
  Finisher: { basketball: 'makes', soccer: 'goals', hockey: 'goals', football: 'touchdowns' },
  Defender: { basketball: 'rebounds', soccer: 'interceptions', hockey: 'recoveries', football: 'interceptions' },
  Speedster: { basketball: 'makes', soccer: 'shots', hockey: 'shots', football: 'catches' },
  Enforcer: { basketball: 'screens', soccer: 'tackles', hockey: 'screens', football: 'stops' },
  Tactician: { basketball: 'steals', soccer: 'chances', hockey: 'recoveries', football: 'pickups' },
}

// Role development refers to the actual lineup slot recorded in the fixture.
const positionStats: Record<Sport, readonly (readonly Stat[])[]> = {
  basketball: [['assists', 'steals', 'makes'], ['makes', 'assists', 'steals'], ['makes', 'steals', 'rebounds'], ['rebounds', 'screens', 'makes'], ['rebounds', 'screens', 'makes']],
  soccer: [['saves'], ['tackles', 'interceptions'], ['interceptions', 'tackles'], ['interceptions', 'tackles'], ['tackles', 'interceptions'], ['interceptions', 'tackles', 'chances'], ['chances', 'assists', 'interceptions'], ['chances', 'assists', 'goals'], ['chances', 'assists', 'shots', 'goals'], ['goals', 'shots', 'assists'], ['chances', 'assists', 'shots', 'goals']],
  hockey: [['assists', 'goals', 'recoveries'], ['goals', 'shots', 'screens', 'assists'], ['goals', 'shots', 'screens', 'assists'], ['recoveries', 'assists', 'shots'], ['recoveries', 'assists', 'shots'], ['assists', 'goals', 'recoveries'], ['goals', 'shots', 'screens', 'assists'], ['goals', 'shots', 'screens', 'assists'], ['recoveries', 'assists', 'shots'], ['recoveries', 'assists', 'shots'], ['saves']],
  football: [['completions', 'interceptions'], ['pickups', 'touchdowns', 'stops', 'catches', 'interceptions', 'sacks'], ['sacks', 'stops'], ['stops', 'sacks'], ['stops', 'interceptions', 'sacks'], ['stops', 'sacks'], ['sacks', 'stops'], ['catches', 'touchdowns', 'interceptions'], ['catches', 'touchdowns', 'interceptions'], ['catches', 'touchdowns', 'interceptions'], ['catches', 'touchdowns', 'stops', 'interceptions', 'sacks']],
}
export function positionStatGoals(sport: Sport, slot: number): StatGoal[] {
  return (positionStats[sport][slot] ?? []).map<StatGoal>(stat => `stat/${sport}/${stat}`)
}
export function goalFitsPosition(sport: Sport, stat: Stat, slot: number): boolean {
  return positionStats[sport][slot]?.includes(stat) ?? false
}

export function roleStatGoal(job: Specialty, sport: Sport): StatGoal {
  return `stat/${sport}/${goals[job][sport]}`
}

export function parseStatGoal(focus: unknown) {
  if (typeof focus !== 'string') return
  const [prefix, sport, stat, extra] = focus.split('/')
  if (prefix === 'stat' && extra === undefined && Object.hasOwn(SPORT_STATS, sport)
    && SPORT_STATS[sport as Sport].includes(stat as Stat)) return { sport: sport as Sport, stat: stat as Stat }
}

export function statName(stat: Stat) {
  return labels[stat]
}

const rivalFixtureEvents = new WeakSet<readonly TurnEvent[]>()

export function recordRivalStats(events: readonly TurnEvent[]) {
  rivalFixtureEvents.add(events)
}

type StatAthlete = Pick<AthleteSnapshot, 'id' | 'team' | 'rivalId' | 'clubId'>

export function creditStat(events: TurnEvent[], stat: Stat, athlete: StatAthlete, opponent?: StatAthlete) {
  const event = events.at(-1)!
  const recordRivals = rivalFixtureEvents.has(events)
  if (recordRivals && opponent && opponent.team !== athlete.team) {
    const [home, away] = athlete.team === 0 ? [athlete, opponent] : [opponent, athlete]
    if (home.clubId && away.rivalId) {
      const duels = event.rivalDuels ?? (event.rivalDuels = [])
      if (!duels.some(duel => duel.rival === away.rivalId && duel.athlete === home.clubId && duel.stat === stat)) {
        duels.push({ rival: away.rivalId, athlete: home.clubId, stat, winner: athlete.team })
      }
    }
  }
  if (athlete.team !== 0) {
    if (!athlete.rivalId || !recordRivals) return
    const credits = event.rivalStats ?? (event.rivalStats = [])
    const id = athlete.rivalId
    if (!credits.some(credit => credit.stat === stat && credit.id === id)) credits.push({ id, stat })
    return
  }
  const credits = event.stats ?? (event.stats = [])
  if (!credits.some(credit => credit.stat === stat && credit.athlete === athlete.id)) credits.push({ athlete: athlete.id, stat })
}

const pairs: Partial<Record<Stat, Stat>> = { makes: 'shots', goals: 'shots', completions: 'passes', catches: 'targets' }

export function consistentStatTotals(totals: MatchStats) {
  return Object.entries(pairs).every(([result, attempts]) => (totals[result as Stat] ?? 0) <= (totals[attempts] ?? 0))
}

export function statRows(sport: Sport, totals: MatchStats, showZeroes = true) {
  return SPORT_STATS[sport].flatMap(stat => {
    const attempts = pairs[stat]
    if (Object.values(pairs).includes(stat) || (!showZeroes && !totals[stat] && !(attempts && totals[attempts]))) return []
    return [{ label: attempts ? `${labels[stat]} / ${labels[attempts].toLowerCase()}` : labels[stat],
      value: attempts ? `${totals[stat] ?? 0} / ${totals[attempts] ?? 0}` : String(totals[stat] ?? 0) }]
  })
}
