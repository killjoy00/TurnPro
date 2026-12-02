import assert from 'node:assert/strict'
import test from 'node:test'
import * as soccer from '../src/soccer.ts'
import { CLUB_VERSION, createClub, readClub } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { distance } from '../src/math.ts'

const reload = club => readClub(JSON.stringify(club))
const winger = '0-8'
const wide = { attack: 'wide', defense: 'balanced' }
const overload = { attack: 'central', defense: 'balanced' }
const press = { attack: 'balanced', defense: 'press' }
const compact = { attack: 'balanced', defense: 'compact' }

function assignment(match, id) {
  return soccer.baseAssignment(match, id).target
}

function commit(club, tactics) {
  const { match, opponent } = openClubFixture(club)
  const reply = opponent(match, 1)
  const start = tactics ? soccer.setTactics(match, tactics) : match
  const resolved = soccer.resolveTurn(start, [[], reply])
  return { resolved, club: saveClubTurn(club, [], resolved.match, undefined, reply, resolved.events), reply }
}

test('soccer changes the projected width of unassigned attackers without moving them before reveal', () => {
  const match = soccer.createMatch(12)
  const outside = soccer.setTactics(match, wide)
  const inside = soccer.setTactics(match, overload)
  assert.deepEqual(outside.athletes, match.athletes)
  assert.deepEqual(inside.shapes, match.shapes)
  assert.equal(match.homeTactics, undefined)
  assert.equal(outside.commandLimit, 3)

  const wingerSpacing = view => Math.abs(assignment(view, winger).y - soccer.PITCH.length / 2)
  assert.ok(wingerSpacing(outside) > wingerSpacing(match))
  assert.ok(wingerSpacing(inside) < wingerSpacing(match))
  assert.deepEqual(assignment(outside, '0-0'), assignment(match, '0-0'))
  assert.deepEqual(assignment(inside, '1-8'), assignment(match, '1-8'))

  const turn = soccer.resolveTurn(outside, [[], []])
  assert.deepEqual(soccer.athleteById(turn.match, winger).position, assignment(outside, winger))
  assert.match(turn.events.find(event => /team shape/.test(event.text)).text, /Wide buildup/)
  const projected = turn.events.find(event => event.cue?.type === 'move')
  assert.deepEqual(projected.cue.moves.find(movement => movement.athlete === winger).to, assignment(outside, winger))
})

test('soccer defense advances with High press and retreats and narrows with Compact defense', () => {
  for (const turn of [1, soccer.HALF_TURNS + 1]) {
    const match = soccer.createMatch(1, 1)
    match.turn = turn
    const homeGoal = soccer.attackGoal(match, 1)
    const player = soccer.athleteById(match, '0-1')
    const forward = soccer.direction(match, 0)
    player.position.x = homeGoal.x + 27 * forward
    player.position.y = forward === 1 ? 10 : 58
    const high = soccer.setTactics(match, press)
    const low = soccer.setTactics(match, compact)
    const label = view => soccer.baseAssignment(view, player.id).label
    const forwardDistance = view => forward * (assignment(view, player.id).x - homeGoal.x)
    assert.equal(label(high), 'Step the line forward')
    assert.equal(label(low), 'Protect the middle')
    assert.ok(forwardDistance(high) > forwardDistance(low))
    assert.ok(Math.abs(assignment(low, player.id).y - 34) < Math.abs(assignment(high, player.id).y - 34))
    assert.equal(high.holder, match.holder)
  }
})

test('specific run orders override team shape and standing offside remains illegal', () => {
  const match = soccer.createPressPractice()
  const outside = soccer.setTactics(match, wide)
  const inside = soccer.setTactics(match, overload)
  const run = { athlete: '0-9', kind: 'run', target: 1 }
  assert.equal(distance(soccer.previewMovement(outside, run), soccer.previewMovement(inside, run)), 0)

  const target = soccer.athleteById(match, '0-9')
  target.position = { x: 71, y: 34 }
  for (const defender of match.athletes.filter(athlete => athlete.team === 1)) defender.position.x = 65
  const tactic = soccer.setTactics(match, overload)
  const pass = { athlete: match.holder, kind: 'through', target: target.id }
  assert.equal(soccer.previewPass(tactic, pass, [run]).offside, true)
  assert.ok(soccer.resolveTurn(tactic, [[pass, run], []]).events.some(event => event.cue?.reason === 'offside'))
})

test('soccer saves decode old committed plans, successive tactics changes, and a return to balanced', () => {
  const first = commit(beginClubFixture(createClub('soccer')))
  const old = reload({ ...first.club, version: 12 })
  assert.equal(old.version, CLUB_VERSION)
  assert.equal(old.pending.soccerTactics, undefined)
  assert.deepEqual(openClubFixture(old).match, first.resolved.match)

  const second = commit(old, { attack: 'wide', defense: 'compact' })
  const third = commit(reload(second.club), { attack: 'central', defense: 'press' })
  const last = commit(reload(third.club), { attack: 'balanced', defense: 'balanced' })
  const saved = reload(last.club)
  assert.deepEqual(saved.pending.soccerTactics, [
    null, { attack: 'wide', defense: 'compact' }, { attack: 'central', defense: 'press' },
    { attack: 'balanced', defense: 'balanced' },
  ])
  assert.deepEqual(saved.pending.opponentPlans, [first.reply, second.reply, third.reply, last.reply])
  const opened = openClubFixture(saved)
  assert.deepEqual(opened.match, last.resolved.match)
  assert.deepEqual(opened.history.map(turn => turn.events), [first, second, third, last].map(turn => turn.resolved.events))
  assert.equal(opened.match.athletes.length, 22)
})

test('soccer rejects invalid tactical values and tactics on a non-soccer save', () => {
  const active = commit(beginClubFixture(createClub('soccer')), wide).club
  for (const bad of [[], ['wide'], [{ attack: 'wide', defense: 'bad' }], [{ ...wide, hidden: true }]]) {
    assert.throws(() => reload({ ...active, pending: { ...active.pending, soccerTactics: bad } }), /current fixture/)
  }
  assert.throws(() => soccer.setTactics(soccer.createMatch(0), { attack: 'wide', defense: 'illegal' }), /valid team tactics/)
  const football = beginClubFixture(createClub('football'))
  assert.throws(() => reload({ ...football, pending: { ...football.pending, soccerTactics: [] } }), /current fixture/)
})
