import assert from 'node:assert/strict'
import test from 'node:test'
import * as soccer from '../src/soccer.ts'
import { createClub, readClub } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { OPPONENT_POLICY_V5, OPPONENT_POLICY_V8 } from '../src/fixture-start.ts'
import { planTurn, planTurnV5 } from '../src/soccer-opponent.ts'

test('near and far post runs lead to distinct catches, and the defense can protect one of them', () => {
  const match = soccer.createBoxCrossPractice()
  const cross = { athlete: '0-8', kind: 'cross', target: '0-9' }
  const near = { athlete: cross.target, kind: 'box-run', target: 0 }
  const far = { ...near, target: 1 }
  const defense = planTurn(match, 1)
  assert.ok(defense.some(order => order.kind === 'mark-runner' && order.target === cross.target))
  assert.deepEqual(defense, planTurn({ ...match, randomState: 12 }, 1))
  const nearCatch = soccer.previewPass(match, cross, [near]).destination
  const farCatch = soccer.previewPass(match, cross, [far]).destination
  assert.ok(nearCatch.y < 34 && farCatch.y > 34)
  const free = soccer.resolveTurn(match, [[cross, near], defense])
  const flight = free.events.find(event => event.cue?.delivery === 'cross')
  assert.deepEqual(flight.cue.to, nearCatch)
  assert.ok(free.events.some(event => event.cue?.firstTime && event.cue.action === 'shot'))
  const marked = soccer.resolveTurn(match, [[cross, far], defense])
  assert.deepEqual(marked.events.find(event => event.cue?.delivery === 'cross').cue.to, farCatch)
  assert.ok(marked.events.some(event => event.cue?.type === 'box-coverage'))
  assert.ok(!marked.events.some(event => event.cue?.action === 'shot'))
  assert.equal(marked.match.holder, cross.target)
})

test('a byline cutback can produce a first-time shot, a simple reception, or a retained ball', () => {
  const match = soccer.createBylinePractice()
  const serve = { athlete: '0-8', kind: 'cutback', target: '0-9' }
  const run = { athlete: serve.target, kind: 'box-run', target: 2 }
  const defense = planTurn(match, 1)
  assert.ok(planTurn(match, 0).some(order => order.kind === 'cutback'))
  assert.ok(soccer.previewPass(match, serve, [run]).matched)
  const correct = soccer.resolveTurn(match, [[serve, run], defense])
  assert.ok(correct.events.some(event => /meets the cutback and shoots first time/.test(event.text)))
  assert.ok(correct.events.some(event => event.cue?.firstTime))
  const ordinary = soccer.resolveTurn(match, [[serve, { ...run, target: 0 }], defense])
  assert.equal(ordinary.match.holder, serve.target)
  assert.ok(!ordinary.events.some(event => event.cue?.action === 'shot'))
  const wrong = { ...run, target: 1 }
  assert.equal(soccer.previewPass(match, serve, [wrong]).available, false)
  const hold = soccer.resolveTurn(match, [[serve, wrong], defense])
  assert.equal(hold.match.holder, serve.athlete)
  assert.ok(hold.events.some(event => /does not reach the cutback lane/.test(event.text)))
  assert.ok(!hold.events.some(event => event.cue?.action === 'pass'))
})

test('a third order lets a trailing runner finish an overlap cutback', () => {
  const match = soccer.createOverlapPractice()
  const orders = [
    { athlete: '0-8', kind: 'pass', target: '0-1' },
    { athlete: '0-1', kind: 'overlap', target: '0-6' },
    { athlete: '0-6', kind: 'box-run', target: 2 },
  ]
  const turn = soccer.resolveTurn(match, [orders, []])
  const passes = turn.events.filter(event => event.cue?.action === 'pass')
  assert.equal(passes.length, 2)
  assert.deepEqual(passes[0].cue.to, passes[1].cue.from)
  assert.ok(turn.events.some(event => /Reed meets the cutback and shoots first time/.test(event.text)))
  assert.ok(!soccer.resolveTurn(match, [orders.slice(0, 2), []]).events.some(event => event.cue?.firstTime))
})

test('11-a-side rivals deliver and defend box runs from kickoff in both halves', () => {
  for (const [seed, turn, expected] of [
    [77, 4, /meets the cross and shoots first time/],
    [0, 13, /gets goal-side of/],
    [7, 13, /finds .* with a cutback/],
  ]) {
    let match = soccer.createMatch(seed, seed % 2, 3, ['balanced', 'compact', 'press'][seed % 3])
    const plans = () => [planTurn(match, 0), planTurn(match, 1)]
    while (match.turn < turn) match = soccer.resolveTurn(match, plans()).match
    const resolved = soccer.resolveTurn(match, plans())
    assert.ok(resolved.events.some(event => expected.test(event.text)), `Seed ${seed}`)
    assert.equal(resolved.match.athletes.length, 22)
  }
})

test('a soccer fixture resumes under its saved rules and opponent policy', () => {
  for (const [rules, policy, plan] of [
    [soccer.OVERLAP_RULES_VERSION, OPPONENT_POLICY_V5, planTurnV5],
    [soccer.RULES_VERSION, OPPONENT_POLICY_V8, planTurn],
  ]) {
    let club = beginClubFixture(createClub('soccer'))
    club.pending.rules = rules
    club.pending.start.match.rulesVersion = rules
    club.pending.start.opponentPolicy = policy
    for (let turn = 1; turn <= 14; turn++) {
      const session = openClubFixture(club)
      const away = session.opponent(session.match, 1)
      assert.deepEqual(away, plan(session.match, 1))
      const home = plan(session.match, 0)
      const next = soccer.resolveTurn(session.match, [home, away])
      club = readClub(JSON.stringify(saveClubTurn(club, home, next.match, undefined, away, next.events)))
      const resumed = openClubFixture(club)
      assert.deepEqual(resumed.match, next.match)
      assert.deepEqual(resumed.history.at(-1).events, next.events)
      assert.deepEqual(resumed.opponentPlans.at(-1), away)
    }
    assert.equal(club.pending.start.opponentPolicy, policy)
  }
})
