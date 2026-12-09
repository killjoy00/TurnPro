import { logMasteryOrder, masteryLabel, masteryOrder, signatureOrderCost } from './athlete-abilities.ts'
import { creditStat, recordRivalStats } from './match-stats.ts'
import { creditPlay } from './career-contributions.ts'
import { callPlayRefund, combinationBonus, COVER_PRESS_BONUS } from './team-play.ts'
import { focusAchievement, type FocusAchievement } from './match-focus.ts'
import { hasSignatureMove, laneReaction, LANE_REACTION_COST } from './athlete-abilities.ts'
import { closeDownBonus, contactBonus, holdGroundBonus, secondEffortRefund, fatiguePenalty, logAcceleration, movementMultiplier, recoveryBonus, type AttackingMovement } from './athletics.ts'
import { clamp, distance, distanceToSegment, seededRandom, stepToward, type Point } from './math.ts'

import {
  COMMAND_LIMIT, TEMPO_CONTROL_REFUND, finalScore, findAthlete, otherTeam, revealPlans, teamNames, validatePlans,
  type AthleteBuild, type AthleteSnapshot, type DriveResult, type EventKind, type MatchSnapshot, type Plans, type PlayCue, type ResolvedMove, type Team, type TurnEvent,
} from './match.ts'

export { COMMAND_LIMIT, otherTeam, TEAMS } from './match.ts'
export type { Team, TurnEvent } from './match.ts'

export const COURT = { width: 50, length: 47, hoop: { x: 25, y: 5 }, arc: 23.75 }
export const PREVIOUS_RULES_VERSION = 2
export const LANE_RULES_VERSION = 3
export const FULL_COURT_RULES_VERSION = 4
export const RULES_VERSION = 5
export const TURN_LIMIT = 12
export const PERIOD_TURNS = 10
export const FULL_TURN_LIMIT = PERIOD_TURNS * 2
export const POSSESSION_TURNS = 5
export const FULL_COURT = { width: COURT.width, length: COURT.length * 2 }
const MIDCOURT = FULL_COURT.length / 2
export const POST_FINISH_RANGE = 14
export const LANDMARKS = [
  { name: 'Left wing', x: 7, y: 17 },
  { name: 'Top of the arc', x: 25, y: 32 },
  { name: 'Right wing', x: 43, y: 17 },
] as const

export interface Athlete extends AthleteSnapshot {
  home: Point
  speed: number
  strength: number
  passing: number
  shooting: number
}

export const ATTACK_SHAPES = {
  balanced: { name: 'Balanced', detail: 'Teammates use their regular floor spacing.' },
  spread: { name: 'Five out', detail: 'Off-ball athletes space beyond the arc. The lane opens for drives, with fewer rebounders inside.' },
  post: { name: 'Inside out', detail: 'A strong teammate shows at the low post. The rest offer outlets, with less room to drive.' },
} as const

export const DEFENSE_SHAPES = {
  balanced: { name: 'Match up', detail: 'Defenders shade their usual marks toward the basket.' },
  paint: { name: 'Pack the paint', detail: 'Two physical defenders protect the lane. Weak-side shooters can find room.' },
  perimeter: { name: 'Pressure the arc', detail: 'Defenders close out to their marks. A cutter can slip behind them.' },
} as const

export interface BasketballTactics {
  attack: keyof typeof ATTACK_SHAPES
  defense: keyof typeof DEFENSE_SHAPES
}

export function isBasketballTactics(value: unknown): value is BasketballTactics {
  return typeof value === 'object' && value !== null && Object.keys(value).length === 2
    && 'attack' in value && typeof value.attack === 'string' && Object.hasOwn(ATTACK_SHAPES, value.attack)
    && 'defense' in value && typeof value.defense === 'string' && Object.hasOwn(DEFENSE_SHAPES, value.defense)
}

export function currentTactics(match: Match): BasketballTactics {
  return match.homeTactics ?? { attack: 'balanced', defense: 'balanced' }
}

export function setTactics(match: Match, value: unknown): Match {
  if (!tacticsEnabled(match) || !isBasketballTactics(value)) throw new Error('Choose a legal full-court team system.')
  return { ...match, homeTactics: { ...value } }
}

export function tacticsEnabled(match: Match) { return match.rulesVersion === RULES_VERSION }

export interface Match extends MatchSnapshot {
  rulesVersion: number
  randomState: number
  athletes: Athlete[]
  phase?: 'inbound' | 'transition' | 'half-court'
  possessionClock?: number
  frontcourt?: boolean
  openingTeam?: Team
  rotation?: {
    slot: number
    players: [AthleteBuild, AthleteBuild]
    active: Team
    turns: [number, number]
    orders: [number, number]
    scheduleVersion?: 1
    requested?: true
  }
  inboundFrom?: Point
  homeTactics?: BasketballTactics
}

export function fullCourtRules(rules: number) { return rules === FULL_COURT_RULES_VERSION || rules === RULES_VERSION }

export function fullCourt(match: Match) { return fullCourtRules(match.rulesVersion) }

export function matchTurnLimit(rules: number) { return fullCourtRules(rules) ? FULL_TURN_LIMIT : TURN_LIMIT }

export function attackingBasket(match: Match, team: Team): Point {
  return fullCourt(match) && team === 1 ? { x: COURT.hoop.x, y: FULL_COURT.length - COURT.hoop.y } : COURT.hoop
}

function orient(match: Match, team: Team, point: Point): Point {
  return fullCourt(match) && team === 1 ? { x: FULL_COURT.width - point.x, y: FULL_COURT.length - point.y } : point
}

function inFrontcourt(match: Match, team: Team, point: Point) {
  return orient(match, team, point).y < MIDCOURT
}

export function cutTargets(match: Match, team: Team) {
  const holder = athleteById(match, match.holder)
  if (fullCourt(match) && !inFrontcourt(match, team, holder.position)) {
    const goal = Math.max(24, orient(match, team, holder.position).y - 22)
    return [
      { name: 'Near sideline', ...orient(match, team, { x: 7, y: goal }) },
      { name: 'Middle lane', ...orient(match, team, { x: 25, y: goal - 5 }) },
      { name: 'Far sideline', ...orient(match, team, { x: 43, y: goal }) },
    ]
  }
  return LANDMARKS.map(point => ({ ...point, ...orient(match, team, point) }))
}

export const DRIVE_LANES = ['left', 'middle', 'right'] as const
type DriveLane = typeof DRIVE_LANES[number]
type ScreenRoute = 'roll-screen' | 'pop-screen'
type ScreenCoverage = { athlete: string; kind: 'tag-roll' | 'track-pop'; target: string }
export const SCREEN_CONTEST_RANGE = 5

export type Command =
  | { athlete: string; kind: 'drive'; target?: DriveLane }
  | { athlete: string; kind: 'finish' | 'shoot' | 'catch-shoot' | 'screen' | 'roll-screen' | 'pop-screen' | 'protect' | 'switch' | 'help' | 'stay' }
  | { athlete: string; kind: 'substitute' | 'schedule-substitute' | 'cancel-substitute' }
  | { athlete: string; kind: 'pass'; target: string }
  | { athlete: string; kind: 'lead'; target: string }
  | { athlete: string; kind: 'relay'; target: string }
  | { athlete: string; kind: 'kickout'; target: string }
  | { athlete: string; kind: 'mark' | 'deny'; target: string }
  | { athlete: string; kind: 'seal-post'; target: string }
  | { athlete: string; kind: 'wall-rim' }
  | ScreenCoverage
  | { athlete: string; kind: 'cut'; target: number }
  | { athlete: string; kind: 'cut-and-finish'; target: number }

export const ACTIONS = {
  pass: { label: 'Pass', stamina: 6 },
  lead: { label: 'Lead pass', stamina: 9 },
  relay: { label: 'Relay', stamina: 12 },
  shoot: { label: 'Shoot', stamina: 10 },
  'catch-shoot': { label: 'Catch and shoot', stamina: 10 },
  drive: { label: 'Drive', stamina: 14 },
  finish: { label: 'Drive and finish', stamina: 19 },
  kickout: { label: 'Drive and kick out to', stamina: 17 },
  cut: { label: 'Cut', stamina: 10 },
  'cut-and-finish': { label: 'Cut and finish', stamina: 18 },
  screen: { label: 'Set screen', stamina: 8 },
  'roll-screen': { label: 'Screen and roll', stamina: 17 },
  'pop-screen': { label: 'Screen and pop', stamina: 16 },
  substitute: { label: 'Substitute', stamina: 0 },
  'schedule-substitute': { label: 'Schedule substitution', stamina: 0 },
  'cancel-substitute': { label: 'Cancel scheduled substitution', stamina: 0 },
  mark: { label: 'Mark', stamina: 8 },
  deny: { label: 'Deny pass', stamina: 8 },
  protect: { label: 'Protect paint', stamina: 6 },
  switch: { label: 'Switch on screen', stamina: 8 },
  help: { label: 'Help on drive', stamina: 8 },
  stay: { label: 'Stay with matchup', stamina: 6 },
  'tag-roll': { label: 'Tag roll', stamina: 9 },
  'track-pop': { label: 'Track pop', stamina: 9 },
  'seal-post': { label: 'Seal the post', stamina: 14 },
  'wall-rim': { label: 'Wall at the rim', stamina: 12 },
} satisfies Record<Command['kind'], { label: string; stamina: number }>

const HOMES = [
  { x: 25, y: 33 },
  { x: 11, y: 24 },
  { x: 40, y: 23 },
  { x: 34, y: 13 },
  { x: 20, y: 24 },
]

const ROSTERS = [
  [
    ['04', 'Reed', 'PG', 9, 5, 9, 7],
    ['11', 'Vale', 'SG', 8, 5, 6, 9],
    ['23', 'Blake', 'SF', 7, 7, 7, 7],
    ['31', 'Diaz', 'PF', 6, 8, 5, 6],
    ['50', 'Okafor', 'C', 5, 10, 5, 6],
  ],
  [
    ['03', 'Quinn', 'PG', 9, 5, 8, 7],
    ['14', 'Park', 'SG', 8, 5, 7, 9],
    ['22', 'Silva', 'SF', 8, 7, 6, 7],
    ['32', 'Wells', 'PF', 6, 8, 6, 6],
    ['45', 'Grant', 'C', 5, 10, 5, 6],
  ],
] as const

export function athleteById(match: Match, id: string): Athlete {
  return findAthlete(match.athletes, id)
}

function setupPossession(match: Match, team: Team) {
  for (const athlete of match.athletes) {
    athlete.position = athlete.team === team
      ? { ...athlete.home }
      : stepToward(athlete.home, COURT.hoop, 4)
  }
  match.holder = `${team}-0`
}

export function createHalfCourtMatch(seed: number, openingTeam: Team = 0, rulesVersion = LANE_RULES_VERSION): Match {
  if (![PREVIOUS_RULES_VERSION, LANE_RULES_VERSION].includes(rulesVersion)) throw new Error('Unsupported rules version.')
  const athletes = ROSTERS.flatMap((roster, index) => roster.map((player, slot) => {
    const [number, name, role, speed, strength, passing, shooting] = player
    const home = { ...HOMES[slot] }
    return {
      id: `${index}-${slot}`, team: index as Team, number, name, role,
      home, position: { ...home }, stamina: 100, speed, strength, passing, shooting,
    }
  }))
  const match: Match = {
    rulesVersion, turn: 1, seed: seed >>> 0, randomState: seed >>> 0,
    holder: '', score: [0, 0], athletes,
  }
  setupPossession(match, openingTeam)
  return match
}

function fullMatch(match: Match, openingTeam: Team, positioned: boolean): Match {
  match.rulesVersion = RULES_VERSION
  match.openingTeam = openingTeam
  match.phase = positioned ? 'half-court' : 'inbound'
  match.possessionClock = POSSESSION_TURNS
  match.frontcourt = positioned
  if (!positioned) match.inboundFrom = { x: 25, y: openingTeam === 0 ? FULL_COURT.length : 0 }
  return match
}

export function createMatch(seed: number, openingTeam: Team = 0, rules = RULES_VERSION): Match {
  const match = fullMatch(createHalfCourtMatch(seed, openingTeam), openingTeam, false)
  match.rulesVersion = rules
  const attackStart = [{ x: 25, y: 77 }, { x: 8, y: 64 }, { x: 41, y: 57 }, { x: 37, y: 46 }, { x: 18, y: 63 }]
  const defenseStart = [{ x: 26, y: 59 }, { x: 10, y: 48 }, { x: 39, y: 40 }, { x: 32, y: 28 }, { x: 21, y: 36 }]
  for (const athlete of match.athletes) {
    const slot = Number(athlete.id.split('-')[1])
    athlete.position = orient(match, openingTeam, (athlete.team === openingTeam ? attackStart : defenseStart)[slot])
  }
  return match
}

export function createKickOutPractice(seed = 2026): Match {
  return fullMatch(createHalfCourtMatch(seed), 0, true)
}

export function createPickAndRollPractice(rep: 'offense' | 'defense' = 'offense'): Match {
  const match = createKickOutPractice(0)
  athleteById(match, '0-0').position = { x: 25, y: 24 }
  athleteById(match, '0-4').position = { x: 20, y: 20 }
  athleteById(match, '1-0').position = { x: 26, y: 21 }
  athleteById(match, '1-4').position = rep === 'defense' ? { x: 17, y: 17 } : { x: 18, y: 34 }
  if (rep === 'offense') {
    athleteById(match, '1-1').position = { x: 7, y: 30 }
    athleteById(match, '1-2').position = { x: 41, y: 30 }
    athleteById(match, '1-3').position = { x: 41, y: 14 }
  }
  return match
}

export function createPickAndPopPractice(rep: 'offense' | 'defense' = 'offense'): Match {
  const match = createKickOutPractice(2026)
  athleteById(match, '0-0').position = { x: 18, y: 27 }
  athleteById(match, '0-1').position = { x: 12, y: 27 }
  athleteById(match, '1-0').position = { x: 17, y: 24 }
  athleteById(match, '1-1').position = rep === 'defense' ? { x: 14, y: 17 } : { x: 29, y: 23 }
  return match
}

export function createScreenDefensePractice(kind: ScreenCoverage['kind']): Match {
  const setup = kind === 'track-pop' ? createPickAndPopPractice('defense') : createPickAndRollPractice('defense')
  const athletes = setup.athletes.map(player => ({
    ...player, position: orient(setup, 1, matchedAthlete(setup, player).position),
  }))
  return { ...setup, athletes, holder: '1-0', openingTeam: 1 }
}

export function finished(match: Match): boolean {
  return match.turn > matchTurnLimit(match.rulesVersion)
}

export function possessionTeam(match: Match): Team {
  return athleteById(match, match.holder).team
}

export function legalCommands(match: Match, id: string): Command[] {
  if (finished(match)) return []
  const athlete = athleteById(match, id)
  const holder = athleteById(match, match.holder)
  const teammates = match.athletes.filter(player => player.team === athlete.team && player.id !== id)
  const opponents = match.athletes.filter(player => player.team !== athlete.team)
  const commands: Command[] = []
  const hoop = attackingBasket(match, athlete.team)
  if (athlete.id === holder.id) {
    const range = distance(athlete.position, hoop)
    if (range > 6) {
      commands.push({ athlete: id, kind: 'drive' })
      if (match.rulesVersion >= LANE_RULES_VERSION) {
        commands.push(...DRIVE_LANES.map(target => ({ athlete: id, kind: 'drive' as const, target })))
      }
    }
    if (range > 6 && range <= 27) commands.push({ athlete: id, kind: 'finish' })
    if (range <= 34) commands.push({ athlete: id, kind: 'shoot' })
    for (const teammate of teammates) {
      const separation = distance(athlete.position, teammate.position)
      if (!fullCourt(match) || separation <= 46) commands.push({ athlete: id, kind: 'pass', target: teammate.id })
      if (fullCourt(match) && separation <= 60 && range - distance(teammate.position, hoop) > 7) {
        commands.push({ athlete: id, kind: 'lead', target: teammate.id })
      }
      if (range > 6 && (!fullCourt(match) || range < 35 && separation <= 32) && Math.abs(teammate.position.x - hoop.x) >= 11) {
        commands.push({ athlete: id, kind: 'kickout', target: teammate.id })
      }
    }
  } else if (athlete.team === holder.team) {
    if (athlete.signature === 'relay') {
      for (const teammate of teammates) {
        if (teammate.id !== holder.id) commands.push({ athlete: id, kind: 'relay', target: teammate.id })
      }
    }
    if (distance(athlete.position, hoop) <= 34) commands.push({ athlete: id, kind: 'catch-shoot' })
    if (distance(athlete.position, holder.position) <= 15) {
      commands.push({ athlete: id, kind: 'screen' }, { athlete: id, kind: 'roll-screen' })
      if (fullCourt(match) && distance(holder.position, hoop) <= 34) commands.push({ athlete: id, kind: 'pop-screen' })
    }
    if (hasSignatureMove(athlete, 'paint-control', 'primary') && match.phase === 'half-court'
      && distance(athlete.position, hoop) <= 19) {
      for (const defender of defendersNear(match, athlete, 7)) {
        commands.push({ athlete: id, kind: 'seal-post', target: defender.id })
      }
    }
    cutTargets(match, athlete.team).forEach((point, target) => {
      if (distance(athlete.position, point) <= 3) return
      commands.push({ athlete: id, kind: 'cut', target })
      if (athlete.signature === 'cut-and-finish' && distance(point, hoop) <= 34) {
        commands.push({ athlete: id, kind: 'cut-and-finish', target })
      }
    })
  } else {
    commands.push({ athlete: id, kind: 'protect' }, { athlete: id, kind: 'stay' })
    if (hasSignatureMove(athlete, 'paint-control', 'alternate') && match.phase === 'half-court'
      && distance(athlete.position, attackingBasket(match, holder.team)) <= 23) commands.push({ athlete: id, kind: 'wall-rim' })
    if (distance(athlete.position, holder.position) <= 19) commands.push({ athlete: id, kind: 'switch' })
    if (distance(athlete.position, attackingBasket(match, holder.team)) <= 25) commands.push({ athlete: id, kind: 'help' })
    for (const opponent of opponents) {
      commands.push({ athlete: id, kind: 'mark', target: opponent.id })
      if (opponent.id !== holder.id) commands.push({ athlete: id, kind: 'deny', target: opponent.id })
      if (match.rulesVersion === RULES_VERSION && opponent.id !== holder.id && match.phase === 'half-court'
        && distance(holder.position, attackingBasket(match, holder.team)) <= 34 && distance(opponent.position, holder.position) <= 15) {
        if (opponent.stamina >= ACTIONS['roll-screen'].stamina) commands.push({ athlete: id, kind: 'tag-roll', target: opponent.id })
        if (opponent.stamina >= ACTIONS['pop-screen'].stamina) commands.push({ athlete: id, kind: 'track-pop', target: opponent.id })
      }
    }
  }
  const rotation = rotationOrder(match)
  if (rotation?.athlete === id) commands.push(rotation)
  return commands.filter(command => signatureOrderCost(athlete, command, ACTIONS[command.kind].stamina) <= athlete.stamina)
}

export function rotationOrder(match: Match): Extract<Command, { kind: 'substitute' | 'schedule-substitute' | 'cancel-substitute' }> | undefined {
  const rotation = match.rotation
  if (!rotation || finished(match)) return
  const athlete = `0-${rotation.slot}`
  if (match.phase === 'inbound') return { athlete, kind: 'substitute' }
  if (rotation.scheduleVersion === 1) return { athlete, kind: rotation.requested ? 'cancel-substitute' : 'schedule-substitute' }
}

export function commandLabel(match: Match, command: Command): string {
  const rotation = match.rotation
  if (command.kind === 'substitute' && rotation) return `Sub in ${rotation.players[otherTeam(rotation.active)].name}`
  if (command.kind === 'schedule-substitute' && rotation) return `Schedule ${rotation.players[otherTeam(rotation.active)].name} for the next inbound`
  const label = masteryLabel(athleteById(match, command.athlete), command.kind, ACTIONS[command.kind].label)
  if (command.kind === 'drive') return command.target ? `Drive ${command.target}` : label
  if (command.kind === 'kickout') return `${label} ${athleteById(match, command.target).name}`
  if (command.kind === 'cut' || command.kind === 'cut-and-finish') return `${label} to ${cutTargets(match, athleteById(match, command.athlete).team)[command.target].name}`
  if ('target' in command) return `${label}: ${athleteById(match, command.target).name}`
  return label
}

function defendersNear(match: Match, athlete: Athlete, radius: number): Athlete[] {
  return match.athletes.filter(candidate =>
    candidate.team !== athlete.team && distance(candidate.position, athlete.position) <= radius)
}

export function shotEstimate(match: Match, athlete: Athlete, screened: ReadonlySet<string> = new Set()) {
  const range = distance(athlete.position, attackingBasket(match, athlete.team))
  const points = range >= COURT.arc ? 3 : 2
  const defenders = defendersNear(match, athlete, 7)
  const pressure = defenders.reduce((total, defender) => {
    if (screened.has(defender.id)) return total
    return total + (distance(defender.position, athlete.position) <= 3.5 ? 17 : 8) + (defender.defense ?? 0)
      + (defender.technique === 'read-play' ? 4 : 0) + contactBonus(defender) * 2
  }, 0)
  const fatigue = fatiguePenalty(athlete, 65, 0.35)
  const cleanLook = athlete.technique === 'clean-look' && pressure === 0 ? 8 : 0
  const mastery = pressure === 0 && masteryOrder(athlete, 'shoot')?.signature === 'scoring-instinct' ? 7 : 0
  const chance = clamp(87 - range * 1.55 + (athlete.shooting - 6) * 4 - pressure - fatigue + cleanLook + mastery, 7, 94)
  return { points, chance: Math.round(chance), pressure, range }
}

function moveAthlete(athlete: Athlete, target: Point, reach: number, athletes: readonly Athlete[], length = COURT.length) {
  const bounded = {
    x: clamp(target.x, 2, COURT.width - 2),
    y: clamp(target.y, 2, length - 2),
  }
  const end = stepToward(athlete.position, bounded, reach)
  const travel = distance(athlete.position, end)
  const steps = Math.ceil(travel)
  const start = athlete.position
  for (let step = 1; step <= steps; step += 1) {
    const point = stepToward(start, end, (step / steps) * travel)
    if (athletes.some(other => other.id !== athlete.id && distance(other.position, point) < 2.1)) break
    athlete.position = point
  }
  return distance(start, athlete.position)
}

function reach(athlete: Athlete, ordered = false, movement?: AttackingMovement): number {
  return (5 + athlete.speed * 0.65) * (0.65 + athlete.stamina * 0.0035)
    * movementMultiplier(athlete, ordered, movement, movement === 'route')
}

function attackingMovement(command: Command | undefined): AttackingMovement | undefined {
  if (drives(command)) return 'carry'
  if (command?.kind === 'cut' || command?.kind === 'cut-and-finish' || command?.kind === 'roll-screen' || command?.kind === 'pop-screen') return 'route'
}

function matchedAthlete(match: Match, defender: Athlete): Athlete {
  return athleteById(match, `${otherTeam(defender.team)}-${defender.id.split('-')[1]}`)
}

function driveTarget(match: Match, athlete: Athlete): Point {
  const start = athlete.position
  const towardHoop = stepToward(COURT.hoop, start, 3)
  const sidestep = stepToward(start, towardHoop, 9)
  const candidates = [
    towardHoop,
    { x: clamp(sidestep.x + 8, 2, COURT.width - 2), y: sidestep.y },
    { x: clamp(sidestep.x - 8, 2, COURT.width - 2), y: sidestep.y },
  ]
  return candidates.map(point => {
    const end = stepToward(start, point, reach(athlete, true, 'carry'))
    const obstruction = match.athletes.some(other => other.id !== athlete.id
      && distanceToSegment(other.position, start, end) < 2.3)
    const progress = distance(start, COURT.hoop) - distance(end, COURT.hoop)
    return { point, value: progress - (obstruction ? 15 : 0) }
  }).sort((a, b) => b.value - a.value)[0].point
}

function movementReach(match: Match, athlete: Athlete, ordered = false, movement?: AttackingMovement) {
  const holder = athleteById(match, match.holder)
  const transition = fullCourt(match) && (!inFrontcourt(match, holder.team, holder.position)
    || match.phase === 'transition')
  return reach(athlete, ordered, movement) * (transition ? 1.92 : fullCourt(match) ? 1.12 : 1)
}

function driveRoute(match: Match, athlete: Athlete, lane?: DriveLane) {
  const start = athlete.position
  const maximum = movementReach(match, athlete, true, 'carry')
  const direction = fullCourt(match) && athlete.team === 1 ? -1 : 1
  const horizontal = lane === 'left' ? [-direction] : lane === 'right' ? [direction] : lane === 'middle' ? [0] : [0, -direction, direction]
  const hoop = attackingBasket(match, athlete.team)
  const end = stepToward(hoop, start, 3)
  const length = fullCourt(match) ? FULL_COURT.length : COURT.length
  const bound = (point: Point) => ({ x: clamp(point.x, 2, COURT.width - 2), y: clamp(point.y, 2, length - 2) })
  const candidates = horizontal.flatMap(side => {
    if (side === 0) return [[end]]
    const bend = bound({ x: start.x + side * Math.min(maximum * .68, 6), y: start.y - direction * .5 })
    const ahead = bound({ x: bend.x, y: start.y - direction * maximum })
    return [[bend, ahead], [bound({ x: start.x + side * 5, y: start.y + direction * 2 }), ahead]]
  })
  return candidates.map(waypoints => {
    const path = [start]
    const intended = [start]
    let current = start
    let desired = start
    let remaining = maximum
    for (const goal of waypoints) {
      desired = stepToward(desired, goal, remaining)
      remaining -= distance(intended.at(-1)!, desired)
      intended.push(desired)
    }
    let traveled = 0
    let blocker: Athlete | undefined
    for (const target of intended.slice(1)) {
      const legs = Math.ceil(distance(current, target) / .45)
      const origin = current
      for (let index = 1; index <= legs; index++) {
        const progress = index / legs
        const point = { x: origin.x + (target.x - origin.x) * progress, y: origin.y + (target.y - origin.y) * progress }
        blocker = match.athletes.find(other => other.id !== athlete.id
          && distance(other.position, point) < 2.1
          && distance(other.position, point) <= distance(other.position, current))
        if (blocker) break
        traveled += distance(current, point)
        current = point
      }
      if (distance(current, path.at(-1)!) > 0) path.push(current)
      if (blocker) break
    }
    const gain = distance(start, hoop) - distance(current, hoop)
    const value = gain + traveled * .35 - (blocker ? 1.5 : 0)
    return { intended, path, distance: traveled, blocker, value }
  }).sort((left, right) => right.value - left.value)[0]
}

export function previewDrive(match: Match, order: Command, friendly: readonly Command[] = []) {
  if (match.rulesVersion < LANE_RULES_VERSION || order.kind !== 'drive') return
  const player = athleteById(match, order.athlete)
  const other = friendly.filter(command => command.athlete !== order.athlete).slice(0, COMMAND_LIMIT - 1)
  const plans: Plans<Command> = player.team === 0 ? [[...other, order], []] : [[], [...other, order]]
  return resolveTurn(match, plans).events.find(event => event.drive)?.drive
}

const spreadSpots = [{ x: 25, y: 35 }, { x: 3, y: 14 }, { x: 47, y: 14 }, { x: 8, y: 30 }, { x: 42, y: 30 }]

function frontcourtSystem(match: Match, player: Athlete, holder: Athlete) {
  if (!match.homeTactics || player.team !== 0 || player.id === holder.id
    || !inFrontcourt(match, holder.team, holder.position)) return
  const { attack, defense } = match.homeTactics
  const hoop = attackingBasket(match, holder.team)
  const slot = Number(player.id.split('-')[1])
  const ball = orient(match, holder.team, holder.position)
  const side = ball.x <= COURT.width / 2 ? -1 : 1
  if (holder.team === 0) {
    if (attack === 'spread') return { label: 'Space beyond the arc', target: spreadSpots[slot] }
    if (attack !== 'post') return
    const postValue = (teammate: Athlete) => teammate.strength + contactBonus(teammate) + teammate.shooting * .2 + teammate.stamina * .035
    const post = match.athletes.filter(teammate => teammate.team === 0 && teammate.id !== holder.id)
      .sort((a, b) => postValue(b) - postValue(a))[0]
    return post.id === player.id ? { label: 'Show at the low post', target: { x: 25 + side * 8, y: 10 } }
      : { label: 'Offer a post outlet', target: spreadSpots[slot] }
  }
  if (defense === 'perimeter') {
    const mark = matchedAthlete(match, player)
    return { label: `Close out to ${mark.name}`, target: stepToward(mark.position, hoop, .8) }
  }
  if (defense !== 'paint') return
  const rimValue = (defender: Athlete) => (defender.defense ?? 0) + contactBonus(defender) + defender.strength * .5 + defender.stamina * .035
  const anchors = match.athletes.filter(defender => defender.team === 0).sort((a, b) => rimValue(b) - rimValue(a)).slice(0, 2)
  const anchor = anchors.indexOf(player)
  return anchor < 0 ? { label: 'Shade toward the lane', target: stepToward(matchedAthlete(match, player).position, hoop, 5) }
    : { label: 'Protect the paint', target: orient(match, holder.team, { x: 25 + (anchor === 0 ? side * 6 : -side * 5), y: anchor === 0 ? 10 : 15 }) }
}

function assignment(match: Match, athlete: Athlete, command: Command | undefined): Point {
  const holder = athleteById(match, match.holder)
  const hoop = attackingBasket(match, holder.team)
  switch (command?.kind) {
    case 'drive': return match.rulesVersion === PREVIOUS_RULES_VERSION ? driveTarget(match, athlete)
      : driveRoute(match, athlete, command.target).path.at(-1)!
    case 'finish':
    case 'kickout': return fullCourt(match) ? driveRoute(match, athlete).path.at(-1)! : driveTarget(match, athlete)
    case 'stay': return stepToward(matchedAthlete(match, athlete).position, hoop, 2.3)
    case 'switch': return stepToward(matchedAthlete(match, athlete).position, hoop, 4)
    case 'help': return stepToward(hoop, holder.position, 10)
    case 'cut':
    case 'cut-and-finish': return cutTargets(match, athlete.team)[command.target]
    case 'protect': return orient(match, holder.team, { x: 25, y: 11 })
    case 'seal-post': return stepToward(athleteById(match, command.target).position, holder.position, 2.5)
    case 'wall-rim': return orient(match, holder.team, { x: 25, y: 10 })
    case 'mark': return stepToward(athleteById(match, command.target).position, hoop, 2.4)
    case 'deny': return stepToward(athleteById(match, command.target).position, holder.position, 4)
    case 'tag-roll':
    case 'track-pop': return screenCoverageTarget(match, command)
    case 'pass':
    case 'lead':
    case 'relay':
    case 'shoot':
    case 'catch-shoot':
    case 'screen':
    case 'pop-screen':
    case 'substitute':
    case 'schedule-substitute':
    case 'cancel-substitute':
    case 'roll-screen': return athlete.position
  }

  if (fullCourt(match) && !inFrontcourt(match, holder.team, holder.position)) {
    const slot = Number(athlete.id.split('-')[1])
    const ball = orient(match, holder.team, holder.position)
    const lane = [25, 9, 41, 34, 18][slot]
    if (athlete.id === holder.id) return athlete.position
    if (athlete.team === holder.team) {
      return orient(match, holder.team, { x: lane, y: Math.max(23, ball.y - [9, 18, 25, 30, 12][slot]) })
    }
    const matchup = orient(match, holder.team, matchedAthlete(match, athlete).position)
    return orient(match, holder.team, { x: (matchup.x + lane) / 2, y: Math.max(16, Math.min(ball.y - 9, matchup.y - 11)) })
  }
  const system = frontcourtSystem(match, athlete, holder)
  if (system) return system.target
  if (athlete.team !== holder.team) {
    return stepToward(matchedAthlete(match, athlete).position, hoop, 4)
  }
  if (athlete.id === holder.id || distance(athlete.position, holder.position) >= 8) {
    return athlete.position
  }
  return orient(match, athlete.team, athlete.home)
}

function advancedReach(player: Athlete, command?: Command) {
  const ability = masteryOrder(player, command?.kind)
  return ability?.signature === 'burst-cut' && command?.kind === 'cut' ? 5
    : ability?.signature === 'weak-side-rotation' || ability?.signature === 'paint-reader' || ability?.signature === 'scoring-instinct' && command?.kind === 'cut' ? 4 : 0
}

export function projectAssignment(match: Match, player: Athlete, command?: Command): Point {
  const projected = { ...player }
  const target = command?.kind === 'pop-screen' ? popTarget(match, player) : assignment(match, player, command)
  moveAthlete(projected, target, (movementReach(match, player, Boolean(command), attackingMovement(command)) + advancedReach(player, command)) * (command ? 1 : 0.65),
    match.athletes, fullCourt(match) ? FULL_COURT.length : COURT.length)
  return projected.position
}

export function defenderFrontsPost(passer: Athlete, post: Athlete, defender: Athlete) {
  return distance(defender.position, passer.position) + 1 < distance(post.position, passer.position)
}

function controlsTempo(passer: Athlete, range: number, guarded: boolean) {
  return passer.technique === 'tempo-control' && range <= 22 && !guarded
}

export function matchesCut(order: Command | undefined, movement: number): boolean {
  return (order?.kind === 'cut' || order?.kind === 'cut-and-finish') && movement >= 4
}

export function passCompletion(passer: Athlete, range: number, lane: readonly Athlete[], matched = false, coveredPress = false): number {
  return clamp(100 - range * 0.65 + (passer.passing - 6) * 3
    - lane.reduce((cost, defender) => cost + 17 + (defender.defense ?? 0) + (defender.technique === 'read-play' ? 4 : 0), 0)
    + ((passer.awareness ?? 6) - 6) * 1.5
    + (lane.length > 0 && passer.technique === 'thread-pass' ? 12 : 0)
    + (controlsTempo(passer, range, lane.length > 0) ? 8 : 0)
    + combinationBonus(passer, matched) - (coveredPress ? COVER_PRESS_BONUS : 0) - fatiguePenalty(passer, 60, 0.3), 15, 98)
}

export function rollTarget(player: Athlete, match?: Match): Point {
  const hoop = match ? attackingBasket(match, player.team) : COURT.hoop
  return { x: hoop.x + (player.position.x < hoop.x ? -3.5 : 3.5), y: hoop.y === COURT.hoop.y ? 9 : FULL_COURT.length - 9 }
}

export function rollShotRange(match: Match) {
  return match.rulesVersion === RULES_VERSION ? 17 : 15
}

function screenRunReach(match: Match, athlete: Athlete, kind: ScreenRoute) {
  const release = match.rulesVersion === RULES_VERSION && kind === 'roll-screen' ? 1.35 : 1
  return movementReach(match, athlete, true, 'route') * release
}

export function popTarget(match: Match, athlete: Athlete): Point {
  const position = orient(match, athlete.team, athlete.position)
  return orient(match, athlete.team, { x: position.x < 25 ? 7 : 43, y: 26 })
}

function screenDefender(match: Match, holder: Athlete, screened?: ReadonlySet<string>) {
  return defendersNear(match, holder, 8)
    .sort((a, b) => distance(a.position, holder.position) - distance(b.position, holder.position))
    .find(athlete => !screened?.has(athlete.id))
}

export function projectScreen(match: Match, athlete: Athlete, kind: ScreenRoute) {
  const holder = athleteById(match, match.holder)
  const defender = screenDefender(match, holder)
  if (!defender) return
  const screener = { ...athlete }
  const screen = stepToward(defender.position, screener.position, 2.3)
  moveAthlete(screener, screen, reach(screener, true) * 0.8, match.athletes, FULL_COURT.length)
  if (distance(screener.position, defender.position) > 4) return
  const target = kind === 'pop-screen' ? popTarget(match, screener) : rollTarget(screener, match)
  const travel = moveAthlete(screener, target, screenRunReach(match, screener, kind), match.athletes, FULL_COURT.length)
  return { position: screener.position, defender: defender.id, travel }
}

export function screenCoverageTarget(match: Match, order: ScreenCoverage): Point {
  const holder = athleteById(match, match.holder)
  const screener = athleteById(match, order.target)
  const pop = order.kind === 'track-pop'
  const forecast = projectScreen(match, screener, pop ? 'pop-screen' : 'roll-screen')
  const range = forecast ? distance(forecast.position, attackingBasket(match, screener.team)) : Infinity
  const inRange = pop ? range >= COURT.arc && range <= 34 : range <= rollShotRange(match)
  const catchPoint = forecast && inRange ? forecast.position : pop ? popTarget(match, screener) : rollTarget(screener, match)
  return stepToward(catchPoint, holder.position, 2)
}

function substitute(match: Match, events: TurnEvent[]) {
  const rotation = match.rotation!
  delete rotation.requested
  const index = match.athletes.findIndex(player => player.id === `0-${rotation.slot}`)
  const outgoing = match.athletes[index]
  rotation.players[rotation.active].stamina = outgoing.stamina
  rotation.active = otherTeam(rotation.active)
  const { finishing, keeping, ...incoming } = rotation.players[rotation.active]
  const { id, team, role, position, home, speed, strength } = outgoing
  const number = rotation.active ? '06' : ROSTERS[0][rotation.slot][0]
  const player = { id, team, role, position, home, speed, strength, number, ...incoming, shooting: finishing }
  match.athletes[index] = player
  events.push({ kind: 'restart', text: `${player.name} checks in for ${outgoing.name} at ${role}.`,
    cue: { type: 'substitution', athletes: [{ ...player }] } })
}

function drives(command: Command | undefined): boolean {
  return command?.kind === 'drive' || command?.kind === 'finish' || command?.kind === 'kickout'
}

export function baseAssignment(match: Match, id: string) {
  const player = athleteById(match, id)
  const holder = athleteById(match, match.holder)
  if (player.id === holder.id) return { label: 'Hold the ball' }
  return {
    label: frontcourtSystem(match, player, holder)?.label
      ?? (player.team === holder.team ? 'Keep floor spacing' : `Mark ${matchedAthlete(match, player).name}`),
    target: projectAssignment(match, player),
  }
}

export function resolveTurn(match: Match, plans: Plans<Command>) {
  if (!fullCourt(match) && ![PREVIOUS_RULES_VERSION, LANE_RULES_VERSION].includes(match.rulesVersion)) throw new Error('Unsupported rules version.')
  if (finished(match)) throw new Error('This match is over.')
  validatePlans(match, plans, COMMAND_LIMIT, legalCommands)

  const next = structuredClone(match)
  const random = seededRandom(match.randomState)
  const events = revealPlans(match, plans, commandLabel)
  if (match.rivalEvidence === 1) recordRivalStats(events)
  const emit = (kind: Exclude<EventKind, 'score'>, text: string, cue?: PlayCue, achievement?: FocusAchievement, ability?: TurnEvent['ability']) =>
    events.push({ kind, text, cue, ...(achievement ? { achievement } : {}), ...(ability ? { ability } : {}) })
  const requested = plans[0].find(command => command.kind === 'substitute' || command.kind === 'schedule-substitute' || command.kind === 'cancel-substitute')
  if (requested?.kind === 'substitute') substitute(next, events)
  else if (requested && next.rotation) {
    if (requested.kind === 'schedule-substitute') {
      next.rotation.requested = true
      emit('movement', `${next.rotation.players[otherTeam(next.rotation.active)].name} is scheduled to check in at the next inbound.`)
    } else {
      delete next.rotation.requested
      emit('movement', 'The scheduled substitution was canceled.')
    }
  }
  const offense = possessionTeam(match)
  const defense = otherTeam(offense)
  const holder = athleteById(next, match.holder)
  const full = fullCourt(next)
  const length = full ? FULL_COURT.length : COURT.length
  const hoop = attackingBasket(next, offense)
  let offensiveRebound = false
  const commands = new Map(plans.flat().filter(command => command !== requested).map(command => [command.athlete, command]))
  const screened = new Set<string>()
  const rolls = new Map<string, Point>()
  const pops = new Map<string, Point>()
  if (full) {
    if (next.phase === 'inbound') {
      emit('restart', `${teamNames(next)[offense]} inbound to ${holder.name}.`, {
        type: 'inbound', holder: holder.id, moves: [], from: next.inboundFrom ?? inboundSpot(offense, holder.position), to: holder.position,
      })
    }
    if (next.phase === 'transition') emit('possession', `${teamNames(next)[offense]} on the break.`)
    delete next.inboundFrom
    next.phase = inFrontcourt(next, offense, holder.position) && next.phase !== 'transition' ? 'half-court' : 'transition'
  }

  const ordered = [...next.athletes].sort((a, b) =>
    reach(b) - reach(a) || Number(b.team === (match.turn % 2)) - Number(a.team === (match.turn % 2))
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))

  for (const screener of ordered) {
    const action = commands.get(screener.id)?.kind
    if (action !== 'screen' && action !== 'roll-screen' && action !== 'pop-screen') continue
    const defender = screenDefender(next, holder, screened)
    if (!defender) {
      emit('movement', `${screener.name} has no nearby defender to screen.`)
      continue
    }
    const target = stepToward(defender.position, screener.position, 2.3)
    const from = screener.position
    if (moveAthlete(screener, target, reach(screener, true) * 0.8, next.athletes, length) > 0) {
      emit('movement', `${screener.name} moves to set a screen.`, {
        type: 'move', moves: [{ athlete: screener.id, from, to: screener.position }],
      })
    }
    if (distance(screener.position, defender.position) <= 4) {
      screened.add(defender.id)
      if (action === 'pop-screen') pops.set(screener.id, popTarget(next, screener))
      if (action === 'roll-screen') rolls.set(screener.id, rollTarget(screener, next))
      emit('movement', `${screener.name} screens ${defender.name}, holding the defender in place and taking away their contest.`,
        { type: 'contact', athlete: screener.id, opponent: defender.id })
      creditPlay(events, 'support', screener)
      creditStat(events, 'screens', screener)
    } else {
      emit('movement', `${screener.name} cannot get into screening position.`)
    }
  }

  // A switch trades assignments with the first screened defender. The screen still consumes their action.
  const switches = new Map<string, Point>()
  const switcher = ordered.find(athlete => commands.get(athlete.id)?.kind === 'switch' && !screened.has(athlete.id))
  const screenedDefender = ordered.find(athlete => screened.has(athlete.id))
  if (switcher && screenedDefender) {
    const matchup = matchedAthlete(next, switcher)
    switches.set(switcher.id, stepToward(holder.position, hoop, 2.7))
    switches.set(screenedDefender.id, stepToward(rolls.get(matchup.id) ?? pops.get(matchup.id) ?? matchup.position, hoop, 2.5))
    screened.delete(screenedDefender.id)
    emit('movement', `${switcher.name} switches onto ${holder.name}. ${screenedDefender.name} picks up ${matchup.name}.`)
  }

  // Freeze movement intentions after screens. Movement priority decides only path conflicts.
  const ballCommand = commands.get(holder.id)
  const driving = drives(ballCommand)
  const plannedDrive = match.rulesVersion >= LANE_RULES_VERSION && ballCommand?.kind === 'drive' ? ballCommand
    : full && (ballCommand?.kind === 'finish' || ballCommand?.kind === 'kickout') ? ballCommand : undefined
  let result: DriveResult | undefined
  const destinations = new Map(ordered.map(athlete => {
    const chosen = commands.get(athlete.id)
    const order = chosen?.kind === 'help' && !driving ? { ...chosen, kind: 'stay' as const } : chosen
    const coverage = order?.kind === 'tag-roll' || order?.kind === 'track-pop' ? screenCoverageTarget(match, order) : undefined
    return [athlete.id, switches.get(athlete.id) ?? rolls.get(athlete.id) ?? pops.get(athlete.id) ?? coverage ?? assignment(next, athlete, order)]
  }))
  const movementStart = events.length
  const moves: ResolvedMove[] = []
  for (const athlete of ordered) {
    if (athlete.id === plannedDrive?.athlete) continue
    const command = commands.get(athlete.id)
    const adjustment = screened.has(athlete.id) ? 0 : switches.has(athlete.id) ? 0.7 : command ? 1 : 0.65
    const from = athlete.position
    const maximum = rolls.has(athlete.id) ? screenRunReach(next, athlete, 'roll-screen')
      : movementReach(next, athlete, Boolean(command), attackingMovement(command)) + advancedReach(athlete, command)
    const traveled = moveAthlete(athlete, destinations.get(athlete.id)!, maximum * adjustment, next.athletes, length)
    if (traveled > 0) moves.push({ athlete: athlete.id, from, to: athlete.position })
    logAcceleration(events, athlete, attackingMovement(command), traveled)
    if (traveled > 0 && advancedReach(athlete, command) && (command?.kind !== 'help' || driving)) {
      logMasteryOrder(events, athlete, command?.kind)
    }
    if (pops.has(athlete.id)) emit('movement', traveled >= 2
      ? `${athlete.name} pops toward the wing.` : `${athlete.name} cannot pop free of traffic.`)
    if (rolls.has(athlete.id)) {
      emit('movement', traveled >= 2
        ? `${athlete.name} rolls toward the rim.` : `${athlete.name} cannot roll through the traffic.`)
    }
    if (command?.kind === 'tag-roll' || command?.kind === 'track-pop') {
      const runner = athleteById(next, command.target)
      const area = command.kind === 'track-pop' ? 'wing' : 'paint'
      if (screened.has(athlete.id)) emit('movement', `${athlete.name} is screened before reaching the ${area}.`)
      else if (distance(athlete.position, destinations.get(athlete.id)!) > 3) {
        emit('movement', `${athlete.name} falls short of the planned spot to cover ${runner.name}.`)
      } else emit('movement', command.kind === 'track-pop'
        ? `${athlete.name} shades the wing for ${runner.name}'s pop.`
        : `${athlete.name} shades the paint for ${runner.name}'s roll.`)
    }
    if (command?.kind === 'seal-post') emit('movement', `${athlete.name} establishes post position against ${athleteById(next, command.target).name}.`)
    if (command?.kind === 'wall-rim') emit('movement', `${athlete.name} rotates to the front of the rim.`)
    const cuts = command?.kind === 'cut' || command?.kind === 'cut-and-finish'
    if (cuts || drives(command)) {
      emit('movement', traveled >= 2
        ? `${athlete.name} ${cuts ? 'cuts' : 'drives'} ${Math.round(traveled)} ft.`
        : `${athlete.name}'s path is crowded.`)
    }
    if (command?.kind === 'help' && driving && traveled >= 2) {
      emit('movement', `${athlete.name} leaves ${matchedAthlete(next, athlete).name} to help in the paint.`)
    }
  }

  if (moves.length) events.splice(movementStart, 0, {
    kind: 'movement', text: 'Athletes run their orders and base assignments.', cue: { type: 'move', moves },
  })

  if (plannedDrive) {
    const route = driveRoute(next, holder, plannedDrive.kind === 'drive' ? plannedDrive.target : undefined)
    holder.position = route.path.at(-1)!
    const effort = signatureOrderCost(holder, plannedDrive, ACTIONS[plannedDrive.kind].stamina)
    const stamina = route.distance < 1.5 ? 6 : route.distance < movementReach(next, holder, true, 'carry') * (full ? .44 : .55) ? Math.min(10, effort) : effort
    result = { athlete: holder.id, intended: route.intended, path: route.path,
      distance: route.distance, stamina, pressure: 0, risk: 0,
      ...(route.blocker ? { blocker: route.blocker.id } : {}),
      cause: route.blocker ? route.blocker.team === defense ? 'defender' : 'traffic' : route.distance < 1.5 ? 'boundary' : 'clear',
    }
  }

  function inboundSpot(team: Team, receiving: Point): Point {
    if (inFrontcourt(next, team, receiving) || Math.abs(receiving.y - MIDCOURT) <= 10) return { x: 0, y: receiving.y }
    return { x: receiving.x, y: team === 0 ? FULL_COURT.length : 0 }
  }

  function deadBall(team: Team, reason: string, spot: Point) {
    const inbound = next.athletes.filter(player => player.team === team)
      .sort((a, b) => distance(a.position, spot) - distance(b.position, spot))[0]
    const receiving = { x: clamp(spot.x, 3, COURT.width - 3), y: clamp(spot.y, 4, FULL_COURT.length - 4) }
    const moves = [{ athlete: inbound.id, from: inbound.position, to: receiving }]
    inbound.position = receiving
    next.holder = inbound.id
    next.phase = 'inbound'
    next.inboundFrom = spot
    next.possessionClock = POSSESSION_TURNS
    next.frontcourt = false
    emit('restart', `${reason} ${teamNames(next)[team]} will inbound to ${inbound.name}.`, {
      type: 'inbound', holder: inbound.id, moves, from: spot, to: receiving, deadBall: true,
    })
  }

  function changePossession(reason: string, winner?: Athlete, stop?: Point) {
    if (full) {
      if (!winner) {
        deadBall(defense, reason, stop ?? { x: hoop.x, y: offense === 0 ? 0 : length })
        return
      }
      next.holder = winner.id
      next.phase = 'transition'
      next.possessionClock = POSSESSION_TURNS
      next.frontcourt = false
      emit('possession', `${reason} ${teamNames(next)[defense]} break the other way with ${winner.name}.`)
      return
    }
    const before = next.athletes.map(athlete => athlete.position)
    setupPossession(next, defense)
    const moves = next.athletes.map(({ id, position }, index) => ({ athlete: id, from: before[index], to: position }))
    emit('possession', `${reason} ${teamNames(next)[defense]} set up on offense.`, {
      type: 'reset', moves, holder: next.holder,
    })
  }

  let reacted: string | undefined
  const efficientPassers = new Set<string>()
  const playRefunds = new Map<string, number>()
  let contactReward: { id: string; stamina: number } | undefined
  function screenContest(receiver: Athlete, kind: ScreenCoverage['kind']) {
    return next.athletes.find(defender => {
      const order = commands.get(defender.id)
      return order?.kind === kind && order.target === receiver.id && !screened.has(defender.id)
        && distance(defender.position, receiver.position) <= SCREEN_CONTEST_RANGE
    })
  }

  let creator: Athlete | undefined
  function passBall(passer: Athlete, target: string, kickout: boolean, allowRelay = true, lead = false) {
    const receiver = athleteById(next, target)
    const reaction = reacted === undefined ? laneReaction(next.athletes.filter(athlete => athlete.team === defense
      && !commands.has(athlete.id) && !screened.has(athlete.id)), passer.position, receiver.position, reach) : undefined
    if (reaction) {
      const { athlete, point } = reaction
      const from = athlete.position
      if (moveAthlete(athlete, point, reach(athlete), next.athletes, length) > 0) {
        reacted = athlete.id
        emit('movement', `${athlete.name} jumps the passing lane.`,
          { type: 'move', moves: [{ athlete: athlete.id, from, to: athlete.position }] })
      }
    }
    const lane = next.athletes.filter(athlete => athlete.team === defense && !screened.has(athlete.id)
      && distanceToSegment(athlete.position, passer.position, receiver.position) <= 3)
    const range = distance(passer.position, receiver.position)
    const startingPosition = athleteById(match, target).position
    const movement = distance(startingPosition, receiver.position)
    const nextOrder = commands.get(receiver.id)
    const sealing = nextOrder?.kind === 'seal-post' ? athleteById(next, nextOrder.target) : undefined
    const denial = sealing && commands.get(sealing.id)
    const fronted = sealing && denial?.kind === 'deny' && denial.target === receiver.id
      && defenderFrontsPost(athleteById(match, passer.id), athleteById(match, receiver.id), athleteById(match, sealing.id))
    if (fronted && sealing) {
      emit('movement', `${sealing.name} fronts ${receiver.name} and breaks the post seal.`)
      creditPlay(events, 'defense', sealing)
    }
    const sealed = sealing && !fronted && distance(sealing.position, receiver.position) <= 4.5
      && distance(receiver.position, hoop) <= POST_FINISH_RANGE
    const matched = matchesCut(nextOrder, movement)
    const coveredPress = lane.some(defender => {
      const own = commands.get(defender.id)
      return defender.technique === 'cover-press' && own?.kind === 'deny' && own.target === receiver.id
        && next.athletes.some(partner => {
          const order = commands.get(partner.id)
          return partner.team === defense && partner.id !== defender.id && !screened.has(partner.id)
            && distance(partner.position, passer.position) <= 9
            && (order?.kind === 'help' || order?.kind === 'mark' && order.target === passer.id)
        })
    })
    const passingLane = sealed ? lane.filter(defender => defender.id !== sealing.id) : lane
    const mastered = masteryOrder(passer, lead ? 'lead' : 'pass')
    const timing = mastered && (lead ? matched && passingLane.length <= 1 : range <= 18 && passingLane.length === 0)
    const chance = Math.min(98, passCompletion(passer, range, passingLane, matched, coveredPress)
      - (lead && movement < 4 ? 10 : 0) + (timing ? 9 : 0))
    if (timing) logMasteryOrder(events, passer, lead ? 'lead' : 'pass')
    const passDetail = `${Math.round(chance)}% completion, ${passingLane.length} ${passingLane.length === 1 ? 'defender' : 'defenders'} in the lane${coveredPress ? ' · covered press' : ''}`
    if (random.next() * 100 < chance) {
      if (controlsTempo(passer, range, lane.length > 0)) efficientPassers.add(passer.id)
      next.holder = receiver.id
      creator = passer
      const pressure = shotEstimate(next, receiver, screened).pressure
      const read = kickout ? (pressure > 0 ? ' with the shooter covered' : ' for an open look') : ''
      emit('ball', `${passer.name} ${kickout ? 'kicks out to' : lead ? 'leads' : 'finds'} ${receiver.name}${read} (${passDetail}).`,
        { type: 'ball', action: 'pass', from: passer.position, to: receiver.position, holder: receiver.id })
      playRefunds.set(receiver.id, callPlayRefund(events, passer, receiver, matched))
      if (allowRelay && nextOrder?.kind === 'relay') {
        emit('ball', `${receiver.name} relays the ball to ${athleteById(next, nextOrder.target).name}.`)
        passBall(receiver, nextOrder.target, false, false)
        return
      }
      const order = nextOrder?.kind
      if (sealed) {
        emit('ball', `${receiver.name} seals ${sealing.name}, catches and shoots from the post.`,
          { type: 'contact', athlete: receiver.id, opponent: sealing.id, action: 'seal' }, undefined, { signature: 'paint-control', athlete: receiver.id })
        takeShot(receiver, false, new Set([...screened, sealing.id]))
      } else if (rolls.has(receiver.id) && distance(receiver.position, hoop) <= rollShotRange(next)) {
        const wall = next.athletes.find(defender => commands.get(defender.id)?.kind === 'wall-rim' && !screened.has(defender.id)
          && distance(receiver.position, defender.position) <= SCREEN_CONTEST_RANGE)
        const tag = screenContest(receiver, 'tag-roll')
        if (wall) {
          emit('ball', `${wall.name} walls off the rim. ${receiver.name} catches and holds the ball.`,
            { type: 'screen-coverage', route: 'roll', defender: wall.id, receiver: receiver.id }, undefined, { signature: 'paint-control', athlete: wall.id })
          creditPlay(events, 'defense', wall)
        } else if (tag) {
          emit('ball', `${tag.name} tags the roll. ${receiver.name} catches and holds the ball.`,
            { type: 'screen-coverage', route: 'roll', defender: tag.id, receiver: receiver.id })
          creditPlay(events, 'defense', tag)
        } else {
          emit('ball', `${receiver.name} catches on the roll and shoots.`)
          takeShot(receiver, true)
        }
      } else if (rolls.has(receiver.id) && next.rulesVersion === RULES_VERSION) {
        emit('ball', `${receiver.name} catches before reaching the lane and holds the ball.`)
      } else if (pops.has(receiver.id)) {
        const shot = shotEstimate(next, receiver, screened)
        if (shot.points === 3 && shot.range <= 34) {
          const track = screenContest(receiver, 'track-pop')
          if (track) {
            emit('ball', `${track.name} closes on the pop. ${receiver.name} catches and holds the ball.`,
              { type: 'screen-coverage', route: 'pop', defender: track.id, receiver: receiver.id })
            creditPlay(events, 'defense', track)
          } else {
            emit('ball', `${receiver.name} catches on the pop and shoots from three.`)
            takeShot(receiver)
          }
        } else emit('ball', `${receiver.name} catches short of the perimeter look and holds the ball.`)
      } else if (order === 'cut-and-finish' && distance(receiver.position, hoop) > 34) {
        emit('ball', `${receiver.name} catches outside shooting range and holds the ball.`)
      } else if (order === 'catch-shoot' || order === 'cut-and-finish') {
        emit('ball', order === 'cut-and-finish'
          ? `${receiver.name} cuts, catches and shoots.` : `${receiver.name} catches and shoots.`)
        takeShot(receiver)
      }
    } else {
      const interceptor = full ? [...passingLane].sort((a, b) => distance(a.position, passer.position) - distance(b.position, passer.position))[0] : passingLane[0]
      const out = { x: receiver.position.x < 25 ? 0 : COURT.width, y: receiver.position.y }
      const message = interceptor
        ? `${interceptor.name} intercepts the pass (${passDetail}).`
        : `${passer.name}'s pass gets away (${passDetail}).`
      emit('turnover', message, {
        type: 'ball', action: interceptor ? 'interception' : 'pass', from: passer.position,
        to: interceptor?.position ?? (full ? out : receiver.position), holder: interceptor?.id,
      })
      if (interceptor) {
        creditPlay(events, 'defense', interceptor)
        creditStat(events, 'steals', interceptor, passer)
      }
      changePossession(!full ? 'After the turnover,' : interceptor ? 'After the interception,' : 'Pass out of bounds.', interceptor, out)
    }
  }

  function takeShot(shooter: Athlete, onRoll = false, excluded: ReadonlySet<string> = screened) {
    const shot = shotEstimate(next, shooter, excluded)
    if (!shot.pressure && masteryOrder(shooter, 'shoot')?.signature === 'scoring-instinct') logMasteryOrder(events, shooter, 'shoot')
    const detail = `${shot.chance}% chance, ${Math.round(shot.range)} ft, ${shot.pressure ? 'contested' : 'open'}`
    const flight: PlayCue = { type: 'ball', action: 'shot', from: shooter.position, to: hoop }
    if (random.next() * 100 < shot.chance) {
      next.score[offense] += shot.points
      events.push({ kind: 'score', team: offense, points: shot.points, cue: flight,
        text: `${shooter.name} scores ${shot.points} (${detail}).`,
        ...(onRoll ? { achievement: focusAchievement('roll-basket', shooter) } : {}) })
      creditPlay(events, 'scoring', shooter)
      creditStat(events, 'shots', shooter)
      creditStat(events, 'makes', shooter)
      if (creator) {
        creditPlay(events, 'creation', creator)
        creditStat(events, 'assists', creator)
      }
      changePossession('After the basket,')
      return
    }
    emit('ball', `${shooter.name} misses a ${shot.points}-point attempt (${detail}).`, flight)
    creditStat(events, 'shots', shooter)
    if (creator) creditPlay(events, 'creation', creator)
    const position = stepToward(hoop, shooter.position, 2 + random.next() * 6)
    const distances = next.athletes.map(athlete => distance(athlete.position, position))
    const nearest = Math.min(...distances)
    const candidates = next.athletes.map((athlete, index) => ({ athlete, distance: distances[index] }))
      .filter(candidate => candidate.distance <= nearest + 9)
    const contested = candidates.some(({ athlete }) => athlete.team === offense)
    const weights = candidates.map(({ athlete, distance: range }) => {
      const boxOut = contested && athlete.team === defense && commands.get(athlete.id)?.kind === 'protect'
      const contact = athlete.strength + contactBonus(athlete) + (boxOut ? athlete.contact ?? 0 : 0)
      return { athlete, weight: (nearest + 10 - range) * (0.65 + athlete.stamina * 0.0035) * (0.6 + contact * 0.06) }
    })
    let selection = random.next() * weights.reduce((sum, candidate) => sum + candidate.weight, 0)
    for (const { athlete, weight } of weights) {
      selection -= weight
      if (selection >= 0) continue
      const offensive = athlete.team === offense
      events.push({
        kind: 'rebound', offensive,
        ...(!offensive && commands.get(athlete.id)?.kind === 'protect'
          ? { achievement: focusAchievement('defensive-glass', athlete) } : {}),
        cue: { type: 'ball', action: 'rebound', from: hoop, via: position, to: athlete.position, holder: athlete.id },
        text: `${athlete.name} takes the ${offensive ? 'offensive' : 'defensive'} rebound.`,
      })
      creditPlay(events, offensive ? 'support' : 'defense', athlete)
      creditStat(events, 'rebounds', athlete)
      if (offensive) {
        next.holder = athlete.id
        offensiveRebound = true
      } else {
        if (contested && commands.get(athlete.id)?.kind === 'protect') {
          contactReward = { id: athlete.id, stamina: secondEffortRefund(events, athlete) }
        }
        changePossession(full ? 'Defensive rebound.' : 'Possession changes.', athlete)
      }
      break
    }
  }

  const pressure = driving ? defendersNear(next, holder, 4).filter(athlete => !screened.has(athlete.id)) : []
  const guardingDriver = (defender: Athlete) => {
    const order = commands.get(defender.id)
    return order?.kind === 'help' || order?.kind === 'mark' && order.target === holder.id
  }
  const strength = pressure.reduce((total, defender) =>
    total + contactBonus(defender) + (guardingDriver(defender) ? closeDownBonus(defender) : 0), 0)
    - contactBonus(holder) - holdGroundBonus(holder)
  const stripChance = clamp(8 + pressure.length * 10 + fatiguePenalty(holder, 100, 0.15) + strength * 2, 8, 55)
  if (result) {
    result.pressure = pressure.length
    result.risk = pressure.length ? Math.round(stripChance) : 0
    const impediment = result.blocker ? athleteById(next, result.blocker).name : ''
    const action = result.cause === 'defender' ? `Drive stopped by ${impediment}`
      : result.cause === 'traffic' ? `Drive blocked by teammate ${impediment}`
        : result.cause === 'boundary' ? 'Drive ran out of room' : `${holder.name} drives`
    const instruction = result.cause === 'clear' ? '' : ' Try a screen, a pass, or a different lane.'
    logAcceleration(events, holder, 'carry', result.distance)
    events.push({ kind: 'movement', text: `${action} · ${Math.round(result.distance)} ft traveled · −${result.stamina} STA.${instruction}`,
      cue: { type: 'drive', result }, drive: result })
  }
  const stopped = pressure.length > 0 && random.next() * 100 < stripChance
  if (stopped) {
    const defender = pressure[0]
    emit('turnover', `${defender.name} strips ${holder.name} on the drive (${Math.round(stripChance)}% turnover risk).`,
      { type: 'ball', action: 'strip', from: holder.position, to: defender.position, holder: defender.id })
    creditPlay(events, 'defense', defender)
    creditStat(events, 'steals', defender, holder)
    if (guardingDriver(defender)) contactReward = { id: defender.id, stamina: secondEffortRefund(events, defender) }
    changePossession('After the strip,', defender)
  } else {
    if (pressure.length > 0) emit('ball', `${holder.name} keeps control under pressure (${Math.round(stripChance)}% turnover risk).`)
    if (ballCommand?.kind === 'pass' || ballCommand?.kind === 'kickout' || ballCommand?.kind === 'lead') {
      passBall(holder, ballCommand.target, ballCommand.kind === 'kickout', true, ballCommand.kind === 'lead')
    } else if (ballCommand?.kind === 'shoot' || (ballCommand?.kind === 'finish' && distance(holder.position, hoop) <= 17)) {
      takeShot(holder)
    } else if (ballCommand?.kind === 'finish') {
      emit('ball', `${holder.name} cannot reach finishing range and keeps possession.`)
    } else if (!driving) {
      emit('ball', `${holder.name} keeps the ball while teammates reposition.`)
    }
  }

  if (full && match.turn < FULL_TURN_LIMIT) {
    const current = athleteById(next, next.holder)
    if (match.turn === PERIOD_TURNS) {
      const team = otherTeam(next.openingTeam!)
      deadBall(team, 'End of the first period.', { x: 25, y: team === 0 ? length : 0 })
    } else if (current.team === offense && next.phase !== 'inbound') {
      const over = inFrontcourt(next, offense, current.position)
      if (match.frontcourt && !over && !offensiveRebound) {
        deadBall(defense, 'Backcourt violation.', { x: current.position.x < 25 ? 0 : COURT.width, y: MIDCOURT })
      } else {
        next.frontcourt = over
        next.phase = over ? 'half-court' : 'transition'
        next.possessionClock = offensiveRebound ? 3 : Math.max(0, (match.possessionClock ?? POSSESSION_TURNS) - 1)
        if (!next.possessionClock) deadBall(defense, 'Possession clock expired.', { x: current.position.x < 25 ? 0 : COURT.width, y: current.position.y })
      }
    }
  }

  for (const athlete of next.athletes) {
    const command = commands.get(athlete.id)
    const recovery = (athlete.technique === 'second-wind' ? 10 : 6) + recoveryBonus(athlete)
    const tempo = efficientPassers.has(athlete.id) ? TEMPO_CONTROL_REFUND : 0
    const delta = command ? tempo - (result?.athlete === athlete.id ? result.stamina : signatureOrderCost(athlete, command, ACTIONS[command.kind].stamina))
      : athlete.id === reacted ? -LANE_REACTION_COST : recovery
    const refund = (contactReward?.id === athlete.id ? contactReward.stamina : 0) + (playRefunds.get(athlete.id) ?? 0)
    athlete.stamina = clamp(athlete.stamina + delta + refund, 0, 100)
  }
  if (next.rotation) {
    const rotation = next.rotation
    const player = athleteById(next, `0-${rotation.slot}`)
    const bench = rotation.players[otherTeam(rotation.active)]
    bench.stamina = Math.min(100, bench.stamina + 6)
    rotation.players[rotation.active].stamina = player.stamina
    rotation.turns[rotation.active]++
    if (commands.has(player.id)) rotation.orders[rotation.active]++
  }
  if (next.rotation?.requested && next.phase === 'inbound' && match.turn < FULL_TURN_LIMIT) substitute(next, events)
  next.randomState = random.state
  next.turn += 1
  if (finished(next)) {
    if (next.rotation) delete next.rotation.requested
    emit('finish', finalScore(next))
  }
  return { match: next, events }
}
