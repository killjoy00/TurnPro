import { roleName, roleProgress, type Club } from './club.ts'
import { cupTrophies, seasonOutcome, seasonSchedule, SPORTS, type SeasonRecord, type Sport } from './league.ts'
import type { Stat } from './match-stats.ts'

const awards: Record<Sport, readonly [string, Stat, string, Stat]> = {
  basketball: ['Scoring leader', 'makes', 'Glass leader', 'rebounds'],
  soccer: ['Golden boot', 'goals', 'Chance creator', 'chances'],
  hockey: ['Goal leader', 'goals', 'Playmaking leader', 'assists'],
  football: ['Touchdown leader', 'touchdowns', 'Backfield disruptor', 'sacks'],
}

export function recordedCareerFixtures(record: SeasonRecord, season: number) {
  const log = record.athleteLog
  const fixtures = seasonSchedule(record, season)
  return record.results.map((score, index) => ({
    season, index, fixture: fixtures[index], score, lineup: log?.games[index - log.from],
  }))
}

export function seasonReview(record: SeasonRecord, season: number) {
  const games = recordedCareerFixtures(record, season)
  const sports = SPORTS.flatMap(sport => {
    const fixtures = games.filter(game => game.fixture.sport === sport)
    if (!fixtures.length) return []
    const covered = fixtures.filter(game => game.lineup?.some(entry => entry[6] !== undefined))
    const [offense, scoring, cover, stops] = awards[sport]
    const cards = [[offense, scoring], [cover, stops]].map(([label, stat]) => {
      const totals = new Map<string, { value: number; source: number; best: number }>()
      for (const game of covered) for (const [id, , , , , , stats] of game.lineup ?? []) {
        if (!stats) continue
        const value = stats[stat as Stat] ?? 0
        const previous = totals.get(id) ?? { value: 0, source: game.index, best: 0 }
        totals.set(id, { value: previous.value + value,
          source: value > previous.best ? game.index : previous.source, best: Math.max(value, previous.best) })
      }
      const count = Math.max(0, ...[...totals.values()].map(entry => entry.value))
      return { label, stat: stat as Stat, count: covered.length ? count : undefined,
        leaders: count > 0 ? [...totals].filter(([, row]) => row.value === count).map(([id, row]) => ({ id, ...row })) : [] }
    })
    const bestWin = fixtures.filter(game => game.score[0] > game.score[1]).sort((a, b) =>
      (b.score[0] - b.score[1]) - (a.score[0] - a.score[1]))[0]
    return { sport, games: fixtures.length, recorded: covered.length, cards, bestWin }
  })
  const honors = games.flatMap(game => {
    const ids = record.honorLineups?.[game.index]
    if (!ids?.length) return []
    if (game.fixture.stage === 'cup' && game.score[0] > game.score[1]) return [{ ...game, ids }]
    if (game.fixture.stage === 'final' && seasonOutcome(record, season) === 'Champion') return [{ ...game, ids }]
    return []
  })
  return { games: games.length, sports, honors, trophies: cupTrophies(record), result: seasonOutcome(record, season) }
}

export function athleteCareerRecords(club: Club, id: string) {
  const seasons = [...club.history, club]
  const played = seasons.flatMap((record, index) => recordedCareerFixtures(record, index + 1)
    .flatMap(game => {
      const appearance = game.lineup?.find(([athlete]) => athlete === id)
      return appearance ? [{ ...game, appearance }] : []
    }))
  const milestones = seasons.flatMap((record, index) => {
    const games = played.flatMap(game => game.season === index + 1 && game.appearance[4]
      ? [{ season: game.season, index: game.index, sport: game.fixture.sport, mastery: game.appearance[4] }] : [])
    const camp = (record.athleteLog?.camp ?? []).flatMap(([fixture, athlete, sport, kind, value]) =>
      athlete === id && kind === 'mastery' ? [{ season: index + 1, index: fixture, sport, mastery: value }] : [])
    return [...games, ...camp].sort((a, b) => a.index - b.index)
  })
  const records = SPORTS.flatMap(sport => {
    const appearances = played.filter(game => game.fixture.sport === sport)
    if (!appearances.length) return []
    const detailed = appearances.filter(game => game.appearance[6] !== undefined)
    const [, scoring, , cover] = awards[sport]
    const entries = [scoring, cover].map(stat => {
      const first = detailed.find(game => (game.appearance[6]?.[stat] ?? 0) > 0)
      const best = detailed.reduce<typeof detailed[number] | undefined>((leader, game) =>
        !leader || (game.appearance[6]?.[stat] ?? 0) > (leader.appearance[6]?.[stat] ?? 0) ? game : leader, undefined)
      return { stat, first, best, value: best?.appearance[6]?.[stat] ?? (best ? 0 : undefined) }
    })
    return { sport, appearances: appearances.length, recorded: detailed.length, entries,
      seasons: seasons.flatMap((_, index) => {
        const year = detailed.filter(game => game.season === index + 1)
        return year.length ? [{ season: index + 1, games: year.length,
          totals: [scoring, cover].map(stat => ({ stat, count: year.reduce((sum, game) => sum + (game.appearance[6]?.[stat] ?? 0), 0) })) }] : []
      }) }
  })
  const honors = seasons.flatMap((record, index) => seasonReview(record, index + 1).honors.filter(game => game.ids.includes(id)))
  const appearancesByRole = new Map<string, number>()
  const roleMilestones = played.flatMap(game => {
    const sport = game.fixture.sport
    const role = roleName(sport, game.appearance[1])
    const key = sport + '/' + role
    const previous = appearancesByRole.get(key) ?? 0
    appearancesByRole.set(key, previous + 1)
    const before = roleProgress(sport, role, previous)
    const after = roleProgress(sport, role, previous + 1)
    return after.level > before.level ? [{ game, role, rank: after.level, rating: after.rating }] : []
  })
  return { first: played[0], records, honors, milestones, roleMilestones }
}
