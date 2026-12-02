import assert from 'node:assert/strict'
import test from 'node:test'
import { compareBuilds, comparisonReadiness, createBuildTrial, previewPositions } from '../src/build-comparison.ts'
import { clubAthlete, createClub, equipSignature, learnSignature } from '../src/club.ts'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'

const empty = { passive: null, signature: null }

test('Vale compares trained and untrained slots with real legal orders and the same XP and stamina', () => {
  let club = createClub('all')
  const vale = clubAthlete(club, 'vale')
  vale.fatigue = 14
  vale.mastery.Finisher = 3
  vale.xp.basketball = 6
  const trial = { passive: 'clean-look', signature: 'cut-and-finish' }
  const before = structuredClone(club)
  const result = compareBuilds(club, 'vale', 'basketball', 1, trial)
  assert.deepEqual(result.current, empty)
  assert.equal(result.stamina, 86)
  assert.equal(result.prerequisites.ready, false)
  assert.equal(result.prerequisites.signature.canBook, true)
  assert.equal(result.prerequisites.signature.remaining, 2)
  assert.ok(result.examples[1].added.some(order => /Cut and finish/i.test(order.label) && order.stamina > 0))
  assert.ok(result.examples[0].comparison)
  assert.deepEqual(club, before)
  club = equipSignature(learnSignature(club, 'vale', 'basketball', 'cut-and-finish'), 'vale', 'basketball', 'cut-and-finish')
  const unequip = compareBuilds(club, 'vale', 'basketball', 1, empty)
  assert.ok(unequip.examples[1].removed.some(order => /Cut and finish/i.test(order.label)))
  assert.equal(comparisonReadiness(club, clubAthlete(club, 'vale'), 'basketball', trial).ready, true)
})

test('position and stamina gate example orders across all sports', () => {
  const club = createClub('all')
  const vale = clubAthlete(club, 'vale')
  assert.throws(() => compareBuilds(club, 'vale', 'soccer', 0, empty))
  assert.ok(previewPositions(clubAthlete(club, 'shaw'), 'soccer').includes(0))
  const scenarios = [
    ['soccer', 8, 'cut-and-finish', /Cut and finish/i],
    ['hockey', 6, 'backdoor-tip', /Arrive at the back post/i],
    ['football', 0, 'hot-read', /Hot read/i],
    ['football', 10, 'chip-release', /Chip and release/i],
  ]
  for (const [sport, slot, signature, label] of scenarios) {
    const available = compareBuilds(club, 'vale', sport, slot, { passive: null, signature })
    assert.ok(available.examples.some(example => example.added.some(order => label.test(order.label))), sport)
  }
  vale.fatigue = 100
  const tired = compareBuilds(club, 'vale', 'football', 0, { passive: null, signature: 'hot-read' })
  assert.ok(tired.examples.every(example => !example.added.length))
})

test('both builds use the same start and can play a turn without mutating the club', () => {
  const club = createClub('all')
  const initial = JSON.stringify(club)
  for (const [sport, slot, resolver, signature] of [
    ['basketball', 1, basketball, 'cut-and-finish'],
    ['soccer', 8, soccer, 'cut-and-finish'],
    ['hockey', 6, hockey, 'backdoor-tip'],
    ['football', 10, football, 'chip-release'],
  ]) {
    const a = createBuildTrial(club, 'vale', sport, slot, empty, 1)
    const b = createBuildTrial(club, 'vale', sport, slot, { passive: null, signature }, 1)
    assert.equal(a.athleteId, b.athleteId)
    const selected = b.match.athletes.find(player => player.id === b.athleteId)
    assert.equal(selected.name, 'Vale')
    assert.equal(selected.signature, signature)
    assert.equal(b.match.athletes.filter(player => player.team === 0 && player.name === 'Vale').length, 1)
    assert.deepEqual(a.match.athletes.map(player => player.position), b.match.athletes.map(player => player.position))
    for (const scenario of [a, b]) assert.equal(resolver.resolveTurn(scenario.match, [[], []]).match.turn, 2)
  }
  assert.equal(JSON.stringify(club), initial)
})
