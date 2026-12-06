import assert from 'node:assert/strict'
import test from 'node:test'
import { createClub, setStarter, availableAthleteGoals, developmentPositionAdvice, setDevelopmentGoal, readClub, settleFixture } from '../src/club.ts'
import { athleteSeason } from '../src/athlete-season.ts'
import { developmentPlan, applyDevelopmentRole, displacedDevelopmentGoals } from '../src/development-planning.ts'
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


test('a quarterback development plan restores the actual eligible slot and warns about displaced goals',()=>{
  let club=createClub('football')
  club=setDevelopmentGoal(club,'reed','stat/football/completions')
  club=setStarter(club,'football',7,'reed')
  // Vale's new QB slot is incompatible with a catching goal; move Santos into the
  // quarterback role with a completions goal before recommending Reed's return.
  club=setStarter(club,'football',0,'santos')
  club=setDevelopmentGoal(club,'santos','stat/football/completions')
  const original=structuredClone(club)
  const plan=developmentPlan(club,'reed')
  assert.equal(plan.starts,0)
  assert.equal(plan.remaining,3)
  assert.equal(plan.proposal.slot,0)
  assert.equal(plan.proposal.starts,4)
  assert.deepEqual(plan.proposal.conflicts,['santos'])
  const next=applyDevelopmentRole(club,'reed',plan.proposal.key)
  assert.deepEqual(club,original)
  assert.equal(next.lineups.football[0],'reed')
  assert.equal(next.lineups.football[7],'santos')
  assert.deepEqual(displacedDevelopmentGoals(club,'football',next.lineups.football),['santos'])
  assert.equal(developmentPlan(next,'reed').starts,4)
  assert.throws(()=>applyDevelopmentRole(next,'reed',plan.proposal.key),/changed/)
  const restored=readClub(JSON.stringify(beginClubFixture(next)))
  assert.equal(restored.pending.start.starters[0],'reed')
  assert.equal(developmentPlan(restored,'reed').fixtures[0].active,true)
  assert.equal(developmentPlan(restored,'reed').proposal,undefined)
})

test('hockey reserve assignments are opportunities, not guaranteed starts, and preserve the keeper',()=>{
  let club=createClub('hockey')
  club=setDevelopmentGoal(club,'vale','stat/hockey/goals')
  club=setStarter(club,'hockey',6,'vale')
  const plan=developmentPlan(club,'vale')
  assert.equal(plan.starts,0)
  assert.equal(plan.rotation,4)
  assert.ok(plan.proposal.slot<5)
  const next=applyDevelopmentRole(club,'vale',plan.proposal.key)
  assert.equal(next.lineups.hockey[10],'shaw')
  assert.equal(new Set(next.lineups.hockey).size,11)
  assert.equal(developmentPlan(next,'vale').starts,4)
})
