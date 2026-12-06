import { seasonSchedule, type Fixture, type SeasonRecord, type Sport } from './league.ts'
import type { MatchStats, Stat } from './match-stats.ts'

// A deliberately small, public-information rematch policy. Each rule has a
// concrete existing opponent system. It never looks at current player orders,
// training, equipped builds, random rolls, or an unfinished fixture.
const RULES = {
  'screen-action': { sport:'basketball', style:'switch', stat:'screens', minimum:2, explanation:'Switch screening actions to disrupt the roll.' },
  'assisted-baskets': { sport:'basketball', style:'pressure', stat:'assists', minimum:3, explanation:'Deny the passing lanes that produced assisted baskets.' },
  'scoring-volume': { sport:'basketball', style:'help', stat:'makes', minimum:3, explanation:'Commit more help toward the scoring threat; watch for a kick-out.' },
  'created-chances': { sport:'soccer', style:'compact', stat:'chances', minimum:3, explanation:'Close the central lanes and defend the box in a deeper block.' },
  'shot-volume': { sport:'soccer', style:'press', stat:'shots', minimum:4, explanation:'Apply pressure before the next shooting opportunity develops.' },
  'net-front-screen': { sport:'hockey', style:'slot', stat:'screens', minimum:2, explanation:'Protect the slot and cover the far post against net-front traffic.' },
  'puck-distribution': { sport:'hockey', style:'pressure', stat:'assists', minimum:2, explanation:'Forecheck the distributor and make the first outlet harder.' },
  'crease-shots': { sport:'hockey', style:'slot', stat:'shots', minimum:4, explanation:'Keep extra coverage around the scoring area.' },
  'passing-rhythm': { sport:'football', style:'shell', stat:'completions', minimum:3, explanation:'Keep more defenders in coverage against the established passing attack.' },
  'non-passing-score': { sport:'football', style:'balanced', stat:'touchdowns', minimum:1, explanation:'Use situational run fits and coverage rather than assuming a passing-heavy attack.' },
} as const satisfies Record<string,{ sport:Sport; style:string; stat:Stat; minimum:number; explanation:string }>
type PreparationRule = keyof typeof RULES

export type RivalPreparation = {
  version:1
  rule:PreparationRule
  sourceSeason:number
  sourceFixture:number // zero based
  count:number
}

type Meeting = { record:SeasonRecord; season:number; index:number }
function latestMeeting(record:SeasonRecord,season:number,fixture:Fixture):Meeting|undefined {
  const index=seasonSchedule(record,season).slice(0,record.results.length)
    .findLastIndex(game=>game.rival===fixture.rival && game.sport===fixture.sport)
  return index<0?undefined:{record,season,index}
}

export function prepareRivalFixture(record:SeasonRecord,season:number,fixture:Fixture,prior?:SeasonRecord):RivalPreparation|undefined {
  if (!record.league || record.league.rivals?.version===1) return
  const meeting=latestMeeting(record,season,fixture) ?? (prior && latestMeeting(prior,season-1,fixture))
  if (!meeting) return
  const {record:history,index}=meeting
  const score=history.results[index]
  // Don't churn a winning rival's plan or infer a pattern from a scoreless draw.
  if (score[0]===0 || score[0]<score[1]) return
  const log=history.athleteLog
  const appearances=log && log.games[index-log.from]
  if (!appearances?.length || appearances.some(appearance=>appearance[6]===undefined)) return
  const totals:MatchStats={}
  for (const appearance of appearances) for (const [key,value] of Object.entries(appearance[6]!)) {
    const stat=key as Stat
    totals[stat]=(totals[stat]??0)+value
  }
  const rules=(Object.keys(RULES) as PreparationRule[]).filter(rule=>RULES[rule].sport===fixture.sport)
  const rule=rules.find(rule=>{
    if (rule==='non-passing-score' && (totals.completions??0)!==0) return false
    return (totals[RULES[rule].stat]??0)>=RULES[rule].minimum
  })
  if (!rule) return
  return {version:1,rule,sourceSeason:meeting.season,sourceFixture:index,count:totals[RULES[rule].stat]!}
}

export function withRivalPreparation(fixture:Fixture,preparation?:RivalPreparation):Fixture {
  if (!preparation) return fixture
  const rule=RULES[preparation.rule]
  if (rule.sport!==fixture.sport) throw new Error('The rival preparation is for another sport.')
  return {...fixture,[rule.sport]:rule.style}
}

const integer=(value:unknown,min:number,max:number):value is number=>
  typeof value==='number'&&Number.isSafeInteger(value)&&value>=min&&value<=max

export function validRivalPreparation(value:unknown,sport:Sport,style:unknown):value is RivalPreparation {
  if (!value || typeof value!=='object' || Array.isArray(value)) return false
  const entry=value as Record<string,unknown>
  if (Object.keys(entry).length!==5 || entry.version!==1 || typeof entry.rule!=='string' || !Object.hasOwn(RULES,entry.rule)) return false
  const rule=RULES[entry.rule as PreparationRule]
  return rule.sport===sport && rule.style===style && integer(entry.sourceSeason,1,Number.MAX_SAFE_INTEGER)
    && integer(entry.sourceFixture,0,100) && integer(entry.count,rule.minimum,10000)
}
export function rivalPreparationDescription(preparation:RivalPreparation) {
  const rule=RULES[preparation.rule]
  const labels:Partial<Record<Stat,string>>={screens:'screens',assists:'assists',makes:'made baskets',chances:'chances created',shots:'shots',completions:'completions',touchdowns:'touchdowns'}
  return { evidence:`${preparation.count} ${labels[rule.stat]} · Season ${preparation.sourceSeason}, fixture ${preparation.sourceFixture+1}`,
    response:rule.explanation }
}
