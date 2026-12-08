import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { planTurn as footballAI } from '../src/football-opponent.ts'
import { createClub, nextFixture, readClub } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { initialRivalRosters } from '../src/rival-rosters.ts'
import { PERSONNEL_POLICY, footballRivalPlan, hockeyRivalPlan } from '../src/rival-policy.ts'
import { ENDGAME_POLICY } from '../src/rival-endgames.ts'
import { scoutFixture } from '../src/rival-scouting.ts'

const engines={basketball,soccer,hockey,football}
const prior={basketball:7,soccer:8,hockey:6,football:4}
for(const sport of Object.keys(engines)){
  test(sport+' personnel-aware career policy is frozen and generates deterministic legal orders',()=>{
    const engine=engines[sport],club=createClub(sport)
    const fixture=nextFixture(club)
    const active=readClub(JSON.stringify(beginClubFixture(club)))
    assert.equal(active.pending.start.opponentPolicy,ENDGAME_POLICY)
    assert.equal(scoutFixture(fixture,active,1,undefined,active.pending.start).personnel,true)
    let saved=active
    for(let turn=0;turn<3;turn++){
      const {match,opponent}=openClubFixture(saved)
      const before=structuredClone(match)
      const reply=opponent(match,1)
      assert.deepEqual(reply,opponent(match,1))
      assert.deepEqual(match,before)
      assert.equal(new Set(reply.map(order=>order.athlete)).size,reply.length)
      assert.ok(reply.length<=3)
      for(const order of reply)assert.ok(engine.legalCommands(match,order.athlete).some(legal=>JSON.stringify(legal)===JSON.stringify(order)))
      const result=engine.resolveTurn(match,[[],reply])
      saved=readClub(JSON.stringify(saveClubTurn(saved,[],result.match,undefined,reply,result.events)))
      assert.deepEqual(openClubFixture(saved).match,result.match)
    }
    const legacy=createClub(sport)
    legacy.league.rivals=initialRivalRosters(1)
    const old=readClub(JSON.stringify(beginClubFixture(legacy)))
    assert.equal(old.pending.start.opponentPolicy,prior[sport])
    assert.equal(scoutFixture(fixture,old,1,undefined,old.pending.start).personnel,false)
    // Version 2 roster fixtures already in progress also retain their policy.
    const previous=structuredClone(active)
    previous.pending.start.opponentPolicy=prior[sport]
    assert.equal(readClub(JSON.stringify(previous)).pending.start.opponentPolicy,prior[sport])
    const invalid=structuredClone(old)
    for(const policy of [PERSONNEL_POLICY,ENDGAME_POLICY]){
      invalid.pending.start.opponentPolicy=policy
      assert.throws(()=>readClub(JSON.stringify(invalid)),/fixture/i)
    }
  })
}

test('football chooses an actual high-defense coverage specialist rather than the first equal-stamina player',()=>{
  const match=football.createMatch(2030,0)
  const stock=footballAI(match,1,'shell')
  const covering=stock.filter(order=>order.kind==='cover-deep')
  assert.ok(covering.length)
  const unused=match.athletes.find(player=>player.team===1&&player.slot>=7&&!stock.some(order=>order.athlete===player.id))
  assert.ok(unused)
  for(const player of match.athletes.filter(player=>player.team===1)){player.defense=0;delete player.technique}
  unused.defense=20
  unused.technique='read-play'
  const improved=footballRivalPlan(match,1,'shell')
  assert.ok(improved.some(order=>order.athlete===unused.id&&order.kind==='cover-deep'))
  assert.equal(improved.filter(order=>order.kind==='cover-deep').length,covering.length)
  assert.doesNotThrow(()=>football.resolveTurn(match,[[],improved]))
})
