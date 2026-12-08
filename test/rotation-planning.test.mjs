import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as hockey from '../src/hockey.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { createClub, nextFixture, readClub, setDevelopmentGoal, setStarter } from '../src/club.ts'
import { developmentPlan } from '../src/development-planning.ts'
import { fixtureRotation, planRotation } from '../src/rotation-planning.ts'

const reload = state => readClub(JSON.stringify(state))

test('a saved basketball pairing is available at kickoff and only a committed substitution enters the reserve', () => {
  const club = reload(planRotation(createClub('basketball'), { reserve: 'rowan', slot: 1 }))
  assert.equal(fixtureRotation(club, nextFixture(club)).reserve, 'rowan')
  const switched = setStarter(club, 'basketball', 1, 'rowan')
  assert.equal(fixtureRotation(reload(switched), nextFixture(switched)), undefined)
  assert.equal(beginClubFixture(switched).pending.start.match.rotation, undefined)
  const active = reload(beginClubFixture(club))
  const { match } = openClubFixture(active)
  assert.equal(match.rotation.active, 0)
  assert.equal(match.rotation.players[1].clubId, 'rowan')
  assert.equal(match.athletes[1].clubId, 'vale')
  const home = [{ athlete: '0-1', kind: 'substitute' }]
  const resolved = basketball.resolveTurn(match, [home, []])
  assert.ok(resolved.events.some(event => event.cue?.type === 'substitution' && event.cue.athletes[0].clubId === 'rowan'))
  const reopened = openClubFixture(reload(saveClubTurn(active, home, resolved.match, undefined, [], resolved.events)))
  assert.deepEqual(reopened.match, resolved.match)
  assert.deepEqual(reopened.history[0].events, resolved.events)
})

function commitBasketball(club, orders = []) {
  const { match } = openClubFixture(club)
  const result = basketball.resolveTurn(match, [orders, []])
  return { club: reload(saveClubTurn(club, orders, result.match, undefined, [], result.events)), ...result }
}

test('a scheduled basketball change carries through save and waits for the real next inbound', () => {
  const initial = reload(beginClubFixture(planRotation(createClub('basketball'), { reserve: 'rowan', slot: 1 })))
  const live = commitBasketball(initial)
  const request = basketball.rotationOrder(live.match)
  assert.equal(request.kind, 'schedule-substitute')
  const waiting = commitBasketball(live.club, [request])
  assert.equal(waiting.match.rotation.requested, true)
  assert.equal(waiting.match.rotation.active, 0)
  assert.equal(waiting.match.rotation.turns[1], 0)
  assert.equal(waiting.match.rotation.orders[0], 0)
  assert.deepEqual(openClubFixture(waiting.club).match, waiting.match)
  const cancellation = basketball.rotationOrder(waiting.match)
  assert.equal(cancellation.kind, 'cancel-substitute')
  let aborted = commitBasketball(waiting.club, [cancellation])
  while (aborted.match.phase !== 'inbound') aborted = commitBasketball(aborted.club)
  assert.equal(aborted.match.rotation.active, 0)

  let expired = waiting
  while (expired.match.phase !== 'inbound') expired = commitBasketball(expired.club)
  assert.equal(expired.match.rotation.active, 1)
  assert.equal(expired.match.rotation.requested, undefined)
  const cue = expired.events.find(event => event.cue?.type === 'substitution').cue
  assert.equal(cue.athletes[0].clubId, 'rowan')
  assert.equal(expired.match.rotation.turns[1], 0, 'the reserve has yet to play')
  const next = commitBasketball(expired.club)
  assert.equal(next.match.rotation.turns[1], 1)
  const legacy = structuredClone(initial)
  delete legacy.pending.start.match.rotation.scheduleVersion
  const oldLive = commitBasketball(reload(legacy))
  assert.equal(basketball.rotationOrder(oldLive.match), undefined)
  assert.throws(() => commitBasketball(oldLive.club, [request]), /command is unavailable/i)
})

test('the chosen hockey line opens with the correct order credit and the coach can call the original line back', () => {
  let club = setDevelopmentGoal(createClub('hockey'), 'rowan', 'stat/hockey/assists')
  assert.equal(developmentPlan(club, 'rowan').fixtures[0].opportunity, 'rotation')
  club = reload(planRotation(club, 1))
  assert.equal(developmentPlan(club, 'rowan').fixtures[0].opportunity, 'starter')
  let active = reload(beginClubFixture(club))
  assert.throws(() => planRotation(active, undefined), /active fixture/)
  const forged = structuredClone(active)
  delete forged.pending.start.openingLine
  assert.throws(() => reload(forged), /current fixture/)
  let match = openClubFixture(active).match
  assert.equal(match.lines[0], 1)
  assert.equal(hockey.athleteById(match, match.holder).clubId, 'rowan')
  assert.equal(hockey.athleteById(match, '0-5').clubId, 'shaw')
  let change
  while (active.pending) {
    const home = match.turn === 1 ? [
      { athlete: '0-5', kind: 'schedule-change' },
      hockey.legalCommands(match, '0-1').find(command => command.kind === 'skate'),
    ] : []
    assert.ok(home.every(Boolean))
    const resolved = hockey.resolveTurn(match, [home, []])
    change ??= resolved.events.find(event => event.cue?.type === 'line-change' && event.cue.team === 0)?.cue
    active = saveClubTurn(active, home, resolved.match, undefined, [], resolved.events)
    match = resolved.match
    if (active.pending && match.turn === 2) assert.deepEqual(openClubFixture(reload(active)).match, match)
  }
  assert.equal(change?.line, 1)
  assert.equal(change?.athletes[0].clubId, 'reed')
  const participants = new Map(reload(active).athleteLog.games[0].map(entry => [entry[0], entry]))
  assert.equal(participants.get('santos')[2], 1)
  assert.equal(participants.get('vale')[2], 0)
  assert.equal(active.rotationPlan, undefined)
  assert.equal(beginClubFixture(active).pending.start.match.lines[0], 0)
})
