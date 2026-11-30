import assert from 'node:assert/strict'
import test from 'node:test'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { planTurn as soccerAI } from '../src/soccer-opponent.ts'
import { planTurn as hockeyAI } from '../src/hockey-opponent.ts'
import { planTurn as footballAI } from '../src/football-opponent.ts'

const displayAthlete = ({ id, team, name, number, role, position }) => ({ id, team, name, number, role, position })

function verifyTrace(start, result, seen) {
  const players = new Map(start.athletes.map(athlete => [athlete.id, displayAthlete(athlete)]))
  let holder = start.holder
  let ball = players.get(holder).position
  const score = [...start.score]
  const applyMove = ({ athlete, from, to }) => {
    const player = players.get(athlete)
    assert.deepEqual(player.position, from, `move for ${athlete} lost continuity`)
    player.position = to
    if (athlete === holder) ball = to
  }
  for (const event of result.events) {
    if (event.kind === 'score') {
      assert.ok([1, 2, 3, 7].includes(event.points))
      score[event.team] += event.points
      seen.add(`score-${event.points}`)
    }
    const cue = event.cue
    if (!cue) continue
    seen.add(cue.type)
    if (cue.type === 'move' || cue.type === 'reset') {
      cue.moves.forEach(applyMove)
      if (cue.type === 'reset') {
        seen.add(cue.reason)
        holder = cue.holder
        ball = players.get(holder).position
      }
    }
    if (cue.type === 'ball') {
      seen.add(cue.action)
      assert.deepEqual(ball, cue.from, `${cue.action} did not start where the previous action ended`)
      if (cue.receive) {
        assert.equal(cue.receive.athlete, cue.holder)
        assert.deepEqual(cue.receive.to, cue.to)
        if (cue.action === 'carry' && cue.via) {
          assert.deepEqual(cue.via, cue.receive.from, 'handoff must meet the runner before the run')
        }
        applyMove(cue.receive)
        seen.add('reception-move')
      }
      if (cue.via) seen.add(`${cue.action}-via`)
      holder = cue.holder
      ball = cue.to
      if (holder) assert.deepEqual(players.get(holder).position, ball, 'ball must land at the holder')
    }
    if (cue.type === 'line-change') {
      seen.add(`line-${cue.line}`)
      assert.equal(cue.athletes.length, 5)
      assert.equal(new Set(cue.athletes.map(athlete => athlete.id)).size, 5)
      for (const athlete of cue.athletes) {
        const outgoing = players.get(athlete.id)
        assert.equal(outgoing.team, cue.team)
        assert.equal(athlete.team, cue.team)
        assert.notEqual(athlete.number, outgoing.number)
        assert.deepEqual(athlete.position, outgoing.position)
        assert.notEqual(athlete.id, holder)
        players.set(athlete.id, displayAthlete(athlete))
      }
    }
    if (cue.type === 'formation') {
      assert.equal(cue.athletes.length, 22)
      assert.equal(new Set(cue.athletes.map(athlete => athlete.id)).size, 22)
      seen.add(cue.reason)
      if (cue.holder.slice(0, 1) !== start.holder.slice(0, 1)) seen.add('change-of-unit')
      players.clear()
      for (const athlete of cue.athletes) players.set(athlete.id, displayAthlete(athlete))
      holder = cue.holder
      ball = players.get(holder).position
    }
  }
  assert.deepEqual([...players.values()], result.match.athletes.map(displayAthlete))
  assert.equal(holder, result.match.holder)
  assert.deepEqual(ball, players.get(holder).position)
  assert.deepEqual(score, result.match.score)
}

const specs = [
  { name: 'soccer', engine: soccer, plan: soccerAI, required: [
    'move', 'pass', 'reception-move', 'interception', 'score-1', 'goal-kick', 'kickoff', 'halftime',
  ] },
  { name: 'hockey', engine: hockey, plan: hockeyAI, required: [
    'move', 'pass', 'interception', 'score-1', 'rebound-via', 'faceoff', 'period', 'line-change',
  ] },
  { name: 'football', engine: football, plan: footballAI, required: [
    'carry-via', 'pass', 'interception', 'kick', 'reception-move', 'score-3', 'score-7', 'formation',
      'next-snap', 'halftime', 'change-of-unit', 'final',
  ] },
]

for (const { name, engine, plan, required } of specs) {
  test(`${name} replays reconstruct players, live ball, possession and score over seeded full matches`, () => {
    const seen = new Set()
    for (let seed = 0; seed < 40; seed++) {
      let match = name === 'soccer' ? engine.createMatch(seed, seed % 2, seed % 4 < 2 ? 3 : 4)
        : engine.createMatch(seed, seed % 2)
      if (name === 'football' && seed < 2) {
        match.yard = 85
        match.sticks = 90
        match.down = 4
        match.turn = engine.TURN_LIMIT
      }
      while (!engine.finished(match)) {
        const orders = [plan(match, 0), plan(match, 1)]
        const result = engine.resolveTurn(match, orders)
        try {
          verifyTrace(match, result, seen)
        } catch (error) {
          error.message += ` · ${name} seed ${seed}, play ${match.turn}`
          throw error
        }
        match = result.match
      }
    }
    for (const cue of required) {
      assert.ok(seen.has(cue), `missing ${name} coverage for ${cue}`)
    }
  })
}

test('a successful bank outlet and a change of line retain explicit puck and roster endpoints', () => {
  const drill = hockey.createBreakoutPractice()
  const bank = hockey.resolveTurn(drill, [[{ athlete: '0-3', kind: 'wall-outlet', target: '0-1' },
    { athlete: '0-1', kind: 'show-outlet' }], []])
  const seen = new Set()
  verifyTrace(drill, bank, seen)
  assert.ok(seen.has('pass-via'))

  const start = hockey.createMatch(4, 1)
  const rotation = hockey.resolveTurn(start, [[{ athlete: '0-5', kind: 'change' }], []])
  verifyTrace(start, rotation, seen)
  assert.ok(seen.has('line-2'))
  assert.equal(rotation.match.holder, start.holder)
  assert.equal(rotation.match.athletes[0].name, 'Rowan')
  assert.equal(rotation.match.athletes[5].name, start.athletes[5].name)
})
