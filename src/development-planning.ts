import { athleteSeason } from './athlete-season.ts'
import { athleteCanKeep, clubAthlete, fixtureLineup, keeperSlot, nextFixture, profile, ratings, roleName, roleProgress, ROLES, setStarter, type Club } from './club.ts'
import { seasonSchedule, type Fixture, type Sport } from './league.ts'
import { goalFitsPosition, parseStatGoal, type Stat } from './match-stats.ts'
import { fixtureRotation } from './rotation-planning.ts'

type Opportunity = 'starter'|'rotation'|'rest'|'wrong-role'|'bench'
type GoalFixture = { index:number;fixture:Fixture;slot:number;position:string;opportunity:Opportunity;active:boolean }
type GoalChange = {slot:number;position:string;outgoing:string;incoming:string}
type RoleProposal = {slot:number;key:string;starts:number;rotation:number;changes:GoalChange[];conflicts:string[];fit:number;cost:number}
function opportunity(sport:Sport,stat:Stat,slot:number,rotation=false,openingLine=0):Opportunity{
  if(slot<0)return 'bench'
  if(!goalFitsPosition(sport,stat,slot))return 'wrong-role'
  return rotation || sport==='hockey'&&slot<10&&Math.floor(slot/5)!==openingLine ? 'rotation':'starter'
}
function forecast(club:Club,id:string,sport:Sport,stat:Stat):GoalFixture[]{
  return seasonSchedule(club,club.season).flatMap<GoalFixture>((fixture,index)=>{
    if(index<club.results.length||fixture.sport!==sport)return []
    const active=Boolean(club.pending&&index===club.results.length)
    const frozen=active?club.pending?.start:undefined
    const plan=!active&&index===club.results.length?fixtureRotation(club,fixture):undefined
    const priority=club.priority&&index<club.priority.fixture
    const lineup=frozen?.starters??(priority?fixtureLineup(club,fixture).starters:club.lineups[sport])
    let slot=lineup.indexOf(id)
    let rotating=false
    const bench=frozen?.sport==='basketball'?frozen.match.rotation:plan?.sport==='basketball'?plan:undefined
    if(bench){
      const reserve=frozen?.starters[5]??(plan?.sport==='basketball'?plan.reserve:undefined)
      rotating=id===reserve||slot===bench.slot
      if(id===reserve)slot=bench.slot
    }
    const openingLine=frozen?.sport==='hockey'?frozen.openingLine??0:plan?.sport==='hockey'?plan.openingLine:0
    const rest=slot<0&&priority&&club.priority?.athlete===id&&club.lineups[sport].includes(id)
    return [{index,fixture,slot,position:slot>=0?roleName(sport,slot):'Bench',
      opportunity:rest?'rest':opportunity(sport,stat,slot,rotating,openingLine),active}]
  })
}
function count(rows:readonly GoalFixture[],kind:Opportunity){return rows.filter(row=>row.opportunity===kind).length}
function roleFit(club:Club,id:string,sport:Sport,slot:number){
  if(slot<0)return 0
  const athlete=clubAthlete(club,id),build=ratings(athlete,sport,slot)
  const role=roleName(sport,slot)
  const progress=roleProgress(sport,role,athlete.roleStarts[sport][role]??0)
  // Include football's other side of the ball and the general readiness cost.
  return build[progress.rating]*2+build.awareness+(sport==='football'?build.defense+build.finishing*.5:0)-athlete.fatigue*.08
}
function aptitude(club:Club,id:string,sport:Sport,slot:number,stat:Stat){
  const b=ratings(clubAthlete(club,id),sport,slot)
  const passing=['assists','chances','completions'].includes(stat)
  const defending=['rebounds','steals','interceptions','tackles','recoveries','sacks','stops','pickups'].includes(stat)
  const core=stat==='saves'?b.keeping*2:stat==='screens'?(b.contact??0)*2+b.defense+(b.athletics?.strength??0)*2
    :passing?b.passing*2+(b.timing??0):defending?b.defense*2+(b.contact??0):b.finishing*2+(b.footwork??0)
  return core+b.awareness-(100-b.stamina)*.08
}
function activePositionGoal(club:Club,id:string,sport:Sport){
  const goal=club.athleteLog?.goals?.[id]
  const stat=parseStatGoal(goal?.focus)
  if(!goal?.positionAware||stat?.sport!==sport)return
  const progress=athleteSeason(club,club.season,id).progress
  if(!progress||progress.count>=progress.target)return
  return stat
}

/** Explain the cost of an optional lineup change without silently vetoing it. */
export function displacedDevelopmentGoals(club:Club,sport:Sport,lineup:readonly string[]){
  const ids=club.lineups[sport]
  return ids.flatMap((id,slot)=>{
    const next=lineup.indexOf(id)
    if(next===slot)return []
    const goal=activePositionGoal(club,id,sport)
    if(!goal)return []
    const before=opportunity(sport,goal.stat,slot),after=opportunity(sport,goal.stat,next)
    const rank=(kind:Opportunity)=>kind==='starter'?2:kind==='rotation'?1:0
    return rank(after)<rank(before)?[id]:[]
  })
}

export function developmentPlan(club:Club,id:string){
  const goal=club.athleteLog?.goals?.[id]
  const stat=parseStatGoal(goal?.focus)
  if(!goal?.positionAware||!stat)return
  const progress=athleteSeason(club,club.season,id).progress
  if(!progress||progress.count>=progress.target)return
  const {sport}=stat
  const remaining=progress.target-progress.count
  const fixtures=forecast(club,id,sport,stat.stat)
  const starts=count(fixtures,'starter'),rotation=count(fixtures,'rotation')
  const current=club.lineups[sport].indexOf(id)
  let proposal:RoleProposal|undefined
  if(!club.pending&&nextFixture(club)&&fixtures.length&&starts<remaining){
    for(const slot of ROLES[sport].keys()){
      if(slot===current||!goalFitsPosition(sport,stat.stat,slot)||slot===keeperSlot(sport)&&!athleteCanKeep(clubAthlete(club, id)))continue
      let projected:Club
      try{projected=setStarter(club,sport,slot,id)}catch{continue}
      const lineup=projected.lineups[sport]
      const possible=forecast(projected,id,sport,stat.stat)
      const planned=count(possible,'starter'),reserve=count(possible,'rotation')
      if(planned<=starts && planned+reserve<=starts+rotation)continue
      const changes=lineup.flatMap((incoming,i)=>incoming===club.lineups[sport][i]?[]:
        [{slot:i,position:ROLES[sport][i],outgoing:club.lineups[sport][i],incoming}])
      const conflicts=displacedDevelopmentGoals(club,sport,lineup).filter(other=>other!==id)
      const fit=aptitude(club,id,sport,slot,stat.stat)
      const cost=changes.reduce((sum,change)=>sum+Math.max(0,roleFit(club,change.outgoing,sport,change.slot)-roleFit(projected,change.incoming,sport,change.slot)),0)
      const key=[club.season,club.results.length,id,goal.focus,goal.from,...club.lineups[sport],slot].join('|')
      const item={slot,key,starts:planned,rotation:reserve,changes,conflicts,fit,cost}
      const score=(p:RoleProposal)=>Math.min(remaining,p.starts)*1000+Math.min(remaining,p.rotation)*100-p.conflicts.length*50+p.fit-p.cost
      if(!proposal||score(item)>score(proposal)||score(item)===score(proposal)&&slot<proposal.slot)proposal=item
    }
  }
  return {sport,stat:stat.stat,remaining,fixtures,starts,rotation,proposal}
}

export function applyDevelopmentRole(club:Club,id:string,key:string){
  const plan=developmentPlan(club,id)
  if(!plan?.proposal||plan.proposal.key!==key)throw new Error('The development lineup recommendation has changed. Review the current goal.')
  return setStarter(club,plan.sport,plan.proposal.slot,id)
}
