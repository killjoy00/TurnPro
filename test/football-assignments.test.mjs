import assert from 'node:assert/strict'
import test from 'node:test'
import * as football from '../src/football.ts'
import { OPPONENT_POLICY_V4 } from '../src/fixture-start.ts'
import { planTurn } from '../src/football-opponent.ts'
import { createClub, readClub } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'

const qb = '0-o-0'
const back = '0-o-1'
const left = { athlete: back, kind: 'pick-up-left' }
const right = { athlete: back, kind: 'pick-up-right' }
const release = { athlete: back, kind: 'release-flat' }
const flat = { athlete: qb, kind: 'flat-pass', target: back }
const deep = { athlete: qb, kind: 'deep-pass', target: '0-o-7' }
const blitz = { athlete: '1-d-0', kind: 'blitz' }
const matchHas = (match, athlete, kind) => football.legalCommands(match, athlete).some(order => order.kind === kind)

test('the back can pick up either edge, and switching sides leaves the actual rusher free', () => {
  const match = football.createEdgePractice()
  const protectedPlay = football.playEstimate(match, deep, [deep, left], [blitz])
  const wrongSide = football.playEstimate(match, deep, [deep, right], [blitz])
  const interior = football.playEstimate(match, deep, [deep, left], [{ ...blitz, athlete: '1-d-1' }])
  assert.equal(protectedPlay.pickup.rusher.id, blitz.athlete)
  assert.ok(protectedPlay.sack < wrongSide.sack)
  assert.ok(protectedPlay.chance > wrongSide.chance)
  assert.equal(interior.pickup.rusher, undefined)
  assert.ok(football.resolveTurn(match, [[deep, left], [blitz]]).events.some(event => /Imani accounts for Pike/.test(event.text)))
  assert.throws(() => football.resolveTurn(match, [[deep, left, release], [blitz]]))
  assert.ok(!matchHas(match, '0-o-2', left.kind))
  const tired = structuredClone(match)
  tired.athletes.find(player => player.id === back).stamina = 7
  assert.ok(!matchHas(tired, back, left.kind))
  assert.ok(!matchHas(tired, qb, flat.kind))
})

test('only a called release makes the back available, and short outside coverage can close the outlet', () => {
  const match = football.createFlatPractice()
  const open = football.playEstimate(match, flat, [flat, release])
  const outside = football.playEstimate(match, flat, [flat, release], [{ athlete: '1-d-8', kind: 'cover-short' }])
  const opposite = football.playEstimate(match, flat, [flat, release], [{ athlete: '1-d-7', kind: 'cover-short' }])
  assert.ok(outside.chance < open.chance)
  assert.equal(opposite.chance, open.chance)
  assert.equal(football.playEstimate(match, flat, [flat, left]).chance, 0)
  assert.deepEqual(football.commandTarget(match, release, [flat, release]), football.commandTarget(match, flat, [flat, release]))
  const noOutlet = football.resolveTurn(match, [[flat, left], []])
  assert.ok(noOutlet.events.some(event => /did not release into the flat/.test(event.text)))
  assert.ok(!noOutlet.events.some(event => event.cue?.holder === back))
  const completed = football.resolveTurn(match, [[flat, release], []])
  const delivery = completed.events.find(event => event.cue?.action === 'pass' && event.cue.holder === back)
  assert.ok(delivery)
  assert.equal(delivery.cue.to.y, football.commandTarget(match, flat, [flat, release]).y)
  assert.ok(planTurn(match, 1).some(order => order.athlete === '1-d-8' && order.kind === 'cover-short'))
})

test('rules v2 remains playable and v3 assignment plans round-trip in a club save', () => {
  const club = createClub('football')
  let saved = beginClubFixture(club)
  const previous = structuredClone(saved)
  previous.pending.rules = football.FORMATION_RULES_VERSION
  previous.pending.start.match.rulesVersion = football.FORMATION_RULES_VERSION
  previous.pending.start.opponentPolicy = OPPONENT_POLICY_V4
  const old = openClubFixture(readClub(JSON.stringify(previous)))
  assert.ok(matchHas(old.match, back, 'protect'))
  assert.ok(!matchHas(old.match, back, left.kind))
  assert.ok(!matchHas(old.match, qb, flat.kind))
  const oldReply = old.opponent(old.match, 1)
  const oldTurn = football.resolveTurn(old.match, [[deep, { athlete: back, kind: 'protect' }], oldReply])
  const oldSave = saveClubTurn(previous, [deep, { athlete: back, kind: 'protect' }], oldTurn.match, undefined, oldReply, oldTurn.events)
  assert.deepEqual(openClubFixture(readClub(JSON.stringify(oldSave))).match, oldTurn.match)
  const active = openClubFixture(saved)
  const reply = active.opponent(active.match, 1)
  const play = [flat, release]
  const result = football.resolveTurn(active.match, [play, reply])
  saved = readClub(JSON.stringify(saveClubTurn(saved, play, result.match, undefined, reply, result.events)))
  const restored = openClubFixture(saved)
  assert.deepEqual(restored.match, result.match)
  assert.deepEqual(restored.history[0].events, result.events)
})
