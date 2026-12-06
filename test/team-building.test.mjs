import assert from 'node:assert/strict'
import test from 'node:test'
import { createClub, nextFixture, keeperSlot, readClub } from '../src/club.ts'
import { beginClubFixture } from '../src/club-fixture.ts'
import { applyPartnership, teamCombinations } from '../src/team-building.ts'
import { SPORTS } from '../src/league.ts'

test('combinations recommend distinct actual lineup players in every sport, with hockey lines intact', () => {
  for (const sport of SPORTS) {
    const club = createClub(sport)
    const snapshot = structuredClone(club)
    const pairs = teamCombinations(club, nextFixture(club))
    assert.ok(pairs.length >= 2)
    for (const pair of pairs) {
      assert.notEqual(pair.first.id, pair.second.id)
      assert.equal(pair.first.id, club.lineups[sport][pair.first.slot])
      assert.equal(pair.second.id, club.lineups[sport][pair.second.slot])
      if (sport === 'hockey') assert.equal(Math.floor(pair.first.slot/5), Math.floor(pair.second.slot/5))
    }
    assert.deepEqual(club,snapshot)
  }
})

test('partnership search is deterministic, legal and captures the complete proposed lineup', () => {
  for (const sport of SPORTS) {
    const club = createClub(sport)
    const fixture = nextFixture(club)
    const keeper = keeperSlot(sport)
    for (const id of club.lineups[sport]) club.roster.find(player=>player.id===id).fatigue = 65
    const original = structuredClone(club)
    const pairs = teamCombinations(club,fixture)
    assert.deepEqual(pairs,teamCombinations(club,fixture))
    assert.deepEqual(club,original)
    const recommended = pairs.find(pair=>pair.plan)
    assert.ok(recommended, sport)
    const { plan } = recommended
    assert.ok(plan.improvement >= 1)
    assert.ok(plan.changes.length > 0)
    assert.ok(plan.displacedCost >= 0)
    assert.notEqual(plan.first.id,plan.second.id)
    assert.equal(new Set(plan.lineup).size,club.lineups[sport].length)
    if (keeper>=0) assert.equal(plan.lineup[keeper],club.lineups[sport][keeper])
    if (sport==='hockey') assert.equal(Math.floor(plan.first.slot/5),Math.floor(plan.second.slot/5))
    const next = applyPartnership(club,fixture,recommended.id,plan.key)
    assert.deepEqual(next.lineups[sport],plan.lineup)
    assert.deepEqual(club,original)
    assert.throws(()=>applyPartnership(next,fixture,recommended.id,plan.key),/changed/)
    assert.throws(()=>applyPartnership(club,fixture,recommended.id,'stale'),/changed/)
    const restored = readClub(JSON.stringify(beginClubFixture(next,recommended.focus)))
    assert.deepEqual(restored.pending.start.starters,plan.lineup)
    assert.ok(teamCombinations(restored,fixture).every(pair=>!pair.plan))
  }
})

test('rest priorities protect current lineups from automatic partnership changes', () => {
  const club = createClub('all')
  for (const id of club.lineups.basketball) club.roster.find(player=>player.id===id).fatigue = 65
  const fixture = nextFixture(club)
  const before = teamCombinations(club,fixture).find(pair=>pair.plan)
  assert.ok(before)
  club.priority={athlete:'reed',fixture:1}
  assert.ok(teamCombinations(club,fixture).every(pair=>!pair.plan))
  assert.throws(()=>applyPartnership(club,fixture,before.id,before.plan.key),/changed/)
})
