import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import {
  campSessions, canBookCamp, canTrainTechnical, clubAthlete, createClub, fixtureLineup, nextFixture, nextSeason,
  recruit, availableProspects, setFixturePriority, train, trainTechnical,
} from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { cupTrophies, leagueTable, seasonSchedule, SPORTS } from '../src/league.ts'
import { MAX_MASTERY, MAX_TECHNICAL_RANK, TECHNICAL_SKILLS } from '../src/progression.ts'

const seeds = Number(process.argv[2] ?? 40)
const years = Number(process.argv[3] ?? 1)
if (![seeds, years].every(n => Number.isSafeInteger(n) && n >= 1) || years > 3) throw new Error('Use a positive seed count and one to three seasons.')

const engines = { basketball, soccer, hockey, football }
const policies = ['specialist', 'distributed', 'balanced', 'recovery']
const r = n => Number(n.toFixed(2))

function book(club, fixture, strategy, budget) {
  for (let slot = campSessions(club).length; slot < budget; slot++) {
    const lineup = fixtureLineup(club, fixture).starters
    const ranked = lineup.map(id => clubAthlete(club, id))
    const prior = campSessions(club)
    const task = (player, focus) => ({ kind: 'training', athlete: player.id, focus })
    if (strategy === 'specialist') {
      const athlete = 'vale'
      const drill = { kind: 'drill', athlete, sport: fixture.sport, skill: 'finishing' }
      const practice = { kind: 'training', athlete, focus: fixture.sport }
      if (canBookCamp(club, practice)) club = train(club, athlete, fixture.sport)
      else if (canBookCamp(club, drill) && canTrainTechnical(clubAthlete(club, athlete), fixture.sport, 'finishing')) {
        club = trainTechnical(club, athlete, fixture.sport, 'finishing')
      } else break
      continue
    }
    if (strategy !== 'distributed') {
      const tired = ranked.slice().sort((a, b) => b.fatigue - a.fatigue).find(player =>
        player.fatigue >= (strategy === 'recovery' ? 8 : 32) && canBookCamp(club, task(player, 'recovery')))
      if (tired) { club = train(club, tired.id, 'recovery'); continue }
      if (strategy === 'recovery') break
    }
    const player = ranked.filter(talent => canBookCamp(club, task(talent, fixture.sport)))
      .sort((a, b) => (strategy === 'distributed' ? a.xp[fixture.sport] - b.xp[fixture.sport] : b.xp[fixture.sport] - a.xp[fixture.sport])
        || Number(prior.some(entry => entry.athlete === a.id)) - Number(prior.some(entry => entry.athlete === b.id)))[0]
    if (!player) break
    club = train(club, player.id, fixture.sport)
  }
  return club
}

const report = policies.flatMap(strategy => [1, 2].map(budget => {
  const totals = { fixtures: 0, stamina: 0, appearances: 0, points: 0, cups: 0, firstAdvanced: 0,
    reachedAdvanced: 0, saturation: 0, developingAthletes: 0, distinctStarters: 0, camps: 0, protected: 0 }
  for (let seed = 0; seed < seeds; seed++) {
    let club = createClub('all')
    let weeks = 0
    let first
    for (let year = 0; year < years; year++) {
      club.league.seedOffset = (101993 + seed * 65537 + year * 49979687) >>> 0
      const keeper = availableProspects(club).find(entry => entry.keeper)
      if (keeper) club = recruit(club, keeper.id)
      const practiced = new Set()
      const appeared = new Set()
      while (nextFixture(club)) {
        const fixture = nextFixture(club)
        const cup = seasonSchedule(club, club.season).findIndex((game, index) => index > club.results.length && game.week === fixture.week && game.stage === 'cup')
        if (strategy === 'balanced' && cup >= 0 && !club.priority
          && club.lineups[fixture.sport].includes('vale') && club.lineups[seasonSchedule(club, club.season)[cup].sport].includes('vale')) {
          club = setFixturePriority(club, 'vale', cup)
          totals.protected++
        }
        const previous = campSessions(club).length
        club = book(club, fixture, strategy, budget)
        const booked = campSessions(club).slice(previous)
        totals.camps += booked.length
        for (const session of booked) if (session.athlete) practiced.add(session.athlete)
        club = beginClubFixture(club)
        const session = openClubFixture(club)
        const engine = engines[fixture.sport]
        let match = session.match
        for (const athlete of match.athletes.filter(player => player.team === 0)) {
          totals.appearances++
          totals.stamina += athlete.stamina
          appeared.add(athlete.clubId)
        }
        while (!engine.finished(match)) {
          const own = session.opponent(match, 0)
          const away = session.opponent(match, 1)
          const resolved = engine.resolveTurn(match, [own, away])
          club = saveClubTurn(club, own, resolved.match, undefined, away, resolved.events)
          match = resolved.match
        }
        totals.fixtures++
        if (first === undefined && club.roster.some(athlete => Object.values(athlete.mastery).includes(MAX_MASTERY))) first = weeks + fixture.week
      }
      weeks += seasonSchedule(club, club.season).at(-1).week
      totals.points += leagueTable(club, club.season).find(row => row.team === 'Comets').points
      totals.cups += cupTrophies(club).length
      totals.saturation += club.roster.reduce((sum, player) => sum + SPORTS.filter(sport =>
        TECHNICAL_SKILLS.some(skill => player.technical[sport][skill] >= MAX_TECHNICAL_RANK)).length, 0)
      totals.developingAthletes += practiced.size
      totals.distinctStarters += appeared.size
      if (year + 1 < years) club = nextSeason(club, 'all')
    }
    if (first !== undefined) {
      totals.firstAdvanced += first
      totals.reachedAdvanced++
    }
  }
  const seasons = seeds * years
  return { strategy, budget, simulations: seeds, seasonsPerClub: years, averageStartingStamina: r(totals.stamina / totals.appearances),
    meanFirstAdvancedWeek: totals.reachedAdvanced ? r(totals.firstAdvanced / totals.reachedAdvanced) : null,
    reachedAdvanced: totals.reachedAdvanced, averageCups: r(totals.cups / seasons), averageLeaguePoints: r(totals.points / seasons),
    cappedTechnicalSportSlots: r(totals.saturation / seasons), athletesTrainedPerSeason: r(totals.developingAthletes / seasons),
    distinctStartersPerSeason: r(totals.distinctStarters / seasons), sessionsPerSeason: r(totals.camps / seasons),
    protectionsPerSeason: r(totals.protected / seasons) }
}))

console.log(JSON.stringify(report, null, 2))
