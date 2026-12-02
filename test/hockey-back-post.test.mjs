import assert from 'node:assert/strict'
import test from 'node:test'
import * as hockey from '../src/hockey.ts'
import { planTurn, planTurnV4 } from '../src/hockey-opponent.ts'
import { createClub, readClub } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'

const run = { athlete: '0-2', kind: 'back-post-run' }
const pass = { athlete: '0-0', kind: 'pass', target: run.athlete }
const cover = { athlete: '1-4', kind: 'cover-back-post' }
const offers = (match, order) => hockey.legalCommands(match, order.athlete).some(option => option.kind === order.kind)

test('an unmarked weak-side winger can meet the pass at the back post and shoot first time', () => {
  const match = hockey.createBackPostPractice()
  assert.ok(offers(match, run))
  assert.ok(!offers(match, { ...run, athlete: '0-1' }))
  assert.equal(hockey.athleteById(match, run.athlete).signature, undefined)
  const preview = hockey.previewDirectTarget(match, pass, [run])
  const play = hockey.resolveTurn(match, [[run, pass], []])
  const delivery = play.events.find(event => event.cue?.action === 'pass')
  const shot = play.events.find(event => event.cue?.action === 'shot')
  assert.ok(shot)
  assert.deepEqual(delivery.cue.to, preview)
  assert.deepEqual(shot.cue.from, preview)
  assert.match(play.events.map(event => event.text).join(' '), /Okafor reaches the back post and takes a one-timer/)
  assert.ok(!hockey.resolveTurn(match, [[run], []]).events.some(event => event.cue?.action === 'shot'))
  assert.equal(hockey.athleteById(play.match, run.athlete).stamina, 100 - hockey.ACTIONS[run.kind].stamina)
})

test('an order to cover the back post can take away the one-timer despite a completed pass', () => {
  const match = hockey.createBackPostPractice()
  assert.ok(offers(match, cover))
  const defensive = planTurn(match, 1, 'slot')
  assert.ok(defensive.some(order => order.kind === cover.kind))
  const result = hockey.resolveTurn(match, [[run, pass], defensive])
  assert.ok(result.events.some(event => /takes away the back-post one-timer/.test(event.text)))
  assert.equal(result.match.holder, run.athlete)
  assert.ok(!result.events.some(event => event.cue?.action === 'shot'))
  assert.ok(!planTurnV4(match, 1, 'slot').some(order => order.kind === cover.kind))
  assert.ok(planTurn(match, 0).some(order => order.kind === run.kind))
})

test('the route mirrors for either team, flank and direction', () => {
  for (const team of [0, 1]) for (const right of [false, true]) for (const secondPeriod of [false, true]) {
    const sample = hockey.createBackPostPractice()
    const match = hockey.createMatch(sample.seed, team)
    match.turn = secondPeriod ? hockey.PERIOD_TURNS + 1 : 1
    const rotate = hockey.direction(match, team) < 0
    const opposite = [0, 2, 1, 4, 3, 5]
    for (const athlete of sample.athletes) {
      const slot = right ? opposite[athlete.slot] : athlete.slot
      const copy = hockey.athleteById(match, `${athlete.team ^ team}-${slot}`)
      const { x, y } = athlete.position
      copy.position = { x: rotate ? hockey.RINK.width - x : x, y: rotate !== right ? hockey.RINK.height - y : y }
    }
    match.holder = `${team}-0`
    const winger = `${team}-${right ? 1 : 2}`
    const plans = [{ ...run, athlete: winger }, { ...pass, athlete: match.holder, target: winger }]
    assert.ok(offers(match, plans[0]))
    const resolved = hockey.resolveTurn(match, team === 0 ? [plans, []] : [[], plans])
    assert.ok(resolved.events.some(event => event.cue?.action === 'shot'))
  }
})

test('new club fixtures record the back-post planner and older saves keep their policy', () => {
  const active = beginClubFixture(createClub('hockey'))
  const old = structuredClone(active)
  old.pending.start.opponentPolicy = 4
  const drill = hockey.createBackPostPractice()
  const reloaded = openClubFixture(readClub(JSON.stringify(old)))
  assert.deepEqual(reloaded.opponent(drill, 0), planTurnV4(drill, 0, reloaded.style))
  const fresh = openClubFixture(active)
  assert.ok(fresh.opponent(drill, 0).some(order => order.kind === run.kind))
  const reply = fresh.opponent(fresh.match, 1)
  const resolved = hockey.resolveTurn(fresh.match, [[], reply])
  const saved = readClub(JSON.stringify(saveClubTurn(active, [], resolved.match, undefined, reply, resolved.events)))
  assert.deepEqual(openClubFixture(saved).match, resolved.match)

  let match = hockey.createMatch(16)
  let observed = false
  while (!hockey.finished(match)) {
    const resolution = hockey.resolveTurn(match, [planTurn(match, 0), planTurn(match, 1, 'pressure')])
    observed ||= resolution.events.some(event => /reaches the back post and takes a one-timer/.test(event.text))
    match = resolution.match
  }
  assert.ok(observed)
})
