import assert from 'node:assert/strict'
import test from 'node:test'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { planTurn as footballAI } from '../src/football-opponent.ts'
import { createClub, readClub } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'

const schedule = { athlete: '0-5', kind: 'schedule-change' }
const cancel = { athlete: '0-5', kind: 'cancel-change' }
const stretched = { attack: 'stretch', defense: 'forecheck' }
const supported = { attack: 'cycle', defense: 'slot' }

test('hockey team shapes change projected and resolved support while respecting possession and direct orders', () => {
  for (const turn of [1, hockey.PERIOD_TURNS + 1]) {
    for (const team of [0, 1]) {
      const match = hockey.createMatch(0, team)
      match.turn = turn
      if (turn > 1) for (const player of match.athletes) {
        player.position = { x: hockey.RINK.width - player.position.x, y: hockey.RINK.height - player.position.y }
      }
      const left = hockey.setTactics(match, stretched)
      const right = hockey.setTactics(match, supported)
      const id = '0-1'
      const high = hockey.baseAssignment(left, id).target
      const low = hockey.baseAssignment(right, id).target
      assert.ok(hockey.direction(match, 0) * (high.x - low.x) > 0)
      assert.ok(Math.abs(high.y - hockey.RINK.height / 2) > Math.abs(low.y - hockey.RINK.height / 2))
      assert.deepEqual(left.athletes, match.athletes)
      assert.deepEqual(hockey.baseAssignment(left, '1-1'), hockey.baseAssignment(right, '1-1'))
      const command = hockey.legalCommands(left, id).find(order => order.kind === (team === 0 ? 'skate' : 'guard'))
      assert.ok(command)
      const moved = hockey.resolveTurn(left, [[command], []])
      assert.deepEqual(hockey.athleteById(moved.match, id).position,
        hockey.athleteById(hockey.resolveTurn(right, [[command], []]).match, id).position)
      assert.deepEqual(hockey.athleteById(hockey.resolveTurn(left, [[], []]).match, id).position, high)
    }
  }
})

test('a hockey bench request carries until a change window, can be canceled, and keeps reserve stamina', () => {
  const first = hockey.createMatch(5)
  first.bench[0][1][0] = 61
  hockey.athleteById(first, '0-0').stamina = 41
  const wait = hockey.resolveTurn(first, [[schedule], []])
  assert.equal(wait.match.lineChangePending, true)
  assert.ok(wait.events.some(event => /schedule line 2/.test(event.text)))
  assert.equal(wait.match.lines[0], 0)
  assert.deepEqual(hockey.lineupLines(wait.match).map(line => line.skaters[0].stamina), [45, 74])
  assert.ok(hockey.legalCommands(wait.match, '0-5').some(order => order.kind === cancel.kind))
  assert.ok(!hockey.legalCommands(first, '1-5').some(order => order.kind === schedule.kind))

  const opponentHold = { ...wait.match, holder: '1-0' }
  const abort = hockey.resolveTurn(opponentHold, [[cancel], []])
  assert.equal(abort.match.lineChangePending, undefined)
  assert.equal(abort.match.lines[0], 0)
  const change = hockey.resolveTurn(opponentHold, [[], []])
  assert.equal(change.match.lineChangePending, undefined)
  assert.equal(change.match.lines[0], 1)
  assert.deepEqual(hockey.lineupLines(change.match).map(line => line.skaters[0].stamina), [49, 87])
  const cue = change.events.find(event => event.cue?.type === 'line-change').cue
  assert.deepEqual(cue.athletes.map(athlete => athlete.name), ['Rowan', 'Santos', 'Ito', 'Chen', 'Mora'])
  assert.equal(hockey.athleteById(change.match, '0-5').name, 'Shaw')

  const intermission = hockey.resolveTurn({ ...wait.match, turn: hockey.PERIOD_TURNS }, [[], []])
  assert.equal(intermission.match.lines[0], 1)
  assert.equal(intermission.match.lineChangePending, undefined)
  assert.ok(intermission.events.findIndex(event => event.cue?.type === 'line-change')
    < intermission.events.findIndex(event => event.kind === 'restart'))
})

test('a version 13 club fixture keeps its history and replays modern hockey tactics and a pending rotation', () => {
  let club = beginClubFixture(createClub('hockey'))
  const initial = openClubFixture(club)
  const before = hockey.resolveTurn(initial.match, [[], []])
  club = saveClubTurn(club, [], before.match, undefined, [], before.events)
  const migrated = readClub(JSON.stringify({ ...club, version: 13 }))
  assert.deepEqual(openClubFixture(migrated).history[0].events, before.events)
  assert.deepEqual(migrated.roster, club.roster)

  const changed = hockey.resolveTurn(hockey.setTactics(openClubFixture(migrated).match, stretched), [[schedule], []])
  assert.equal(changed.match.lineChangePending, true)
  club = saveClubTurn(migrated, [schedule], changed.match, undefined, [], changed.events)
  const reopened = openClubFixture(readClub(JSON.stringify(club)))
  assert.deepEqual(club.pending.hockeyTactics, [null, stretched])
  assert.deepEqual(reopened.match, changed.match)
  assert.deepEqual(reopened.history[1].events, changed.events)
  const bad = { ...club, pending: { ...club.pending, hockeyTactics: [null, { ...stretched, defense: 'press' }] } }
  assert.throws(() => readClub(JSON.stringify(bad)), /current fixture/)
})

const shallowPass = { athlete: '0-o-0', kind: 'cross-pass', target: '0-o-8' }
const shallowRoute = { athlete: '0-o-8', kind: 'shallow-cross' }
const clearRoute = { athlete: '0-o-9', kind: 'go' }

test('football Bunch aligns three receivers and trades the shorter pass for a coverage read', () => {
  const base = football.createMatch(0)
  const bunch = football.setFormation(base, 'bunch')
  assert.deepEqual(bunch.athletes.filter(player => ['0-o-8', '0-o-9', '0-o-10'].includes(player.id)).map(player => player.position.y), [37, 43, 31])
  assert.ok(!football.legalCommands(base, shallowPass.athlete).some(order => order.kind === 'cross-pass'))
  assert.ok(!football.legalCommands(bunch, '0-o-7').some(order => order.kind === 'shallow-cross'))
  assert.ok(football.legalCommands(bunch, shallowPass.athlete).some(order => order.kind === shallowPass.kind && order.target === shallowPass.target))
  assert.ok(football.legalCommands(bunch, shallowRoute.athlete).some(order => order.kind === shallowRoute.kind))
  const cover = [{ athlete: '1-d-7', kind: 'cover-short' }]
  const called = [shallowPass, shallowRoute, clearRoute]
  const covered = football.playEstimate(bunch, shallowPass, called.slice(0, 2), cover)
  const cleared = football.playEstimate(bunch, shallowPass, called, cover)
  const layered = football.playEstimate(bunch, shallowPass, called, [...cover, { athlete: '1-d-9', kind: 'cover-short' }])
  const quickPass = { ...shallowPass, kind: 'quick-pass' }
  const quickRoute = { ...shallowRoute, kind: 'slant' }
  assert.ok(cleared.chance > covered.chance)
  assert.ok(layered.chance < cleared.chance)
  assert.ok(cleared.yards < football.playEstimate(bunch, quickPass, [quickPass, quickRoute], cover).yards)
  assert.ok(cleared.factors.includes('go route pulls coverage from the cross'))
  assert.deepEqual(football.commandTarget(bunch, shallowPass, called), football.commandTarget(bunch, shallowRoute, called))
  assert.equal(footballAI(bunch, 1).filter(order => order.kind === 'cover-short').length, 2)

  const turn = football.resolveTurn(bunch, [called, cover])
  assert.ok(turn.events.some(event => event.text.includes('go route pulls coverage from the cross')))
  const throwCue = turn.events.find(event => event.cue?.type === 'ball' && event.cue.action === 'pass')
  assert.ok(throwCue)
  assert.equal(throwCue.cue.to.y, football.commandTarget(bunch, shallowPass, called).y)
})

test('football reopens a committed Bunch snap with its original plan and replay', () => {
  const club = beginClubFixture(createClub('football'))
  const { match, opponent } = openClubFixture(club)
  const formation = football.setFormation(match, 'bunch')
  const orders = [shallowPass, shallowRoute, clearRoute]
  const reply = opponent(formation, 1)
  const turn = football.resolveTurn(formation, [orders, reply])
  const saved = saveClubTurn(club, orders, turn.match, 'bunch', reply, turn.events)
  const opened = openClubFixture(readClub(JSON.stringify(saved)))
  assert.deepEqual(opened.match, turn.match)
  assert.deepEqual(opened.history[0].events, turn.events)
})
