import assert from 'node:assert/strict'
import test from 'node:test'
import { createClub, nextFixture } from '../src/club.ts'
import { teamCombinations } from '../src/team-building.ts'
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
