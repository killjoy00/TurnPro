import assert from 'node:assert/strict'
import test from 'node:test'
import { createClub, setStarter, availableAthleteGoals, developmentPositionAdvice, setDevelopmentGoal, readClub, settleFixture } from '../src/club.ts'
import { athleteSeason } from '../src/athlete-season.ts'
import { beginClubFixture, openClubFixture } from '../src/club-fixture.ts'

test('position-specific goals follow actual assignments and retain legacy save semantics', () => {
  let club = createClub('basketball')
  assert.ok(availableAthleteGoals(club,'okafor').includes('stat/basketball/screens'))
  assert.equal(developmentPositionAdvice(club,'okafor','stat/basketball/rebounds').fits,true)
  club = setDevelopmentGoal(club,'okafor','stat/basketball/rebounds')
  assert.equal(athleteSeason(club,1,'okafor').goal.positionAware,true)
  club = setStarter(club,'basketball',0,'okafor')
  assert.equal(developmentPositionAdvice(club,'okafor','stat/basketball/rebounds').fits,false)
  let active = beginClubFixture(club)
  club = readClub(JSON.stringify(settleFixture(active,[2,0],openClubFixture(active).match.athletes,undefined,undefined,new Map([['okafor',{rebounds:2}]]))))
  assert.equal(athleteSeason(club,1,'okafor').progress.count,0)
  club = setStarter(club,'basketball',4,'okafor')
  active = beginClubFixture(club)
  club = readClub(JSON.stringify(settleFixture(active,[2,0],openClubFixture(active).match.athletes,undefined,undefined,new Map([['okafor',{rebounds:2}]]))))
  assert.equal(athleteSeason(club,1,'okafor').progress.count,1)
  const old = structuredClone(club)
  delete old.athleteLog.goals.okafor.positionAware
  assert.equal(athleteSeason(readClub(JSON.stringify(old)),1,'okafor').progress.count,2)
})
