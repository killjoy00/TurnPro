import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import { clubAthlete, createClub, readClub, settleFixture } from '../src/club.ts'
import { beginClubFixture, openClubFixture, upgradeClubFixture } from '../src/club-fixture.ts'
import { basketballRivalPlan, soccerRivalPlan } from '../src/rival-policy.ts'
import { ENDGAME_POLICY } from '../src/rival-endgames.ts'
import { OPPONENT_POLICY_V7, OPPONENT_POLICY_V8 } from '../src/fixture-start.ts'
import { planTurn as basketballAI, planTurnV1 as basketballV1, planTurnV2 as basketballV2 } from '../src/opponent.ts'
import { planTurn as soccerAI, planTurnV1 as soccerV1, planTurnV2 as soccerV2 } from '../src/soccer-opponent.ts'

const sports = [
  {
    engine: basketball, name: 'basketball', setup: () => basketball.createHalfCourtMatch(0), plan: basketballAI, earlier: basketballV1,
    relay: '0-2', cutter: '0-1',
    relayPositions: { '0-0': [20, 41], '0-1': [10, 22], '0-2': [36, 25], '0-3': [40, 15], '1-2': [34.4, 15.9], '1-3': [35, 2] },
    reserve: '1-4', reserveTarget: '0-1',
    reservePositions: { '0-0': [22, 28], '0-1': [9, 20], '0-2': [45, 22], '0-3': [36, 6], '1-2': [39.4, 28.9], '1-3': [36, 11.3] },
    counter: '1-4',
    counterPositions: { '0-0': [23, 25], '0-1': [10, 18], '0-2': [46, 33], '0-3': [30, 12], '1-2': [30.4, 11.9], '1-3': [32, 3.3] },
  },
  {
    engine: soccer, name: 'soccer', setup: soccer.createCrossingPractice, plan: soccerAI, earlier: soccerV1,
    relay: '0-6', cutter: '0-9',
    relayPositions: { '0-8': [75, 4], '0-6': [57.5, 28], '0-9': [81, 44], '1-9': [58, 40], '1-5': [69, 26] },
    reserve: '1-5', reserveTarget: '0-6',
    reservePositions: { '0-8': [78, 19], '0-6': [51.5, 39], '0-9': [88, 32], '1-9': [65, 33], '1-5': [64, 28] },
    counter: '1-5',
    counterPositions: { '0-8': [72, 19], '0-6': [50.5, 44], '0-9': [78, 35], '1-9': [61, 30], '1-5': [70, 24] },
  },
]

function place(engine, match, positions) {
  for (const [id, [x, y]] of Object.entries(positions)) engine.athleteById(match, id).position = { x, y }
}

function jumped(resolution) {
  return resolution.events.some(({ text }) => text.includes('jumps the passing lane.'))
}

for (const data of sports) {
  const { engine, name, setup, plan, earlier } = data

  test(`${name} AI can choose and complete a three-athlete relay and finish`, () => {
    const match = setup()
    place(engine, match, data.relayPositions)
    const relay = engine.athleteById(match, data.relay)
    relay.signature = 'relay'
    relay.passing = 12
    engine.athleteById(match, data.cutter).signature = 'cut-and-finish'
    const orders = plan(match, 0)
    assert.deepEqual(orders.map(order => order.kind), ['pass', 'relay', 'cut-and-finish'])
    assert.deepEqual(plan({ ...match, randomState: match.randomState + 1 }, 0), orders)
    const { events } = engine.resolveTurn(match, [orders, []])
    assert.ok(events.some(event => /cuts.*shoots/.test(event.text)))
    const reply = plan(match, 1)
    assert.notDeepEqual(reply, earlier(match, 1))
    assert.doesNotThrow(() => engine.resolveTurn(match, [orders, reply]))
  })

  test(`${name} AI leaves a lane reader free and chooses a safe delivery against one`, () => {
    const match = setup()
    place(engine, match, data.reservePositions)
    engine.athleteById(match, data.reserve).signature = 'jump-lane'
    const pass = { athlete: match.holder, kind: 'pass', target: data.reserveTarget }
    const defense = plan(match, 1)
    assert.ok(earlier(match, 1).some(order => order.athlete === data.reserve))
    assert.ok(!defense.some(order => order.athlete === data.reserve))
    assert.ok(jumped(engine.resolveTurn(match, [[pass], defense])))

    const venue = setup()
    place(engine, venue, data.counterPositions)
    engine.athleteById(venue, data.counter).signature = 'jump-lane'
    const reaction = plan(venue, 1)
    const originalAttack = earlier(venue, 0)
    const awareAttack = plan(venue, 0)
    assert.notDeepEqual(awareAttack[0], originalAttack[0])
    assert.ok(jumped(engine.resolveTurn(venue, [originalAttack, reaction])))
    assert.ok(!jumped(engine.resolveTurn(venue, [awareAttack, reaction])))
  })

  test(`${name} saved fixtures retain their policy and new rivals scout and use signatures`, () => {
    const club = createClub(name)
    const vale = clubAthlete(club, 'vale')
    vale.xp[name] = 6
    vale.mastery.Finisher = 3
    vale.learned[name] = ['cut-and-finish']
    vale.signature[name] = 'cut-and-finish'
    const active = beginClubFixture(club)
    const old = structuredClone(active)
    old.pending.start.opponentPolicy = 1
    assert.equal(active.pending.start.opponentPolicy, ENDGAME_POLICY)
    const signatureEra = structuredClone(active)
    signatureEra.pending.start.opponentPolicy = name === 'basketball' ? OPPONENT_POLICY_V7 : OPPONENT_POLICY_V8
    const historical = openClubFixture(readClub(JSON.stringify(signatureEra)))
    assert.deepEqual(historical.opponent(historical.match, 0), plan(historical.match, 0, historical.defense))
    const earlierSave = openClubFixture(readClub(JSON.stringify(old)))
    assert.deepEqual(earlierSave.opponent(earlierSave.match, 0), earlier(earlierSave.match, 0, earlierSave.defense))
    const previous = structuredClone(active)
    previous.pending.start.opponentPolicy = 2
    const saved = openClubFixture(readClub(JSON.stringify(previous)))
    const planV2 = name === 'basketball' ? basketballV2 : soccerV2
    assert.deepEqual(saved.opponent(saved.match, 1), planV2(saved.match, 1, saved.defense))
    const modern = openClubFixture(readClub(JSON.stringify(active)))
    const personnel = name === 'basketball' ? basketballRivalPlan : soccerRivalPlan
    assert.deepEqual(modern.opponent(modern.match, 0), personnel(modern.match, 0, modern.defense))
    delete old.pending.start
    assert.equal(upgradeClubFixture(old).pending.start.opponentPolicy, 1)

    const next = beginClubFixture(settleFixture(active, [0, 0], modern.match.athletes))
    const breaker = next.pending.start.match.athletes.find(athlete => athlete.team === 1 && athlete.signature)
    assert.equal(breaker.signature, 'cut-and-finish')
    const away = openClubFixture(readClub(JSON.stringify(next)))
    const rovers = beginClubFixture(settleFixture(next, [0, 0], away.match.athletes))
    assert.equal(rovers.pending.start.match.athletes.find(athlete => athlete.team === 1 && athlete.signature)?.signature,
      'jump-lane')
  })
}

function fullCourtAt(positions, team = 0) {
  const match = basketball.createMatch(0, team)
  match.phase = 'half-court'
  match.frontcourt = true
  delete match.inboundFrom
  const slots = Object.fromEntries(positions.map((point, index) => {
    const home = index < 5 ? team : 1 - team
    const rotated = team === 0 ? point : [basketball.FULL_COURT.width - point[0], basketball.FULL_COURT.length - point[1]]
    return [`${home}-${index % 5}`, rotated]
  }))
  place(basketball, match, slots)
  return match
}

test('full-court AI uses a relay finisher and defensive denial in both directions', () => {
  const positions = [[46,46],[23,11],[43,35],[33,19],[5,17],[15,39],[19,15],[18,39],[47,29],[14,27]]
  for (const team of [0, 1]) {
    const match = fullCourtAt(positions, team)
    Object.assign(basketball.athleteById(match, `${team}-2`), { signature: 'relay', passing: 12 })
    basketball.athleteById(match, `${team}-1`).signature = 'cut-and-finish'
    const attack = basketballAI(match, team)
    const defense = basketballAI(match, 1 - team)
    assert.deepEqual(attack.map(order => order.kind), ['pass', 'relay', 'cut-and-finish'])
    assert.deepEqual(basketballAI({ ...match, randomState: match.randomState + 1 }, team), attack)
    assert.equal(defense.find(order => order.kind === 'deny')?.target, `${team}-1`)
    const { events } = basketball.resolveTurn(match, team === 0 ? [attack, []] : [[], attack])
    assert.ok(events.some(event => /cuts, catches and shoots/.test(event.text)))
  }
})

test('full-court AI reserves lane readers and avoids a threatened delivery', () => {
  const reserve = fullCourtAt([[26,38],[38,33],[44,11],[21,43],[30,13],[28,37],[3,41],[45,43],[37,25],[42,11]])
  basketball.athleteById(reserve, '1-4').signature = 'jump-lane'
  const defense = basketballAI(reserve, 1)
  assert.ok(basketballV2(reserve, 1).some(order => order.athlete === '1-4'))
  assert.ok(!defense.some(order => order.athlete === '1-4'))
  assert.ok(jumped(basketball.resolveTurn(reserve, [[{ athlete: '0-0', kind: 'pass', target: '0-2' }], defense])))

  const counter = fullCourtAt([[44,42],[28,37],[10,31],[19,9],[35,25],[37,9],[10,11],[4,29],[46,21],[18,21]])
  basketball.athleteById(counter, '1-4').signature = 'jump-lane'
  const reply = basketballAI(counter, 1)
  assert.ok(jumped(basketball.resolveTurn(counter, [basketballV2(counter, 0), reply])))
  assert.ok(!jumped(basketball.resolveTurn(counter, [basketballAI(counter, 0), reply])))
})

test('full-court defenses have distinct switch, help, and stay orders', () => {
  const match = fullCourtAt([[25,22],[9,22],[41,29],[18,33],[32,34],[22,24],[20,25],[29,21],[24,16],[28,12]])
  for (const [style, kind] of [['balanced','protect'],['pressure','deny'],['switch','switch'],['help','help'],['stay','stay']]) {
    const reply = basketballAI(match, 1, style)
    assert.ok(reply.some(order => order.kind === kind), style)
    assert.doesNotThrow(() => basketball.resolveTurn(match, [[], reply]))
  }
})
