import * as basketball from './basketball.ts'
import * as soccer from './soccer.ts'
import * as hockey from './hockey.ts'
import * as football from './football.ts'
import { planTurn as basketballAI, type DefenseStyle } from './opponent.ts'
import { planTurn as soccerAI } from './soccer-opponent.ts'
import { planTurn as hockeyAI, type HockeyStyle } from './hockey-opponent.ts'
import { planTurn as footballAI, type FootballStyle } from './football-opponent.ts'
import { contactBonus, closeDownBonus } from './athletics.ts'
import { masteryOrder } from './athlete-abilities.ts'
import { distance, distanceToSegment } from './math.ts'
import { COMMAND_LIMIT, findAthlete, type AthleteSnapshot, type MatchSnapshot, type PlanCommand, type Team } from './match.ts'

// Captured as opponent policy 9 on modern career fixture starts. Older
// recordings continue to use their original planners. These decisions are
// based on visible positioning and builds, never on queued opposing orders
// or the resolver's random state.
export const PERSONNEL_POLICY = 9 as const

type DefensiveFit = {gap:number;value:number}
const contactFit=(player:AthleteSnapshot,kind:string)=>
  (player.defense??0)*2+contactBonus(player)*1.5+closeDownBonus(player)+(player.contact??0)
    + Number(player.technique==='read-play')*2+(player.awareness??0)*.15+player.stamina*.035
    + Number(Boolean(masteryOrder(player,kind)))*2

function sameOrder<C extends PlanCommand>(a:C,b:C){return a.kind===b.kind&&a.target===b.target}
function protectedIdle(player:AthleteSnapshot){return player.signature==='jump-lane'||player.signature==='read-the-boards'}

// Keep the existing system's orders and targets. A specialist can take a
// task only if the real movement preview still reaches a comparable lane.
function refinePersonnel<S extends MatchSnapshot,C extends PlanCommand>(
  match:S,team:Team,baseline:readonly C[],legal:(match:S,id:string)=>C[],
  fit:(order:C)=>DefensiveFit|undefined,
):C[]{
  const plan=[...baseline]
  for(let i=0;i<plan.length;i++){
    const original=plan[i],before=fit(original)
    if(!before)continue
    let selected=original,best=before.value
    for(const athlete of match.athletes){
      if(athlete.team!==team||athlete.id===original.athlete||protectedIdle(athlete)
        ||plan.some(order=>order.athlete===athlete.id))continue
      const option=legal(match,athlete.id).find(order=>sameOrder(order,original))
      const projected=option&&fit(option)
      if(!option||!projected||projected.gap>before.gap+1.5||projected.value<=best+1.5)continue
      best=projected.value;selected=option
    }
    plan[i]=selected
  }
  return plan
}

export function basketballRivalPlan(match:basketball.Match,team:Team,style:DefenseStyle='balanced'){
  const baseline=basketballAI(match,team,style)
  if(basketball.finished(match)||basketball.possessionTeam(match)===team)return baseline
  const holder=basketball.athleteById(match,match.holder)
  return refinePersonnel(match,team,baseline,basketball.legalCommands,order=>{
    if(order.kind!=='mark'&&order.kind!=='deny'&&order.kind!=='protect')return
    const defender=basketball.athleteById(match,order.athlete)
    const to=basketball.projectAssignment(match,defender,order)
    const target=order.kind==='mark'||order.kind==='deny'?basketball.athleteById(match,order.target).position
      :basketball.attackingBasket(match,holder.team)
    const gap=order.kind==='deny'?distanceToSegment(to,holder.position,target):distance(to,target)
    const value=contactFit(defender,order.kind)+defender.strength*.6-gap*3-distance(defender.position,to)*.07
    return {gap,value}
  })
}

export function soccerRivalPlan(match:soccer.Match,team:Team){
  const baseline=soccerAI(match,team)
  if(soccer.finished(match))return baseline
  const holder=findAthlete(match.athletes,match.holder)
  if(holder.team===team)return baseline
  return refinePersonnel(match,team,baseline,soccer.legalCommands,order=>{
    if(order.kind!=='press')return
    const defender=findAthlete(match.athletes,order.athlete)
    const to=soccer.previewPress(match,order)!
    const gap=distance(to,holder.position)
    return {gap,value:contactFit(defender,order.kind)-gap*3-distance(defender.position,to)*.06}
  })
}

function hockeyShotValue(match:hockey.Match,plan:readonly hockey.Command[]){
  const shot=plan.find(order=>order.kind==='shoot'||order.kind==='one-timer')
  if(!shot)return
  const estimate=hockey.previewShot(match,shot,plan)
  if(shot.kind==='shoot')return shot.athlete===match.holder?estimate.goal:undefined
  const passer=hockey.athleteById(match,match.holder)
  const receiver=hockey.athleteById(match,shot.athlete)
  if(!plan.some(order=>order.kind==='pass'&&order.athlete===passer.id&&order.target===receiver.id))return
  const chance=hockey.passChance(match,passer,receiver)
  return chance>=58?chance*estimate.goal/100:0
}

export function hockeyRivalPlan(match:hockey.Match,team:Team,style:HockeyStyle='balanced'){
  const baseline=hockeyAI(match,team,style)
  if(hockey.finished(match))return baseline
  const holder=hockey.athleteById(match,match.holder)
  if(holder.team!==team)return refinePersonnel(match,team,baseline,hockey.legalCommands,order=>{
    if(order.kind!=='forecheck')return
    const defender=hockey.athleteById(match,order.athlete)
    const to=hockey.previewSkating(match,order)!
    const gap=distance(to,holder.position)
    return {gap,value:contactFit(defender,order.kind)-gap*3-distance(defender.position,to)*.06}
  })
  // Preserve the existing special plays and breakout. On an actual shooting
  // opportunity consider all legal direct/screened one-timers, not just the
  // first available screener in roster order.
  if(baseline.some(order=>['walk-point','backdoor-tip','back-post-run','edge-burst','wall-outlet','wall-flash'].includes(order.kind)))return baseline
  const legal=hockey.legalCommands(match,holder.id)
  const screens=match.athletes.filter(player=>player.team===team&&player.id!==holder.id)
    .flatMap(player=>hockey.legalCommands(match,player.id).filter(order=>order.kind==='screen'))
  const setups:hockey.Command[][]=[]
  const direct=legal.find(order=>order.kind==='shoot')
  if(direct)setups.push([direct])
  for(const pass of legal){
    if(pass.kind!=='pass')continue
    const shot=hockey.legalCommands(match,pass.target).find(order=>order.kind==='one-timer')
    if(shot)setups.push([pass,shot])
  }
  const previous=hockeyShotValue(match,baseline)
  let best=baseline,value=previous===undefined?28:previous+2
  for(const setup of setups){
    const plans=[setup,...screens.filter(screen=>!setup.some(order=>order.athlete===screen.athlete)).map(screen=>[...setup,screen])]
    for(const plan of plans){
      const chance=hockeyShotValue(match,plan)
      if(chance===undefined)continue
      const readiness=plan.reduce((sum,order)=>sum+(100-hockey.athleteById(match,order.athlete).stamina)*.012,0)
      const score=chance-(plan.length-1)*1.2-readiness
      if(score>value){best=plan;value=score}
    }
  }
  return best
}

type Probe = {play:football.Play;plan:football.Command[];weight:number}
function footballProbes(match:football.Match):Probe[]{
  const attacking=match.athletes.filter(player=>player.team===match.offense)
  const options=attacking.flatMap(player=>football.legalCommands(match,player.id))
  const calls=options.filter((order):order is football.Play=>order.athlete===match.holder)
  const needed=match.sticks-match.yard
  const blocks=options.filter(order=>order.kind==='run-block')
  const protection=options.filter(order=>order.kind==='protect')
  return calls.flatMap<Probe>(play=>{
    if(play.kind==='punt'||play.kind==='field-goal')return []
    if(!('target' in play))return [{play,plan:[play,...blocks.slice(0,2)],weight:needed<=4?2.8:needed>=8?.9:1.7}]
    const deep=play.kind==='deep-pass'||play.kind==='play-action'
    const routeKind=play.kind==='flat-pass'?'release-flat':play.kind==='cross-pass'?'shallow-cross':deep&&play.kind==='deep-pass'?'go':'slant'
    const route=options.find(order=>order.athlete===play.target&&order.kind===routeKind)
    if(play.kind==='flat-pass'&&!route)return []
    const support=play.kind==='play-action'?blocks:protection
    const plan=[play,...(route?[route]:[]),...support.filter(order=>order.athlete!==play.target)].slice(0,COMMAND_LIMIT)
    return [{play,plan,weight:deep?(needed>=8?1.25:.65):needed<=4?.85:1}]
  })
}

// Score expected public play estimates, not simulated outcomes or revealed
// orders. Keeping the existing call family preserves the rival's identity;
// choose a stronger gap specialist or coverage athlete within that family.
function footballDefenseValue(match:football.Match,defense:readonly football.Command[],probes:readonly Probe[]){
  const needed=match.sticks-match.yard
  let total=0,weights=0
  for(const {play,plan,weight} of probes){
    const estimate=football.playEstimate(match,play,plan,defense)
    const completion=estimate.chance/100*(1-estimate.sack/100)
    const yards=Math.min(estimate.yards,100-match.yard)
    const conversion=Math.max(0,Math.min(1,(yards-needed+3)/6))
    total+=weight*(-yards*completion-conversion*completion*(match.down>=3?8:3)+estimate.pick*.035+estimate.sack*.04)
    weights+=weight
  }
  const fatigue=defense.reduce((sum,order)=>sum+(100-findAthlete(match.athletes,order.athlete).stamina)*.012,0)
  return total/Math.max(1,weights)-fatigue
}

export function footballRivalPlan(match:football.Match,team:Team,style:FootballStyle='balanced'){
  const baseline=footballAI(match,team,style)
  if(football.finished(match)||match.offense===team)return baseline
  const probes=footballProbes(match)
  if(!probes.length)return baseline
  const options=match.athletes.filter(player=>player.team===team).flatMap(player=>football.legalCommands(match,player.id))
  const plan=[...baseline]
  for(let i=0;i<plan.length;i++){
    const original=plan[i]
    if(original.kind!=='cover-short'&&original.kind!=='cover-deep'&&original.kind!=='fill')continue
    let best:football.Command=original,value=footballDefenseValue(match,plan,probes)
    for(const candidate of options){
      if(candidate.kind!==original.kind&&!(original.kind==='fill'&&['plug-middle','set-edge'].includes(candidate.kind)))continue
      if(plan.some((order,j)=>j!==i&&order.athlete===candidate.athlete))continue
      const replacement=plan.map((order,j)=>j===i?candidate:order)
      const score=footballDefenseValue(match,replacement,probes)
      if(score>value+.12){best=candidate;value=score}
    }
    plan[i]=best
  }
  return plan
}
