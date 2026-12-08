import type { Club } from './club.ts'
import { SPORTS, seasonSchedule, type Fixture, type Rival, type Score, type Sport } from './league.ts'
import type { LoggedTurn } from './club-fixture.ts'
import { changeRivalBranch, rivalLineup, trainRival, type RivalPlayer, type RivalRosters } from './rival-rosters.ts'
import { SPORT_STATS, type RivalDuel, type Stat } from './match-stats.ts'
import type { Technique } from './match.ts'
import { canChooseBranch, SPECIALTY_NAMES, type Specialty } from './progression.ts'

const LIMIT = 16
const RECENT_MEETINGS = 6
const DUEL_LINES = 4
const reasons = ['go-ahead score', 'scoring run', 'denying chances', 'creating chances'] as const
export type RivalReason = typeof reasons[number]
const phases = ['returning', 'answered', 'settled', 'departed'] as const
type Phase = typeof phases[number]
interface MatchupLine { athlete: string; stat: Stat; home: number; away: number }
interface Meeting { season: number; fixture: number; score: Score; duel?: Omit<RivalDuel, 'rival'>; matchups?: MatchupLine[] }
interface BranchResponse { season: number; fixture: number; from: Technique; to: Technique; matchup: MatchupLine; job: Specialty }
export interface AthleteRivalry {
  id: string
  name: string
  club: Rival
  sport: Sport
  reason: RivalReason
  first: Meeting
  last: Meeting
  losses: number
  wins: number
  draws: number
  phase: Phase
  camps: number
  meetings?: Meeting[]
  response?: BranchResponse
}
export interface AthleteRivalries { version: 1 | 2; athletes: AthleteRivalry[] }
export interface RivalryFixture { version: 1; featured?: Pick<AthleteRivalry, 'id' | 'phase' | 'reason' | 'camps'> }

export const rivalTitle: Record<RivalReason, string> = {
  'go-ahead score': 'The Game Breaker', 'scoring run': 'The Finisher',
  'denying chances': 'The Wall', 'creating chances': 'The Architect',
}
export const rivalPhase: Record<Phase, string> = {
  returning: 'Rivalry active', answered: 'First answer', settled: 'Rivalry settled', departed: 'Left the squad',
}

export function rivalCounter(sport: Sport, reason: RivalReason, branch?: Technique) {
  const response = {
    'tempo-control': 'Mark the nearest outlet. A guarded lane stops the short-pass stamina refund.',
    'quick-step': 'Stay goal-side or inside the route. The extra burst needs at least 50 stamina.',
    anchor: 'Spread the contest away from this athlete. Make them cover ground before attacking the protected space.',
    'first-step': 'Keep support on the outside and force an early pass before the carrier accelerates.',
    'close-down': 'Use a second outlet and release before the ordered challenge reaches you.',
    'cover-press': 'Move the ball away from the covering teammate. The stronger challenge needs both defenders.',
    'lane-runner': 'Track this athlete away from the ball and deny the early pass into their route.',
    'combination-play': 'Disrupt the receiving athlete’s route to deny the coordinated pass.',
  } as Partial<Record<Technique, string>>
  if (branch && response[branch]) return response[branch]!
  return ({
    basketball: { attack: 'Deny the first pass and protect the paint. Check the kick-out before doubling.',
      defense: 'Pull the defender from the rim with a screen or a second scoring outlet.' },
    soccer: { attack: 'Track runs goal-side and cover a press with another defender.',
      defense: 'Change the angle with a wide switch or a cutback before shooting.' },
    hockey: { attack: 'Deny the slot and protect the back post before challenging the puck.',
      defense: 'Take away the goalie’s sightline with a screen, or bank around a defender.' },
    football: { attack: 'Compare inside and outside assignments before the snap. Rotate help toward their actual role.',
      defense: 'Vary the run and quick throw. Assign protection when you see a pressure mismatch.' },
  })[sport][reason === 'denying chances' ? 'defense' : 'attack']
}

function meetingOrder(a: Meeting, b: Meeting) {
  return a.season - b.season || a.fixture - b.fixture
}

function rememberMeeting(entry: AthleteRivalry, last: Meeting) {
  const history = entry.meetings ?? (meetingOrder(entry.first, entry.last) ? [entry.first, entry.last] : [entry.first])
  return [...history, last].slice(-RECENT_MEETINGS)
}

function headToHead(history: readonly LoggedTurn[]) {
  const rivals = new Map<string, { last: Omit<RivalDuel, 'rival'>; counts: Map<string, MatchupLine> }>()
  for (const turn of history) for (const event of turn.events) {
    for (const { rival, athlete, stat, winner } of event.rivalDuels ?? []) {
      const last = { athlete, stat, winner }
      const record = rivals.get(rival) ?? { last, counts: new Map<string, MatchupLine>() }
      record.last = last
      const key = `${athlete}/${stat}`
      const line = record.counts.get(key) ?? { athlete, stat, home: 0, away: 0 }
      line[winner === 0 ? 'home' : 'away']++
      record.counts.set(key, line)
      rivals.set(rival, record)
    }
  }
  return rivals
}

const responseBranches: Record<Specialty, readonly [Technique, Technique]> = {
  Playmaker: ['thread-pass', 'tempo-control'],
  Finisher: ['clean-look', 'quick-step'],
  Defender: ['read-play', 'anchor'],
  Speedster: ['lane-runner', 'first-step'],
  Enforcer: ['close-down', 'hold-ground'],
  Tactician: ['cover-press', 'combination-play'],
}

const contactStats: readonly Stat[] = ['rebounds', 'screens', 'tackles', 'recoveries', 'sacks', 'stops', 'pickups']

export function scheduledRivalries(club: Club, fixture: Fixture, lineup: readonly RivalPlayer[]) {
  return (club.athleteRivalries?.athletes ?? []).filter(entry => entry.club === fixture.rival && entry.sport === fixture.sport
    && entry.phase !== 'departed' && lineup.some(player => player.rivalId === entry.id))
    .sort((a, b) => Number(a.phase === 'settled') - Number(b.phase === 'settled')
      || b.last.season - a.last.season || b.last.fixture - a.last.fixture)
}

export function rivalryFixture(club: Club, fixture: Fixture, lineup: readonly RivalPlayer[]): RivalryFixture {
  const rival = scheduledRivalries(club, fixture, lineup)[0]
  return { version: 1, ...(rival ? { featured: { id: rival.id, phase: rival.phase, reason: rival.reason, camps: rival.camps } } : {}) }
}

function impact(history: readonly LoggedTurn[]) {
  const totals = new Map<string, { scoring: number; defending: number; creating: number; decisive: boolean }>()
  const events = history.flatMap(turn => turn.events)
  const decisive = events.reduce((result, event, i) => {
    if (event.kind !== 'score') return result
    const [home, away] = result.score
    const next = event.team === 0 ? [home + event.points, away] : [home, away + event.points]
    return { score: next, last: next[1] <= next[0] ? -1 : away <= home ? i : result.last }
  }, { score: [0, 0], last: -1 }).last
  for (const [index, event] of events.entries()) {
    for (const { id, stat } of event.rivalStats ?? []) {
      const entry = totals.get(id) ?? { scoring: 0, defending: 0, creating: 0, decisive: false }
      if (stat === 'makes' || stat === 'goals' || stat === 'touchdowns') {
        entry.scoring += stat === 'makes' ? 3 : 5
        if (index === decisive) entry.decisive = true
      } else if (stat === 'saves' || stat === 'sacks' || stat === 'interceptions' || stat === 'steals') {
        entry.defending += 3
      } else if (stat === 'tackles' || stat === 'stops' || stat === 'recoveries' || stat === 'rebounds') {
        entry.defending++
      } else if (stat === 'assists') entry.creating += 3
      else if (stat === 'catches' || stat === 'chances' || stat === 'screens') entry.creating++
      totals.set(id, entry)
    }
  }
  return [...totals.entries()].flatMap(([id, count]) => {
    const weight = count.scoring + count.defending + count.creating
    if (!count.decisive && weight < 6) return []
    const reason: RivalReason = count.decisive ? 'go-ahead score'
      : count.defending >= Math.max(count.scoring, count.creating) ? 'denying chances'
      : count.scoring >= count.creating ? 'scoring run' : 'creating chances'
    return [{ id, reason, weight: weight + (count.decisive ? 6 : 0) }]
  }).sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id, 'en'))
}

export function settleAthleteRivalries(club: Club, settled: Club, fixture: Fixture, history: readonly LoggedTurn[],
  lineup: readonly RivalPlayer[], played: ReadonlySet<string>): Club {
  const score = settled.results.at(-1)!
  const result = Math.sign(score[0] - score[1])
  const meeting: Meeting = { season: club.season, fixture: club.results.length, score }
  const previous = club.athleteRivalries?.athletes ?? []
  const evidence = result < 0 ? impact(history).find(entry => lineup.some(player => player.rivalId === entry.id)) : undefined
  const duels = headToHead(history)
  const meetingFor = (rival: string): Meeting => {
    const contest = duels.get(rival)
    if (!contest) return meeting
    const matchups = [...contest.counts.values()].sort((a, b) => b.home + b.away - a.home - a.away
      || a.athlete.localeCompare(b.athlete, 'en') || a.stat.localeCompare(b.stat, 'en')).slice(0, DUEL_LINES)
    return { ...meeting, duel: contest.last, matchups }
  }
  let rosters = settled.league?.rivals
  const develop = (entry: AthleteRivalry) => {
    if (entry.camps >= 2 || !rosters) return entry
    const upgraded = trainRival(rosters, entry.club, entry.sport, entry.id)
    if (upgraded === rosters) return entry
    rosters = upgraded
    return { ...entry, camps: entry.camps + 1 }
  }
  const respondToDefeat = (entry: AthleteRivalry) => {
    if (entry.camps >= 2 || !rosters) return entry
    const player = lineup.find(candidate => candidate.rivalId === entry.id)
    const from = player?.build?.technique
    if (!player || !from) return entry
    const lesson = [...(entry.last.matchups ?? [])]
      .filter(line => line.home > line.away)
      .sort((a, b) => (b.home - b.away) - (a.home - a.away))[0]
    if (!lesson) return entry
    const to = responseBranches[player.specialty][Number(contactStats.includes(lesson.stat))]
    const changed = changeRivalBranch(rosters, entry.club, entry.sport, entry.id, to)
    if (changed === rosters) return entry
    rosters = changed
    const { season, fixture } = entry.last
    return { ...entry, camps: entry.camps + 1, response: { season, fixture, from, to, matchup: lesson, job: player.specialty } }
  }
  let changed = false
  let athletes = previous.map(record => {
    if (record.club !== fixture.rival || record.sport !== fixture.sport || !played.has(record.id) || record.phase === 'departed') return record
    changed = true
    const wins = record.wins + Number(result > 0)
    const phase: Phase = result === 0 ? record.phase
      : result > 0 ? record.phase === 'answered' || record.phase === 'settled' ? 'settled' : 'answered'
      : evidence?.id === record.id || record.phase !== 'settled' ? 'returning' : 'settled'
    const last = meetingFor(record.id)
    const updated = { ...record, last, meetings: rememberMeeting(record, last), phase,
      wins, losses: record.losses + Number(result < 0), draws: record.draws + Number(result === 0) }
    if (result > 0) return respondToDefeat(updated)
    return evidence?.id === record.id && phase === 'returning' ? develop(updated) : updated
  })
  if (evidence && !previous.some(record => record.id === evidence.id)) {
    const player = lineup.find(candidate => candidate.rivalId === evidence.id)!
    changed = true
    const source = meetingFor(player.rivalId)
    athletes = [develop({ id: player.rivalId, name: player.name, club: fixture.rival, sport: fixture.sport, reason: evidence.reason,
      first: source, last: source, meetings: [source], losses: 1, wins: 0, draws: 0, phase: 'returning', camps: 0 }), ...athletes]
    if (athletes.length > LIMIT) athletes = athletes.sort((a, b) =>
      Number(a.phase === 'departed' || a.phase === 'settled') - Number(b.phase === 'departed' || b.phase === 'settled')
      || b.last.season - a.last.season || b.last.fixture - a.last.fixture).slice(0, LIMIT)
  }
  if (!changed) return settled
  return { ...settled, athleteRivalries: { version: 2, athletes },
    ...(rosters && settled.league ? { league: { ...settled.league, rivals: rosters } } : {}) }
}

export function reviewRivalDepartures(prior: AthleteRivalries, rosters: RivalRosters): AthleteRivalries {
  return { ...prior, athletes: prior.athletes.map(entry =>
    entry.phase === 'departed' || rivalLineup(rosters, entry.club, entry.sport).some(player => player.rivalId === entry.id)
      ? entry : { ...entry, phase: 'departed' }) }
}

function integer(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
}

function object(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function validRivalryFixture(value: unknown, lineup: readonly RivalPlayer[]): value is RivalryFixture {
  if (!object(value) || value.version !== 1) return false
  const featured = value.featured
  return featured === undefined || (object(featured) && lineup.some(player => player.rivalId === featured.id)
    && reasons.includes(featured.reason as RivalReason) && phases.includes(featured.phase as Phase) && integer(featured.camps, 0, 2))
}

export function validAthleteRivalries(value: unknown, club: Club): value is AthleteRivalries {
  if (!object(value) || (value.version !== 1 && value.version !== 2)
    || !Array.isArray(value.athletes) || value.athletes.length > LIMIT) return false
  const ids = new Set<string>()
  return value.athletes.every(entry => {
    if (!object(entry) || typeof entry.id !== 'string' || typeof entry.name !== 'string' || !/^[\p{L}’'-]{1,25}$/u.test(entry.name)
      || ids.has(entry.id) || !['Forge', 'Breakers', 'Rovers'].includes(String(entry.club)) || !SPORTS.includes(entry.sport as Sport)
      || !reasons.includes(entry.reason as RivalReason) || !phases.includes(entry.phase as Phase) || !integer(entry.camps, 0, 2)
      || !integer(entry.wins) || !integer(entry.losses, 1) || !integer(entry.draws)
      || !entry.id.match(new RegExp('^' + String(entry.club).toLowerCase() + '-' + entry.sport + '-[0-9]{1,2}-[1-9][0-9]*$'))) return false
    const stat = (key: unknown) => SPORT_STATS[entry.sport as Sport].some(stat => stat === key)
    const athlete = (id: unknown) => club.roster.some(athlete => athlete.id === id)
    const lineValid = (line: unknown): line is MatchupLine => object(line)
      && athlete(line.athlete) && stat(line.stat) && integer(line.home, 0, 100) && integer(line.away, 0, 100) && line.home + line.away > 0
    const validMeeting = (value: unknown, opening: boolean): value is Meeting => {
      if (!object(value) || !integer(value.season, 1, club.season) || !integer(value.fixture)) return false
      const record = value.season === club.season ? club : club.history[value.season - 1]
      const score = record?.results[value.fixture]
      if (!score || !Array.isArray(value.score) || value.score.length !== 2
        || score[0] !== value.score[0] || score[1] !== value.score[1] || (opening && score[0] >= score[1])) return false
      if (value.duel !== undefined && (!object(value.duel) || !athlete(value.duel.athlete) || !stat(value.duel.stat)
        || !integer(value.duel.winner, 0, 1))) return false
      if (value.matchups !== undefined && (!Array.isArray(value.matchups) || !value.matchups.length || value.matchups.length > DUEL_LINES
        || !value.matchups.every(lineValid) || new Set(value.matchups.map(line => `${line.athlete}/${line.stat}`)).size !== value.matchups.length)) return false
      const fixture = seasonSchedule(record, value.season)[value.fixture]
      return fixture?.rival === entry.club && fixture.sport === entry.sport
    }
    if (!validMeeting(entry.first, true) || !validMeeting(entry.last, false) || meetingOrder(entry.first, entry.last) > 0) return false
    const meetings = entry.meetings
    if (meetings !== undefined && (value.version !== 2 || !Array.isArray(meetings) || !meetings.length
      || meetings.length > RECENT_MEETINGS || !meetings.every(meeting => validMeeting(meeting, false))
      || meetings.some((meeting, index) => index > 0 && meetingOrder(meetings[index - 1], meeting) >= 0)
      || meetingOrder(meetings[0], entry.first) < 0 || meetingOrder(meetings[meetings.length - 1], entry.last) !== 0)) return false
    const response = entry.response
    if (response !== undefined) {
      if (value.version !== 2 || !object(response) || !entry.camps || !integer(response.season, 1, club.season)
        || !integer(response.fixture) || !SPECIALTY_NAMES.includes(response.job as Specialty) || response.from === response.to
        || !canChooseBranch(response.job as Specialty, response.from as Technique) || !canChooseBranch(response.job as Specialty, response.to as Technique)
        || !lineValid(response.matchup) || response.matchup.home <= response.matchup.away) return false
      const prior = response.season === club.season ? club : club.history[response.season - 1]
      const score = prior?.results[response.fixture]
      if (!score || score[0] <= score[1] || !validMeeting({ season: response.season, fixture: response.fixture, score }, false)
        || meetingOrder(entry.first, { season: response.season, fixture: response.fixture, score }) >= 0
        || meetingOrder(entry.last, { season: response.season, fixture: response.fixture, score }) < 0) return false
    }
    ids.add(entry.id)
    return true
  })
}
