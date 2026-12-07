import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import {
  availableProspects, campSessions, clubAthlete, createClub, learnSignature, nextFixture, nextSeason, readClub, recruit, setStarter, settleFixture, train,
} from '../src/club.ts'
import { chooseObjective, clinicAvailable, creditObjective, objectiveOptions, objectiveProgress } from '../src/season-objectives.ts'

const reload = club => readClub(JSON.stringify(club))

function playBasketball(club, planA = true, planB = true) {
  let active = beginClubFixture(club)
  const session = openClubFixture(active)
  let match = session.match
  while (active.pending) {
    const home = planA ? session.opponent(match, 0) : []
    const away = planB ? session.opponent(match, 1) : []
    const turn = basketball.resolveTurn(match, [home, away])
    active = saveClubTurn(active, home, turn.match, undefined, away, turn.events)
    match = turn.match
    if (match.turn === 4) {
      active = reload(active)
      assert.deepEqual(openClubFixture(active).match, match)
    }
  }
  return reload(active)
}

function returningClub(sport) {
  let club = createClub(sport)
  while (nextFixture(club)) {
    const active = beginClubFixture(club)
    club = settleFixture(active, [8, 0], openClubFixture(active).match.athletes)
  }
  return reload(nextSeason(club, sport))
}

test('a recruit earns the third-season clinic from three actual fixtures in the chosen sport', () => {
  const second = returningClub('basketball')
  assert.deepEqual(objectiveOptions(second).map(choice => choice.key), ['academy/basketball'])
  let club = reload(chooseObjective(second, 'academy/basketball'))
  const candidate = availableProspects(club)[0].id
  club = setStarter(recruit(club, candidate), 'basketball', 3, candidate)
  assert.throws(() => chooseObjective(beginClubFixture(club), ''), /before opening day/)
  while (nextFixture(club)) club = playBasketball(club)
  assert.equal(objectiveProgress(club).done, 3)
  assert.equal(club.objective.completedAt, 3)
  assert.equal(clinicAvailable(club), false)
  const forged = structuredClone(club)
  forged.objective.completedAt = 0
  assert.throws(() => reload(forged), /season objectives/)
  club = reload(nextSeason(club, 'both'))
  assert.equal(club.history[1].objective.completedAt, 3)
  assert.equal(club.objective, undefined)
  assert.equal(clinicAvailable(club), true)
  assert.equal(clinicAvailable(beginClubFixture(club)), false)
  const training = train(train(club, 'reed', 'basketball'), 'vale', 'film')
  assert.equal(campSessions(training).length, 2)
  const before = clubAthlete(training, 'reed')
  const completed = reload(learnSignature(training, 'reed', 'basketball', 'relay', true))
  assert.ok(clubAthlete(completed, 'reed').learned.basketball.includes('relay'))
  assert.equal(clubAthlete(completed, 'reed').xp.basketball, before.xp.basketball)
  assert.deepEqual(campSessions(completed), campSessions(training))
  assert.equal(clinicAvailable(completed), false)
  assert.throws(() => learnSignature(completed, 'vale', 'basketball', 'cut-and-finish', true), /only available once/)
})

test('a preseason rival objective requires the named athlete to play in a real win', () => {
  let club = playBasketball(createClub('basketball'), false, true)
  const rival = club.athleteRivalries.athletes[0]
  assert.ok(rival)
  while (nextFixture(club)) club = playBasketball(club, false, false)
  club = nextSeason(club, 'basketball')
  club.league.seedOffset += 1
  assert.ok(objectiveOptions(club).some(option => option.key === rival.id))
  club = chooseObjective(club, rival.id)
  const fixture = nextFixture(club)
  assert.equal(fixture.rival, rival.club)
  const scoreOnly = { ...club, results: [[40, 0]] }
  assert.equal(creditObjective(club, scoreOnly, new Set()).objective.completedAt, undefined)
  club = playBasketball(club, true, false)
  assert.ok(club.results[0][0] > club.results[0][1])
  assert.equal(club.objective.completedAt, 0)
})
