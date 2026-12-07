import assert from 'node:assert/strict'
import test from 'node:test'
import { createBuildTrial, equippedLoadout } from '../src/build-comparison.ts'
import { courseProgress, enrollCourse, runCourseSession } from '../src/club-coaching.ts'
import { beginClubFixture, openClubFixture } from '../src/club-fixture.ts'
import {
  campSessions, clubAthlete, createClub, equip, nextFixture, nextSeason, ratings, readClub, setTransferEquipped, settleFixture, train,
} from '../src/club.ts'
import { TRANSFER_LEVEL, TRANSFER_STATS } from '../src/cross-sport-development.ts'

const reload = club => readClub(JSON.stringify(club))
const player = club => clubAthlete(club, 'reed')

function finishFixture(club, evidence = false) {
  const fixture = nextFixture(club)
  const started = beginClubFixture(club)
  const stats = new Map(evidence ? [['reed', { [TRANSFER_STATS.timing[fixture.sport]]: 1,
    ...(fixture.sport === 'football' ? { passes: 1 } : {}) }]] : [])
  return settleFixture(started, [0, 0], openClubFixture(started).match.athletes, undefined, undefined, stats)
}

function advanceWeek(club, evidence) {
  const week = nextFixture(club).week
  while (nextFixture(club)?.week === week) club = finishFixture(club, evidence)
  return club
}

test('a coach turns two recorded sport performances into one equipped application across seasons', () => {
  let club = enrollCourse(createClub('all'), 'reed', 'basketball', 'timing')
  for (const week of [1, 2, 3]) {
    club = reload(runCourseSession(club))
    if (week < 3) club = advanceWeek(club, true)
  }
  assert.equal(player(club).technical.basketball.timing, 2)
  while (nextFixture(club)) club = finishFixture(club, true)
  club = reload(nextSeason(club, 'all'))
  assert.throws(() => enrollCourse(club, 'reed', 'basketball', 'footwork', 'soccer', true), /Train this skill/)
  const missing = structuredClone(club)
  const soccerGame = missing.history[0].athleteLog.games.find(lineup => lineup.some(entry => entry[6]?.chances))
  assert.ok(soccerGame)
  for (const lineup of missing.history[0].athleteLog.games) {
    const entry = lineup.find(line => line[0] === 'reed' && line[6]?.chances)
    if (entry) delete entry[6].chances
  }
  assert.throws(() => enrollCourse(missing, 'reed', 'basketball', 'timing', 'soccer', true), /related play/)

  club = reload(enrollCourse(club, 'reed', 'basketball', 'timing', 'soccer', true))
  assert.equal(club.coaching.active.transfer.sourceProof[0], 1)
  assert.equal(club.coaching.active.transfer.destinationProof[0], 1)
  for (const week of [1, 2, 3]) {
    const xp = player(club).xp.soccer
    assert.equal(courseProgress(club).blocked, undefined)
    club = reload(runCourseSession(club))
    assert.equal(campSessions(club).length, 1)
    assert.equal(player(club).xp.soccer, xp + (week === 2 ? 3 : 0))
    if (week < 3) {
      assert.throws(() => runCourseSession(club), /next week/)
      club = advanceWeek(club, false)
    }
  }
  assert.equal(club.coaching.completed.crossSport, 1)
  assert.equal(player(club).transfer.earnedSeason, 2)
  assert.equal(player(club).technical.soccer.timing, 0)
  assert.throws(() => enrollCourse(club, 'reed', 'basketball', 'timing', 'soccer', true), /already holds/)
  club = advanceWeek(club, false)
  club = train(club, 'reed', 'soccer')
  club = equip(club, 'reed', 'soccer', 'thread-pass')
  club = reload(setTransferEquipped(club, 'reed', 'soccer', true))
  const transferred = player(club)
  assert.equal(ratings(transferred, 'soccer').timing, TRANSFER_LEVEL)
  assert.equal(ratings(transferred, 'soccer').technique, undefined)
  assert.equal(ratings(transferred, 'hockey').timing, undefined)
  assert.equal(ratings(transferred, 'soccer', undefined, undefined, true).timing, undefined)
  const appliedTrial = createBuildTrial(club, 'reed', 'soccer', 6, equippedLoadout(transferred, 'soccer'), 0)
  assert.equal(appliedTrial.match.athletes.find(athlete => athlete.id === appliedTrial.athleteId).timing, TRANSFER_LEVEL)

  while (nextFixture(club)?.sport !== 'soccer') club = finishFixture(club)
  const started = reload(beginClubFixture(club))
  const frozen = openClubFixture(started).match.athletes.find(athlete => athlete.clubId === 'reed')
  assert.equal(frozen.timing, TRANSFER_LEVEL)
  assert.throws(() => setTransferEquipped(started, 'reed', 'soccer', false), /Finish the current fixture/)
  const invalid = structuredClone(club)
  player(invalid).transfer.destinationProof = [2, 999]
  assert.throws(() => reload(invalid), /cross-sport transfer/)
  const normal = player(equip(club, 'reed', 'soccer', 'thread-pass'))
  assert.equal(normal.transfer.equipped, false)
  assert.equal(ratings(normal, 'soccer').technique, 'thread-pass')
  assert.equal(ratings(normal, 'soccer').timing, undefined)
})
