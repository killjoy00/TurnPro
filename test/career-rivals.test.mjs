import assert from 'node:assert/strict'
import { FORMATION_RULES_VERSION } from '../src/football.ts'
import test from 'node:test'
import { createClub, nextFixture, nextSeason, readClub, settleFixture } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { OPPONENT_POLICY_V4, OPPONENT_POLICY_V5, OPPONENT_POLICY_V6, OPPONENT_POLICY_V7 } from '../src/fixture-start.ts'
import { athleteHonors, finalSeries, leagueTable, nextRivalDefenses, rivalDefenses, seasonCalendar, seasonOutcome, seasonSchedule, rivalPair, SPORTS } from '../src/league.ts'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'

const reload = club => readClub(JSON.stringify(club))
const rules = { basketball, soccer, hockey, football }

// Comets win the league. In the other league games the home club wins except in soccer.
function finalists(mode) {
  const club = createClub(mode)
  for (const fixture of seasonCalendar(club)) {
    club.results.push(fixture.stage === 'cup' ? [0, 1] : [1, 0])
    if (fixture.stage === 'regular') club.league.otherResults.push(fixture.sport === 'soccer' ? [0, 1] : [1, 0])
  }
  return club
}

test('venue assignments follow the schedule through road games, cups, and the seeded final', () => {
  const club = finalists('all')
  const calendar = seasonCalendar(club)
  for (const game of calendar) {
    assert.ok(game.venueHost === 'Comets' || game.venueHost === game.rival)
    if (game.stage === 'cup') assert.equal(game.venueHost, game.rival)
  }
  for (const rival of ['Forge', 'Breakers', 'Rovers']) {
    const games = calendar.filter(game => game.stage === 'regular' && game.rival === rival)
    assert.equal(games.filter(game => game.venueHost === 'Comets').length, 2)
    assert.equal(games.filter(game => game.venueHost === rival).length, 2)
  }
  const finalistsByRank = leagueTable(club, club.season).slice(0, 2).map(row => row.team)
  const final = seasonSchedule(club, club.season).slice(calendar.length)
  assert.deepEqual(final.map(game => game.venueHost), [...finalistsByRank, ...finalistsByRank])

  club.results = club.results.slice(0, 1)
  club.league.otherResults = club.league.otherResults.slice(0, 1)
  const fixture = nextFixture(club)
  const active = beginClubFixture(club)
  const started = openClubFixture(active)
  const restored = openClubFixture(reload(active))
  assert.equal(started.venueHost, fixture.rival)
  assert.equal(restored.venueHost, started.venueHost)
  assert.deepEqual(restored.match, started.match)
})

test('rivals review both regular-season games by sport, retaining successful and idle playbooks', () => {
  const first = finalists('all')
  const expected = { basketball: ['Breakers', 'Rovers'], soccer: ['Forge', 'Breakers'], hockey: ['Breakers', 'Rovers'], football: ['Breakers', 'Rovers'] }
  assert.deepEqual(nextRivalDefenses(first), expected)
  // Reverse every cup result and lose the finals. Neither competition counts.
  const alternateFinish = { ...first, results: [...first.results.map((score, i) =>
    seasonCalendar(first)[i].stage === 'cup' ? [10, 0] : score), ...SPORTS.map(() => [0, 2])] }
  assert.deepEqual(nextRivalDefenses(alternateFinish), expected)
  let second = reload(nextSeason(alternateFinish, 'basketball'))
  assert.deepEqual(second.league.alternateDefenses, expected)
  // All four basketball rounds draw, so everyone keeps their current basketball system.
  second.results = [[0, 0], [0, 0], [0, 0], [0, 0]]
  second.league.otherResults = structuredClone(second.results)
  assert.deepEqual(nextRivalDefenses(second), expected)
  // Another losing basketball season switches Rovers back. The three idle sports keep their systems.
  second.results = Array.from({ length: 4 }, () => [1, 0])
  second.league.otherResults = structuredClone(second.results)
  assert.ok(!nextRivalDefenses(second).basketball?.includes('Rovers'))
  assert.deepEqual(nextRivalDefenses(second).soccer, expected.soccer)
  assert.deepEqual(nextRivalDefenses(second).hockey, expected.hockey)
})

test('the scheduled defense starts actual fixtures, including cups and finals, and is frozen across a reload', () => {
  for (const sport of SPORTS) {
    const original = finalists(sport)
    original.league.otherResults = original.results.map(() => [0, 0])
    original.results.push([1, 0])
    const club = reload(nextSeason(original, sport))
    const fixture = nextFixture(club)
    assert.notEqual(fixture[sport], rivalDefenses('Forge')[sport])
    const active = beginClubFixture(club)
    const session = openClubFixture(active)
    const style = sport === 'basketball' ? session.defense : sport === 'soccer' ? session.match.shapes[1] : session.style
    assert.equal(style, fixture[sport])
    const reply = session.opponent(session.match, 1)
    const played = rules[sport].resolveTurn(session.match, [[], reply])
    const saved = saveClubTurn(active, [], played.match, undefined, reply)
    const resumed = openClubFixture(reload(saved))
    assert.deepEqual(resumed.match, played.match)
    assert.deepEqual(resumed.history[0].events, played.events)
    assert.deepEqual(resumed.opponentPlans, [reply])
  }
  const club = finalists('all')
  club.league.alternateDefenses = Object.fromEntries(SPORTS.map(sport => [sport, ['Forge', 'Breakers', 'Rovers']]))
  for (const game of seasonCalendar(club).filter(fixture => fixture.stage === 'cup')) {
    assert.notEqual(game[game.sport], rivalDefenses(game.rival)[game.sport])
  }
  for (const sport of SPORTS) {
    const game = nextFixture(club)
    assert.notEqual(game[sport], rivalDefenses(game.rival)[sport])
    club.results.push([0, 0])
  }
})

test('settlement plays the other league match with both clubs’ scouted systems', () => {
  // These first rounds put Breakers at home against Rovers. Each selected seed
  // distinguishes the combined alternate defenses from the original scoreline.
  const rounds = { basketball: [0, [0, 3], [0, 0]], soccer: [0, [0, 1], [1, 0]],
    hockey: [1, [1, 0], [3, 1]], football: [2, [7, 0], [0, 0]] }
  const previousPolicies = { basketball: OPPONENT_POLICY_V7, soccer: OPPONENT_POLICY_V5,
    hockey: OPPONENT_POLICY_V6, football: OPPONENT_POLICY_V4 }
  for (const sport of SPORTS) {
    const [offset, original, adapted] = rounds[sport]
    const club = createClub(sport)
    club.league.seedOffset = offset
    const otherScore = state => {
      const active = beginClubFixture(state)
      // Keep the existing golden scores tied to the rules and opponents they were recorded under.
      active.pending.start.opponentPolicy = previousPolicies[sport]
      delete active.pending.start.rival
      delete active.pending.start.match.rivalLineups
      for (const player of active.pending.start.match.athletes.filter(player => player.team === 1)) delete player.rivalId
      if (sport === 'football') {
        active.pending.rules = FORMATION_RULES_VERSION
        active.pending.start.match.rulesVersion = FORMATION_RULES_VERSION
      }
      if (sport === 'soccer') {
        active.pending.rules = soccer.OVERLAP_RULES_VERSION
        active.pending.start.match.rulesVersion = soccer.OVERLAP_RULES_VERSION
      }
      return settleFixture(active, [1, 0], openClubFixture(active).match.athletes).league.otherResults[0]
    }
    assert.deepEqual(otherScore(club), original)
    club.league.alternateDefenses = { [sport]: ['Breakers', 'Rovers'] }
    assert.deepEqual(otherScore(club), adapted)
  }
})

test('final stakes agree with every possible continuation for either seed and every series length', () => {
  for (const mode of ['basketball', 'both', 'all']) {
    const top = finalists(mode)
    const lower = structuredClone(top)
    // Forge wins every league game, including the ones played against other clubs.
    lower.results = seasonCalendar(lower).map(game => game.rival === 'Forge' ? [0, 1] : [1, 0])
    lower.league.otherResults = seasonCalendar(lower).filter(game => game.stage === 'regular').map(game => {
      const [home, away] = rivalPair(game)
      return home === 'Forge' ? [1, 0] : away === 'Forge' ? [0, 1] : [0, 0]
    })
    for (const [index, club] of [top, lower].entries()) {
      const initial = finalSeries(club, 1)
      assert.equal(initial.tiebreak === 'Comets', index === 0)
      const visit = (record, wins, losses) => {
        const series = finalSeries(record, 1)
        if (!series.remaining) {
          const champion = wins > losses || (wins === losses && index === 0)
          assert.equal(seasonOutcome(record, 1), champion ? 'Champion' : 'Runner-up')
          return [champion]
        }
        const outcomes = [[2, 0], [1, 1], [0, 3]].map(([a, b]) =>
          visit({ ...record, results: [...record.results, [a, b]] }, wins + Number(a > b), losses + Number(a < b)))
        const all = outcomes.flat()
        assert.equal(series.clinched, all.every(Boolean) ? 'Comets' : all.every(won => !won) ? series.rival : undefined)
        if (series.remaining === 1 && !series.clinched) assert.equal(series.needed, outcomes[1][0] ? 'draw' : 'win')
        return all
      }
      visit(club, 0, 0)
    }
  }
})

test('hockey cup and final honors follow actual ice time, survive a season break, and never backfill old fixtures', () => {
  const club = createClub('all')
  const calendar = seasonCalendar(club)
  const cup = calendar.findIndex(g => g.sport === 'hockey' && g.stage === 'cup')
  club.results = calendar.slice(0, cup).map(() => [1, 0])
  club.league.otherResults = calendar.slice(0, cup).filter(g => g.stage === 'regular').map(() => [0, 0])
  const active = beginClubFixture(club)
  const { match } = openClubFixture(active)
  const starters = active.pending.start.starters
  const changed = hockey.resolveTurn({ ...match, holder: '1-0' }, [[{ athlete: '0-5', kind: 'change' }], []]).match
  const both = hockey.resolveTurn(changed, [[], []]).match
  const settle = (m, score) => reload(settleFixture(active, score, m.athletes, hockey.clubAppearances(m)))
  const winners = settle(changed, [2, 0])
  assert.deepEqual(winners.honorLineups[cup], [...starters.slice(0, 5), starters[10]])
  assert.deepEqual(athleteHonors([winners], starters[5]), [])
  assert.equal(athleteHonors([settle(both, [2, 0])], starters[5])[0].honor, 'Cup winner')
  assert.equal(settle(both, [0, 0]).honorLineups, undefined)
  const historic = { ...finalists('all'), honorLineups: winners.honorLineups }
  historic.results[cup] = [2, 0]
  // Settle the hockey leg of a four-sport final through the actual appearance path.
  historic.results.push([1, 0], [1, 0])
  const final = beginClubFixture(historic)
  const ice = hockey.resolveTurn(openClubFixture(final).match, [[], []]).match
  const afterHockey = settleFixture(final, [0, 1], ice.athletes, hockey.clubAppearances(ice))
  const footballFinal = beginClubFixture(afterHockey)
  const completed = settleFixture(footballFinal, [0, 0], openClubFixture(footballFinal).match.athletes)
  const next = reload(nextSeason(completed, 'soccer'))
  assert.equal(next.honorLineups, undefined)
  const honors = athleteHonors([...next.history, next], starters[10])
  assert.deepEqual(honors.map(h => [h.season, h.sport, h.honor]), [[1, 'hockey', 'Finals appearance'], [1, 'hockey', 'Cup winner']])
  const legacy = { ...completed, version: 15 }
  delete legacy.honorLineups
  delete legacy.athleteLog
  assert.deepEqual(athleteHonors([reload(legacy)], starters[0]), [])
  assert.throws(() => reload({ ...completed, honorLineups: { [cup]: ['unknown'] } }), /unknown athlete/)
  assert.throws(() => reload({ ...completed, honorLineups: { 0: ['reed'] } }), /schedule/)
  assert.throws(() => reload({ ...completed, league: { ...completed.league, alternateDefenses: { soccer: ['Bogus'] } } }), /schedule/)
})
