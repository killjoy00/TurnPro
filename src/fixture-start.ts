import { validIdentity, type AthleteIdentity } from './athlete-profile.ts'
import { rivalAttributes, sameRivalData, validFixtureRival, type FixtureRival, type RivalPlayer } from './rival-rosters.ts'
import { RIVAL_SIGNATURE_SLOTS as FOOTBALL_SIGNATURES, isDefensiveScheme, isFormation, RULES_VERSION as FOOTBALL_RULES, FORMATION_RULES_VERSION as FORMATION_FOOTBALL_RULES, PREVIOUS_RULES_VERSION as PREVIOUS_FOOTBALL_RULES, type Match as FootballMatch } from './football.ts'
import { isSoccerTactics, SHAPE_NAMES, RULES_VERSION as SOCCER_RULES, OVERLAP_RULES_VERSION, PREVIOUS_RULES_VERSION as PREVIOUS_SOCCER_RULES, type Match as SoccerMatch } from './soccer.ts'
import { FULL_COURT, POSSESSION_TURNS, isBasketballTactics, RULES_VERSION as BASKETBALL_RULES, FULL_COURT_RULES_VERSION, fullCourtRules, LANE_RULES_VERSION, PREVIOUS_RULES_VERSION as PREVIOUS_BASKETBALL_RULES, type Match as BasketballMatch } from './basketball.ts'
import { RIVAL_SIGNATURE_SLOTS as HOCKEY_SIGNATURES, isHockeyTactics, RULES_VERSION as HOCKEY_RULES, type Match as HockeyMatch } from './hockey.ts'
import { HOCKEY_STYLES, type HockeyStyle } from './hockey-opponent.ts'
import { FOOTBALL_STYLES, type FootballStyle } from './football-opponent.ts'
import { DEFENSE_NAMES, type DefenseStyle } from './opponent.ts'
import { prospectProfile, prospectSeason, technicalCeiling } from './prospects.ts'
import type { AthleteBuild, MatchSnapshot } from './match.ts'
import { ATHLETIC_TRAITS, MAX_TRAIT } from './athletics.ts'
import { SITUATIONAL_DRILLS } from './progression.ts'
import { ADVANCED_SIGNATURES, SIGNATURES, signatureAvailable, type Signature } from './athlete-abilities.ts'
import type { Fixture, Sport } from './league.ts'
import { validRivalPreparation, type RivalPreparation } from './rival-strategy.ts'
import { PERSONNEL_POLICY } from './rival-policy.ts'
import { ENDGAME_POLICY } from './rival-endgames.ts'
import { validRivalryFixture, type RivalryFixture } from './athlete-rivalries.ts'

export const FIXTURE_START_V1 = 1
export const FIXTURE_START_V2 = 2
export const OPPONENT_POLICY_V1 = 1
export const OPPONENT_POLICY_V2 = 2
export const OPPONENT_POLICY_V3 = 3
export const OPPONENT_POLICY_V4 = 4
export const OPPONENT_POLICY_V5 = 5
export const OPPONENT_POLICY_V6 = 6
export const OPPONENT_POLICY_V7 = 7
export const OPPONENT_POLICY_V8 = 8

type SportStart =
  | { sport: 'basketball'; match: BasketballMatch; defense: DefenseStyle }
  | { sport: 'soccer'; match: SoccerMatch }
  | { sport: 'hockey'; match: HockeyMatch; style: HockeyStyle; openingLine?: 1 }
  | { sport: 'football'; match: FootballMatch; style: FootballStyle }

export type FixtureStart = SportStart & {
  version: typeof FIXTURE_START_V1 | typeof FIXTURE_START_V2
  identities?: AthleteIdentity[]
  rival?: FixtureRival
  preparation?: RivalPreparation
  rivalry?: RivalryFixture
  opponentPolicy: typeof OPPONENT_POLICY_V1 | typeof OPPONENT_POLICY_V2 | typeof OPPONENT_POLICY_V3 | typeof OPPONENT_POLICY_V4
    | typeof OPPONENT_POLICY_V5 | typeof OPPONENT_POLICY_V6 | typeof OPPONENT_POLICY_V7 | typeof OPPONENT_POLICY_V8
    | typeof PERSONNEL_POLICY | typeof ENDGAME_POLICY
  starters: string[]
}

export type VersionedMatch = MatchSnapshot & { rulesVersion: number }

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function number(value: unknown, min = 0, max = 100): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function point(value: unknown, width = 120, length = 85): boolean {
  return record(value) && number(value.x, 0, width) && number(value.y, 0, length)
}

function safeLabel(value: unknown): value is string {
  return typeof value === 'string' && /^[\p{L}\p{N} .’'/+-]{1,45}$/u.test(value)
}

const TECHNIQUES = ['thread-pass', 'read-play', 'clean-look', 'second-wind', 'quick-step', 'anchor', 'tempo-control', 'first-step', 'lane-runner', 'hold-ground', 'close-down', 'combination-play', 'cover-press']

function loadout(value: Record<string, unknown>, sport: Sport, rosterId?: string, identity?: AthleteIdentity): boolean {
  const { technique, signature, signatureVariant, athletics, speedster, enforcer } = value
  const potential = identity ?? (rosterId ? prospectProfile(rosterId) : undefined)
  return (speedster === undefined || speedster === true)
    && (enforcer === undefined || enforcer === true)
    && SITUATIONAL_DRILLS.every(skill => value[skill] === undefined
      || Number.isInteger(value[skill]) && number(value[skill], 1, technicalCeiling(potential, sport, skill)))
    && (technique === undefined || (typeof technique === 'string' && TECHNIQUES.includes(technique)))
    && (signature === undefined || (typeof signature === 'string' && Object.hasOwn(SIGNATURES, signature)))
    && (Object.hasOwn(ADVANCED_SIGNATURES, signature as Signature)
      ? signatureVariant === 'primary' || signatureVariant === 'alternate' || signatureVariant === 'both'
        || (signatureVariant === 'focused-primary' || signatureVariant === 'focused-alternate') && signatureAvailable(signature as Signature, sport)
      : signatureVariant === undefined)
    && (athletics === undefined || (record(athletics)
      && Object.keys(ATHLETIC_TRAITS).every(trait => Number.isInteger(athletics[trait]) && number(athletics[trait], 0, MAX_TRAIT + (identity ? 2 : 1)))))
}

function athlete(value: unknown, id: string, team: number, sport: Sport, rosterId?: string, identity?: AthleteIdentity): value is Record<string, unknown> {
  return record(value) && value.id === id && value.team === team && safeLabel(value.number)
    && safeLabel(value.name) && safeLabel(value.role)
    && (sport === 'basketball' ? point(value.position, FULL_COURT.width, FULL_COURT.length) : point(value.position))
    && number(value.stamina)
    && ['awareness', 'defense', 'keeping', 'passing', 'finishing'].every(key =>
      value[key] === undefined || number(value[key], 0, 30))
    && loadout(value, sport, rosterId, identity)
}

function build(value: unknown, id: string, sport: Sport, identity?: AthleteIdentity): value is AthleteBuild {
  return record(value) && Object.keys(value).every(key =>
    ['name', 'clubId', 'stamina', 'awareness', 'passing', 'finishing', 'defense', 'keeping', 'technique', 'signature', 'signatureVariant', 'athletics', 'speedster', 'footwork', 'enforcer', 'contact', 'timing'].includes(key))
    && value.clubId === (identity || prospectSeason(id) ? id : undefined) && safeLabel(value.name) && number(value.stamina) && ['awareness', 'passing', 'finishing', 'defense', 'keeping']
      .every(key => number(value[key], 0, 30)) && loadout(value, sport, id, identity)
}

function values(value: unknown, length: number, check: (entry: unknown) => boolean): boolean {
  return Array.isArray(value) && value.length === length && value.every(check)
}

function clubLineup(value: unknown, starters: string[], sport: 'hockey' | 'football', identities?: AthleteIdentity[]): boolean {
  return record(value) && Array.isArray(value.lineup) && value.lineup.length === 11
    && value.lineup.every((player, slot) => build(player, starters[slot], sport, identities?.[slot]))
    && values(value.orders, 11, orders => orders === 0)
    && (sport !== 'hockey' || values(value.played, 11, played => played === false))
}

export function validFixtureStart(value: unknown, fixture: Fixture, rules: number, roster: readonly string[]): value is FixtureStart {
  if (!record(value) || (value.version !== FIXTURE_START_V1 && value.version !== FIXTURE_START_V2)
    || value.sport !== fixture.sport || !record(value.match) || !Array.isArray(value.starters)) return false
  const { match, starters } = value
  const identities = value.version === FIXTURE_START_V2 && Array.isArray(value.identities)
    && value.identities.length === starters.length && value.identities.every(validIdentity) ? value.identities : undefined
  if (value.version === FIXTURE_START_V2 && !identities) return false
  const sport = fixture.sport
  const opponent = value.rival
  if (opponent !== undefined && (value.version !== FIXTURE_START_V2 || !validFixtureRival(opponent, fixture.rival, sport)
    || (fixture.stage === 'regular') !== (opponent.otherScore !== undefined))) return false
  const capturedStyle = sport === 'basketball' ? value.defense : sport === 'soccer' ? (Array.isArray(match.shapes) ? match.shapes[1] : undefined) : value.style
  if (value.preparation !== undefined && ((opponent as FixtureRival | undefined)?.version !== 2 || !validRivalPreparation(value.preparation, sport, capturedStyle))) return false
  const opponentLineup = (opponent as FixtureRival | undefined)?.lineup
  if (value.rivalry !== undefined ? !opponentLineup || match.rivalEvidence !== 1 || !validRivalryFixture(value.rivalry, opponentLineup)
    : match.rivalEvidence !== undefined) return false
  const lineup = match.rivalLineups
  if (opponentLineup && (sport === 'hockey' || sport === 'football')) {
    if (!Array.isArray(lineup) || lineup.length !== 2 || lineup[0] !== null || !Array.isArray(lineup[1])
      || lineup[1].length !== opponentLineup.length
      || lineup[1].some((player, index) => !sameRivalData(player, opponentLineup[index]))) return false
  } else if (lineup !== undefined) return false
  const personnel = value.opponentPolicy === PERSONNEL_POLICY || value.opponentPolicy === ENDGAME_POLICY
  if (personnel && ((opponent as FixtureRival | undefined)?.version !== 2
    || rules !== ({basketball:BASKETBALL_RULES,soccer:SOCCER_RULES,hockey:HOCKEY_RULES,football:FOOTBALL_RULES})[sport])) return false
  if (!personnel && value.opponentPolicy !== OPPONENT_POLICY_V1
    && !(value.opponentPolicy === OPPONENT_POLICY_V2 && (sport === 'basketball' || sport === 'soccer'))
    && !(value.opponentPolicy === OPPONENT_POLICY_V3 && sport === 'basketball' && rules === FULL_COURT_RULES_VERSION)
    && !(value.opponentPolicy === OPPONENT_POLICY_V7 && sport === 'basketball' && rules === BASKETBALL_RULES)
    && !(value.opponentPolicy === OPPONENT_POLICY_V6 && sport === 'hockey' && rules === HOCKEY_RULES)
    && !(value.opponentPolicy === OPPONENT_POLICY_V5 && sport === 'soccer' && rules === OVERLAP_RULES_VERSION)
    && !(value.opponentPolicy === OPPONENT_POLICY_V8 && sport === 'soccer' && rules === SOCCER_RULES)
    && !(value.opponentPolicy === OPPONENT_POLICY_V4 && ((sport === 'soccer' && rules === OVERLAP_RULES_VERSION)
      || (sport === 'hockey' && rules === HOCKEY_RULES) || (sport === 'football' && (rules === FOOTBALL_RULES || rules === FORMATION_FOOTBALL_RULES))))) return false
  const size = sport === 'basketball' ? 5 : sport === 'hockey' ? 6 : 11
  const rotation = match.rotation
  if (rotation !== undefined && (sport !== 'basketball' || !fullCourtRules(rules) || !record(rotation)
    || !Number.isInteger(rotation.slot) || !number(rotation.slot, 0, 4) || rotation.active !== 0
    || rotation.requested !== undefined || (rotation.scheduleVersion !== undefined
      && (rotation.scheduleVersion !== 1 || value.version !== FIXTURE_START_V2 || rules !== BASKETBALL_RULES))
    || !Array.isArray(rotation.players) || rotation.players.length !== 2 || !build(rotation.players[0], starters[rotation.slot], sport, identities?.[rotation.slot])
    || !build(rotation.players[1], starters[5], sport, identities?.[5]) || !values(rotation.turns, 2, n => n === 0)
    || !values(rotation.orders, 2, n => n === 0))) return false
  const rosterSize = sport === 'hockey' ? 11 : rotation ? 6 : size
  if (value.starters.length !== rosterSize || new Set(value.starters).size !== rosterSize
    || value.starters.some(id => typeof id !== 'string' || !roster.includes(id))) return false
  if (match.turn !== 1 || match.seed !== fixture.seed || match.randomState !== match.seed || match.rulesVersion !== rules
    || !values(match.score, 2, score => score === 0) || !Array.isArray(match.teams)
    || match.teams.length !== 2 || match.teams[0] !== 'Comets' || match.teams[1] !== fixture.rival
    || !Array.isArray(match.athletes) || match.athletes.length !== size * 2
    || !match.athletes.every((player, index) => {
      const team = Math.floor(index / size)
      const slot = index % size
      const id = sport === 'football' ? `${team}-${team === 0 ? 'o' : 'd'}-${slot}` : `${team}-${slot}`
      const rosterSlot = sport === 'hockey' ? slot === 5 ? 10 : slot + (team === 0 && value.openingLine === 1 ? 5 : 0) : slot
      const starter = team === 0 ? starters[rosterSlot] : undefined
      const identity = team === 0 ? identities?.[rosterSlot] : undefined
      if (!athlete(player, id, team, sport, starter, identity) || (sport !== 'basketball' && player.slot !== slot)) return false
      const expectedId = starter && (identity || prospectSeason(starter)) ? starter : undefined
      if (player.clubId !== expectedId) return false
      const rival = team === 1 ? opponentLineup?.[sport === 'football' ? 11 + slot : rosterSlot] : undefined
      if (rival ? !rivalSnapshotMatches(player, rival) : player.rivalId !== undefined) return false
      switch (sport) {
        case 'basketball': return point(player.home) && number(player.speed, 0, 30) && number(player.strength, 0, 30)
          && number(player.passing, 0, 30) && number(player.shooting, 0, 30)
        case 'soccer': return number(player.pace, 0, 30) && number(player.passing, 0, 30)
          && number(player.finishing, 0, 30) && number(player.keeping, 0, 30)
        case 'hockey': return number(player.speed, 0, 30) && number(player.passing, 0, 30) && number(player.finishing, 0, 30)
        case 'football': return true
      }
    }) || typeof match.holder !== 'string' || !match.athletes.some(player => player.id === match.holder && player.team === 0)
    || (sport !== 'basketball' && match.openingTeam !== 0)) return false

  if (match.awaySignature !== undefined && ((!personnel && value.opponentPolicy !== OPPONENT_POLICY_V4 && value.opponentPolicy !== OPPONENT_POLICY_V6) || typeof match.awaySignature !== 'string'
    || !(sport === 'hockey' ? Object.hasOwn(HOCKEY_SIGNATURES, match.awaySignature)
      : sport === 'football' && Object.hasOwn(FOOTBALL_SIGNATURES, match.awaySignature)))) return false

  switch (sport) {
    case 'basketball': return (fullCourtRules(rules) || rules === LANE_RULES_VERSION || rules === PREVIOUS_BASKETBALL_RULES)
      && (match.homeTactics === undefined || rules === BASKETBALL_RULES && isBasketballTactics(match.homeTactics))
      && typeof value.defense === 'string' && Object.hasOwn(DEFENSE_NAMES, value.defense)
      && (!fullCourtRules(rules) || (match.phase === 'inbound' && match.possessionClock === POSSESSION_TURNS
        && match.openingTeam === 0 && match.frontcourt === false && point(match.inboundFrom, FULL_COURT.width, FULL_COURT.length)))
    case 'soccer': return [SOCCER_RULES, OVERLAP_RULES_VERSION, PREVIOUS_SOCCER_RULES].includes(rules)
      && (match.homeTactics === undefined || isSoccerTactics(match.homeTactics))
      && match.commandLimit === 3 && values(match.shapes, 2, shape => typeof shape === 'string' && Object.hasOwn(SHAPE_NAMES, shape))
    case 'hockey': return rules === HOCKEY_RULES && typeof value.style === 'string' && Object.hasOwn(HOCKEY_STYLES, value.style)
      && (match.homeTactics === undefined || isHockeyTactics(match.homeTactics)) && match.lineChangePending === undefined
      && (value.openingLine === undefined || value.version === FIXTURE_START_V2 && value.openingLine === 1)
      && clubLineup(match.club, starters, 'hockey', identities) && Array.isArray(match.lines)
      && match.lines.length === 2 && match.lines[0] === (value.openingLine ?? 0) && match.lines[1] === 0
      && values(match.bench, 2, team => values(team, 2, line => values(line, 5, stamina => number(stamina))))
    case 'football': return [FOOTBALL_RULES, FORMATION_FOOTBALL_RULES, PREVIOUS_FOOTBALL_RULES].includes(rules)
      && typeof value.style === 'string' && Object.hasOwn(FOOTBALL_STYLES, value.style)
      && match.offense === 0 && match.down === 1 && number(match.yard, 1, 99)
      && (match.homeScheme === undefined || isDefensiveScheme(match.homeScheme))
      && number(match.sticks, match.yard, 100) && (match.formation === undefined || isFormation(match.formation))
      && clubLineup(match.club, starters, 'football', identities) && values(match.energy, 2, team => record(team)
        && values(team.o, 11, stamina => number(stamina)) && values(team.d, 11, stamina => number(stamina)))
  }
}

function rivalSnapshotMatches(snapshot: Record<string, unknown>, player: RivalPlayer): boolean {
  const expected = rivalAttributes(player)
  const { athletics } = expected
  return snapshot.rivalId === expected.rivalId && snapshot.name === expected.name && snapshot.number === expected.number
    && snapshot.role === player.role && snapshot.signature === expected.signature
    && (!player.build || Object.entries(expected).every(([key, value]) => sameRivalData(value, snapshot[key])))
    && (athletics ? record(snapshot.athletics)
      && Object.entries(athletics).every(([trait, rating]) => rating === (snapshot.athletics as Record<string, unknown>)[trait])
      : snapshot.athletics === undefined)
}

export function fixtureAthleteName(start: FixtureStart, slot: number): string | undefined {
  if (start.sport === 'hockey' || start.sport === 'football') return start.match.club?.lineup[slot]?.name
  if (start.sport === 'basketball' && slot === 5 && start.match.rotation) return start.match.rotation.players[1].name
  return start.match.athletes[slot]?.name
}
