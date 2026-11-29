import { creditFocus, isFocusForSport, type FocusId } from './match-focus.ts'
import * as basketball from './basketball.ts'
import * as soccer from './soccer.ts'
import * as hockey from './hockey.ts'
import * as football from './football.ts'
import { clubAthlete, fixtureLineup, nextFixture, physicalProfile, physicalRatings, ratings, settleFixture, startFixture, type Club, type Sport } from './club.ts'
import { planTurn as basketballAI, planTurnV1 as basketballV1, planTurnV2 as basketballV2, type DefenseStyle } from './opponent.ts'
import { planTurn as soccerAI, planTurnV1 as soccerV1, planTurnV2 as soccerV2 } from './soccer-opponent.ts'
import { planTurn as hockeyAI, planTurnV1 as hockeyV1, type HockeyStyle } from './hockey-opponent.ts'
import { planTurn as footballAI, planTurnV1 as footballV1, type FootballStyle } from './football-opponent.ts'
import { FIXTURE_START_V1, OPPONENT_POLICY_V1, OPPONENT_POLICY_V2, OPPONENT_POLICY_V3, type FixtureStart, type VersionedMatch } from './fixture-start.ts'
import type { AthleteBuild, MatchSnapshot, PlanCommand, Plans, Team, TurnEvent } from './match.ts'
import { rivalSignature, TURN_LIMITS, type Fixture } from './league.ts'

const RULES: Record<Sport, number> = {
  basketball: basketball.RULES_VERSION, soccer: soccer.RULES_VERSION,
  hockey: hockey.RULES_VERSION, football: football.RULES_VERSION,
}

export interface LoggedTurn {
  turn: number
  score: [number, number]
  events: TurnEvent[]
}

function applyLineup(lineup: AthleteBuild[], sport: 'basketball' | 'soccer', match: MatchSnapshot, rival: string) {
  match.teams = ['Comets', rival]
  match.athletes.filter(player => player.team === 0).forEach((player, slot) => {
    const { finishing, keeping, stride, power, ...stats } = lineup[slot]
    const physical = stride === undefined ? {} : sport === 'basketball' ? { speed: stride, strength: power } : { pace: stride }
    Object.assign(player, stats, physical, sport === 'basketball' ? { shooting: finishing } : { finishing, keeping })
  })
}

function captureStart(club: Club, fixture: Fixture, rules: number, legacy: boolean): FixtureStart {
  const { starters } = fixtureLineup(club, fixture)
  const header = { version: FIXTURE_START_V1, opponentPolicy: legacy ? OPPONENT_POLICY_V1 : OPPONENT_POLICY_V3, starters } as const
  const lineup = starters.map((id, slot) => {
    const athlete = clubAthlete(club, id)
    const traits = legacy ? club.pending?.athletics?.[slot] ?? athlete.athletics : physicalProfile(athlete)
    const build = ratings(athlete, fixture.sport, slot, traits)
    return legacy ? build : { ...build, clubId: id, ...physicalRatings(id) }
  })
  const { sport, seed, rival } = fixture
  const scouted = legacy ? undefined : rivalSignature(fixture)
  if (sport === 'basketball') {
    const match = basketball.createMatch(seed)
    if (rules === basketball.PREVIOUS_RULES_VERSION) match.rulesVersion = rules
    applyLineup(lineup, sport, match, rival)
    if (scouted) match.athletes.find(player => player.id === `1-${scouted.slot}`)!.signature = scouted.signature
    return { ...header, sport, match, defense: fixture.basketball }
  }
  if (sport === 'soccer') {
    const match = soccer.createMatch(seed, 0, 3, fixture.soccer)
    if (rules === soccer.PREVIOUS_RULES_VERSION) match.rulesVersion = rules
    applyLineup(lineup, sport, match, rival)
    if (scouted) match.athletes.find(player => player.id === `1-${scouted.slot}`)!.signature = scouted.signature
    return { ...header, sport, match }
  }
  if (sport === 'hockey') {
    const match = hockey.createMatch(seed, 0, lineup)
    match.teams = ['Comets', rival]
    if (scouted?.signature === 'walk-point' || scouted?.signature === 'crash-crease' || scouted?.signature === 'seal-boards') {
      match.rivalSignature = scouted.signature
      hockey.athleteById(match, '1-0').signature = scouted.signature
    }
    return { ...header, sport, match, style: fixture.hockey }
  }
  const match = football.createMatch(seed, 0, lineup)
  if (rules === football.PREVIOUS_RULES_VERSION) match.rulesVersion = rules
  match.teams = ['Comets', rival]
  if (scouted?.signature === 'chip-release' || scouted?.signature === 'alert-pass' || scouted?.signature === 'cutback-run') match.rivalSignature = scouted.signature
  return { ...header, sport, match, style: fixture.football }
}

export function beginClubFixture(club: Club, focus?: FocusId): Club {
  const fixture = nextFixture(club)
  if (!fixture) throw new Error('This season is complete.')
  if (focus !== undefined && !isFocusForSport(focus, fixture.sport)) throw new Error('Choose a focus for this sport.')
  const rules = RULES[fixture.sport]
  const started = startFixture(club, rules)
  const start = captureStart(started, fixture, rules, false)
  return { ...started, pending: { rules, turns: [], start, opponentPlans: [], ...(focus ? { focus: { id: focus } } : {}) } }
}

function replay<S extends VersionedMatch, C extends PlanCommand>(
  pending: NonNullable<Club['pending']>, initial: S, opponent: (match: S, team: Team) => C[],
  resolve: (match: S, plans: Plans<C>) => { match: S; events: TurnEvent[] },
  setFormation?: (match: S, formation: football.Formation) => S,
) {
  if (pending.rules !== initial.rulesVersion) throw new Error('This fixture uses a different rules version.')
  let match = structuredClone(initial)
  const history: LoggedTurn[] = []
  const opponentPlans: C[][] = []
  for (const [index, orders] of pending.turns.entries()) {
    const formation = pending.formations?.[index]
    if (formation && setFormation) match = setFormation(match, formation)
    const stored = pending.opponentPlans?.[index] as C[] | null | undefined
    if (stored == null && pending.start) throw new Error('A committed opponent plan is missing.')
    const reply = stored ?? opponent(match, 1)
    opponentPlans.push(reply.map(order => ({ ...order })))
    const next = resolve(match, [orders as C[], reply])
    history.push({ turn: match.turn, score: next.match.score, events: next.events })
    match = next.match
  }
  if (pending.focus) {
    const earned = creditFocus({ id: pending.focus.id }, history.flatMap(turn => turn.events))
    if (earned.athlete !== pending.focus.athlete || earned.athleteId !== pending.focus.athleteId) {
      throw new Error('The match focus does not match the saved plays.')
    }
  }
  return { match, history, opponentPlans, opponent }
}

function replayFromStart(pending: NonNullable<Club['pending']>, start: FixtureStart) {
  if (start.sport === 'basketball') {
    const plan = start.opponentPolicy === OPPONENT_POLICY_V1 ? basketballV1
      : start.opponentPolicy === OPPONENT_POLICY_V2 ? basketballV2 : basketballAI
    const opponent = (match: basketball.Match, team: Team) => plan(match, team, start.defense)
    return { sport: start.sport, defense: start.defense, ...replay(pending, start.match, opponent, basketball.resolveTurn) }
  }
  if (start.sport === 'soccer') {
    const opponent = start.opponentPolicy === OPPONENT_POLICY_V1 ? soccerV1
      : start.opponentPolicy === OPPONENT_POLICY_V2 ? soccerV2 : soccerAI
    return { sport: start.sport, ...replay(pending, start.match, opponent, soccer.resolveTurn) }
  }
  if (start.sport === 'hockey') {
    const plan = start.opponentPolicy === OPPONENT_POLICY_V1 ? hockeyV1 : hockeyAI
    const opponent = (match: hockey.Match, team: Team) => plan(match, team, start.style)
    return { sport: start.sport, style: start.style, ...replay(pending, start.match, opponent, hockey.resolveTurn) }
  }
  const plan = start.opponentPolicy === OPPONENT_POLICY_V1 ? footballV1 : footballAI
  const opponent = (match: football.Match, team: Team) => plan(match, team, start.style)
  return { sport: start.sport, style: start.style, ...replay(pending, start.match, opponent, football.resolveTurn, football.setFormation) }
}

export function upgradeClubFixture(club: Club): Club {
  const pending = club.pending
  if (!pending || pending.start) return club
  const fixture = nextFixture(club)
  if (!fixture) throw new Error('There is no current fixture.')
  const start = captureStart(club, fixture, pending.rules, true)
  const { opponentPlans } = replayFromStart(pending, start)
  const { athletics, ...saved } = pending
  return { ...club, pending: { ...saved, start, opponentPlans } }
}

export function openClubFixture(club: Club) {
  const pending = club.pending
  const fixture = nextFixture(club)
  if (!fixture || !pending) throw new Error('Start your fixture first.')
  return replayFromStart(pending, pending.start ?? captureStart(club, fixture, pending.rules, true))
}

export function saveClubTurn(
  club: Club, orders: readonly PlanCommand[], match: VersionedMatch, formation: football.Formation | undefined,
  opponent: readonly PlanCommand[], events?: readonly TurnEvent[],
): Club {
  const fixture = nextFixture(club)
  const prepared = upgradeClubFixture(club)
  const pending = prepared.pending
  if (!fixture || !pending?.start || !pending.opponentPlans || match.seed !== pending.start.match.seed || match.rulesVersion !== pending.rules
    || match.turn !== pending.turns.length + 2) {
    throw new Error('The fixture changed before this turn could be saved.')
  }
  const next = { ...prepared, pending: { ...pending, turns: [...pending.turns, orders.map(order => ({ ...order }))],
    opponentPlans: [...pending.opponentPlans, opponent.map(order => ({ ...order }))] } }
  if (pending.focus) {
    if (!events) throw new Error('Resolved events are required to record a match focus.')
    next.pending.focus = creditFocus(pending.focus, events)
  }
  if (fixture.sport === 'football' && (formation || pending.formations)) {
    next.pending.formations = [...(pending.formations ?? pending.turns.map(() => null)), formation ?? null]
  }
  if (match.turn <= TURN_LIMITS[fixture.sport]) return next
  const resolved = pending.start.opponentPolicy === OPPONENT_POLICY_V3
    ? replayFromStart(next.pending, pending.start).history.flatMap(entry => entry.events) : []
  if (fixture.sport === 'hockey') return settleFixture(next, match.score, match.athletes, hockey.clubAppearances(match as hockey.Match), resolved)
  if (fixture.sport === 'football') return settleFixture(next, match.score, match.athletes, football.clubAppearances(match as football.Match), resolved)
  return settleFixture(next, match.score, match.athletes, undefined, resolved)
}
