import { activeRoster, clubAthlete, fixtureLineup, keeperSlot, nextFixture, profile, ratings, ROLES, setStarter, type Club, type ClubAthlete } from './club.ts'
import type { AthleteBuild } from './match.ts'
import type { Fixture, Sport } from './league.ts'
import type { FocusId } from './match-focus.ts'
import type { Signature } from './athlete-abilities.ts'

type Metric = (build: AthleteBuild) => number
type Role = { slots: readonly number[]; metric: Metric }
type Pattern = {
  id: string; title: string; orders: readonly [string, string]; first: Role; second: Role
  explanation: string; focus?: FocusId; sameLine?: boolean
}
const speed = (b: AthleteBuild) => (b.athletics?.speed ?? 0) + Number(b.speedster === true)
const strength = (b: AthleteBuild) => (b.athletics?.strength ?? 0) + Number(b.enforcer === true)
const move = (b: AthleteBuild, signature: Signature, side: 'primary' | 'alternate') =>
  Number(b.signature === signature && (b.signatureVariant === side || b.signatureVariant === 'both'))
const creator: Metric = b => b.passing * 2 + b.awareness + (b.timing ?? 0) * 2
  + Number(b.technique === 'combination-play') * 4 + Number(b.signature === 'call-play' && b.stamina >= 55) * 3
const finisher: Metric = b => b.finishing * 2 + speed(b) + (b.footwork ?? 0) + Number(b.technique === 'clean-look') * 3
const anchor: Metric = b => b.defense * 2 + strength(b) * 2 + (b.contact ?? 0) + b.awareness
const screen: Metric = b => finisher(b) + (b.contact ?? 0) + strength(b) * 2
const outlet: Metric = b => b.passing + speed(b) * 2 + (b.footwork ?? 0)
const role = (slots: readonly number[], metric: Metric): Role => ({ slots, metric })
const patterns: Record<Sport, readonly Pattern[]> = {
  basketball: [
    {id:'roll',title:'Pick-and-roll partnership',orders:['Lead the roller','Screen and roll'],
      explanation:'A reliable creator feeds a strong roller. The defender can switch or tag the roll; inspect the contest before committing.',
      first:role([0,1,2],b=>creator(b)+3*move(b,'court-vision','primary')),
      second:role([3,4],screen),focus:'roll-basket'},
    {id:'kick',title:'Drive-and-kick spacing',orders:['Pass out of the drive','Catch and shoot'],
      explanation:'Pair a distributor who can reach the perimeter with a clean-look shooter; first draw help into the paint.',
      first:role([0,1,2],creator),second:role([1,2,3],b=>finisher(b)+3*move(b,'scoring-instinct','primary'))},
  ],
  soccer: [
    {id:'through',title:'Midfield-to-forward connection',orders:['Through ball','Run into space'],
      explanation:'A timed passing build and a quick finishing runner threaten the high line. Check offside and the projected interception lane.',
      first:role([5,6,7],b=>creator(b)+3*move(b,'field-vision','primary')),
      second:role([8,9,10],b=>finisher(b)+3*move(b,'change-of-pace','primary'))},
    {id:'switch',title:'Stretch the defensive block',orders:['Switch play','Show wide'],
      explanation:'A field switch and a wide outlet stretch a compact block; timing and movement matter more than duplicating shooting specialists.',
      first:role([5,6,7],b=>creator(b)+3*move(b,'field-vision','alternate')),second:role([8,10],outlet),focus:'wide-switch'},
  ],
  hockey: [
    {id:'bank',title:'Breakout partnership',orders:['Bank outlet','Show at the boards'],
      explanation:'A puck-moving defenseman and a quick boards outlet work on the same line. Read the bank and the opposing forecheck.',
      first:role([3,4,8,9],b=>creator(b)+3*move(b,'breakout-vision','primary')),
      second:role([0,1,2,5,6,7],outlet),focus:'bank-breakout',sameLine:true},
    {id:'screen',title:'Screened shooting line',orders:['Screen the goalie','Wrist shot'],
      explanation:'A strong net-front player can obstruct the keeper while a finishing teammate shoots. Both must be on the ice.',
      first:role([0,1,2,5,6,7],b=>anchor(b)+3*move(b,'net-front','primary')),
      second:role([0,1,2,5,6,7],b=>finisher(b)+3*move(b,'sniper-instinct','primary')),focus:'screened-goal',sameLine:true},
  ],
  football: [
    {id:'slant',title:'Quarterback-receiver rhythm',orders:['Quick pass','Slant'],
      explanation:'An accurate quarterback and a short-route specialist work against open underneath coverage. Check the protection and coverage preview.',
      first:role([0],b=>creator(b)+3*move(b,'pocket-command','alternate')),
      second:role([7,8,9,10],b=>finisher(b)+3*move(b,'route-finisher','primary'))},
    {id:'fake',title:'Run-fake partnership',orders:['Play-action','Slant'],
      explanation:'A run-fake passer and route finisher can exploit run fits, provided the pass protection holds.',
      first:role([0],b=>creator(b)+3*move(b,'pocket-command','primary')),
      second:role([7,8,9,10],b=>finisher(b)+3*move(b,'route-finisher','primary')),focus:'fake-conversion'},
    {id:'pressure',title:'Pressure with underneath cover',orders:['Blitz','Cover short routes'],
      explanation:'A rusher and a separate coverage defender can deny the quick outlet. The same two-way athletes still occupy their offensive positions.',
      first:role([2,3,5,6],anchor),second:role([1,4,7,8,9,10],b=>anchor(b)+3*move(b,'gap-reader','primary')+3*move(b,'coverage-handoff','primary')),focus:'blitz-sack'},
  ],
}

type Candidate = { id: string; slot: number; name: string; position: string; specialty: ClubAthlete['specialty']; build: AthleteBuild }
type Pair = { first: Candidate; second: Candidate; score: number }
export type PartnershipPlan = Pair & {
  key: string; lineup: string[]; improvement: number; displacedCost: number
  changes: { slot: number; position: string; outgoing: string; incoming: string }[]
}
const readiness = (b: AthleteBuild) => (100-b.stamina)*.09
const rounded = (n: number) => Math.round(n*10)/10
function roleScore(metric: Metric, candidate: Candidate) { return metric(candidate.build)-readiness(candidate.build) }
function pairScore(pattern: Pattern, first: Candidate, second: Candidate) {
  const a = roleScore(pattern.first.metric, first), b = roleScore(pattern.second.metric, second)
  // Prefer two capable participants rather than allowing one star to mask a weak partner.
  return a+b+Math.min(a,b)*.2
}
function sameLine(pattern: Pattern, a: number, b: number) {
  return a !== b && (!pattern.sameLine || Math.floor(a/5) === Math.floor(b/5))
}
function comparePair(a: Pair, b: Pair) {
  return b.score-a.score || a.first.slot-b.first.slot || a.second.slot-b.second.slot
    || a.first.id.localeCompare(b.first.id) || a.second.id.localeCompare(b.second.id)
}

export function prospectPartnership(club: Club, athlete: ClubAthlete, sport: Sport, slot: number) {
  const ids = club.lineups[sport]
  const candidate = (player: ClubAthlete, at: number): Candidate => ({
    id: player.id, name: profile(player.id).name, specialty: player.specialty, slot: at, position: ROLES[sport][at],
    build: ratings(player, sport, at),
  })
  const incoming = candidate(athlete, slot)
  const current = candidate(clubAthlete(club, ids[slot]), slot)
  return patterns[sport].flatMap(pattern => {
    const compare = (candidateSlots: readonly number[], partnerSlots: readonly number[], incomingFirst: boolean) => {
      if (!candidateSlots.includes(slot)) return []
      return partnerSlots.filter(other => sameLine(pattern, slot, other) && ids[other] !== athlete.id).map(other => {
        const partner = candidate(clubAthlete(club, ids[other]), other)
        const improvement = incomingFirst ? pairScore(pattern, incoming, partner) - pairScore(pattern, current, partner)
          : pairScore(pattern, partner, incoming) - pairScore(pattern, partner, current)
        return { partner, order: pattern.orders[incomingFirst ? 0 : 1], partnerOrder: pattern.orders[incomingFirst ? 1 : 0],
          title: pattern.title, improvement: rounded(improvement) }
      })
    }
    return [...compare(pattern.first.slots, pattern.second.slots, true), ...compare(pattern.second.slots, pattern.first.slots, false)]
  }).filter(row => row.improvement > 0).sort((a, b) => b.improvement - a.improvement)[0]
}

// Role fit at all *other* positions is an opportunity cost, not a win probability.
// Hockey reserves and football two-way assignments are included.
function supportFit(sport: Sport, candidate: Candidate) {
  const { slot, build: b } = candidate
  const positional = slot === keeperSlot(sport) ? b.keeping*2+b.awareness
    : sport === 'basketball' ? slot === 0 ? creator(b)*.7 : slot >= 3 ? screen(b)*.7 : finisher(b)
    : sport === 'soccer' ? slot <= 4 ? anchor(b) : slot <= 7 ? creator(b)*.7 : finisher(b)
    : sport === 'hockey' ? slot%5 >= 3 ? (anchor(b)+outlet(b))*.6 : slot%5 === 0 ? creator(b)*.7 : finisher(b)
    : slot === 0 ? creator(b)*.6+anchor(b)*.5 : slot >= 7 ? (anchor(b)+finisher(b))*.65
      : slot === 1 ? (anchor(b)+finisher(b))*.65 : (anchor(b)+strength(b)*2)*.9
  return positional-readiness(b)
}
function assign(ids: string[], slot: number, id: string) {
  const from = ids.indexOf(id)
  if (from >= 0) ids[from] = ids[slot]
  ids[slot] = id
}
function planKey(pattern: Pattern, before: readonly string[], after: readonly string[]) {
  return [pattern.id,...before,...after].join('|')
}

export function teamCombinations(club: Club, fixture: Fixture) {
  const sport = fixture.sport
  const starters = (club.pending?.start?.starters ?? fixtureLineup(club,fixture).starters).slice(0,ROLES[sport].length)
  const keeper = keeperSlot(sport)
  const actualFixture = nextFixture(club)
  const editable = !club.pending && !club.priority && actualFixture?.sport === sport && actualFixture.seed === fixture.seed
  const candidates = new Map<string, Candidate>()
  const athletes = new Map(club.roster.map(player=>[player.id,player]))
  const candidate = (id: string, slot: number) => {
    const key = id+'/'+slot
    let item = candidates.get(key)
    if (!item) {
      const player = athletes.get(id) ?? clubAthlete(club,id)
      item = {id,slot,name:profile(id).name,position:ROLES[sport][slot],specialty:player.specialty,build:ratings(player,sport,slot)}
      candidates.set(key,item)
    }
    return item
  }
  const occupied = starters.map(candidate)
  // Enumerate a bounded shortlist per role, retaining every current starter
  // for that slot. This remains usable after many seasons of academy recruits.
  function choices(slot: number, metric: Metric) {
    const ranked = activeRoster(club).filter(player=>keeper < 0 || player.id !== starters[keeper])
      .map(player=>candidate(player.id,slot))
      .sort((a,b)=>roleScore(metric,b)-roleScore(metric,a)||a.id.localeCompare(b.id))
    const top = ranked.slice(0,8)
    if (!top.some(p=>p.id===starters[slot])) top.push(candidate(starters[slot],slot))
    return top
  }
  return patterns[sport].flatMap(pattern=>{
    const slotPairs = pattern.first.slots.flatMap(a=>pattern.second.slots.filter(b=>sameLine(pattern,a,b)).map(b=>[a,b] as const))
    const current = slotPairs.map(([a,b])=>({first:occupied[a],second:occupied[b],score:pairScore(pattern,occupied[a],occupied[b])}))
      .sort(comparePair)[0]
    if (!current) return []
    let plan: PartnershipPlan | undefined
    if (editable) {
      const firstChoices = new Map(pattern.first.slots.map(slot=>[slot,choices(slot,pattern.first.metric)]))
      const secondChoices = new Map(pattern.second.slots.map(slot=>[slot,choices(slot,pattern.second.metric)]))
      for (const [a,b] of slotPairs) for (const first of firstChoices.get(a)!) for (const second of secondChoices.get(b)!) {
        if (first.id===second.id) continue
        const score = pairScore(pattern,first,second)
        if (score-current.score < 1) continue
        const lineup = [...starters]
        assign(lineup,a,first.id); assign(lineup,b,second.id)
        if (keeper >= 0 && lineup[keeper]!==starters[keeper]) continue
        const changes = lineup.flatMap((id,slot)=>id===starters[slot]?[]:[{slot,position:ROLES[sport][slot],outgoing:starters[slot],incoming:id}])
        if (!changes.length) continue
        const displacedCost = changes.filter(({slot})=>slot!==a && slot!==b)
          .reduce((cost,{slot,incoming})=>cost+Math.max(0,supportFit(sport,occupied[slot])-supportFit(sport,candidate(incoming,slot))),0)
        const improvement = score-current.score-displacedCost
        if (improvement<1) continue
        if (!plan || improvement>plan.improvement || improvement===plan.improvement && changes.length<plan.changes.length) {
          plan={first,second,score,improvement,displacedCost,changes,lineup,key:planKey(pattern,starters,lineup)}
        }
      }
    }
    return [{id:pattern.id,title:pattern.title,orders:pattern.orders,explanation:pattern.explanation,focus:pattern.focus,
      ...current,score:rounded(current.score),plan:plan&&{...plan,score:rounded(plan.score),improvement:rounded(plan.improvement),displacedCost:rounded(plan.displacedCost)}}]
  })
}

export function applyPartnership(club: Club, fixture: Fixture, id: string, key: string): Club {
  const plan = teamCombinations(club,fixture).find(pair=>pair.id===id)?.plan
  if (!plan || plan.key!==key) throw new Error('The partnership recommendation has changed. Review the current lineup first.')
  const next = setStarter(setStarter(club,fixture.sport,plan.first.slot,plan.first.id),fixture.sport,plan.second.slot,plan.second.id)
  if (next.lineups[fixture.sport].some((athlete,slot)=>athlete!==plan.lineup[slot])) throw new Error('The partnership lineup has changed.')
  return next
}
