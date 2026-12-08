import assert from 'node:assert/strict'
import test from 'node:test'
import { createClub, nextFixture, nextSeason, readClub, settleFixture } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { reviewRivalDepartures, settleAthleteRivalries } from '../src/athlete-rivalries.ts'
import { rivalLineup } from '../src/rival-rosters.ts'

const reload = club => readClub(JSON.stringify(club))

function play(club, sport, engine, side, verifyOpening) {
  let active = reload(beginClubFixture(club))
  verifyOpening?.(active)
  const session = openClubFixture(active)
  let match = session.match
  while (active.pending) {
    const home = side === 'home' ? session.opponent(match, 0) : []
    const away = side === 'away' ? session.opponent(match, 1) : []
    const turn = engine.resolveTurn(match, [home, away])
    active = saveClubTurn(active, home, turn.match, sport === 'football' ? match.formation : undefined, away, turn.events)
    match = turn.match
    if (match.turn === 4) {
      active = reload(active)
      assert.deepEqual(openClubFixture(active).match, match)
    }
  }
  return reload(active)
}

for (const [sport, offset, name] of [['basketball', 0, 'Quinn'], ['soccer', 771, 'Duarte'],
  ['hockey', 0, 'Quinn'], ['football', 0, 'Park']]) {
  test(`${sport} promotes the actual decisive rival and answers them in a scheduled rematch`, async () => {
    const engine = await import(`../src/${sport}.ts`)
    const initial = createClub(sport)
    initial.league.seedOffset = offset
    let club = play(initial, sport, engine, 'away')
    const rival = club.athleteRivalries.athletes[0]
    assert.equal(rival.name, name)
    assert.equal(rival.phase, 'returning')
    assert.equal(rival.reason, 'go-ahead score')
    assert.equal(rival.camps, 1)
    assert.deepEqual(rival.first.score, club.results[0])
    const trained = rivalLineup(club.league.rivals, 'Forge', sport).find(player => player.rivalId === rival.id)
    assert.equal(trained.training, 1)
    assert.ok(trained.build.technique)
    while (nextFixture(club)?.rival !== 'Forge') club = play(club, sport, engine, 'none')
    club = play(club, sport, engine, 'home', active => {
      const opening = active.pending.start
      assert.equal(opening.rivalry.featured.id, rival.id)
      assert.deepEqual(opening.rival.lineup.find(player => player.rivalId === rival.id), trained)
      const corrupted = structuredClone(active)
      corrupted.pending.start.rivalry.featured.id = 'wrong-athlete'
      assert.throws(() => reload(corrupted), /current fixture/)
    })
    const answer = club.athleteRivalries.athletes.find(player => player.id === rival.id)
    assert.equal(answer.phase, 'answered')
    assert.equal(answer.wins, 1)
    assert.deepEqual(answer.first, rival.first)
    assert.deepEqual(answer.meetings.map(meeting => meeting.fixture), [0, 3])
    if (sport === 'hockey') {
      assert.equal(answer.camps, 2)
      assert.equal(answer.response.from, 'thread-pass')
      assert.equal(answer.response.to, 'tempo-control')
      assert.equal(answer.response.matchup.stat, 'recoveries')
      assert.ok(answer.last.matchups.length >= 2)
      assert.equal(trained.build.technique, 'thread-pass')
      assert.equal(rivalLineup(club.league.rivals, 'Forge', sport).find(player => player.rivalId === rival.id).build.technique, 'tempo-control')
    }
    while (nextFixture(club)) club = play(club, sport, engine, 'none')
    club = reload(nextSeason(club, sport))
    assert.equal(club.athleteRivalries.athletes.find(player => player.id === rival.id).last.season, 1)
    const returnFixture = reload(beginClubFixture(club))
    assert.equal(returnFixture.pending.start.rivalry.featured?.id, rival.id)
    if (sport === 'hockey') assert.equal(returnFixture.pending.start.rival.lineup.find(player => player.rivalId === rival.id).build.technique, 'tempo-control')
  })
}

test('an unattributed defeat stays at club level and a departed rival is not assigned to their replacement', () => {
  const club = createClub('basketball')
  const fixture = nextFixture(club)
  const lineup = rivalLineup(club.league.rivals, fixture.rival, fixture.sport)
  const settled = { ...club, results: [[0, 2]] }
  const score = { turn: 1, score: [0, 2], events: [{ kind: 'score', team: 1, points: 2, text: 'Away score' }] }
  assert.equal(settleAthleteRivalries(club, settled, fixture, [score], lineup, new Set()), settled)
  const winner = lineup.at(-1)
  score.events[0].rivalStats = [{ id: winner.rivalId, stat: 'makes' }]
  const promoted = settleAthleteRivalries(club, settled, fixture, [score], lineup, new Set([winner.rivalId]))
  const rosters = structuredClone(promoted.league.rivals)
  const source = rosters.squads.Forge.basketball.at(-1)
  source.push(2, 'Gibbs')
  const retired = reviewRivalDepartures(promoted.athleteRivalries, rosters)
  assert.equal(retired.athletes[0].phase, 'departed')
  assert.equal(retired.athletes[0].id, winner.rivalId)
})

test('a football runner adapts to the observed gap stops while preserving the old roster and meeting', async () => {
  const football = await import('../src/football.ts')
  const fixture = nextFixture(createClub('football'))
  let club = createClub('football')
  const park = 'forge-football-1-1'
  const game = (score, events = []) => {
    const active = beginClubFixture(club)
    const { match } = openClubFixture(active)
    const settled = settleFixture(active, score, match.athletes)
    club = settleAthleteRivalries(active, settled, nextFixture(active), [{ turn: 1, score, events }],
      active.pending.start.rival.lineup, new Set([park]))
  }
  game([0, 7], [{ kind: 'score', points: 7, team: 1, text: 'Park scores.',
    rivalStats: [{ id: park, stat: 'touchdowns' }] }])
  const origin = structuredClone(club.athleteRivalries.athletes[0].first)
  // A version 1 meeting contains enough information to preserve the origin.
  club.athleteRivalries.version = 1
  delete club.athleteRivalries.athletes[0].meetings
  club = reload(club)
  const frozenLineup = rivalLineup(club.league.rivals, fixture.rival, 'football')
  game([0, 0])
  game([0, 0])
  game([7, 0], [
    { kind: 'ball', text: 'Blake closes the gap.', rivalDuels: [{ rival: park, athlete: 'blake', stat: 'stops', winner: 0 }] },
    { kind: 'ball', text: 'Blake closes the gap again.', rivalDuels: [{ rival: park, athlete: 'blake', stat: 'stops', winner: 0 }] },
  ])
  club = reload(club)
  const record = club.athleteRivalries.athletes[0]
  assert.equal(club.athleteRivalries.version, 2)
  assert.deepEqual(record.first, origin)
  assert.deepEqual(record.meetings.at(-1).matchups, [{ athlete: 'blake', stat: 'stops', home: 2, away: 0 }])
  assert.equal(record.camps, 2)
  assert.equal(record.response.to, 'first-step')
  const current = rivalLineup(club.league.rivals, fixture.rival, 'football')
  assert.equal(frozenLineup[1].build.technique, 'lane-runner')
  assert.equal(current[1].training, frozenLineup[1].training)
  const forecast = lineup => {
    const match = football.createMatch(5, 1, undefined, undefined, [null, lineup])
    const sweep = { athlete: match.holder, kind: 'sweep-left' }
    return football.playEstimate(match, sweep, [sweep]).yards
  }
  assert.ok(forecast(current) > forecast(frozenLineup))
  const forged = structuredClone(club)
  forged.league.rivals.branches.byId[park] = 'anchor'
  assert.throws(() => reload(forged), /club|season/i)
})
