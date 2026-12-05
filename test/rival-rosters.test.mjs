import assert from 'node:assert/strict'
import test from 'node:test'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { createClub, nextFixture, nextSeason, readClub, settleFixture } from '../src/club.ts'
import { SPORTS, rivalSignature, simulateRivals } from '../src/league.ts'
import { developRivals, initialRivalRosters, rivalLineup, rivalAttributes, validRivalRosters, validFixtureRival } from '../src/rival-rosters.ts'
import { scoutFixture } from '../src/rival-scouting.ts'
import * as football from '../src/football.ts'
import * as hockey from '../src/hockey.ts'

const reload = club => readClub(JSON.stringify(club))
const away = match => match.athletes.filter(player => player.team === 1)
const clubs = ['Forge', 'Breakers', 'Rovers']
const ids = players => players.map(player => player.rivalId)

test('each scheduled rival fields its scouted athletes and keeps their signature assignments', () => {
  const allIds = []
  for (const sport of SPORTS) {
    let club = createClub(sport)
    const rosters = clubs.map(rival => rivalLineup(club.league.rivals, rival, sport))
    allIds.push(...rosters.flatMap(ids))
    assert.equal(new Set(rosters.map(roster => roster[0].name)).size, clubs.length)
    while (nextFixture(club)) {
      const fixture = nextFixture(club)
      const report = scoutFixture(fixture, club, 1)
      const active = reload(beginClubFixture(club))
      const { match } = openClubFixture(active)
      assert.deepEqual(report.lineup, active.pending.start.rival.lineup)
      assert.equal(report.signature, rivalSignature(fixture)?.signature)
      const expected = sport === 'hockey' ? [...report.lineup.slice(0, 5), report.lineup[10]]
        : sport === 'football' ? report.lineup.slice(11) : report.lineup
      assert.deepEqual(away(match).map(({ rivalId, name, number, signature }) => ({ rivalId, name, number, signature })),
        expected.map(({ rivalId, name, number, signature }) => ({ rivalId, name, number, signature })))
      assert.ok(match.athletes.filter(player => player.team === 0).every(player => player.clubId && !player.rivalId))
      club = settleFixture(active, [0, 0], match.athletes)
    }
  }
  assert.equal(new Set(allIds).size, allIds.length)
})

test('offseason development follows form by sport and keeps signed rookies through their next offseason', () => {
  const stock = initialRivalRosters()
  const form = (club, sport) => ({ wins: club === 'Rovers' ? 2 : 0,
    draws: 0, losses: sport === 'soccer' ? 3 : sport === 'basketball' ? 1 : 0 })
  const next = developRivals(stock, 2, form)
  const first = rivalLineup(stock, 'Breakers', 'basketball')
  const second = rivalLineup(next, 'Breakers', 'basketball')
  assert.deepEqual(stock, initialRivalRosters())
  assert.deepEqual(ids(second), [first[0], first[1], first[3], first[2], first[4]].map(player => player.rivalId))
  assert.equal(second[1].signature, first[1].signature)
  assert.equal(second[1].training, 1)
  assert.deepEqual(next.squads.Breakers.hockey, stock.squads.Breakers.hockey)
  const rookies = clubs.flatMap(club => SPORTS.flatMap(sport => rivalLineup(next, club, sport).filter(player => player.joined === 2)))
  assert.equal(rookies.length, 3)
  assert.ok(rookies.every(player => player.specialty === 'Defender' && player.training === 1 && player.rivalId.includes('-soccer-')))
  const third = developRivals(next, 3, form)
  assert.ok(rivalLineup(third, 'Breakers', 'soccer').some(player => player.rivalId === rookies[1].rivalId))
  assert.ok(rivalLineup(third, 'Breakers', 'basketball').some(player => player.joined === 3))
})

test('saved offseason history and pending rival lineups retain athlete changes and the simulation result', () => {
  const first = createClub('hockey')
  first.league.rivals = initialRivalRosters()
  while (nextFixture(first)) {
    const fixture = nextFixture(first)
    first.results.push([1, 0])
    if (fixture.stage === 'regular') first.league.otherResults.push([0, 0])
  }
  const second = reload(nextSeason(first, 'hockey'))
  assert.deepEqual(second.history[0].league.rivals, first.league.rivals)
  const fixture = nextFixture(second)
  const report = scoutFixture(fixture, second, 2, second.history[0])
  assert.equal(report.arrivals.length, 1)
  assert.ok(report.changes.some(entry => entry.trained))
  const active = beginClubFixture(second)
  const { match } = openClubFixture(active)
  const plan = [{ athlete: '1-5', kind: 'change' }]
  const changed = hockey.resolveTurn(match, [[], plan])
  assert.equal(changed.match.lines[1], 1)
  assert.deepEqual(ids(away(changed.match)), ids(report.lineup.slice(5)))
  for (const player of away(changed.match)) {
    const scouted = report.lineup.find(entry => entry.rivalId === player.rivalId)
    assert.deepEqual(player.athletics, scouted.build.athletics)
    assert.equal(player.passing, scouted.build.passing)
  }
  const saved = saveClubTurn(active, [], changed.match, undefined, plan)
  const snapshot = saved.pending.start.rival
  assert.deepEqual(snapshot.otherScore, simulateRivals(fixture, { rulesVersion: saved.pending.rules,
    opponentPolicy: saved.pending.start.opponentPolicy, alternateDefenses: second.league.alternateDefenses, rivals: second.league.rivals }))
  saved.league.rivals = initialRivalRosters()
  const restored = reload(saved)
  const played = openClubFixture(restored)
  assert.deepEqual(played.match, changed.match)
  assert.deepEqual(played.history[0].events, changed.events)
  assert.deepEqual(scoutFixture(fixture, restored, 2, restored.history[0], restored.pending.start).lineup, snapshot.lineup)
  assert.deepEqual(settleFixture(restored, [1, 0], played.match.athletes).league.otherResults[0], snapshot.otherScore)

  const forged = reload(saved)
  forged.pending.start.match.rivalLineups[1][5].signature = 'walk-point'
  assert.throws(() => reload(forged), /fixture/i)
  const duplicate = structuredClone(saved)
  duplicate.league.rivals.squads.Forge.hockey[0] = [1, 0]
  assert.throws(() => reload(duplicate), /season|schedule|league/i)
})

test('football opens with the scouted defense and switches to the scouted offense on a change of possession', () => {
  const active = beginClubFixture(createClub('football'))
  const { match } = openClubFixture(active)
  const { lineup } = active.pending.start.rival
  assert.deepEqual(ids(away(match)), ids(lineup.slice(11)))
  const next = football.resolveTurn({ ...match, down: 4 }, [[{ athlete: '0-o-0', kind: 'punt' }], []]).match
  assert.equal(next.offense, 1)
  assert.deepEqual(ids(away(next)), ids(lineup.slice(0, 11)))
  assert.equal(away(next)[0].signature, 'hot-read')
})

test('a pre-roster fixture stays playable and picks up persistent opponents at the next kickoff', () => {
  const old = createClub('basketball')
  old.league.rivals = initialRivalRosters()
  const club = beginClubFixture(old)
  delete club.league.rivals
  delete club.pending.start.rival
  for (const player of away(club.pending.start.match)) delete player.rivalId
  const resumed = reload(club)
  const { match } = openClubFixture(resumed)
  assert.deepEqual(match, club.pending.start.match)
  assert.equal(scoutFixture(nextFixture(resumed), resumed, 1, undefined, resumed.pending.start).lineup, undefined)
  const finished = settleFixture(resumed, [0, 0], match.athletes)
  assert.equal(finished.league.rivals, undefined)
  assert.ok(reload(beginClubFixture(finished)).pending.start.rival.lineup.length)
})

test('football trained speed is counted once regardless of athlete identity, with legacy sweeps unchanged', () => {
  const { match } = openClubFixture(beginClubFixture(createClub('football')))
  assert.ok(match.rivalLineups)
  assert.equal(match.offense, 0)
  const pass = { athlete: '0-o-0', kind: 'quick-pass', target: '0-o-7' }
  const route = { athlete: '0-o-7', kind: 'slant' }
  const sweep = { athlete: '0-o-0', kind: 'sweep-left' }
  const identity = away(match)[0].rivalId
  const inspect = (speed, rivalId, legacy = false) => {
    const next = structuredClone(match)
    if (legacy) delete next.rivalLineups
    for (const player of next.athletes.filter(p => p.id === route.athlete || p.id === '0-o-1')) {
      player.athletics = { speed, strength: 0, endurance: 0, composure: 0 }
      player.stamina = 100
      player.finishing = 7
      delete player.speedster
      delete player.enforcer
      delete player.signature
      delete player.technique
      delete player.footwork
      delete player.rivalId
      if (rivalId) player.rivalId = rivalId
    }
    return {
      routeYards: football.playEstimate(next, pass, [pass, route]).yards,
      routePreview: football.commandTarget(next, pass, [pass, route]).x,
      sweepYards: football.playEstimate(next, sweep, [sweep]).yards,
      sweepPreview: football.commandTarget(next, sweep, [sweep]).x,
    }
  }
  for (const speed of [0, 1, 2]) {
    assert.deepEqual(inspect(speed, identity), inspect(speed, undefined))
    const stock = inspect(0, undefined)
    const trained = inspect(speed, undefined)
    for (const key of Object.keys(stock)) assert.equal(trained[key] - stock[key], speed, key)
    const old = inspect(speed, undefined, true)
    assert.equal(old.routeYards, trained.routeYards)
    assert.equal(old.routePreview, trained.routePreview)
    assert.equal(old.sweepYards, stock.sweepYards)
    assert.equal(old.sweepPreview, stock.sweepPreview)
  }
})


test('version-two builds apply real ratings and job equipment instead of identity-only overlays', () => {
  for (const sport of SPORTS) {
    const club = createClub(sport)
    assert.equal(club.league.rivals.version, 2)
    const active = reload(beginClubFixture(club))
    const start = active.pending.start
    assert.equal(start.rival.version, 2)
    const match = openClubFixture(active).match
    for (const actor of away(match)) {
      const rival = start.rival.lineup.find(player => player.rivalId === actor.rivalId)
      assert.ok(rival?.build)
      for (const [key, rating] of Object.entries(rivalAttributes(rival))) {
        assert.deepEqual(actor[key], rating, `${sport}: ${rival.name} ${key}`)
      }
    }
    const old = createClub(sport)
    old.league.rivals = initialRivalRosters()
    const historical = reload(beginClubFixture(old))
    assert.equal(historical.pending.start.rival.version, 1)
    assert.ok(historical.pending.start.rival.lineup.every(player => !player.build))
    assert.deepEqual(openClubFixture(historical).match, historical.pending.start.match)
  }
})

test('opponents with different weaknesses develop different roles and retain bounded recruitment', () => {
  const stock = initialRivalRosters(2)
  const form = (club, sport) => sport === 'soccer' ? {
    wins: 0, draws: 0, losses: 4,
    scoring: club === 'Forge' ? -2 : 0,
    conceding: club === 'Forge' ? 0 : 2,
  } : { wins: 0, draws: 0, losses: 0 }
  const next = developRivals(stock, 2, form)
  assert.deepEqual(stock, initialRivalRosters(2))
  assert.ok(validRivalRosters(next, 2))
  assert.equal(next.needs.Forge.soccer, 'attack')
  assert.equal(next.needs.Breakers.soccer, 'defense')
  for (const club of clubs) {
    const before = rivalLineup(stock, club, 'soccer')
    const after = rivalLineup(next, club, 'soccer')
    const rookies = after.filter(player => player.joined === 2)
    assert.equal(rookies.length, 1)
    const trained = after.filter(player => before.some(old => old.rivalId === player.rivalId && player.training > old.training))
    assert.equal(trained.length, 1)
    const allowed = club === 'Forge' ? ['CM','AM','LW','ST','RW'] : ['GK','LB','CB','RB','DM']
    assert.ok(allowed.includes(rookies[0].role))
    assert.ok(allowed.includes(trained[0].role))
    assert.equal(rookies[0].training, 1)
  }
  const third = developRivals(next, 3, form)
  assert.ok(validRivalRosters(third, 3))
  for (const club of clubs) {
    const rookie = rivalLineup(next, club, 'soccer').find(player => player.joined === 2)
    assert.ok(rivalLineup(third, club, 'soccer').some(player => player.rivalId === rookie.rivalId))
  }
})

test('frozen build snapshots survive later roster development and reject altered inactive builds', () => {
  let club = createClub('hockey')
  club.league.rivals.squads.Forge.hockey[5][1] = 2
  const active = reload(beginClubFixture(club))
  const match = openClubFixture(active).match
  const opponent = active.pending.start.rival
  assert.ok(validFixtureRival(opponent, nextFixture(active).rival, 'hockey'))
  const reserve = opponent.lineup[5]
  assert.ok(reserve.build)
  const plan = [{ athlete: '1-5', kind: 'change' }]
  const changed = hockey.resolveTurn(match, [[], plan])
  const switched = away(changed.match).find(player => player.rivalId === reserve.rivalId)
  assert.equal(switched.passing, reserve.build.passing)
  assert.equal(switched.technique, reserve.build.technique)
  assert.equal(switched.signatureVariant, reserve.build.signatureVariant)
  const saved = saveClubTurn(active, [], changed.match, undefined, plan)
  saved.league.rivals = developRivals(saved.league.rivals, 2, () => ({ wins: 1, draws: 0, losses: 0 }))
  assert.deepEqual(openClubFixture(reload(saved)).match, changed.match)
  const tampered = structuredClone(saved)
  tampered.pending.start.match.rivalLineups[1][5].build.passing++
  assert.throws(() => reload(tampered), /fixture/i)
})
