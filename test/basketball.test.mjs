import assert from 'node:assert/strict'
import test from 'node:test'
import {
  athleteById, createHalfCourtMatch as createMatch, finished, legalCommands, possessionTeam, PREVIOUS_RULES_VERSION, previewDrive, resolveTurn, TURN_LIMIT,
} from '../src/basketball.ts'
import { distance } from '../src/math.ts'
import { planTurn } from '../src/opponent.ts'

function command(match, athlete, kind, target) {
  const result = legalCommands(match, athlete).find(action => action.kind === kind && action.target === target)
  assert.ok(result, `Expected a legal ${kind} for ${athlete}`)
  return result
}

test('both full lineups act within the same three-command rules', () => {
  const match = createMatch(2026)
  assert.equal(match.athletes.filter(athlete => athlete.team === 0).length, 5)
  assert.equal(match.athletes.filter(athlete => athlete.team === 1).length, 5)
  const drive = command(match, '0-0', 'drive')
  assert.throws(() => resolveTurn(match, [[drive, drive], []]), /one command/)
  assert.throws(() => resolveTurn(match, [[], [drive]]), /unavailable/)
  assert.throws(() => resolveTurn(match, [[{ athlete: '0-1', kind: 'shoot' }], []]), /unavailable/)
  assert.throws(() => resolveTurn(match, [[{ athlete: '0-0', kind: 'pass', target: '1-1' }], []]), /unavailable/)
  assert.throws(() => resolveTurn(match, [[drive, ...[1, 2, 3].map(slot =>
    command(match, `0-${slot}`, 'cut', 0))], []]), /up to three/)
})

test('an off-ball screen enables a drive and both plans turn into one event log', () => {
  const match = createMatch(2026)
  athleteById(match, '1-0').position = { x: 22, y: 26 }
  athleteById(match, '0-4').position = { x: 18, y: 29 }
  const drive = command(match, '0-0', 'drive', 'middle')
  const screen = command(match, '0-4', 'screen')
  const defense = [command(match, '1-0', 'mark', '0-0')]
  const { match: next, events } = resolveTurn(match, [[drive, screen], defense])
  assert.deepEqual(events.slice(0, 2).map(event => event.kind), ['plan', 'plan'])
  const contact = events.findIndex(event => event.cue?.type === 'contact')
  const run = events.findIndex(event => /Reed drives/.test(event.text))
  assert.ok(contact > 1 && run > contact)
  assert.match(events[contact].text, /Okafor screens Quinn/)
  assert.deepEqual(events[contact].cue, { type: 'contact', athlete: '0-4', opponent: '1-0' })
  const initialPosition = athleteById(match, '0-0').position
  const withScreen = distance(initialPosition, athleteById(next, '0-0').position)
  const withoutScreen = resolveTurn(match, [[drive], defense])
  const blocked = withoutScreen.events.find(event => event.drive).drive
  assert.ok(withScreen > 5)
  assert.deepEqual(athleteById(withoutScreen.match, '0-0').position, initialPosition)
  assert.equal(blocked.blocker, '1-0')
  assert.equal(blocked.stamina, 6)
  assert.ok(previewDrive(match, drive, [screen]).distance > previewDrive(match, drive).distance)
  assert.equal(athleteById(next, '0-0').stamina, 86)
  assert.equal(athleteById(next, '0-4').stamina, 92)
  assert.equal(athleteById(match, '0-0').stamina, 100)
  const following = resolveTurn(next, [[], []]).match
  assert.equal(athleteById(following, '0-0').stamina, 92)
})

test('cuts change the receiving position before passes resolve', () => {
  const match = createMatch(2026)
  const pass = command(match, '0-0', 'pass', '0-1')
  const cut = command(match, '0-1', 'cut', 0)
  const { match: next, events } = resolveTurn(match, [[pass, cut], []])
  const move = events.findIndex(event => /Vale cuts/.test(event.text))
  const ball = events.findIndex(event => event.kind === 'ball' || event.kind === 'turnover')
  assert.ok(move >= 0 && move < ball)
  assert.ok(events.some(event => /completion/.test(event.text)))
  assert.equal(next.turn, 2)
})

test('shots score two or three, misses find a rebounder, and made baskets switch possession', () => {
  let madeTwo = false
  let madeThree = false
  let missed = false
  for (let seed = 0; seed < 32; seed += 1) {
    for (const holder of ['0-0', '0-3']) {
      const match = createMatch(seed)
      match.holder = holder
      const result = resolveTurn(match, [[command(match, holder, 'shoot')], []])
      if (result.events.some(event => event.kind === 'score')) {
        assert.equal(possessionTeam(result.match), 1)
        assert.equal(result.match.score[0], holder === '0-0' ? 3 : 2)
        madeTwo ||= holder === '0-3'
        madeThree ||= holder === '0-0'
      } else {
        assert.ok(result.events.some(event => event.kind === 'rebound'))
        assert.deepEqual(result.match.score, [0, 0])
        missed = true
      }
    }
  }
  assert.ok(madeTwo && madeThree && missed)
})

test('serialized seeded matches replay identically through the final turn', () => {
  for (let seed = 0; seed < 32; seed += 1) {
    let match = createMatch(seed, seed % 2)
    let replay = JSON.parse(JSON.stringify(match))
    for (let turn = 1; turn <= TURN_LIMIT; turn += 1) {
      const plans = [planTurn(match, 0), planTurn(match, 1, 'pressure')]
      const resolution = resolveTurn(match, plans)
      const fromSerialization = resolveTurn(replay, structuredClone(plans))
      assert.deepEqual(resolution, fromSerialization)
      const positions = new Map(match.athletes.map(athlete => [athlete.id, athlete.position]))
      let holder = match.holder
      for (const { cue } of resolution.events) {
        if (cue?.type === 'move' || cue?.type === 'reset') {
          for (const { athlete, from, to } of cue.moves) {
            assert.deepEqual(from, positions.get(athlete))
            positions.set(athlete, to)
          }
        }
        if (cue?.type === 'drive') {
          assert.deepEqual(cue.result.path[0], positions.get(cue.result.athlete))
          assert.equal(holder, cue.result.athlete)
          positions.set(cue.result.athlete, cue.result.path.at(-1))
        }
        if (cue?.type === 'reset') holder = cue.holder
        if (cue?.type === 'ball' && cue.holder) {
          holder = cue.holder
          assert.deepEqual(cue.to, positions.get(holder))
        }
      }
      assert.deepEqual(resolution.match.athletes.map(athlete => athlete.position), [...positions.values()])
      assert.equal(holder, resolution.match.holder)
      assert.equal(resolution.events.some(event => event.kind === 'finish'), turn === TURN_LIMIT)
      match = resolution.match
      replay = JSON.parse(JSON.stringify(fromSerialization.match))
      assert.equal(match.athletes.length, 10)
      assert.ok(match.athletes.every(athlete => athlete.stamina >= 0 && athlete.stamina <= 100))
      assert.ok(match.athletes.some(athlete => athlete.id === match.holder))
    }
    assert.ok(finished(match))
    assert.throws(() => resolveTurn(match, [[], []]), /match is over/)
  }
})

test('a drive can finish, or kick out when a shooter’s defender helps', () => {
  const close = createMatch(2026)
  athleteById(close, '0-0').position = { x: 25, y: 17 }
  const finish = resolveTurn(close, [[command(close, '0-0', 'finish')], []])
  assert.equal(finish.match.score[0], 2)
  assert.ok(finish.events.some(event => event.kind === 'movement' && event.text.includes('drives')))

  const match = createMatch(2026)
  const attack = [command(match, '0-0', 'kickout', '0-1'), command(match, '0-4', 'screen')]
  const help = resolveTurn(match, [attack, [command(match, '1-1', 'help')]])
  const stay = resolveTurn(match, [attack, [command(match, '1-1', 'stay')]])
  assert.equal(help.match.holder, '0-1')
  assert.ok(help.events.some(event => /Park leaves Vale to help/.test(event.text)))
  assert.ok(help.events.some(event => /kicks out to Vale for an open look/.test(event.text)))
  assert.ok(stay.events.some(event => /shooter covered|intercepts/.test(event.text)))
  const threeOrders = resolveTurn(match, [
    [...attack, command(match, '0-1', 'catch-shoot')], [command(match, '1-1', 'help')],
  ])
  assert.ok(threeOrders.events.some(event => event.text === 'Vale catches and shoots.'))
  assert.ok(threeOrders.events.some(event => /Vale (scores|misses)/.test(event.text)))


  const switched = resolveTurn(match, [
    [command(match, '0-0', 'drive'), command(match, '0-4', 'screen')], [command(match, '1-4', 'switch')],
  ])
  assert.ok(switched.events.some(event => /Grant switches onto Reed. Quinn picks up Okafor/.test(event.text)))
})

test('the AI leaves its catch-and-shoot receiver free of another order', () => {
  let match = { ...createMatch(36), rulesVersion: PREVIOUS_RULES_VERSION }
  while (match.turn < TURN_LIMIT) {
    match = resolveTurn(match, [planTurn(match, 0), planTurn(match, 1, 'pressure')]).match
  }
  const attack = planTurn(match, 0)
  assert.ok(attack.some(command => command.kind === 'kickout' && command.target === '0-1'))
  assert.deepEqual(attack.filter(command => command.athlete === '0-1'), [{ athlete: '0-1', kind: 'catch-shoot' }])
  assert.doesNotThrow(() => resolveTurn(match, [attack, planTurn(match, 1, 'pressure')]))
})


test('the original three-drive stall remains reproducible for saved v2 fixtures and clears in new matches', () => {
  for (const seed of [2, 2026]) {
    let old = { ...createMatch(seed), rulesVersion: PREVIOUS_RULES_VERSION }
    let current = createMatch(seed)
    for (let turn = 1; turn <= 3; turn++) {
      const run = { athlete: '0-0', kind: 'drive' }
      const before = athleteById(current, '0-0').position
      const oldResult = resolveTurn(old, [[run], planTurn(old, 1)])
      const newResult = resolveTurn(current, [[run], planTurn(current, 1)])
      const outcome = newResult.events.find(event => event.drive).drive
      assert.equal(oldResult.match.holder, '0-0')
      assert.equal(newResult.match.holder, '0-0')
      assert.deepEqual(athleteById(oldResult.match, '0-0').position, { x: 25, y: 33 })
      assert.match(oldResult.events.find(event => event.kind === 'movement' && /crowded/.test(event.text)).text, /Reed/)
      assert.deepEqual(outcome.path[0], before)
      assert.notDeepEqual(outcome.path.at(-1), before)
      assert.ok(outcome.distance > 5)
      assert.equal(athleteById(oldResult.match, '0-0').stamina, 100 - 14 * turn)
      assert.equal(athleteById(newResult.match, '0-0').stamina, athleteById(current, '0-0').stamina - outcome.stamina)
      assert.deepEqual(oldResult.events[0].cue.commands, [run])
      assert.deepEqual(newResult.events[1].cue.commands, planTurn(current, 1))
      old = oldResult.match
      current = newResult.match
    }
  }
})

test('three explicit lanes respect space, fatigue and the hidden defender', () => {
  const m = createMatch(2026)
  const run = lane => command(m, '0-0', 'drive', lane)
  const defense = planTurn(m, 1)
  const blocked = resolveTurn(m, [[run('middle')], defense])
  assert.equal(blocked.match.holder, '0-0')
  assert.deepEqual(blocked.events.find(event => event.drive).drive.path, [{ x: 25, y: 33 }])
  assert.match(blocked.events.find(event => event.drive).text, /Drive stopped by Quinn · 0 ft traveled · −6 STA/)
  assert.equal(athleteById(blocked.match, '0-0').stamina, 94)
  const [left, right] = ['left', 'right'].map(lane => resolveTurn(m, [[run(lane)], defense]).events.find(event => event.drive).drive)
  assert.ok(left.path.at(-1).x < 25 && right.path.at(-1).x > 25)
  assert.ok(left.path.length > 2 && right.path.length > 2)
  assert.equal(left.risk, 0)
  const fatigue = structuredClone(m)
  athleteById(fatigue, '0-0').stamina = 22
  assert.ok(previewDrive(fatigue, run('left')).distance < previewDrive(m, run('left')).distance)
  athleteById(fatigue, '0-0').stamina = 13
  assert.equal(legalCommands(fatigue, '0-0').some(order => order.kind === 'drive'), false)
  let stripped = false
  for (let seed = 1; seed < 100 && !stripped; seed++) {
    const start = createMatch(seed)
    const result = resolveTurn(start, [[run('middle')], planTurn(start, 1)])
    if (!result.events.some(event => event.cue?.action === 'strip')) continue
    assert.equal(result.match.holder, '1-0')
    assert.ok(result.events.findIndex(event => event.drive) < result.events.findIndex(event => event.kind === 'turnover'))
    stripped = true
  }
  assert.ok(stripped)
  assert.deepEqual(previewDrive(m, run('middle')), previewDrive({ ...m, randomState: 101 }, run('middle')))
})
