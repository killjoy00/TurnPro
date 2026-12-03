import assert from 'node:assert/strict'
import test from 'node:test'
import * as soccer from '../src/soccer.ts'
import { planTurn, planTurnV4 } from '../src/soccer-opponent.ts'
import { createClub, readClub } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'

const pass = { athlete: '0-8', kind: 'pass', target: '0-1' }
const cutback = { athlete: '0-1', kind: 'overlap', target: '0-6' }
const track = { athlete: '1-4', kind: 'track-overlap', target: '0-1' }
const legal = (match, order) => soccer.legalCommands(match, order.athlete).some(c => c.kind === order.kind && c.target === order.target)

test('the overlap delivers two ground passes from actual positions, with a run-only option', () => {
  const match = soccer.createOverlapPractice()
  assert.ok(legal(match, cutback))
  const result = soccer.resolveTurn(match, [[pass, cutback], []])
  const passes = result.events.filter(e => e.cue?.action === 'pass')
  assert.equal(passes.length, 2)
  assert.match(passes[1].text, /Mora finds Reed with a cutback/)
  const preview = soccer.previewCutback(match, cutback, [])
  assert.deepEqual(passes[1].cue.from, passes[0].cue.to)
  assert.deepEqual(passes[1].cue.from, preview.from)
  assert.deepEqual(passes[1].cue.to, preview.to)
  assert.equal(result.match.holder, cutback.target)
  assert.equal(soccer.athleteById(result.match, cutback.athlete).stamina, 100 - soccer.ACTIONS.overlap.stamina)
  const decoy = soccer.resolveTurn(match, [[{ athlete: cutback.athlete, kind: 'overlap' }], []])
  assert.equal(decoy.match.holder, pass.athlete)
  assert.deepEqual(soccer.athleteById(decoy.match, cutback.athlete).position, preview.from)
  assert.ok(!decoy.events.some(e => e.cue?.action === 'pass'))
  assert.ok(!legal(match, { ...cutback, athlete: '0-4' }))
  assert.ok(!legal(match, { ...cutback, target: '0-0' }))
  const tired = structuredClone(match)
  soccer.athleteById(tired, cutback.athlete).stamina = soccer.ACTIONS.overlap.stamina - 1
  assert.ok(!legal(tired, cutback))
  assert.ok(!legal({ ...match, rulesVersion: soccer.PREVIOUS_RULES_VERSION }, cutback))
})

test('the defense can track the runner, intercept either leg, or force the receiver to keep the ball', () => {
  const marked = soccer.createOverlapPractice()
  soccer.athleteById(marked, track.athlete).position = { x: 80, y: 10 }
  assert.ok(legal(marked, track))
  const defend = planTurn(marked, 1)
  assert.ok(defend.some(order => order.kind === 'track-overlap'))
  const closed = soccer.resolveTurn(marked, [[pass, cutback], defend])
  assert.match(closed.events.at(-1).text, /Fraser closes off the cutback/)
  assert.equal(closed.match.holder, cutback.athlete)
  assert.equal(closed.events.filter(e => e.cue?.action === 'pass').length, 1)

  const lane = soccer.createOverlapPractice()
  lane.randomState = 9
  const intercepted = soccer.resolveTurn(lane, [[pass, cutback], planTurn(lane, 1)])
  assert.match(intercepted.events.at(-1).text, /Fraser intercepts Mora's cutback/)
  assert.equal(intercepted.match.holder, track.athlete)
  lane.randomState = 43
  const lost = soccer.resolveTurn(lane, [[pass, cutback], []])
  assert.ok(lost.events.some(e => e.kind === 'turnover'))
  assert.ok(!lost.events.some(e => e.cue?.action === 'pass'))

  const overrun = soccer.createOverlapPractice()
  soccer.athleteById(overrun, cutback.target).position = { x: 81, y: 25 }
  const forward = { athlete: cutback.target, kind: 'run', target: 1 }
  assert.equal(soccer.previewCutback(overrun, cutback, [forward]), undefined)
  const held = soccer.resolveTurn(overrun, [[pass, cutback, forward], []])
  assert.match(held.events.at(-1).text, /outside the cutback lane/)
  assert.equal(held.match.holder, cutback.athlete)
})

test('either side can overlap on either flank and after the change of ends', () => {
  for (const team of [0, 1]) for (const right of [false, true]) for (const secondHalf of [false, true]) {
    const sample = soccer.createOverlapPractice()
    const match = soccer.createMatch(sample.seed, team)
    match.turn = secondHalf ? soccer.HALF_TURNS + 1 : 1
    const mirror = soccer.direction(match, team) === -1
    const flipSlots = [0, 4, 3, 2, 1, 5, 6, 7, 10, 9, 8]
    for (const player of sample.athletes) {
      const slot = right ? flipSlots[player.slot] : player.slot
      const next = soccer.athleteById(match, `${team ^ player.team}-${slot}`)
      const { x, y } = player.position
      next.position = { x: mirror ? soccer.PITCH.width - x : x, y: mirror !== right ? soccer.PITCH.length - y : y }
    }
    match.holder = `${team}-${right ? 10 : 8}`
    const back = `${team}-${right ? 4 : 1}`
    const target = `${team}-6`
    const attack = [{ athlete: match.holder, kind: 'pass', target: back }, { athlete: back, kind: 'overlap', target }]
    assert.ok(legal(match, attack[1]))
    const result = soccer.resolveTurn(match, team ? [[], attack] : [attack, []])
    assert.equal(result.match.holder, target)
    assert.equal(result.events.filter(e => e.cue?.action === 'pass').length, 2)
  }
})

test('a club can build the move from kickoff and restore every committed turn under its saved opponent policy', () => {
  let club = beginClubFixture(createClub('soccer'))
  const previous = structuredClone(club)
  previous.pending.rules = soccer.OVERLAP_RULES_VERSION
  previous.pending.start.match.rulesVersion = soccer.OVERLAP_RULES_VERSION
  previous.pending.start.opponentPolicy = 4
  const older = openClubFixture(readClub(JSON.stringify(previous)))
  const drill = soccer.createOverlapPractice()
  assert.deepEqual(older.opponent(drill, 0), planTurnV4(drill, 0))
  assert.ok(!older.opponent(drill, 0).some(order => order.kind === 'overlap'))
  assert.ok(openClubFixture(club).opponent(drill, 0).some(order => order.kind === 'overlap'))
  let match = openClubFixture(club).match
  let delivered = false
  while (match.turn < soccer.HALF_TURNS && !delivered) {
    const orders = match.turn === 1 ? [
      { athlete: match.holder, kind: 'pass', target: pass.athlete },
      { athlete: cutback.athlete, kind: 'run', target: 0 }, { athlete: pass.athlete, kind: 'run', target: 0 },
    ] : legal(match, cutback) ? [pass, cutback] : [{ athlete: cutback.athlete, kind: 'overlap' }]
    const next = soccer.resolveTurn(match, [orders, []])
    club = readClub(JSON.stringify(saveClubTurn(club, orders, next.match, undefined, [], next.events)))
    const restored = openClubFixture(club)
    assert.deepEqual(restored.match, next.match)
    assert.deepEqual(restored.history.at(-1).events, next.events)
    match = next.match
    delivered = next.events.some(e => /Mora finds Reed with a cutback/.test(e.text))
  }
  assert.ok(delivered)
})

test('solo teams build a cutback from a normal kickoff with both managers choosing their own orders', () => {
  let match = soccer.createMatch(28, 0, 3, 'press')
  let joined = false
  let cutbackReached = false
  while (!soccer.finished(match)) {
    const plans = [planTurn(match, 0), planTurn(match, 1)]
    if (plans.flat().some(order => order.kind === 'overlap' && !order.target)) joined = true
    const turn = soccer.resolveTurn(match, plans)
    if (turn.events.some(event => /finds .* with a cutback/.test(event.text))) {
      assert.ok(joined)
      cutbackReached = true
      break
    }
    match = turn.match
  }
  assert.ok(cutbackReached)
})
