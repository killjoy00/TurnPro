import assert from 'node:assert/strict'
import test from 'node:test'
import { broadcastHonor, eventAthlete, openingCast } from '../src/broadcast-cast.ts'
import { createClub, nextFixture } from '../src/club.ts'
import { beginClubFixture, openClubFixture } from '../src/club-fixture.ts'
import { planRotation } from '../src/rotation-planning.ts'

test('the broadcast uses the picked hockey line and a rival actually on the ice', () => {
  const club = planRotation(createClub('hockey'), 1)
  const { match } = openClubFixture(beginClubFixture(club))
  const visitor = match.athletes.find(player => player.team === 1 && player.slot === 3)
  const [home, away] = openingCast(match, visitor.rivalId)
  assert.equal(home.clubId, 'rowan')
  assert.equal(away.rivalId, visitor.rivalId)
  assert.ok(match.athletes.includes(openingCast(match, 'departed')[1]))
})

test('broadcast attribution comes from the actual event and rejects a fallback from the wrong team', () => {
  const { match } = openClubFixture(beginClubFixture(createClub('basketball')))
  const home = match.athletes.find(player => player.id === '0-1')
  const away = match.athletes.find(player => player.id === '1-1')
  assert.equal(eventAthlete({ kind: 'score', team: 0, points: 2, stats: [{ athlete: home.id, stat: 'makes' }] }, match.athletes, away), home)
  assert.equal(eventAthlete({ kind: 'turnover', rivalStats: [{ id: away.rivalId, stat: 'steals' }] }, match.athletes), away)
  assert.equal(eventAthlete({ kind: 'score', team: 0, points: 2 }, match.athletes, away), undefined)
})

test('only a recorded cup victory earns the trophy presentation', () => {
  const club = createClub('all')
  const fixture = { ...nextFixture(club), stage: 'cup' }
  assert.equal(broadcastHonor(fixture, { ...club, results: [[2, 1]] }, 1), 'cup')
  assert.equal(broadcastHonor(fixture, { ...club, results: [[1, 1]] }, 1), undefined)
  assert.equal(broadcastHonor({ ...fixture, stage: 'regular' }, { ...club, results: [[2, 1]] }, 1), undefined)
})
