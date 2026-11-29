import assert from 'node:assert/strict'
import test from 'node:test'
import * as game from '../src/basketball.ts'
import { planTurn } from '../src/opponent.ts'
import { createClub, readClub, startFixture } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn, upgradeClubFixture } from '../src/club-fixture.ts'

function play(match, orders, defense = planTurn(match, 1)) {
  return game.resolveTurn(match, [orders, defense])
}

function drive(athlete, target) {
  return target ? { athlete, kind: 'drive', target } : { athlete, kind: 'drive' }
}

test('full-court opening crosses midcourt visibly in three drives and hidden pressure can stop the middle lane', () => {
  for (const seed of [2, 2026]) {
    let match = game.createMatch(seed)
    assert.deepEqual(game.FULL_COURT, { width: 50, length: 94 })
    assert.equal(match.athletes.length, 10)
    assert.equal(match.phase, 'inbound')
    assert.equal(game.athleteById(match, '0-0').position.y, 77)
    const blocked = play(match, [drive('0-0', 'middle')])
    const stop = blocked.events.find(event => event.drive)
    assert.equal(stop.drive.blocker, '1-0')
    assert.equal(stop.drive.distance, 0)
    assert.equal(stop.drive.stamina, 6)
    assert.equal(blocked.match.holder, '0-0')
    assert.match(stop.text, /Drive stopped by Quinn/)
    const projected = game.previewDrive(match, drive('0-0', 'right'))
    assert.ok(projected.distance > 16)
    assert.deepEqual(projected, game.previewDrive({ ...match, randomState: seed + 1 }, drive('0-0', 'right')))
    for (let turn = 1; turn <= 3; turn++) {
      const start = game.athleteById(match, '0-0')
      const result = play(match, [drive('0-0')])
      const route = result.events.find(event => event.drive).drive
      assert.equal(result.match.holder, '0-0')
      assert.deepEqual(route.path[0], start.position)
      assert.deepEqual(route.path.at(-1), game.athleteById(result.match, '0-0').position)
      assert.ok(route.distance > 10)
      assert.ok(route.path.at(-1).y < start.position.y)
      assert.equal(result.events.filter(event => event.cue?.type === 'inbound').length, turn === 1 ? 1 : 0)
      match = result.match
    }
    assert.equal(match.phase, 'half-court')
    assert.equal(match.possessionClock, 2)
  }
})

test('a basket creates a baseline inbound and reverses the full-court attack direction', () => {
  const match = game.createKickOutPractice(0)
  game.athleteById(match, '0-0').position = { x: 25, y: 6 }
  const scored = play(match, [{ athlete: '0-0', kind: 'shoot' }], [])
  const goal = scored.events.find(event => event.kind === 'score')
  const restart = scored.events.find(event => event.kind === 'restart')
  assert.deepEqual(goal.cue.to, game.attackingBasket(match, 0))
  assert.deepEqual(scored.match.score, [2, 0])
  assert.equal(scored.match.phase, 'inbound')
  assert.equal(scored.match.possessionClock, game.POSSESSION_TURNS)
  assert.equal(restart.cue.deadBall, true)
  assert.equal(restart.cue.moves.length, 1)
  assert.deepEqual(restart.cue.from, { x: 25, y: 0 })
  const carrier = game.athleteById(scored.match, scored.match.holder)
  assert.equal(carrier.team, 1)
  assert.equal(carrier.position.y, 4)
  assert.deepEqual(game.attackingBasket(scored.match, 1), { x: 25, y: 89 })
  const advanced = game.resolveTurn(scored.match, [[], [drive(carrier.id)]])
  assert.ok(advanced.events.find(event => event.drive).drive.path.at(-1).y > carrier.position.y)
  assert.deepEqual(advanced.events.find(event => event.cue?.type === 'inbound').cue.from, restart.cue.from)
})

test('live changes preserve player coordinates, while period, backcourt, out and clock stoppages use inbounds', () => {
  const observed = new Set()
  for (let seed = 0; seed < 28; seed++) {
    let match = game.createMatch(seed, seed % 2)
    while (!game.finished(match)) {
      const orders = [planTurn(match, 0), planTurn(match, 1, 'pressure')]
      const result = game.resolveTurn(match, orders)
      assert.deepEqual(game.resolveTurn(JSON.parse(JSON.stringify(match)), orders), result)
      const positions = new Map(match.athletes.map(athlete => [athlete.id, athlete.position]))
      let holder = match.holder
      for (const event of result.events) {
        const cue = event.cue
        assert.notEqual(cue?.type, 'reset')
        if (cue?.type === 'move' || cue?.type === 'inbound') {
          for (const { athlete, from, to } of cue.moves) {
            assert.deepEqual(positions.get(athlete), from)
            positions.set(athlete, to)
          }
        }
        if (cue?.type === 'drive') {
          assert.equal(cue.result.athlete, holder)
          assert.deepEqual(cue.result.path[0], positions.get(holder))
          positions.set(holder, cue.result.path.at(-1))
        }
        if (cue?.type === 'inbound' || (cue?.type === 'ball' && cue.holder)) holder = cue.holder
        if ((event.kind === 'rebound' && !event.offensive) || ['interception', 'strip'].includes(cue?.action)) {
          observed.add(event.kind === 'rebound' ? 'defensive rebound' : cue.action)
        }
        if (event.kind === 'score') observed.add(`basket-${cue.to.y}`)
        if (event.kind === 'restart' && /first period/.test(event.text)) observed.add('period')
      }
      assert.deepEqual(result.match.athletes.map(athlete => athlete.position), [...positions.values()])
      assert.equal(result.match.holder, holder)
      for (const player of result.match.athletes) assert.ok(player.position.y >= 0 && player.position.y <= 94)
      match = result.match
    }
    assert.equal(match.turn, game.FULL_TURN_LIMIT + 1)
  }
  for (const event of ['defensive rebound', 'interception', 'strip', 'basket-5', 'basket-89', 'period']) {
    assert.ok(observed.has(event), event)
  }

  const over = game.createKickOutPractice(0)
  game.athleteById(over, '0-1').position = { x: 8, y: 66 }
  const pass = { athlete: '0-0', kind: 'pass', target: '0-1' }
  const foul = play(over, [pass], [])
  assert.match(foul.events.find(event => event.kind === 'restart').text, /Backcourt violation/)
  let expired = play({ ...game.createMatch(0), possessionClock: 1 }, [], [])
  assert.match(expired.events.at(-1).text, /Possession clock expired/)
  assert.equal(expired.match.phase, 'inbound')

  for (let seed = 1; seed < 120 && !observed.has('out'); seed++) {
    const match = game.createMatch(seed)
    const attempt = play(match, [{ athlete: '0-0', kind: 'pass', target: '0-1' }], [])
    if (!attempt.events.some(event => /Pass out of bounds/.test(event.text))) continue
    assert.equal(attempt.match.phase, 'inbound')
    observed.add('out')
  }
  assert.ok(observed.has('out'))
})

test('lead passes meet a running athlete and both full and legacy club fixtures resume their recorded rules', () => {
  const club = beginClubFixture(createClub('basketball'))
  const open = openClubFixture(club)
  const lead = { athlete: '0-0', kind: 'lead', target: '0-2' }
  const run = { athlete: '0-2', kind: 'cut', target: 1 }
  assert.ok(game.legalCommands(open.match, '0-0').some(order => order.kind === 'lead' && order.target === '0-2'))
  const delivered = play(open.match, [lead, run], [])
  const arrival = delivered.events.find(event => event.cue?.type === 'ball' && event.cue.holder === '0-2')
  assert.ok(arrival, delivered.events.map(event => event.text).join('\n'))
  assert.notDeepEqual(arrival.cue.to, game.athleteById(open.match, '0-2').position)
  let saved = readClub(JSON.stringify(saveClubTurn(club, [lead, run], delivered.match, undefined, [])))
  assert.deepEqual(openClubFixture(saved).match, delivered.match)
  for (let turn = 2; turn < game.FULL_TURN_LIMIT; turn++) {
    const live = openClubFixture(saved).match
    const result = play(live, [], [])
    saved = readClub(JSON.stringify(saveClubTurn(saved, [], result.match, undefined, [])))
  }
  assert.equal(openClubFixture(saved).match.turn, game.FULL_TURN_LIMIT)

  for (const rules of [game.PREVIOUS_RULES_VERSION, game.LANE_RULES_VERSION]) {
    const old = upgradeClubFixture(startFixture(createClub('basketball'), rules))
    const live = openClubFixture(old)
    const result = play(live.match, [drive('0-0')], live.opponent(live.match, 1))
    const compatible = readClub(JSON.stringify(saveClubTurn(old, [drive('0-0')], result.match, undefined, live.opponent(live.match, 1))))
    assert.equal(game.matchTurnLimit(rules), 12)
    assert.deepEqual(openClubFixture(compatible).match, result.match)
    assert.equal(openClubFixture(compatible).match.rulesVersion, rules)
  }
})
