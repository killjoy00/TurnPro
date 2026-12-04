import assert from 'node:assert/strict'
import test from 'node:test'
import { athleteSeason, availableDevelopmentGoals } from '../src/athlete-season.ts'
import {
  clubAthlete, createClub, learnSignature, nextFixture, nextSeason, readClub, setDevelopmentGoal, settleFixture, train,
} from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { seasonOutcome } from '../src/league.ts'
import * as hockey from '../src/hockey.ts'

const reload = club => readClub(JSON.stringify(club))
const history = (club, id) => athleteSeason(club, club.season, id)
const finish = (club, appearances, bench, contributions) => {
  const active = beginClubFixture(club, undefined, bench)
  return reload(settleFixture(active, [1, 0], openClubFixture(active).match.athletes, appearances, contributions))
}

test('goals count only subsequent appearances and require reachable fixtures', () => {
  let club = finish(createClub('basketball'))
  assert.deepEqual(availableDevelopmentGoals(club, 1), ['basketball', 'scoring', 'creation', 'defense', 'support'])
  assert.throws(() => setDevelopmentGoal(club, 'reed', 'multi-sport'), /not enough scheduled fixtures/)
  club = setDevelopmentGoal(club, 'reed', 'basketball')
  assert.deepEqual(history(club, 'reed').progress, { count: 0, target: 3 })
  assert.throws(() => setDevelopmentGoal(beginClubFixture(club), 'reed', null), /current fixture/)
  for (let index = 0; index < 3; index++) club = finish(club)
  assert.deepEqual(history(club, 'reed').progress, { count: 3, target: 3 })
  assert.equal(history(club, 'reed').games.length, 4)
  assert.throws(() => setDevelopmentGoal(club, 'reed', null), /completed/)
})

test('all-sport goals count distinct sports and only games the athlete has appeared in', () => {
  let club = setDevelopmentGoal(createClub('all'), 'vale', 'multi-sport')
  const goal = state => history(state, 'vale').progress
  assert.deepEqual(availableDevelopmentGoals(club, 1), ['basketball', 'soccer', 'hockey', 'football', 'multi-sport', 'scoring', 'creation', 'defense', 'support'])
  while (nextFixture(club).sport !== 'basketball') club = finish(club, [])
  club = finish(club)
  assert.equal(goal(club).count, 1)
  const cleardown = setDevelopmentGoal(club, 'vale', null)
  assert.equal(goal(cleardown), undefined)
  while (nextFixture(club).sport !== 'soccer') club = finish(club, [])
  club = finish(club)
  assert.deepEqual(goal(club), { count: 2, target: 2 })
  assert.equal(history(club, 'vale').games.length, 2)
})

test('old saves retain results and known final honors while tracking only new appearances', () => {
  let legacy = finish(createClub('basketball'))
  legacy.version = 17
  delete legacy.athleteLog
  legacy = reload(legacy)
  assert.equal(legacy.version, 18)
  assert.equal(history(legacy, 'reed').games.length, 0)
  legacy = finish(legacy)
  assert.equal(history(legacy, 'reed').loggedFrom, 1)
  assert.equal(history(legacy, 'reed').games[0].fixtureIndex, 1)

  while (nextFixture(legacy)) legacy = finish(legacy)
  assert.equal(seasonOutcome(legacy, 1), 'Champion')
  delete legacy.athleteLog
  const finalOnly = reload(legacy)
  assert.equal(history(finalOnly, 'reed').champion, true)
  assert.equal(history(finalOnly, 'rowan').champion, false)
  assert.equal(history(finalOnly, 'reed').games.length, 0)
})

test('a reserve who played shares the court role and keeps individual milestones through rollover', () => {
  let club = createClub('basketball')
  const reed = clubAthlete(club, 'reed')
  reed.mastery.Playmaker = 2
  club = train(club, 'reed', 'basketball')
  club = learnSignature(club, 'reed', 'basketball', 'relay')
  const rotation = { reserve: 'rowan', slot: 1 }
  const starters = Array.from({ length: 5 }, (_, slot) => ({ slot, stamina: 80, orders: slot === 0 ? 3 : 0 }))
  const unused = finish(club, starters, rotation)
  assert.deepEqual(history(unused, 'rowan').games, [])
  club = finish(unused, [...starters, { slot: 5, stamina: 75, orders: 4 }], rotation, new Map([['reed', { creation: 1 }], ['rowan', { support: 1 }]]))
  assert.deepEqual(history(club, 'rowan').games.map(entry => [entry.slot, entry.orders, entry.xp]), [[1, 4, 2]])
  const log = history(club, 'reed')
  assert.deepEqual(log.camp, [[0, 'reed', 'basketball', 'mastery', ['Playmaker', 'Practiced']],
    [0, 'reed', 'basketball', 'lesson', 'relay']])
  assert.deepEqual(log.games[1].mastery, ['Playmaker', 'Mastered'])
  while (nextFixture(club)) club = finish(club, starters, rotation)
  assert.equal(history(club, 'rowan').champion, true)
  assert.equal(history(club, 'shaw').champion, false)
  const later = reload(nextSeason(club, 'hockey'))
  assert.equal(later.athleteLog, undefined)
  assert.deepEqual(athleteSeason(later.history[0], 1, 'reed'), history(club, 'reed'))
})

test('real hockey settlement survives a reload on every turn without crediting unused reserves', () => {
  let club = beginClubFixture(createClub('hockey'))
  for (let turn = 0; turn < hockey.TURN_LIMIT; turn++) {
    const { match } = openClubFixture(club)
    const { match: resolved, events } = hockey.resolveTurn(match, [[], []])
    club = reload(saveClubTurn(club, [], resolved, undefined, [], events))
  }
  assert.equal(club.pending, null)
  assert.equal(history(club, 'reed').games.length, 1)
  assert.equal(history(club, 'reed').xp, 1)
  assert.equal(history(club, 'rowan').games.length, 0)
  assert.equal(history(club, 'shaw').games.length, 1)
})

test('import rejects malformed logs in the current season and archives', () => {
  const club = finish(setDevelopmentGoal(createClub('basketball'), 'reed', 'basketball'))
  const cases = [
    log => { log.from = 1 },
    log => { log.games[0].push(log.games[0][0]) },
    log => { log.games[0][0][0] = 'someone-else' },
    log => { log.games[0][0][1] = 11 },
    log => { log.games[0][0][3] = 7 },
    log => { log.goals.reed.focus = 'multi-sport' },
    log => { log.camp = [[1, 'reed', 'basketball', 'lesson', 'hot-read']] },
  ]
  for (const corrupt of cases) {
    const bad = structuredClone(club)
    corrupt(bad.athleteLog)
    assert.throws(() => reload(bad), /athlete season history/)
  }
  let ending = club
  while (nextFixture(ending)) ending = finish(ending)
  const later = nextSeason(ending, 'hockey')
  later.history[0].athleteLog.games.pop()
  assert.throws(() => reload(later), /athlete season history/)
})
