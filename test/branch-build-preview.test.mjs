import assert from 'node:assert/strict'
import test from 'node:test'
import { ADVANCED_SIGNATURES, SIGNATURES } from '../src/athlete-abilities.ts'
import { compareBuilds, createBuildTrial } from '../src/build-comparison.ts'
import { branchBuildDraft } from '../src/build-comparison-view.ts'
import { clubAthlete, createClub } from '../src/club.ts'

test('both branches of every existing advanced sport signature build a playable preview while locked', () => {
  for (const [signature, path] of Object.entries(ADVANCED_SIGNATURES)) {
    const { specialty, sports } = SIGNATURES[signature]
    const [sport] = sports
    const club = createClub('all')
    const player = clubAthlete(club, 'reed')
    player.specialty = specialty
    const before = structuredClone(club)
    for (const variant of ['primary', 'alternate']) {
      const branch = path[variant]
      const draft = branchBuildDraft(club, player.id, sport, branch, signature)
      const preview = compareBuilds(club, player.id, sport, draft.slot, draft.loadout)
      const trial = createBuildTrial(club, player.id, sport, draft.slot, draft.loadout, draft.situation)
      const athlete = trial.match.athletes.find(athlete => athlete.id === trial.athleteId)
      assert.equal(athlete.signatureVariant, variant, signature)
      assert.equal(athlete.technique, branch, signature)
      assert.equal(preview.prerequisites.ready, false, signature)
      assert.ok(preview.examples[draft.situation], signature)
    }
    assert.deepEqual(club, before, signature)
  }
})
