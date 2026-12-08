import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as football from '../src/football.ts'
import * as hockey from '../src/hockey.ts'
import * as soccer from '../src/soccer.ts'
import { situationCall } from '../src/match-situations.ts'

test('late shape calls change base assignments while leaving the order budget intact', () => {
  for (const [name, engine, create, end, leadDefense, chaseDefense] of [
    ['basketball', basketball, basketball.createPickAndRollPractice, basketball.FULL_TURN_LIMIT, 'paint', 'perimeter'],
    ['soccer', soccer, soccer.createCrossingPractice, soccer.TURN_LIMIT, 'compact', 'press'],
    ['hockey', hockey, hockey.createRushPractice, hockey.TURN_LIMIT, 'slot', 'forecheck'],
  ]) {
    const match = create()
    assert.equal(situationCall(name, match, end), undefined)
    match.turn = end - 1
    for (const [score, defense] of [[[2, 0], leadDefense], [[0, 2], chaseDefense]]) {
      match.score = score
      const call = situationCall(name, match, end)
      assert.equal(call.kind, 'shape')
      assert.equal(call.tactics.defense, defense)
      const adjusted = engine.setTactics(match, call.tactics)
      const teammates = match.athletes.filter(player => player.team === 0 && player.id !== match.holder)
      assert.ok(teammates.some(player => JSON.stringify(engine.baseAssignment(adjusted, player.id))
        !== JSON.stringify(engine.baseAssignment(match, player.id))), name)
      assert.equal(adjusted.commandLimit, match.commandLimit, name)
      assert.deepEqual(adjusted.score, match.score, name)
      assert.deepEqual(adjusted.athletes, match.athletes, name)
    }
    assert.equal(situationCall(name, { ...match, turn: end + 1 }, end), undefined)
  }
})

test('a one-turn basketball clock changes the attack and leaves the verified defense alone', () => {
  const match = basketball.createMatch(0)
  match.possessionClock = 1
  const result = situationCall('basketball', match, basketball.FULL_TURN_LIMIT)
  assert.deepEqual(result.tactics, { attack: 'spread' })
})

test('football situational calls use the actual down, yards to gain and which unit is on the field', () => {
  const offense = football.createMatch(19, 0)
  const defense = football.createMatch(19, 1)
  for (const match of [offense, defense]) {
    match.down = 3
    match.sticks = match.yard + 1
  }
  const short = situationCall('football', offense, football.TURN_LIMIT)
  assert.equal(short.formation, 'power')
  const tight = football.setFormation(offense, short.formation)
  assert.ok(football.playEstimate(tight, { athlete: tight.holder, kind: 'inside' }, []).yards
    > football.playEstimate(offense, { athlete: offense.holder, kind: 'inside' }, []).yards)
  assert.equal(situationCall('football', defense, football.TURN_LIMIT).scheme, 'box')
  defense.sticks = defense.yard + 9
  assert.equal(situationCall('football', defense, football.TURN_LIMIT).scheme, 'two-high')
  offense.sticks = offense.yard + 9
  assert.equal(situationCall('football', offense, football.TURN_LIMIT).formation, 'spread')
})
