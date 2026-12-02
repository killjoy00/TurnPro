import assert from 'node:assert/strict'
import test from 'node:test'
import * as football from '../src/football.ts'
import { CLUB_VERSION, createClub, readClub } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'

const inside = { athlete: '1-o-0', kind: 'inside' }
const sweep = { athlete: '1-o-0', kind: 'sweep-right' }
const deep = { athlete: '1-o-0', kind: 'deep-pass', target: '1-o-7' }
const short = { ...deep, kind: 'quick-pass' }
const reload = club => readClub(JSON.stringify(club))

test('defensive schemes change alignment and present distinct counters within the same order budget', () => {
  const base = football.createMatch(12, 1)
  const box = football.setDefensiveScheme(base, 'box')
  const shell = football.setDefensiveScheme(base, 'two-high')
  const defender = (match, slot) => match.athletes.find(player => player.id === `0-d-${slot}`)
  assert.notDeepEqual(defender(box, 4).position, defender(base, 4).position)
  assert.notDeepEqual(defender(shell, 9).position, defender(base, 9).position)
  assert.deepEqual(box.athletes.filter(player => player.team === 1), base.athletes.filter(player => player.team === 1))
  assert.deepEqual(football.legalCommands(box, '0-d-4'), football.legalCommands(base, '0-d-4'))
  const estimate = (match, play) => football.playEstimate(match, play, [play])
  assert.equal(estimate(base, inside).yards - estimate(box, inside).yards, 2)
  assert.equal(estimate(box, sweep).yards - estimate(base, sweep).yards, 2)
  assert.equal(estimate(base, deep).chance - estimate(shell, deep).chance, 12)
  assert.equal(estimate(shell, short).chance - estimate(base, short).chance, 6)
  assert.ok(estimate(shell, inside).yards > estimate(base, inside).yards)
  assert.throws(() => football.setDefensiveScheme(football.createMatch(0), 'box'), /defensive snap/)
  const turn = football.resolveTurn(box, [[], [sweep]])
  assert.ok(turn.events.some(event => /Stack the box/.test(event.text)))
  assert.ok(turn.events.some(event => /edge outside the box/.test(event.text)))
})

test('club replay retains a defense scheme across unit changes and a return to Balanced', () => {
  let club = beginClubFixture(createClub('football'))
  const fill = team => [1, 2, 5].map(slot => ({ athlete: `${team}-d-${slot}`, kind: 'fill' }))
  const steps = []
  let defensiveSnaps = 0
  for (let i = 0; i < 15; i++) {
    const { match } = openClubFixture(club)
    const offense = match.offense
    const scheme = offense === 1 ? (defensiveSnaps++ < 4 ? 'box' : 'balanced') : undefined
    const starting = scheme ? football.setDefensiveScheme(match, scheme) : match
    const home = offense === 1 ? fill(0) : []
    const reply = offense === 0 ? fill(1) : []
    const result = football.resolveTurn(starting, [home, reply])
    club = saveClubTurn(club, home, result.match, offense === 0 ? 'balanced' : undefined, reply, result.events)
    steps.push(result)
    club = reload(club)
    assert.deepEqual(openClubFixture(club).match, result.match)
  }
  assert.ok(steps.some(step => step.match.offense === 0 && step.match.homeScheme === 'box'))
  assert.ok(steps.some(step => step.events.some(event => /defend in Stack the box/.test(event.text))))
  assert.ok(steps.some(step => step.events.some(event => /defend in Balanced/.test(event.text))))
  assert.deepEqual(openClubFixture(club).history.map(turn => turn.events), steps.map(step => step.events))
  const legacy = reload({ ...beginClubFixture(createClub('football')), version: 14 })
  assert.equal(legacy.version, CLUB_VERSION)
  assert.equal(legacy.pending.footballSchemes, undefined)
  const bad = { ...club, pending: { ...club.pending, footballSchemes: club.pending.footballSchemes.map(() => 'unknown') } }
  assert.throws(() => reload(bad), /current fixture/)
})
