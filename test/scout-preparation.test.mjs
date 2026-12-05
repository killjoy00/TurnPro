import assert from 'node:assert/strict'
import test from 'node:test'
import { beginClubFixture } from '../src/club-fixture.ts'
import { createClub, nextFixture, readClub, keeperSlot } from '../src/club.ts'
import { SPORTS } from '../src/league.ts'
import { applyScoutRecommendation, recommendLineup, scoutingTarget } from '../src/scout-preparation.ts'

test('scheme and named rival signature change the targeted playing positions and skills', () => {
  const club = createClub('basketball')
  const fixture = { ...nextFixture(club), rival: 'Forge' }
  const pressure = scoutingTarget({ ...fixture, basketball: 'pressure' }, club)
  const perimeter = scoutingTarget({ ...fixture, basketball: 'stay' }, club)
  assert.deepEqual(pressure.slots, [0, 1])
  assert.deepEqual(perimeter.slots, [3, 4])
  assert.ok(pressure.weights.passing > 0)
  assert.ok(perimeter.weights.finishing > 0)
  assert.equal(perimeter.focus, 'roll-basket')
  const breakers = scoutingTarget({ ...fixture, rival: 'Breakers', basketball: 'pressure' }, club)
  assert.deepEqual(breakers.slots, [3, 4])
  assert.ok(breakers.weights.defense > 0)
  assert.equal(breakers.focus, 'defensive-glass')
  assert.match(breakers.reason, /cutting finish/)
})

test('scouted selection is explicit, legal, and captured in the next fixture', () => {
  const club = createClub('basketball')
  const fixture = nextFixture(club)
  const target = scoutingTarget(fixture, club)
  for (const athlete of club.roster) {
    if (target.slots.some(slot => club.lineups.basketball[slot] === athlete.id)) athlete.fatigue = 95
  }
  const original = structuredClone(club)
  const recommendation = recommendLineup(fixture, club)
  assert.ok(recommendation)
  assert.deepEqual(club, original)
  assert.ok(recommendation.improvement >= 1)
  assert.throws(() => applyScoutRecommendation(club, fixture, recommendation.slot, recommendation.current), /changed/)
  const next = applyScoutRecommendation(club, fixture, recommendation.slot, recommendation.athlete)
  assert.equal(next.lineups.basketball[recommendation.slot], recommendation.athlete)
  if (recommendation.fromSlot >= 0) assert.equal(next.lineups.basketball[recommendation.fromSlot], recommendation.current)
  const started = beginClubFixture(next, recommendation.focus)
  const restored = readClub(JSON.stringify(started))
  assert.equal(restored.pending.start.starters[recommendation.slot], recommendation.athlete)
  assert.equal(recommendLineup(fixture, restored), undefined)
  assert.deepEqual(club, original)
})

test('every sport uses real roster ratings and keeps legal distinct assignments', () => {
  for (const sport of SPORTS) {
    const club = createClub(sport)
    const fixture = nextFixture(club)
    const target = scoutingTarget(fixture, club)
    assert.ok(target.slots.length)
    const recommendation = recommendLineup(fixture, club)
    if (recommendation) {
      const next = applyScoutRecommendation(club, fixture, recommendation.slot, recommendation.athlete)
      assert.equal(new Set(next.lineups[sport]).size, club.lineups[sport].length)
      const keeper = keeperSlot(sport)
      if (keeper >= 0) assert.equal(next.lineups[sport][keeper], club.lineups[sport][keeper])
    }
  }
})
