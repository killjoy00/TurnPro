import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import { createClub, readClub } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { OPPONENT_POLICY_V3, OPPONENT_POLICY_V7 } from '../src/fixture-start.ts'
import { distance } from '../src/math.ts'
import { planTurn, planTurnV3 } from '../src/opponent.ts'

for (const { coverage, other, route, slot, hold } of [
  { coverage: 'track-pop', other: 'tag-roll', route: 'pop-screen', slot: 1, hold: /Vale closes on the pop/ },
  { coverage: 'tag-roll', other: 'track-pop', route: 'roll-screen', slot: 4, hold: /Okafor tags the roll/ },
]) {
  test(`basketball AI reads the ${route} and only a defender who reaches the catch can stop the shot`, () => {
    const match = basketball.createScreenDefensePractice(coverage)
    const athlete = `0-${slot}`
    const target = `1-${slot}`
    const reply = { athlete, kind: coverage, target }
    const wrong = { ...reply, kind: other }
    const attacker = basketball.athleteById(match, target)
    const defender = basketball.athleteById(match, athlete)
    const attack = planTurn(match, 1)
    assert.deepEqual(attack, [{ athlete: '1-0', kind: 'pass', target }, { athlete: target, kind: route }])
    assert.ok(planTurn(match, 0).some(order => order.kind === coverage && order.target === target))
    assert.deepEqual(planTurn(match, 0), planTurn({ ...match, randomState: 413 }, 0))
    assert.ok(distance(basketball.screenCoverageTarget(match, reply), basketball.screenCoverageTarget(match, wrong)) > 9)

    const stopped = basketball.resolveTurn(match, [[reply], attack])
    const caught = stopped.events.findIndex(event => event.cue?.action === 'pass')
    assert.ok(caught > stopped.events.findIndex(event => event.cue?.type === 'contact'))
    assert.ok(stopped.events.findIndex(event => hold.test(event.text)) > caught)
    assert.deepEqual(stopped.events.find(event => hold.test(event.text)).cue, {
      type: 'screen-coverage', route: route === 'pop-screen' ? 'pop' : 'roll', defender: athlete, receiver: target,
    })
    assert.ok(!stopped.events.some(event => event.cue?.action === 'shot'))
    assert.equal(stopped.match.holder, target)
    assert.equal(basketball.athleteById(stopped.match, athlete).stamina, defender.stamina - basketball.ACTIONS[coverage].stamina)

    const wrongRead = basketball.resolveTurn(match, [[wrong], attack])
    assert.ok(wrongRead.events.some(event => event.cue?.action === 'shot'))
    const late = structuredClone(match)
    basketball.athleteById(late, athlete).position = { x: 28, y: 59 }
    const lateRead = basketball.resolveTurn(late, [[reply], attack])
    assert.ok(lateRead.events.some(event => /falls short/.test(event.text)))
    assert.ok(lateRead.events.some(event => event.cue?.action === 'shot'))

    const frozen = basketball.resolveTurn(match, [[{ ...reply, athlete: '0-0' }], attack])
    assert.ok(frozen.events.some(event => /is screened before reaching/.test(event.text)))
    assert.ok(frozen.events.some(event => event.cue?.action === 'shot'))
    assert.ok(!basketball.legalCommands(match, attacker.id).some(order => order.kind === coverage))
    assert.ok(!basketball.legalCommands({ ...match, rulesVersion: basketball.FULL_COURT_RULES_VERSION }, athlete)
      .some(order => order.kind === coverage))
  })
}

test('full-court AI runs both screens in possessions played from the opening inbound', () => {
  for (const [seed, turn, route, outcome] of [
    [2, 10, 'pop-screen', /catches on the pop and shoots/],
    [7, 15, 'roll-screen', /tags the roll/],
  ]) {
    let match = basketball.createMatch(seed)
    const plans = () => [planTurn(match, 0), planTurn(match, 1)]
    while (match.turn < turn) match = basketball.resolveTurn(match, plans()).match
    assert.equal(match.phase, 'half-court')
    const orders = plans()
    assert.ok(orders[basketball.possessionTeam(match)].some(order => order.kind === route))
    const result = basketball.resolveTurn(match, orders)
    assert.ok(result.events.some(event => outcome.test(event.text)))
    assert.equal(result.match.athletes.length, 10)
  }
})

test('older full-court club fixtures keep their original AI, turns, and rotation through a reload', () => {
  for (const [rules, policy, plan] of [
    [basketball.FULL_COURT_RULES_VERSION, OPPONENT_POLICY_V3, planTurnV3],
    [basketball.RULES_VERSION, OPPONENT_POLICY_V7, planTurn],
  ]) {
    let club = beginClubFixture(createClub('basketball'), undefined, { slot: 1, reserve: 'rowan' })
    club.pending.rules = rules
    club.pending.start.match.rulesVersion = rules
    club.pending.start.opponentPolicy = policy
    delete club.pending.start.match.rotation.scheduleVersion
    let playedNewCoverage = false
    for (let index = 0; index < 12; index++) {
      const { match, opponent, defense } = openClubFixture(club)
      const home = index === 0 ? [{ athlete: '0-1', kind: 'substitute' }] : plan(match, 0)
      const away = plan(match, 1, defense)
      assert.deepEqual(opponent(match, 1), away)
      const result = basketball.resolveTurn(match, [home, away])
      club = readClub(JSON.stringify(saveClubTurn(club, home, result.match, undefined, away, result.events)))
      const resumed = openClubFixture(club)
      playedNewCoverage ||= club.pending.turns.at(-1).some(order => order.kind === 'track-pop' || order.kind === 'tag-roll')
      assert.deepEqual(resumed.match, result.match)
      assert.deepEqual(resumed.history.at(-1).events, result.events)
      assert.deepEqual(resumed.opponentPlans.at(-1), away)
    }
    assert.equal(playedNewCoverage, policy === OPPONENT_POLICY_V7)
    assert.equal(club.pending.start.opponentPolicy, policy)
  }
})
