import assert from 'node:assert/strict'
import test from 'node:test'
import { createClub, nextFixture, recruit, setStarter, settleFixture } from '../src/club.ts'
import { beginClubFixture, openClubFixture } from '../src/club-fixture.ts'
import { academyMember, academyScouting } from '../src/academy-scout.ts'
import { athleteCareerRecords, seasonReview } from '../src/career-records.ts'
import { profile } from '../src/club.ts'

function complete(club, score, stats) {
  const started = beginClubFixture(club)
  return settleFixture(started, score, openClubFixture(started).match.athletes, undefined, undefined, stats)
}

test('season awards and personal bests distinguish unavailable statistics from a recorded zero', () => {
  let club = createClub('basketball')
  club = complete(club, [2, 0])
  let review = seasonReview(club, 1)
  assert.equal(review.sports[0].recorded, 0)
  assert.equal(review.sports[0].cards[0].count, undefined)
  assert.equal(athleteCareerRecords(club, 'reed').records[0].entries[0].value, undefined)

  club = complete(club, [0, 2], new Map())
  review = seasonReview(club, 1)
  assert.equal(review.sports[0].recorded, 1)
  assert.equal(review.sports[0].cards[0].count, 0)
  assert.equal(athleteCareerRecords(club, 'reed').records[0].entries[0].value, 0)

  club = complete(club, [6, 2], new Map([['reed', { makes: 1, shots: 2 }], ['vale', { makes: 1, shots: 3 }]]))
  review = seasonReview(club, 1)
  assert.deepEqual(review.sports[0].cards[0].leaders.map(leader => [leader.id, leader.source]), [['reed', 2], ['vale', 2]])
  assert.equal(review.sports[0].bestWin.index, 2)
  const reed = athleteCareerRecords(club, 'reed')
  assert.equal(reed.records[0].entries[0].first.index, 2)
  assert.equal(reed.records[0].entries[0].best.index, 2)
  assert.equal(reed.roleMilestones[0].role, 'PG')
})

test('prospect dossiers expose different positional paths and a retained athlete keeps their actual record', () => {
  const club = createClub('all')
  const cruz = academyScouting(club, profile('cruz'))
  const imani = academyScouting(club, profile('imani'))
  assert.equal(cruz.sports.length, 4)
  assert.equal(cruz.fatigue, 0)
  assert.equal(cruz.sports.find(row => row.sport === 'soccer').eligible, 10)
  assert.equal(imani.sports.find(row => row.sport === 'soccer').eligible, 11)
  assert.notDeepEqual(cruz.potential, imani.potential)
  assert.ok(cruz.sports.some(row => row.remaining > 0))
  let signed = setStarter(recruit(club, 'cruz'), 'basketball', 2, 'cruz')
  assert.equal(nextFixture(signed).sport, 'basketball')
  signed = complete(signed, [2, 0], new Map([['cruz', { makes: 1, shots: 1 }]]))
  const retained = academyMember(signed, 'cruz')
  assert.equal(retained.history.first.appearance[1], 2)
  assert.equal(retained.history.records[0].entries[0].value, 1)
  assert.equal(retained.sports.find(row => row.sport === 'basketball').currentSlot, 2)
})
