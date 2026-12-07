import assert from 'node:assert/strict'
import test from 'node:test'
import * as football from '../src/football.ts'
import { createClub, nextFixture, nextSeason, readClub, setStarter, settleFixture } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { fieldworkAchievement, fieldworkOptions, fieldworkProgress, startFieldwork } from '../src/club-coaching.ts'
import { chooseObjective, objectiveProgress } from '../src/season-objectives.ts'

const reload = club => readClub(JSON.stringify(club))

function coached(mode) {
  return { ...createClub(mode), coaching: { completed: { specialist: 1, crossSport: 0 }, active: null } }
}

const orders = [
  { athlete: '0-o-0', kind: 'play-action', target: '0-o-7' },
  { athlete: '0-o-7', kind: 'slant' },
  { athlete: '0-o-2', kind: 'protect' },
]

function finishAssessment(club) {
  let fixture
  let first
  for (let offset = 0; offset < 20; offset++) {
    fixture = beginClubFixture({ ...club, league: { ...club.league, seedOffset: club.league.seedOffset + offset } }, 'fake-conversion')
    const match = football.setFormation(openClubFixture(fixture).match, 'power')
    const turn = football.resolveTurn(match, [orders, []])
    if (fieldworkAchievement(club.coaching.assignment, turn.events)) {
      first = turn
      break
    }
  }
  assert.ok(first, 'expected a real play-action conversion')
  fixture = reload(saveClubTurn(fixture, orders, first.match, 'power', [], first.events))
  assert.deepEqual(fixture.coaching, club.coaching)
  assert.deepEqual(openClubFixture(fixture).match, first.match)
  assert.equal(fixture.pending.focus.athleteId, 'reed')

  let match = first.match
  while (fixture.pending) {
    const next = football.resolveTurn(match, [[], []])
    fixture = saveClubTurn(fixture, [], next.match, match.offense === 0 ? match.formation : undefined, [], next.events)
    match = next.match
  }
  return reload(fixture)
}

test('fieldwork certifies a coach from two played fixtures and persists across seasons', () => {
  assert.deepEqual(fieldworkOptions(createClub('football'), 'reed'), [])
  assert.deepEqual(fieldworkOptions(coached('football'), 'reed'), ['fake-conversion'])
  const club = startFieldwork(coached('football'), 'reed', 'fake-conversion')
  const fixture = beginClubFixture(club, 'fake-conversion')
  assert.equal(fieldworkProgress(fixture).available, true)
  assert.equal(fieldworkAchievement(club.coaching.assignment, [{
    achievement: { id: 'fake-conversion', team: 0, athlete: 'Reed', athleteId: 'vale' },
  }]), false)
  const wrongRole = setStarter(club, 'football', 0, 'vale')
  assert.equal(fieldworkProgress(wrongRole).available, false)

  const first = finishAssessment(club)
  assert.deepEqual(first.coaching.assignment.fixtures, [0])
  assert.equal(first.coaching.certifications, undefined)
  const invalid = structuredClone(first)
  invalid.coaching.assignment.fixtures = [1]
  assert.throws(() => reload(invalid), /coaching plan/)

  let licensed = finishAssessment(first)
  assert.equal(licensed.coaching.assignment, undefined)
  assert.deepEqual(licensed.coaching.certifications.football, {
    athlete: 'reed', focus: 'fake-conversion', season: 1, fixtures: [0, 1],
  })
  assert.deepEqual(fieldworkOptions(licensed, 'reed'), [])
  while (nextFixture(licensed)) {
    const active = beginClubFixture(licensed)
    licensed = settleFixture(active, [0, 1], openClubFixture(active).match.athletes)
  }
  assert.deepEqual(reload(nextSeason(licensed, 'all')).coaching.certifications, licensed.coaching.certifications)
})

test('the staff objective advances on certified work in the current season', () => {
  let club = coached('football')
  while (nextFixture(club)) {
    const active = beginClubFixture(club)
    club = settleFixture(active, [0, 1], openClubFixture(active).match.athletes)
  }
  club = chooseObjective(nextSeason(club, 'football'), 'staff/football')
  const first = finishAssessment(startFieldwork(club, 'reed', 'fake-conversion'))
  assert.equal(objectiveProgress(first).done, 1)
  assert.equal(first.objective.completedAt, undefined)
  const qualified = finishAssessment(first)
  assert.equal(qualified.coaching.certifications.football.season, 2)
  assert.equal(qualified.objective.completedAt, 1)
  assert.equal(objectiveProgress(qualified).done, 2)
})
