import type { MatchStats } from './match-stats.ts'
import { settleFieldwork } from './club-coaching.ts'
import { rivalryFixture, settleAthleteRivalries } from './athlete-rivalries.ts'
import { applyRivalLineup, initialRivalRosters, rivalLineup, type FixtureRival, type RivalMatchLineups } from './rival-rosters.ts'
import type { ContributionTotals } from './career-contributions.ts'
import { tallyFixtureTurn } from './fixture-contributions.ts'
import { creditFocus, isFocusForSport, type FocusId } from './match-focus.ts'
import * as basketball from './basketball.ts'
import * as soccer from './soccer.ts'
import * as hockey from './hockey.ts'
import * as football from './football.ts'
import { activeClubAthlete, athleteIdentity, clubAthlete, fixtureLineup, nextFixture, physicalProfile, ratings, settleFixture, startFixture, type Club, type Sport } from './club.ts'
import { planTurn as basketballAI, planTurnV1 as basketballV1, planTurnV2 as basketballV2, planTurnV3 as basketballV3, type DefenseStyle } from './opponent.ts'
import { planTurn as soccerAI, planTurnV1 as soccerV1, planTurnV2 as soccerV2, planTurnV4 as soccerV4, planTurnV5 as soccerV5 } from './soccer-opponent.ts'
import { planTurn as hockeyAI, planTurnV1 as hockeyV1, planTurnV4 as hockeyV4, type HockeyStyle } from './hockey-opponent.ts'
import { planTurn as footballAI, planTurnV1 as footballV1, type FootballStyle } from './football-opponent.ts'
import { FIXTURE_START_V1, FIXTURE_START_V2, OPPONENT_POLICY_V1, OPPONENT_POLICY_V2, OPPONENT_POLICY_V3, OPPONENT_POLICY_V4, OPPONENT_POLICY_V5, OPPONENT_POLICY_V6, OPPONENT_POLICY_V7, OPPONENT_POLICY_V8, type FixtureStart, type VersionedMatch } from './fixture-start.ts'
import type { AthleteBuild, MatchSnapshot, PlanCommand, Plans, Team, TurnEvent } from './match.ts'
import { rivalSignature, simulateRivals, TURN_LIMITS, type Fixture } from './league.ts'
import { prepareRivalFixture, withRivalPreparation } from './rival-strategy.ts'
import { fixtureRotation } from './rotation-planning.ts'
import { creditObjective } from './season-objectives.ts'
import { basketballRivalPlan, soccerRivalPlan, hockeyRivalPlan, footballRivalPlan, PERSONNEL_POLICY } from './rival-policy.ts'
import { basketballEndgamePlan, soccerEndgamePlan, hockeyEndgamePlan, footballEndgamePlan, ENDGAME_POLICY } from './rival-endgames.ts'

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
    const { finishing, keeping, ...stats } = lineup[slot]
    Object.assign(player, stats, sport === 'basketball' ? { shooting: finishing } : { finishing, keeping })
  })
}

function captureStart(club: Club, fixture: Fixture, rules: number, legacy: boolean): FixtureStart {
  const preparation = legacy ? undefined : prepareRivalFixture(club, club.season, fixture, club.history.at(-1))
  fixture = withRivalPreparation(fixture, preparation)
  const { starters } = fixtureLineup(club, fixture)
  const identities = starters.map(id => structuredClone(athleteIdentity(clubAthlete(club, id))))
  const roster = !legacy && club.league?.rivals ? rivalLineup(club.league.rivals, fixture.rival, fixture.sport) : undefined
  const opponent: FixtureRival | undefined = roster && { version: club.league!.rivals!.version, lineup: roster }
  const usePersonnel = opponent?.version === 2 && rules === RULES[fixture.sport]
  const rivalLineups: RivalMatchLineups | undefined = roster ? [null, roster] : undefined
  const header: Pick<FixtureStart, 'version' | 'opponentPolicy' | 'starters' | 'identities' | 'rival' | 'preparation'> = {
    version: legacy ? FIXTURE_START_V1 : FIXTURE_START_V2, opponentPolicy: OPPONENT_POLICY_V1,
    starters, ...(legacy ? {} : { identities }), ...(opponent ? { rival: opponent } : {}), ...(preparation && opponent?.version === 2 ? { preparation } : {}),
  }
  const lineup = starters.map((id, slot) => {
    const athlete = clubAthlete(club, id)
    const traits = legacy ? club.pending?.athletics?.[slot] ?? athlete.athletics : physicalProfile(athlete)
    return ratings(athlete, fixture.sport, slot, traits, legacy)
  })
  const { sport, seed, rival } = fixture
  const scouted = legacy ? undefined : rivalSignature(fixture)
  if (sport === 'basketball') {
    const match = basketball.fullCourtRules(rules)
      ? basketball.createMatch(seed, 0, rules) : basketball.createHalfCourtMatch(seed, 0, rules)
    applyLineup(lineup, sport, match, rival)
    if (roster) applyRivalLineup(match, 1, roster)
    else if (scouted?.sport === sport) match.athletes.find(player => player.id === `1-${scouted.slot}`)!.signature = scouted.signature
    const opponentPolicy = legacy ? OPPONENT_POLICY_V1 : usePersonnel ? ENDGAME_POLICY : rules === basketball.RULES_VERSION ? OPPONENT_POLICY_V7
      : basketball.fullCourt(match) ? OPPONENT_POLICY_V3 : OPPONENT_POLICY_V2
    const tactics = !legacy && club.playbooks?.basketball
    return { ...header, sport, match: tactics ? basketball.setTactics(match, tactics) : match,
      opponentPolicy, defense: fixture.basketball }
  }
  if (sport === 'soccer') {
    const match = soccer.createMatch(seed, 0, 3, fixture.soccer)
    match.rulesVersion = rules
    applyLineup(lineup, sport, match, rival)
    if (roster) applyRivalLineup(match, 1, roster)
    else if (scouted?.sport === sport) match.athletes.find(player => player.id === `1-${scouted.slot}`)!.signature = scouted.signature
    const opponentPolicy = legacy ? OPPONENT_POLICY_V1 : usePersonnel ? ENDGAME_POLICY : rules === soccer.RULES_VERSION ? OPPONENT_POLICY_V8 : OPPONENT_POLICY_V5
    const tactics = !legacy && club.playbooks?.soccer
    return { ...header, sport, match: tactics ? soccer.setTactics(match, tactics) : match, opponentPolicy }
  }
  if (sport === 'hockey') {
    const rotation = legacy ? undefined : fixtureRotation(club, fixture)
    const openingLine = rotation?.sport === 'hockey' ? rotation.openingLine : undefined
    const match = hockey.createMatch(seed, 0, lineup, scouted?.sport === 'hockey' ? scouted.signature : undefined, rivalLineups, openingLine)
    match.teams = ['Comets', rival]
    const tactics = !legacy && club.playbooks?.hockey
    return { ...header, sport, match: tactics ? hockey.setTactics(match, tactics) : match,
      ...(openingLine ? { openingLine } : {}),
      opponentPolicy: legacy ? OPPONENT_POLICY_V1 : usePersonnel ? ENDGAME_POLICY : OPPONENT_POLICY_V6, style: fixture.hockey }
  }
  const match = football.createMatch(seed, 0, lineup, scouted?.sport === 'football' ? scouted.signature : undefined, rivalLineups)
  match.rulesVersion = rules
  match.teams = ['Comets', rival]
  const playbook = !legacy && club.playbooks?.football
  const opening = playbook ? football.setFormation({ ...match, homeScheme: playbook.defense }, playbook.attack) : match
  return { ...header, sport, match: opening,
    opponentPolicy: legacy ? OPPONENT_POLICY_V1 : usePersonnel ? ENDGAME_POLICY : OPPONENT_POLICY_V4, style: fixture.football }
}

export interface BasketballBenchChoice { slot: number; reserve: string }

export function beginClubFixture(club: Club, focus?: FocusId, bench?: BasketballBenchChoice): Club {
  const fixture = nextFixture(club)
  if (!fixture) throw new Error('This season is complete.')
  if (focus !== undefined && !isFocusForSport(focus, fixture.sport)) throw new Error('Choose a focus for this sport.')
  const rules = RULES[fixture.sport]
  const league = club.league && !club.league.rivals ? { ...club.league, rivals: initialRivalRosters(2) } : club.league
  const started = startFixture({ ...club, league }, rules)
  const start = captureStart(started, fixture, rules, false)
  const rotation = fixtureRotation(club, fixture)
  bench ??= rotation?.sport === 'basketball' ? rotation : undefined
  if (start.rival?.version === 2) {
    start.rivalry = rivalryFixture(started, fixture, start.rival.lineup)
    start.match.rivalEvidence = 1
  }
  if (start.rival && fixture.stage === 'regular') {
    start.rival.otherScore = simulateRivals(fixture, {
      rulesVersion: rules, opponentPolicy: start.opponentPolicy, alternateDefenses: league?.alternateDefenses, rivals: league?.rivals,
    })
  }
  if (bench) {
    if (start.sport !== 'basketball' || !Number.isInteger(bench.slot) || bench.slot < 0 || bench.slot >= 5
      || start.starters.includes(bench.reserve) || (club.priority && club.priority.fixture > club.results.length
        && club.priority.athlete === bench.reserve)) throw new Error('Choose an available sixth player and a position.')
    const build = (id: string) => ratings(activeClubAthlete(club, id), 'basketball', bench.slot)
    start.match.rotation = { slot: bench.slot, players: [build(start.starters[bench.slot]), build(bench.reserve)],
      active: 0, turns: [0, 0], orders: [0, 0], scheduleVersion: 1 }
    start.starters.push(bench.reserve)
    start.identities?.push(structuredClone(athleteIdentity(clubAthlete(club, bench.reserve))))
  }
  return { ...started, pending: { rules, turns: [], start, opponentPlans: [], ...(focus ? { focus: { id: focus } } : {}) } }
}

function replay<S extends VersionedMatch, C extends PlanCommand>(
  pending: NonNullable<Club['pending']>, start: FixtureStart, initial: S, opponent: (match: S, team: Team) => C[],
  resolve: (match: S, plans: Plans<C>) => { match: S; events: TurnEvent[] },
  prepareTurn?: (match: S, index: number) => S,
) {
  if (pending.rules !== initial.rulesVersion) throw new Error('This fixture uses a different rules version.')
  let match = structuredClone(initial)
  const history: LoggedTurn[] = []
  const contributions = new Map<string, ContributionTotals>()
  const stats = start.version === FIXTURE_START_V2 ? new Map<string, MatchStats>() : undefined
  const rivalAppearances = new Set<string>()
  const opponentPlans: C[][] = []
  for (const [index, orders] of pending.turns.entries()) {
    const stored = pending.opponentPlans?.[index] as C[] | null | undefined
    if (stored == null && pending.start) throw new Error('A committed opponent plan is missing.')
    match = prepareTurn?.(match, index) ?? match
    const reply = stored ?? opponent(match, 1)
    opponentPlans.push(reply.map(order => ({ ...order })))
    const next = resolve(match, [orders as C[], reply])
    if (start.rivalry) {
      for (const athlete of match.athletes) if (athlete.rivalId) rivalAppearances.add(athlete.rivalId)
      for (const event of next.events) {
        const cue = event.cue
        if (cue?.type === 'line-change') for (const athlete of cue.athletes) if (athlete.rivalId) rivalAppearances.add(athlete.rivalId)
      }
    }
    tallyFixtureTurn(contributions, start, match, next.events, stats)
    history.push({ turn: match.turn, score: next.match.score, events: next.events })
    match = next.match
  }
  if (pending.focus) {
    const earned = creditFocus({ id: pending.focus.id }, history.flatMap(turn => turn.events))
    if (earned.athlete !== pending.focus.athlete || earned.athleteId !== pending.focus.athleteId) {
      throw new Error('The match focus does not match the saved plays.')
    }
  }
  return { match, history, opponentPlans, opponent, contributions, stats, rivalAppearances }
}

function replayFromStart(pending: NonNullable<Club['pending']>, start: FixtureStart) {
  if (start.sport === 'basketball') {
    const plan = start.opponentPolicy === ENDGAME_POLICY ? basketballEndgamePlan
      : start.opponentPolicy === PERSONNEL_POLICY ? basketballRivalPlan : start.opponentPolicy === OPPONENT_POLICY_V1 ? basketballV1
      : start.opponentPolicy === OPPONENT_POLICY_V2 ? basketballV2
        : start.opponentPolicy === OPPONENT_POLICY_V3 ? basketballV3 : basketballAI
    const opponent = (match: basketball.Match, team: Team) => plan(match, team, start.defense)
    return { sport: start.sport, defense: start.defense, ...replay(pending, start, start.match, opponent, basketball.resolveTurn, (match, index) => {
      const tactics = pending.basketballTactics?.[index]
      return tactics ? basketball.setTactics(match, tactics) : match
    }) }
  }
  if (start.sport === 'soccer') {
    const opponent = start.opponentPolicy === ENDGAME_POLICY ? soccerEndgamePlan
      : start.opponentPolicy === PERSONNEL_POLICY ? soccerRivalPlan : start.opponentPolicy === OPPONENT_POLICY_V1 ? soccerV1 : start.opponentPolicy === OPPONENT_POLICY_V2 ? soccerV2
      : start.opponentPolicy === OPPONENT_POLICY_V4 ? soccerV4 : start.opponentPolicy === OPPONENT_POLICY_V5 ? soccerV5 : soccerAI
    return { sport: start.sport, ...replay(pending, start, start.match, opponent, soccer.resolveTurn, (match, index) => {
      const tactics = pending.soccerTactics?.[index]
      return tactics ? soccer.setTactics(match, tactics) : match
    }) }
  }
  if (start.sport === 'hockey') {
    const plan = start.opponentPolicy === ENDGAME_POLICY ? hockeyEndgamePlan
      : start.opponentPolicy === PERSONNEL_POLICY ? hockeyRivalPlan : start.opponentPolicy === OPPONENT_POLICY_V6 ? hockeyAI
      : start.opponentPolicy === OPPONENT_POLICY_V4 ? hockeyV4 : hockeyV1
    const opponent = (match: hockey.Match, team: Team) => plan(match, team, start.style)
    return { sport: start.sport, style: start.style, ...replay(pending, start, start.match, opponent, hockey.resolveTurn, (match, index) => {
      const tactics = pending.hockeyTactics?.[index]
      return tactics ? hockey.setTactics(match, tactics) : match
    }) }
  }
  const plan = start.opponentPolicy === ENDGAME_POLICY ? footballEndgamePlan
    : start.opponentPolicy === PERSONNEL_POLICY ? footballRivalPlan : start.opponentPolicy === OPPONENT_POLICY_V4 ? footballAI : footballV1
  const opponent = (match: football.Match, team: Team) => plan(match, team, start.style)
  return { sport: start.sport, style: start.style, ...replay(pending, start, start.match, opponent, football.resolveTurn, (match, index) => {
    const formation = pending.formations?.[index]
    const scheme = pending.footballSchemes?.[index]
    const aligned = formation ? football.setFormation(match, formation) : match
    return scheme && scheme !== aligned.homeScheme ? football.setDefensiveScheme(aligned, scheme) : aligned
  }) }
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
  return { ...replayFromStart(pending, pending.start ?? captureStart(club, fixture, pending.rules, true)), venueHost: fixture.venueHost }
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
  if (fixture.sport === 'football') {
    if (formation || pending.formations) {
      next.pending.formations = [...(pending.formations ?? pending.turns.map(() => null)), formation ?? null]
    }
    const scheme = (match as football.Match).homeScheme
    if (scheme !== undefined && !football.isDefensiveScheme(scheme)) throw new Error('This turn has an invalid defensive scheme.')
    if (scheme || pending.footballSchemes) {
      next.pending.footballSchemes = [...(pending.footballSchemes ?? pending.turns.map(() => null)), scheme ?? null]
    }
  }
  if (fixture.sport === 'basketball') {
    const tactics = (match as basketball.Match).homeTactics
    if (tactics !== undefined && !basketball.isBasketballTactics(tactics)) throw new Error('This turn has invalid basketball tactics.')
    if (tactics || pending.basketballTactics) {
      next.pending.basketballTactics = [...(pending.basketballTactics ?? pending.turns.map(() => null)), tactics ? { ...tactics } : null]
    }
  }
  if (fixture.sport === 'soccer') {
    const tactics = (match as soccer.Match).homeTactics
    if (tactics !== undefined && !soccer.isSoccerTactics(tactics)) throw new Error('This turn has invalid soccer tactics.')
    if (tactics || pending.soccerTactics) {
      next.pending.soccerTactics = [...(pending.soccerTactics ?? pending.turns.map(() => null)), tactics ? { ...tactics } : null]
    }
  }
  if (fixture.sport === 'hockey') {
    const tactics = (match as hockey.Match).homeTactics
    if (tactics !== undefined && !hockey.isHockeyTactics(tactics)) throw new Error('This turn has invalid hockey tactics.')
    if (tactics || pending.hockeyTactics) {
      next.pending.hockeyTactics = [...(pending.hockeyTactics ?? pending.turns.map(() => null)), tactics ? { ...tactics } : null]
    }
  }
  if (match.turn <= (fixture.sport === 'basketball' ? basketball.matchTurnLimit(pending.rules) : TURN_LIMITS[fixture.sport])) return next
  // Rebuild from the committed orders so resuming or retrying cannot duplicate match credit.
  const { contributions, stats, history, rivalAppearances } = replayFromStart(next.pending, pending.start)
  const settle = (score: typeof match.score, players: typeof match.athletes, played?: ReturnType<typeof hockey.clubAppearances>) => {
    const settled = settleFieldwork(next, settleFixture(next, score, players, played, contributions, stats), history.flatMap(turn => turn.events))
    const updated = pending.start?.rivalry && pending.start.rival
      ? settleAthleteRivalries(next, settled, fixture, history, pending.start.rival.lineup, rivalAppearances) : settled
    return creditObjective(next, updated, rivalAppearances)
  }
  if (fixture.sport === 'basketball' && (match as basketball.Match).rotation) {
    const game = match as basketball.Match
    const rotation = game.rotation!
    const played = game.athletes.filter(player => player.team === 0).flatMap((player, slot) => {
      if (slot !== rotation.slot) return [{ slot, stamina: player.stamina,
        orders: next.pending.turns.filter(plan => plan.some(order => order.athlete === player.id)).length }]
      return rotation.players.flatMap((build, i) => rotation.turns[i] ? [{
        slot: i === 0 ? slot : 5, stamina: build.stamina, orders: rotation.orders[i],
      }] : [])
    })
    return settle(game.score, game.athletes, played)
  }
  if (fixture.sport === 'hockey') return settle(match.score, match.athletes, hockey.clubAppearances(match as hockey.Match))
  if (fixture.sport === 'football') return settle(match.score, match.athletes, football.clubAppearances(match as football.Match))
  return settle(match.score, match.athletes)
}
