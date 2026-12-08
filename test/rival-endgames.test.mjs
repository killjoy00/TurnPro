import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { createClub, readClub } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { basketballRivalPlan, soccerRivalPlan, hockeyRivalPlan, footballRivalPlan, PERSONNEL_POLICY } from '../src/rival-policy.ts'
import { basketballEndgamePlan, soccerEndgamePlan, hockeyEndgamePlan, footballEndgamePlan, ENDGAME_POLICY } from '../src/rival-endgames.ts'

const scenarios = [
  { sport: 'basketball', engine: basketball, make: () => basketball.createScreenDefensePractice('deny'), end: basketball.FULL_TURN_LIMIT,
    earlier: basketballRivalPlan, current: basketballEndgamePlan, lead: 'stay', trail: 'deny' },
  { sport: 'soccer', engine: soccer, make: () => soccer.createMatch(5, 0, 3), end: soccer.TURN_LIMIT,
    earlier: soccerRivalPlan, current: soccerEndgamePlan, lead: 'hold', trail: 'press' },
  { sport: 'hockey', engine: hockey, make: () => hockey.createMatch(5), end: hockey.TURN_LIMIT,
    earlier: hockeyRivalPlan, current: hockeyEndgamePlan, lead: 'guard', trail: 'forecheck' },
  { sport: 'football', engine: football, make: () => football.createMatch(5), end: football.TURN_LIMIT,
    earlier: footballRivalPlan, current: footballEndgamePlan, lead: 'cover-deep', trail: 'blitz' },
]

for (const { sport, engine, make, end, earlier, current, lead, trail } of scenarios) {
  test(`${sport} responds to a late lead and deficit with different legal orders`, () => {
    const match = make()
    const holder = match.athletes.find(player => player.id === match.holder)
    const team = 1 - holder.team
    if (sport === 'football') {
      match.down = 3
      match.sticks = match.yard + 8
    }
    if (sport === 'soccer' || sport === 'hockey') {
      holder.position = { x: 58, y: 24 }
      for (const player of match.athletes.filter(player => player.team === team).slice(1, 5)) {
        player.position = { x: 62 + player.slot, y: 12 + player.slot * 4 }
      }
    }
    match.score[team] = 4
    assert.deepEqual(current(match, team, 'balanced'), earlier(match, team, 'balanced'))
    const leading = { ...match, turn: end - 1 }
    const trailing = { ...leading, score: [...leading.score].reverse() }
    const leadPlan = current(leading, team, 'balanced')
    const trailPlan = current(trailing, team, 'balanced')
    const count = (plan, kind) => plan.filter(order => order.kind === kind).length
    assert.ok(count(leadPlan, lead) > count(trailPlan, lead))
    assert.ok(count(trailPlan, trail) > count(leadPlan, trail))
    for (const [state, plan] of [[leading, leadPlan], [trailing, trailPlan]]) {
      assert.deepEqual(plan, current({ ...state, randomState: 12345 }, team, 'balanced'))
      assert.ok(plan.length <= 3)
      assert.equal(new Set(plan.map(order => order.athlete)).size, plan.length)
      for (const order of plan) assert.ok(engine.legalCommands(state, order.athlete).some(legal => JSON.stringify(legal) === JSON.stringify(order)))
      const orders = team === 0 ? [plan, []] : [[], plan]
      assert.equal(engine.resolveTurn(state, orders).match.turn, end)
    }
  })

  test(`${sport} freezes the endgame policy and reopens older personnel-policy fixtures`, () => {
    for (const policy of [PERSONNEL_POLICY, ENDGAME_POLICY]) {
      const club = beginClubFixture(createClub(sport))
      assert.equal(club.pending.start.opponentPolicy, ENDGAME_POLICY)
      club.pending.start.opponentPolicy = policy
      const { match, opponent, defense, style } = openClubFixture(readClub(JSON.stringify(club)))
      const reply = opponent(match, 1)
      assert.deepEqual(reply, (policy === ENDGAME_POLICY ? current : earlier)(match, 1, defense ?? style))
      const result = engine.resolveTurn(match, [[], reply])
      const saved = readClub(JSON.stringify(saveClubTurn(club, [], result.match, undefined, reply, result.events)))
      assert.equal(saved.pending.start.opponentPolicy, policy)
      const resumed = openClubFixture(saved)
      assert.deepEqual(resumed.match, result.match)
      assert.deepEqual(resumed.history.at(-1).events, result.events)
    }
  })
}

test('basketball runs a real tying catch-and-shoot play at the end of the clock', () => {
  const match = basketball.createScreenDefensePractice('deny')
  match.turn = basketball.FULL_TURN_LIMIT
  match.possessionClock = 1
  match.score = [3, 0]
  basketball.athleteById(match, '1-4').position = { x: 5, y: 70 }
  for (const defender of match.athletes.filter(player => player.team === 0)) defender.position = { x: 44, y: 55 }
  const plan = basketballEndgamePlan(match, 1, 'balanced')
  assert.deepEqual(plan, [{ athlete: match.holder, kind: 'pass', target: '1-4' }, { athlete: '1-4', kind: 'catch-shoot' }])
  const result = basketball.resolveTurn(match, [[], plan])
  assert.deepEqual(result.match.score, [3, 3])
  assert.ok(result.events.some(event => event.cue?.action === 'shot'))
})

test('soccer makes the safer outlet under pressure when defending a lead', () => {
  const match = soccer.createMatch(5, 0, 3)
  match.turn = soccer.TURN_LIMIT
  match.score = [1, 0]
  const holder = soccer.athleteById(match, match.holder)
  holder.position = { x: 38, y: 20 }
  holder.passing = 8
  soccer.athleteById(match, '0-5').position = { x: 35, y: 17 }
  soccer.athleteById(match, '1-3').position = { x: 41, y: 21 }
  for (const rival of match.athletes.filter(player => player.team === 1 && player.slot > 0 && player.id !== '1-3')) {
    rival.position = { x: 54 + rival.slot * 2, y: 36 + rival.slot * 2 }
  }
  const plan = soccerEndgamePlan(match, 0)
  assert.equal(plan.length, 1)
  assert.equal(plan[0].kind, 'pass')
  const regular = soccerRivalPlan(match, 0)
  assert.notEqual(plan[0].target, regular[0].target)
  assert.ok(soccer.previewPass(match, plan[0], plan).chance > soccer.previewPass(match, regular[0], regular).chance)
  assert.equal(soccer.resolveTurn(match, [plan, []]).match.holder, plan[0].target)
})

test('hockey takes a viable shot in the final turn instead of skating out the delay', () => {
  const match = hockey.createMatch(5)
  match.turn = hockey.TURN_LIMIT
  match.score = [0, 1]
  hockey.athleteById(match, match.holder).position = { x: 68, y: 5 }
  assert.equal(hockeyRivalPlan(match, 0)[0].kind, 'carry')
  const plan = hockeyEndgamePlan(match, 0, 'balanced')
  assert.equal(plan[0].kind, 'shoot')
  assert.ok(hockey.resolveTurn(match, [plan, []]).events.some(event => event.cue?.action === 'shot'))
})

test('football can protect a late lead on a running snap and still takes a legal closing field goal', () => {
  const match = football.createMatch(5)
  match.turn = football.TURN_LIMIT
  match.score = [7, 0]
  const plan = footballEndgamePlan(match, 0, 'balanced')
  assert.equal(plan[0].kind, 'inside')
  assert.ok(plan.slice(1).every(order => order.kind === 'run-block'))
  assert.ok(football.finished(football.resolveTurn(match, [plan, []]).match))
  const kick = { ...match, yard: 78, sticks: 82, down: 4, score: [0, 2] }
  assert.equal(footballEndgamePlan(kick, 0, 'balanced')[0].kind, 'field-goal')
})
