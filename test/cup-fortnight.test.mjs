import assert from 'node:assert/strict'
import test from 'node:test'
import { beginClubFixture, openClubFixture } from '../src/club-fixture.ts'
import { enrollCourse, runCourseSession, courseProgress } from '../src/club-coaching.ts'
import { canPlanCupFortnight, createClub, nextFixture, nextSeason, readClub, settleFixture } from '../src/club.ts'
import { cupTrophies, seasonCalendar, seasonSchedule } from '../src/league.ts'

function completeSeason(club, coach = false) {
  while (nextFixture(club)) {
    if (coach && club.coaching?.active && !courseProgress(club).blocked) club = runCourseSession(club)
    const pending = beginClubFixture(club)
    club = readClub(JSON.stringify(settleFixture(pending, [2, 0], openClubFixture(pending).match.athletes)))
  }
  return club
}

test('training unlocks a four-sport season whose cups arrive after the league', () => {
  const fresh = createClub('all')
  assert.equal(canPlanCupFortnight(fresh), false)
  const ordinary = completeSeason(fresh)
  assert.throws(() => nextSeason(ordinary, 'all', 'cup-fortnight-v1'), /specialist coaching/)
  const finished = completeSeason(enrollCourse(fresh, 'reed', 'basketball', 'passing'), true)
  assert.equal(canPlanCupFortnight(finished), true)
  assert.throws(() => nextSeason(finished, 'basketball', 'cup-fortnight-v1'), /four-sport/)
  const variant = nextSeason(finished, 'all', 'cup-fortnight-v1')
  const normal = nextSeason(finished, 'all')
  const calendar = seasonCalendar(variant)
  assert.equal(readClub(JSON.stringify(variant)).calendar, 'cup-fortnight-v1')
  assert.deepEqual(calendar.slice(0, 12), seasonCalendar(normal).filter(fixture => fixture.stage === 'regular'))
  assert.deepEqual(calendar.slice(12).map(game => [game.sport, game.week, game.day]), [
    ['soccer', 7, 'Tue'], ['hockey', 7, 'Sat'], ['football', 8, 'Tue'], ['basketball', 8, 'Sat'],
  ])
  assert.deepEqual(calendar.slice(12).map(game => game.seed), seasonCalendar(normal).filter(game => game.stage === 'cup').map(game => game.seed))
  const competed = completeSeason(variant)
  assert.equal(competed.results.length, 20)
  assert.equal(competed.league.otherResults.length, 12)
  assert.equal(seasonSchedule(competed, 2)[16].week, 9)
  assert.deepEqual(cupTrophies(competed), ['soccer', 'hockey', 'football', 'basketball'])
  const returning = readClub(JSON.stringify(nextSeason(competed, 'all')))
  assert.equal(returning.season, 3)
  assert.equal(returning.calendar, 'cups')
  assert.equal(returning.history[0].calendar, 'cups')
  assert.deepEqual(seasonSchedule(returning.history[1], 2), seasonSchedule(competed, 2))
  assert.deepEqual(cupTrophies(returning.history[1]), cupTrophies(competed))
})
