import { inPreseason, nextFixture, type Club } from './club.ts'
import { RIVALS, seasonSchedule, SPORTS, SPORT_NAMES, type Rival, type SeasonRecord, type Sport } from './league.ts'
import { prospectSeason } from './prospects.ts'

export type SeasonObjective = { version: 1; sport: Sport; completedAt?: number } & (
  | { kind: 'academy' | 'staff' }
  | { kind: 'rival'; id: string; name: string; club: Rival }
)

type ObjectiveOption = { key: string; objective: SeasonObjective; title: string }
const DEVELOPMENT_GAMES = 3

export function objectiveOptions(club: Club): ObjectiveOption[] {
  if (club.season < 2 || !inPreseason(club)) return []
  const options: ObjectiveOption[] = []
  const schedule = seasonSchedule(club, club.season)
  for (const sport of SPORTS) {
    const fixtures = schedule.filter(fixture => fixture.sport === sport)
    if (fixtures.length >= DEVELOPMENT_GAMES) {
      options.push({ key: 'academy/' + sport, objective: { version: 1, kind: 'academy', sport },
        title: 'Bring a recruit through · ' + SPORT_NAMES[sport] })
    }
    if (club.coaching?.completed.specialist && !club.coaching.certifications?.[sport]
      && new Set(fixtures.map(fixture => fixture.week)).size >= 2) {
      options.push({ key: 'staff/' + sport, objective: { version: 1, kind: 'staff', sport },
        title: 'Qualify the coaching staff · ' + SPORT_NAMES[sport] })
    }
  }
  for (const { id, name, club: rival, sport, phase } of club.athleteRivalries?.athletes ?? []) {
    if (phase !== 'returning' && phase !== 'answered') continue
    if (!schedule.some(fixture => fixture.sport === sport && fixture.rival === rival)) continue
    options.push({ key: id, objective: { version: 1, kind: 'rival', id, name, club: rival, sport },
      title: `Answer ${name} · ${SPORT_NAMES[sport]} vs ${rival}` })
  }
  return options
}

export function chooseObjective(club: Club, key: string): Club {
  if (club.season < 2 || !inPreseason(club)) throw new Error('Choose the season objective before opening day.')
  const { objective: _, ...uncommitted } = club
  if (!key) return uncommitted
  const selected = objectiveOptions(club).find(choice => choice.key === key)
  if (!selected) throw new Error('Choose an available season objective.')
  return { ...uncommitted, objective: selected.objective }
}

export function objectiveGoal(objective: SeasonObjective) {
  if (objective.kind === 'staff') return `Earn a new ${SPORT_NAMES[objective.sport]} certification through a field assignment.`
  if (objective.kind === 'rival') return `Win a ${SPORT_NAMES[objective.sport]} fixture against ${objective.club} with ${objective.name} playing.`
  return `Sign an academy athlete and record a productive performance in ${DEVELOPMENT_GAMES} ${SPORT_NAMES[objective.sport]} fixtures.`
}

export function objectiveKey(objective: SeasonObjective) {
  return objective.kind === 'rival' ? objective.id : objective.kind + '/' + objective.sport
}

function productiveGames(record: SeasonRecord, season: number, sport: Sport, until = record.results.length) {
  const log = record.athleteLog
  if (!log) return 0
  const schedule = seasonSchedule(record, season)
  return log.games.filter((lineup, index) => index + log.from < until && schedule[index + log.from]?.sport === sport
    && lineup.some(([id, , , , , contributions, stats]) => prospectSeason(id) === season
      && [...Object.values(contributions ?? {}), ...Object.values(stats ?? {})].some(count => count > 0))).length
}

export function objectiveProgress(club: Club, objective = club.objective) {
  if (!objective || objective.kind === 'rival') return undefined
  if (objective.kind === 'staff') {
    const course = club.coaching?.certifications?.[objective.sport]
    if (course?.season === club.season) return { done: 2, total: 2, metric: 'fieldwork weeks' }
    const assignment = club.coaching?.assignment
    const done = assignment?.fixtures.filter(index => seasonSchedule(club, club.season)[index]?.sport === objective.sport).length ?? 0
    return { done, total: 2, metric: 'fieldwork weeks' }
  }
  const done = productiveGames(club, club.season, objective.sport)
  return { done: Math.min(done, DEVELOPMENT_GAMES), total: DEVELOPMENT_GAMES, metric: 'productive fixtures' }
}

export function creditObjective(before: Club, after: Club, rivalAppearances: ReadonlySet<string>): Club {
  const objective = after.objective
  const fixture = nextFixture(before)
  if (!objective || objective.completedAt !== undefined || fixture?.sport !== objective.sport) return after
  const match = after.results.at(-1)
  const progress = objectiveProgress(after, objective)
  const earned = objective.kind === 'rival'
    ? fixture.rival === objective.club && Boolean(match && match[0] > match[1]) && rivalAppearances.has(objective.id)
    : Boolean(progress && progress.done >= progress.total)
  return earned ? { ...after, objective: { ...objective, completedAt: before.results.length } } : after
}

export function validObjective(record: SeasonRecord, season: number): boolean {
  const objective = record.objective
  if (objective === undefined) return true
  if (!objective || objective.version !== 1 || season < 2 || !SPORTS.includes(objective.sport)) return false
  if (objective.kind === 'rival') {
    if (!RIVALS.some(rival => rival.rival === objective.club) || typeof objective.name !== 'string'
      || !/^[\p{L}\p{N} .’'/+-]{1,45}$/u.test(objective.name) || typeof objective.id !== 'string'
      || !objective.id.startsWith(`${objective.club.toLowerCase()}-${objective.sport}-`)
      || !/^\d+-\d+$/.test(objective.id.slice(objective.club.length + objective.sport.length + 2))) return false
  } else if (objective.kind !== 'academy' && objective.kind !== 'staff') return false
  const schedule = seasonSchedule(record, season)
  if (!schedule.some(fixture => fixture.sport === objective.sport
    && (objective.kind !== 'rival' || fixture.rival === objective.club))) return false
  if (objective.completedAt === undefined) return true
  const index = objective.completedAt
  if (!Number.isSafeInteger(index) || index < 0 || index >= record.results.length || schedule[index]?.sport !== objective.sport) return false
  if (objective.kind === 'academy') return productiveGames(record, season, objective.sport, index + 1) >= DEVELOPMENT_GAMES
  return objective.kind !== 'rival' || schedule[index].rival === objective.club && record.results[index][0] > record.results[index][1]
}

export function clinicAvailable(club: Club) {
  return !club.clinicUsed && inPreseason(club) && club.history.at(-1)?.objective?.completedAt !== undefined
}
