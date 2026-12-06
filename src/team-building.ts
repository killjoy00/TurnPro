import { clubAthlete, fixtureLineup, profile, ratings, ROLES, type Club } from './club.ts'
import type { AthleteBuild } from './match.ts'
import type { Fixture, Sport } from './league.ts'
import type { FocusId } from './match-focus.ts'

type Role = { slots: readonly number[]; metric: (build: AthleteBuild) => number }
type Pattern = { title: string; orders: readonly [string, string]; first: Role; second: Role; focus?: FocusId; sameLine?: boolean }
const speed = (b: AthleteBuild) => (b.athletics?.speed ?? 0) + Number(b.speedster === true)
const creator = (b: AthleteBuild) => b.passing * 2 + b.awareness + (b.timing ?? 0) * 2 + Number(b.technique === 'combination-play') * 4 + Number(b.signature === 'call-play') * 3
const finisher = (b: AthleteBuild) => b.finishing * 2 + speed(b) + (b.footwork ?? 0) + Number(b.technique === 'clean-look') * 3
const anchor = (b: AthleteBuild) => b.defense * 2 + (b.athletics?.strength ?? 0) + (b.contact ?? 0) + Number(b.enforcer === true) * 2
const screen = (b: AthleteBuild) => finisher(b) + (b.contact ?? 0) + (b.athletics?.strength ?? 0)
const outlet = (b: AthleteBuild) => b.passing + speed(b) * 2 + (b.footwork ?? 0)
const role = (slots: readonly number[], metric: Role['metric']): Role => ({slots, metric})
const patterns: Record<Sport, readonly Pattern[]> = {
  basketball: [
    {title:'Pick-and-roll partnership',orders:['Pass to the roller','Screen and roll'],first:role([0,1,2],creator),second:role([3,4],screen),focus:'roll-basket'},
    {title:'Drive-and-kick spacing',orders:['Drive and kick out','Catch and shoot'],first:role([0,1,2],creator),second:role([1,2,3],finisher)},
  ],
  soccer: [
    {title:'Midfield-to-forward connection',orders:['Through ball','Run into space'],first:role([5,6,7],creator),second:role([8,9,10],finisher)},
    {title:'Stretch the defensive block',orders:['Switch play','Show wide'],first:role([5,6,7],creator),second:role([8,10],outlet),focus:'wide-switch'},
  ],
  hockey: [
    {title:'Breakout partnership',orders:['Bank outlet','Show at the boards'],first:role([3,4,8,9],creator),second:role([0,1,2,5,6,7],outlet),focus:'bank-breakout',sameLine:true},
    {title:'Screened shooting line',orders:['Screen the goalie','Wrist shot'],first:role([0,1,2,5,6,7],anchor),second:role([0,1,2,5,6,7],finisher),sameLine:true},
  ],
  football: [
    {title:'Quarterback-receiver rhythm',orders:['Quick pass','Slant'],first:role([0],creator),second:role([7,8,9,10],finisher)},
    {title:'Run-fake partnership',orders:['Play-action','Slant'],first:role([0],creator),second:role([7,8,9,10],finisher),focus:'fake-conversion'},
    {title:'Pressure with underneath cover',orders:['Blitz','Cover short routes'],first:role([2,3,5,6],anchor),second:role([1,4,7,8,9,10],anchor),focus:'blitz-sack'},
  ],
}

export function teamCombinations(club: Club, fixture: Fixture) {
  const sport = fixture.sport
  const starters = club.pending?.start?.starters ?? fixtureLineup(club, fixture).starters
  const candidates = starters.map((id, slot) => ({id, slot, name:profile(id).name, position:ROLES[sport][slot], build:ratings(clubAthlete(club,id),sport,slot)}))
  return patterns[sport].flatMap(pattern => {
    const pairs = candidates.filter(a => pattern.first.slots.includes(a.slot)).flatMap(a =>
      candidates.filter(b => a.id !== b.id && pattern.second.slots.includes(b.slot)
        && (!pattern.sameLine || Math.floor(a.slot/5) === Math.floor(b.slot/5))).map(b => ({
          a,b,score:pattern.first.metric(a.build)+pattern.second.metric(b.build)-(200-a.build.stamina-b.build.stamina)*.09,
        })))
    const best = pairs.sort((a,b)=>b.score-a.score || a.a.slot-b.a.slot || a.b.slot-b.b.slot)[0]
    return best ? [{title:pattern.title,orders:pattern.orders,focus:pattern.focus,first:best.a,second:best.b}] : []
  })
}
