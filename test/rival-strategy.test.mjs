import assert from 'node:assert/strict'
import test from 'node:test'
import { createClub, nextFixture, readClub, settleFixture } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { prepareRivalFixture, withRivalPreparation } from '../src/rival-strategy.ts'
import { scoutFixture } from '../src/rival-scouting.ts'
import { initialRivalRosters } from '../src/rival-rosters.ts'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'

const scenarios=[
  ['basketball',basketball,{assists:3,shots:3,makes:3},'assisted-baskets','pressure',[6,2]],
  ['soccer',soccer,{chances:3,shots:2,goals:2},'created-chances','compact',[2,0]],
  ['hockey',hockey,{screens:2,shots:3,goals:2},'net-front-screen','slot',[2,0]],
  ['football',football,{passes:4,completions:3},'passing-rhythm','shell',[14,7]],
]
function rematch(sport,stats,score,legacy=false) {
  let club=createClub(sport)
  if (legacy) club.league.rivals=initialRivalRosters(1)
  assert.equal(prepareRivalFixture(club,1,nextFixture(club)),undefined)
  for(let i=0;i<3;i++){
    const active=beginClubFixture(club)
    const players=openClubFixture(active).match.athletes
    const statLog=i===0&&stats?new Map([[active.pending.start.starters[0],stats]]):undefined
    club=settleFixture(active,i===0?score:[1,0],players,undefined,undefined,statLog)
  }
  assert.equal(nextFixture(club).rival,'Forge')
  return club
}
const style=start=>start.sport==='basketball'?start.defense:start.sport==='soccer'?start.match.shapes[1]:start.style

for(const [sport,engine,stats,rule,expected,score] of scenarios) {
  test(sport+' rematch prepares a real system from the last completed meeting and freezes it at kickoff',()=>{
    const club=rematch(sport,stats,score)
    const fixture=nextFixture(club)
    const preparation=prepareRivalFixture(club,1,fixture)
    assert.equal(preparation.rule,rule)
    assert.equal(preparation.sourceFixture,0)
    assert.equal(withRivalPreparation(fixture,preparation)[sport],expected)
    const scout=scoutFixture(fixture,club,1)
    assert.match(scout.preparation.evidence,/Season 1, fixture 1/)
    assert.equal(scout.preparedFixture[sport],expected)
    const active=readClub(JSON.stringify(beginClubFixture(club)))
    assert.deepEqual(active.pending.start.preparation,preparation)
    assert.equal(style(active.pending.start),expected)
    const {match,opponent}=openClubFixture(active)
    const orders=opponent(match,1)
    const resolved=engine.resolveTurn(match,[[],orders])
    const saved=saveClubTurn(active,[],resolved.match,undefined,orders,resolved.events)
    // A later historical correction cannot rewrite a committed fixture's preparation.
    for (const appearance of saved.athleteLog.games[0]) delete appearance[6]
    saved.athleteLog.games[0]=saved.athleteLog.games[0].map(entry=>entry.slice(0,6))
    const restored=readClub(JSON.stringify(saved))
    assert.deepEqual(openClubFixture(restored).match,resolved.match)
    assert.equal(style(restored.pending.start),expected)
    assert.deepEqual(scoutFixture(fixture,restored,1,undefined,restored.pending.start).preparation,scout.preparation)
    const forged=structuredClone(active)
    forged.pending.start.preparation.rule='passing-rhythm'===rule?'screen-action':'passing-rhythm'
    assert.throws(()=>readClub(JSON.stringify(forged)),/fixture/i)
  })
}

test('missing statistics, an opponent win, and version-one rosters keep the original system',()=>{
  for (const [sport,,stats,, ,score] of scenarios){
    for(const club of [rematch(sport,undefined,score),rematch(sport,stats,[0,1]),rematch(sport,stats,score,true)]){
      const fixture=nextFixture(club)
      assert.equal(prepareRivalFixture(club,1,fixture),undefined)
      const active=beginClubFixture(club)
      assert.equal(active.pending.start.preparation,undefined)
      assert.equal(style(active.pending.start),fixture[sport])
    }
  }
})
