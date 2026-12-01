import assert from 'node:assert/strict'
import test from 'node:test'
import * as game from '../src/basketball.ts'
import { createClub, readClub, roleName } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'

const sixth = { slot: 1, reserve: 'rowan' }
const swap = { athlete: '0-1', kind: 'substitute' }
const pass = { athlete: '0-0', kind: 'pass', target: '0-1' }
const pop = { athlete: '0-1', kind: 'pop-screen' }
const has = (match, command) => game.legalCommands(match, command.athlete).some(option => option.kind === command.kind)

test('a pick-and-pop needs screen contact, delivery and room at the arc', () => {
  const drill = game.createPickAndPopPractice()
  assert.ok(has(drill, pop))
  assert.ok(!has(game.createMatch(0), pop))
  assert.ok(!has(game.createHalfCourtMatch(0), pop))
  const run = (match, orders, defense = []) => game.resolveTurn(match, [orders, defense]).events
  const success = run(drill, [pop, pass])
  const contact = success.findIndex(e => e.cue?.type === 'contact')
  const catchAt = success.findIndex(e => e.cue?.action === 'pass')
  const three = success.findIndex(e => e.cue?.action === 'shot')
  assert.ok(contact >= 0 && contact < catchAt && catchAt < three)
  assert.ok(success.some(e => /Vale scores 3/.test(e.text)))
  assert.ok(!run(drill, [pop]).some(e => e.cue?.action === 'shot'))

  const noScreen = structuredClone(drill)
  for (const defender of noScreen.athletes.filter(player => player.team === 1)) defender.position = { x: 25, y: 5 }
  const missed = run(noScreen, [pop, pass])
  assert.ok(missed.some(e => /no nearby defender/.test(e.text)))
  assert.ok(!missed.some(e => /pops toward|shoots from three/.test(e.text)))

  const guarded = structuredClone(drill)
  game.athleteById(guarded, '1-1').position = { x: 9, y: 26 }
  assert.ok(run(guarded, [pop, pass]).some(e => /shoots from three/.test(e.text)))
  const denied = run(guarded, [pop, pass], [{ athlete: '1-1', kind: 'deny', target: '0-1' }])
  assert.ok(denied.some(e => /holds the ball/.test(e.text)))
  assert.ok(!denied.some(e => e.cue?.action === 'shot'))
})

test('the club rotation replaces one athlete at an inbound and restores both identities across replay', () => {
  const club = createClub('basketball')
  const starter = club.roster.find(player => player.id === 'vale')
  starter.fatigue = 24
  const reserve = club.roster.find(player => player.id === 'rowan')
  reserve.fatigue = 34
  club.results = [[2, 0], [2, 0], [2, 0], [2, 0]]
  club.league.otherResults = [[0, 0], [0, 0], [0, 0], [0, 0]]
  let saved = beginClubFixture(club, undefined, sixth)
  let match = openClubFixture(saved).match
  const original = game.athleteById(match, swap.athlete)
  assert.deepEqual(saved.pending.start.starters, [...club.lineups.basketball, sixth.reserve])
  assert.equal(match.rotation.players[1].stamina, 66)
  assert.ok(has(match, swap))
  assert.ok(!has(match, { ...swap, athlete: '0-2' }))
  assert.ok(!has(match, { ...swap, athlete: '1-1' }))
  while (!game.finished(match)) {
    const change = match.turn === 1 || match.turn === 11
    const skill = !change && match.turn < 5 ? game.legalCommands(match, swap.athlete).find(c => c.kind !== 'substitute') : undefined
    const orders = change ? [swap] : skill ? [skill] : []
    const result = game.resolveTurn(match, [orders, []])
    if (change) {
      const incoming = game.athleteById(result.match, swap.athlete)
      const cue = result.events.findIndex(e => e.cue?.type === 'substitution')
      assert.ok(cue >= 0 && cue < result.events.findIndex(e => e.cue?.type === 'inbound'))
      assert.equal(incoming.name, match.turn === 1 ? 'Rowan' : 'Vale')
      assert.equal(incoming.number, match.turn === 1 ? '06' : original.number)
      assert.equal(incoming.shooting, match.rotation.players[match.turn === 1 ? 1 : 0].finishing)
      assert.equal(incoming.role, original.role)
      assert.equal(result.match.athletes.filter(player => player.team === 0).length, 5)
      assert.ok(result.match.athletes.some(player => player.id === result.match.holder))
    }
    if (match.turn === 1) {
      assert.deepEqual(result.match.rotation.turns, [0, 1])
      assert.deepEqual(result.match.rotation.orders, [0, 0])
      assert.equal(result.match.rotation.players[0].stamina, 82)
      assert.ok(!has(result.match, swap))
      assert.throws(() => game.resolveTurn(result.match, [[swap], []]))
    }
    saved = readClub(JSON.stringify(saveClubTurn(saved, orders, result.match, undefined, [], result.events)))
    match = result.match
    if (saved.pending) assert.deepEqual(openClubFixture(saved).match, match)
  }
  assert.deepEqual(match.rotation.turns, [10, 10])
  assert.deepEqual(match.rotation.orders, [0, 3])
  assert.equal(saved.pending, null)
  const role = roleName('basketball', sixth.slot)
  for (const [id, xp] of [['vale', 1], ['rowan', 2]]) {
    const player = saved.roster.find(entry => entry.id === id)
    assert.equal(player.xp.basketball - club.roster.find(entry => entry.id === id).xp.basketball, xp)
    assert.equal(player.roleStarts.basketball[role], 1)
    assert.ok(saved.honorLineups[4].includes(id))
  }
  assert.equal(saved.honorLineups[4].length, 6)
})

test('nominating an unused reserve earns no appearance, and a five-player save still resumes', () => {
  const club = createClub('basketball')
  club.results = [[2, 0], [2, 0], [2, 0], [2, 0]]
  club.league.otherResults = Array.from({ length: 4 }, () => [0, 0])
  for (const bench of [{ slot: 5, reserve: 'rowan' }, { slot: 1, reserve: 'reed' }]) {
    assert.throws(() => beginClubFixture(club, undefined, bench))
  }
  assert.throws(() => beginClubFixture(createClub('soccer'), undefined, sixth))
  let active = beginClubFixture(club, undefined, sixth)
  const bad = structuredClone(active)
  bad.pending.start.match.rotation.turns[0] = 1
  assert.throws(() => readClub(JSON.stringify(bad)))
  let match = openClubFixture(active).match
  while (!game.finished(match)) {
    const turn = game.resolveTurn(match, [[], []])
    active = saveClubTurn(active, [], turn.match, undefined, [], turn.events)
    match = turn.match
  }
  const spare = active.roster.find(entry => entry.id === 'rowan')
  assert.equal(spare.xp.basketball, club.roster.find(entry => entry.id === 'rowan').xp.basketball)
  assert.deepEqual(spare.roleStarts.basketball, {})
  assert.deepEqual(active.honorLineups[4], club.lineups.basketball)
  const old = beginClubFixture(club)
  old.version = 16
  const resumed = openClubFixture(readClub(JSON.stringify(old))).match
  assert.equal(resumed.rotation, undefined)
  assert.ok(!has(resumed, swap))
})
