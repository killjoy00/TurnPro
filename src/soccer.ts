import { logMasteryOrder, masteryLabel, masteryOrder, signatureOrderCost } from './athlete-abilities.ts'
import { creditStat, recordRivalStats } from './match-stats.ts'
import { creditPlay } from './career-contributions.ts'
import { callPlayRefund, combinationBonus, COVER_PRESS_BONUS } from './team-play.ts'
import { focusAchievement, type FocusAchievement } from './match-focus.ts'
import { hasSignatureMove, laneReaction, LANE_REACTION_COST } from './athlete-abilities.ts'
import { closeDownBonus, contactBonus, holdGroundBonus, secondEffortRefund, fatiguePenalty, logAcceleration, movementMultiplier, recoveryBonus, type AttackingMovement } from './athletics.ts'
import { clamp, distance, distanceToSegment, seededRandom, stepToward, type Point } from './math.ts'
import {
  COMMAND_LIMIT, TEMPO_CONTROL_REFUND, finalScore, findAthlete, otherTeam, revealPlans, resolvedMoves, teamNames, validatePlans,
  type AthleteSnapshot, type EventKind, type RestartKind, type MatchSnapshot, type Plans, type PlayCue, type Team, type TurnEvent,
} from './match.ts'

export const PITCH = { width: 105, length: 68 }
export const HALF_TURNS = 9
export const TURN_LIMIT = HALF_TURNS * 2
export const PREVIOUS_RULES_VERSION = 2
export const OVERLAP_RULES_VERSION = 3
export const RULES_VERSION = 4
const MIDFIELD = { x: PITCH.width / 2, y: PITCH.length / 2 }
export const SHOT_RANGE = 32
export const TRACK_OVERLAP_RANGE = 3
export const BOX_MARK_RANGE = 3
export const BOX_ROTATION_RANGE = 5
export const BOX_RUNS = ['Attack near post', 'Attack far post', 'Arrive for cutback'] as const

const FORMATION = [
  ['GK', 6, 34], ['LB', 25, 10], ['CB', 22, 25], ['CB', 22, 43], ['RB', 25, 58],
  ['DM', 38, 34], ['CM', 48, 24], ['AM', 55, 44], ['LW', 63, 9], ['ST', 65, 34], ['RW', 63, 59],
] as const
const NAMES = [
  ['Shaw', 'Mora', 'Blake', 'Okafor', 'Diaz', 'Chen', 'Reed', 'Santos', 'Vale', 'Adeyemi', 'Ito'],
  ['Hart', 'Silva', 'Wells', 'Grant', 'Fraser', 'Khan', 'Quinn', 'Bell', 'Park', 'Duarte', 'Bauer'],
] as const
const LANES = ['left channel', 'middle', 'right channel'] as const

export interface Footballer extends AthleteSnapshot {
  slot: number
  pace: number
  passing: number
  finishing: number
  keeping: number
}

export type Budget = 3 | 4
export type DefenseShape = 'balanced' | 'press' | 'compact'
export const SHAPE_NAMES: Record<DefenseShape, string> = { balanced: 'Balanced', press: 'High press', compact: 'Compact defense' }
export const ATTACK_SHAPES = {
  balanced: { name: 'Balanced', detail: 'Keep familiar passing angles across the pitch.' },
  wide: { name: 'Wide buildup', detail: 'Stretch outlets toward both touchlines and expose space in the middle.' },
  counter: { name: 'Direct counter', detail: 'A quick forward runs ahead and a midfielder drops for the first pass. Wide support stays behind the break.' },
  central: { name: 'Central overload', detail: 'Bring outlets inside for shorter passes and leave less support out wide.' },
} as const
export const DEFENSE_SHAPES = {
  balanced: { name: SHAPE_NAMES.balanced, detail: 'Hold a standard defensive line.' },
  press: { name: SHAPE_NAMES.press, detail: 'Step the line forward and leave space behind it. Order a press to challenge for the ball.' },
  'wide-trap': { name: 'Touchline trap', detail: 'Near-side defenders close around a wide carrier. A fast switch can reach the open flank.' },
  compact: { name: SHAPE_NAMES.compact, detail: 'Drop deeper and protect the middle while conceding space out wide.' },
} as const
export interface SoccerTactics {
  attack: keyof typeof ATTACK_SHAPES
  defense: keyof typeof DEFENSE_SHAPES
}

export function isSoccerTactics(value: unknown): value is SoccerTactics {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const { attack, defense } = value as Record<string, unknown>
  return Object.keys(value).length === 2 && typeof attack === 'string' && Object.hasOwn(ATTACK_SHAPES, attack)
    && typeof defense === 'string' && Object.hasOwn(DEFENSE_SHAPES, defense)
}
export interface Match extends MatchSnapshot {
  rulesVersion: number
  athletes: Footballer[]
  openingTeam: Team
  commandLimit: Budget
  shapes: [DefenseShape, DefenseShape]
  homeTactics?: SoccerTactics
  randomState: number
}

export type Command =
  | { athlete: string; kind: 'carry' | 'shoot' | 'press' | 'hold' | 'show-wide' }
  | { athlete: string; kind: 'pass'; target: string }
  | { athlete: string; kind: 'overlap'; target?: string }
  | { athlete: string; kind: 'track-overlap'; target: string }
  | { athlete: string; kind: 'relay'; target: string }
  | { athlete: string; kind: 'through'; target: string }
  | { athlete: string; kind: 'cross'; target: string }
  | { athlete: string; kind: 'cutback'; target: string }
  | { athlete: string; kind: 'box-run'; target: number }
  | { athlete: string; kind: 'burst-behind'; target: number }
  | { athlete: string; kind: 'rotate-box'; target: number }
  | { athlete: string; kind: 'check-feet' }
  | { athlete: string; kind: 'mark-runner'; target: string }
  | { athlete: string; kind: 'switch-field'; target: string }
  | { athlete: string; kind: 'run'; target: number }
  | { athlete: string; kind: 'cut-and-finish'; target: number }

export const ACTIONS = {
  carry: { label: 'Carry forward', stamina: 12 },
  shoot: { label: 'Shoot', stamina: 10 },
  pass: { label: 'Pass', stamina: 5 },
  overlap: { label: 'Overlap', stamina: 13 },
  'track-overlap': { label: 'Track overlap', stamina: 9 },
  relay: { label: 'Relay', stamina: 11 },
  through: { label: 'Through ball', stamina: 9 },
  cross: { label: 'Cross', stamina: 9 },
  cutback: { label: 'Cutback', stamina: 8 },
  'box-run': { label: 'Box run', stamina: 12 },
  'mark-runner': { label: 'Mark', stamina: 8 },
  'burst-behind': { label: 'Burst behind', stamina: 16 },
  'check-feet': { label: 'Check to feet', stamina: 10 },
  'rotate-box': { label: 'Rotate to cover', stamina: 12 },
  'switch-field': { label: 'Switch play', stamina: 12 },
  'show-wide': { label: 'Show wide', stamina: 7 },
  run: { label: 'Run', stamina: 9 },
  'cut-and-finish': { label: 'Cut and finish', stamina: 17 },
  press: { label: 'Press ball carrier', stamina: 9 },
  hold: { label: 'Hold defensive line', stamina: 5 },
} satisfies Record<Command['kind'], { label: string; stamina: number }>

export function direction(match: Match, team: Team): 1 | -1 {
  return team === Number(match.turn > HALF_TURNS) ? 1 : -1
}

function oriented(match: Match, team: Team, point: Point): Point {
  return direction(match, team) === 1 ? point : { x: PITCH.width - point.x, y: PITCH.length - point.y }
}

export function attackGoal(match: Match, team: Team): Point {
  return oriented(match, team, { x: PITCH.width, y: MIDFIELD.y })
}

function depth(match: Match, team: Team, point: Point): number {
  return oriented(match, team, point).x
}

export function athleteById(match: Match, id: string): Footballer {
  return findAthlete(match.athletes, id)
}

function formationPoint(match: Match, player: Footballer): Point {
  const [, x, y] = FORMATION[player.slot]
  return oriented(match, player.team, { x, y })
}

function kickoff(match: Match, team: Team) {
  for (const player of match.athletes) {
    const [, x, y] = FORMATION[player.slot]
    player.position = oriented(match, player.team, { x: Math.min(x, 49), y })
    if (player.team !== team && distance(player.position, MIDFIELD) < 10) {
      player.position.x -= direction(match, player.team) * 8
    }
  }
  const kicker = athleteById(match, `${team}-6`)
  kicker.position = { ...MIDFIELD }
  match.holder = kicker.id
}

export function createMatch(seed: number, openingTeam: Team = 0, commandLimit: Budget = COMMAND_LIMIT, opponent: DefenseShape = 'balanced'): Match {
  if (commandLimit !== 3 && commandLimit !== 4) throw new Error('Soccer supports three or four commands.')
  const athletes = NAMES.flatMap((names, side) => names.map((name, slot) => ({
    id: `${side}-${slot}`, team: side as Team, slot, name,
    number: String(slot + 1).padStart(2, '0'), role: FORMATION[slot][0], stamina: 100,
    pace: slot >= 8 ? 9 : slot >= 5 ? 8 : 6,
    passing: slot >= 5 && slot <= 7 ? 9 : 7,
    finishing: slot === 9 ? 9 : slot >= 7 ? 7 : 4,
    keeping: slot === 0 ? 8 : 0,
    position: { x: 0, y: 0 },
  })))
  const match: Match = {
    rulesVersion: RULES_VERSION, turn: 1, seed: seed >>> 0, randomState: seed >>> 0,
    score: [0, 0], holder: '', athletes, openingTeam, commandLimit, shapes: ['balanced', opponent],
  }
  kickoff(match, openingTeam)
  return match
}

export function createCrossingPractice(commandLimit: Budget = COMMAND_LIMIT): Match {
  const match = createMatch(2, 0, commandLimit, 'compact')
  match.holder = '0-8'
  athleteById(match, '0-8').position = { x: 78, y: 9 }
  athleteById(match, '0-9').position = { x: 81, y: 34 }
  athleteById(match, '1-2').position = { x: 90, y: 22 }
  athleteById(match, '1-3').position = { x: 89, y: 46 }
  return match
}

export function createPressPractice(commandLimit: Budget = COMMAND_LIMIT): Match {
  const match = createMatch(12, 0, commandLimit, 'press')
  athleteById(match, '0-6').position = { x: 59, y: 34 }
  athleteById(match, '0-9').position = { x: 67, y: 34 }
  athleteById(match, '1-2').position = { x: 82, y: 25 }
  athleteById(match, '1-3').position = { x: 82, y: 43 }
  athleteById(match, '1-6').position = { x: 64, y: 27 }
  return match
}

export function createSwitchPractice(budget: Budget = COMMAND_LIMIT): Match {
  const match = createMatch(0, 0, budget, 'press')
  match.holder = '0-8'
  athleteById(match, '0-8').position = { x: 61, y: 12 }
  athleteById(match, '0-10').position = { x: 65, y: 52 }
  athleteById(match, '1-5').position = { x: 66, y: 19 }
  athleteById(match, '1-8').position = { x: 62, y: 15 }
  return match
}

export function createOverlapPractice(budget: Budget = COMMAND_LIMIT): Match {
  const match = createCrossingPractice(budget)
  athleteById(match, '0-8').position = { x: 76, y: 11 }
  athleteById(match, '0-1').position = { x: 73, y: 8 }
  athleteById(match, '0-6').position = { x: 74, y: 26 }
  athleteById(match, '1-4').position = { x: 65, y: 18 }
  return match
}

export function createBoxCrossPractice(budget: Budget = COMMAND_LIMIT): Match {
  const match = createCrossingPractice(budget)
  match.seed = match.randomState = 0
  athleteById(match, '1-2').position = { x: 92, y: 45 }
  athleteById(match, '1-3').position = { x: 88, y: 41 }
  return match
}

export function createBylinePractice(budget: Budget = COMMAND_LIMIT): Match {
  const match = createCrossingPractice(budget)
  match.seed = match.randomState = 0
  athleteById(match, '0-8').position = { x: 94, y: 10 }
  athleteById(match, '0-9').position = { x: 81, y: 37 }
  athleteById(match, '1-2').position = { x: 75, y: 21 }
  athleteById(match, '1-3').position = { x: 94, y: 48 }
  return match
}

export function createBoxMarkPractice(budget: Budget = COMMAND_LIMIT): Match {
  const setup = createCrossingPractice(budget)
  athleteById(setup, '0-9').position = { x: 83, y: 34 }
  const athletes = setup.athletes.map(player => ({
    ...player, position: oriented(setup, 1, athleteById(setup, `${otherTeam(player.team)}-${player.slot}`).position),
  }))
  return { ...setup, athletes, holder: '1-8', openingTeam: 1, seed: 0, randomState: 0 }
}

export function finished(match: Match): boolean {
  return match.turn > TURN_LIMIT
}

export function currentTactics(match: Match): SoccerTactics {
  return match.homeTactics ?? { attack: 'balanced', defense: match.shapes[0] }
}

export function setTactics(match: Match, tactics: unknown): Match {
  if (finished(match) || !isSoccerTactics(tactics)) throw new Error('Choose valid team tactics during a soccer match.')
  return { ...match, homeTactics: { ...tactics } }
}

function opponents(match: Match, player: Footballer): Footballer[] {
  return match.athletes.filter(candidate => candidate.team !== player.team)
}

function nearBall(match: Match, holder: Footballer, radius: number): Footballer[] {
  return opponents(match, holder).filter(player => distance(player.position, holder.position) <= radius)
    .sort((a, b) => distance(a.position, holder.position) - distance(b.position, holder.position))
}

function runTarget(match: Match, player: Footballer, lane: number): Point {
  const x = depth(match, player.team, player.position)
  return oriented(match, player.team, { x: Math.min(99, x + 16), y: [8, 34, 60][lane] })
}

export function overlappingBack(match: Match, winger: Footballer): Footballer | undefined {
  if (match.rulesVersion < OVERLAP_RULES_VERSION || (winger.slot !== 8 && winger.slot !== 10)) return
  const left = winger.slot === 8
  const wing = oriented(match, winger.team, winger.position)
  if (wing.x < MIDFIELD.x || (left ? wing.y > 22 : wing.y < PITCH.length - 22)) return
  const back = athleteById(match, `${winger.team}-${left ? 1 : 4}`)
  const start = oriented(match, back.team, back.position)
  if (start.x < Math.min(101, wing.x + 13) - 2 && (left ? start.y < MIDFIELD.y : start.y > MIDFIELD.y)) return back
}

function overlapDestination(match: Match, back: Footballer, winger: Footballer): Point {
  const wing = oriented(match, winger.team, winger.position)
  const outside = oriented(match, back.team, { x: Math.min(101, wing.x + 13), y: back.slot === 1 ? 4 : PITCH.length - 4 })
  return stepToward(back.position, outside, moveRange(back, true, 'route', true))
}

function cutbackAvailable(match: Match, team: Team, from: Point, to: Point): boolean {
  const behind = depth(match, team, from) - depth(match, team, to)
  return depth(match, team, from) >= 68 && behind >= 2 && behind <= 24 && distance(from, to) <= 36
    && Math.abs(to.y - MIDFIELD.y) <= Math.abs(from.y - MIDFIELD.y) - 5
}

function wideDelivery(match: Match, holder: Footballer) {
  return match.rulesVersion === RULES_VERSION && depth(match, holder.team, holder.position) >= 68
    && Math.abs(holder.position.y - MIDFIELD.y) >= 16
}

function boxRunner(match: Match, holder: Footballer, player: Footballer) {
  return wideDelivery(match, holder) && player.slot >= 5 && player.id !== holder.id
    && depth(match, holder.team, player.position) >= 64
}

function boxTarget(match: Match, holder: Footballer, lane: number): Point {
  const ball = oriented(match, holder.team, holder.position)
  if (lane === 2) return oriented(match, holder.team, { x: clamp(ball.x - 5, 78, 88), y: MIDFIELD.y })
  const near = ball.y < MIDFIELD.y ? 25 : 43
  return oriented(match, holder.team, { x: 96, y: lane === 0 ? near : PITCH.length - near })
}

function boxDestination(match: Match, holder: Footballer, runner: Footballer, lane: number) {
  return stepToward(runner.position, boxTarget(match, holder, lane), moveRange(runner, true, 'route', true) + (masteryOrder(runner, 'box-run') ? 4 : 0))
}

const ROTATION_AREAS = ['near post', 'far post', 'cutback spot'] as const

function burstTarget(match: Match, runner: Footballer, lane: number) {
  return { ...runTarget(match, runner, lane), x: oriented(match, runner.team,
    { x: Math.min(99, depth(match, runner.team, runner.position) + 23), y: MIDFIELD.y }).x }
}

function checkTarget(holder: Footballer, runner: Footballer) {
  return stepToward(holder.position, runner.position, 7)
}

function rotationTarget(match: Match, holder: Footballer, area: number) {
  return stepToward(boxTarget(match, holder, area), attackGoal(match, holder.team), 1.6)
}

function markSpot(match: Match, holder: Footballer, runner: Footballer, route?: Command): Point {
  const observed = route ? movement(match, runner, holder, route)
    : BOX_RUNS.map((_, lane) => boxDestination(match, holder, runner, lane))
      .sort((a, b) => distance(a, runner.position) - distance(b, runner.position))[0]
  // The marker follows the developing run and cannot use its final position as a head start.
  const lead = stepToward(runner.position, observed, distance(runner.position, observed) * 0.87)
  return stepToward(lead, attackGoal(match, holder.team), 1.5)
}

function crossingTarget(match: Match, team: Team, point: Point) {
  return Math.abs(point.y - MIDFIELD.y) <= 19 && depth(match, team, point) >= 67
}

export function legalCommands(match: Match, id: string): Command[] {
  if (finished(match)) return []
  const player = athleteById(match, id)
  const holder = athleteById(match, match.holder)
  const commands: Command[] = []
  if (player.id === holder.id) {
    const goal = attackGoal(match, player.team)
    if (player.slot !== 0) {
      if (depth(match, player.team, player.position) < 100) commands.push({ athlete: id, kind: 'carry' })
      if (distance(player.position, goal) <= SHOT_RANGE) commands.push({ athlete: id, kind: 'shoot' })
    }
    const flank = player.position.y - MIDFIELD.y
    const wing = Math.abs(flank) >= 18 && depth(match, player.team, player.position) >= 68
    for (const target of match.athletes) {
      if (target.team !== player.team || target.id === id) continue
      const gap = distance(player.position, target.position)
      const advance = direction(match, player.team) * (target.position.x - player.position.x)
      if (gap <= 37) commands.push({ athlete: id, kind: 'pass', target: target.id })
      const opposite = target.position.y - MIDFIELD.y
      if (player.slot !== 0 && target.slot !== 0 && Math.abs(flank) >= 13 && Math.abs(opposite) >= 14
        && flank * opposite < 0 && gap <= 65 && advance <= 26) {
        commands.push({ athlete: id, kind: 'switch-field', target: target.id })
      }
      if (player.slot !== 0 && target.slot >= 5 && gap <= 36 && advance >= -4 && advance <= 18) {
        commands.push({ athlete: id, kind: 'through', target: target.id })
      }
      const runner = boxRunner(match, holder, target)
      if (wing && gap <= 48 && (target.slot >= 7 && crossingTarget(match, player.team, target.position)
        || runner && [0, 1].some(lane => crossingTarget(match, player.team, boxDestination(match, holder, target, lane))))) {
        commands.push({ athlete: id, kind: 'cross', target: target.id })
      }
      if (runner && depth(match, holder.team, holder.position) >= 83
        && [target.position, boxDestination(match, holder, target, 2)]
          .some(to => cutbackAvailable(match, player.team, player.position, to))) {
        commands.push({ athlete: id, kind: 'cutback', target: target.id })
      }
    }
  } else if (player.slot !== 0 && player.team === holder.team) {
    if (player.signature === 'relay') {
      for (const teammate of match.athletes) {
        if (teammate.team === player.team && teammate.id !== holder.id && teammate.id !== player.id
          && distance(player.position, teammate.position) <= 32) {
          commands.push({ athlete: id, kind: 'relay', target: teammate.id })
        }
      }
    }
    if (overlappingBack(match, holder)?.id === player.id) {
      commands.push({ athlete: id, kind: 'overlap' })
      const arrival = overlapDestination(match, player, holder)
      for (const target of match.athletes) {
        if (target.team === player.team && target.slot >= 5 && target.id !== holder.id
          && cutbackAvailable(match, player.team, arrival, target.position)) {
          commands.push({ athlete: id, kind: 'overlap', target: target.id })
        }
      }
    }
    if (boxRunner(match, holder, player)) {
      BOX_RUNS.forEach((_, target) => commands.push({ athlete: id, kind: 'box-run', target }))
    }
    if (holder.slot !== 0 && player.slot >= 5 && distance(player.position, holder.position) <= 36) {
      if (hasSignatureMove(player, 'change-of-pace', 'primary') && depth(match, player.team, player.position) <= 87) {
        LANES.forEach((_, target) => commands.push({ athlete: id, kind: 'burst-behind', target }))
      }
      if (hasSignatureMove(player, 'change-of-pace', 'alternate') && distance(player.position, holder.position) >= 11) {
        commands.push({ athlete: id, kind: 'check-feet' })
      }
    }
    const wide = wideTarget(player)
    if (distance(player.position, wide) >= 3) commands.push({ athlete: id, kind: 'show-wide' })
    LANES.forEach((_, lane) => {
      if (distance(player.position, runTarget(match, player, lane)) >= 5) {
        commands.push({ athlete: id, kind: 'run', target: lane })
        if (player.signature === 'cut-and-finish'
          && distance(runDestination(match, player, lane), attackGoal(match, player.team)) <= SHOT_RANGE + 4) {
          commands.push({ athlete: id, kind: 'cut-and-finish', target: lane })
        }
      }
    })
  } else if (player.slot !== 0) {
    if (distance(player.position, holder.position) <= 30) commands.push({ athlete: id, kind: 'press' })
    commands.push({ athlete: id, kind: 'hold' })
    const runner = overlappingBack(match, holder)
    if (runner && distance(player.position, runner.position) <= 25) {
      commands.push({ athlete: id, kind: 'track-overlap', target: runner.id })
    }
    if (wideDelivery(match, holder)) {
      for (const target of opponents(match, player)) {
        if (boxRunner(match, holder, target) && distance(player.position, target.position) <= 19) {
          commands.push({ athlete: id, kind: 'mark-runner', target: target.id })
        }
      }
      ROTATION_AREAS.forEach((_, target) => {
        if (hasSignatureMove(player, 'box-rotation', target === 2 ? 'alternate' : 'primary')
          && distance(player.position, rotationTarget(match, holder, target)) <= 22) {
          commands.push({ athlete: id, kind: 'rotate-box', target })
        }
      })
    }
  }
  return commands.filter(command => signatureOrderCost(player, command, ACTIONS[command.kind].stamina) <= player.stamina)
}

export function commandLabel(match: Match, command: Command): string {
  const player = athleteById(match, command.athlete)
  const label = masteryLabel(player, command.kind, ACTIONS[command.kind].label)
  if (command.kind === 'run' || command.kind === 'cut-and-finish') return `${label} into the ${LANES[command.target]}`
  if (command.kind === 'box-run') return masteryLabel(player, command.kind, BOX_RUNS[command.target])
  if (command.kind === 'burst-behind') return `${label} through the ${LANES[command.target]}`
  if (command.kind === 'rotate-box') return `Rotate to the ${ROTATION_AREAS[command.target]}`
  if (command.kind === 'mark-runner') return `Mark ${athleteById(match, command.target).name}`
  if (command.kind === 'overlap') return command.target ? `Overlap and cut back to ${athleteById(match, command.target).name}` : 'Overlap outside'
  if (command.kind === 'track-overlap') return `Track ${athleteById(match, command.target).name}’s overlap`
  if ('target' in command) return `${label} to ${athleteById(match, command.target).name}`
  return label
}

function wideTarget(player: Footballer): Point {
  return { x: player.position.x, y: player.position.y < MIDFIELD.y ? 6 : PITCH.length - 6 }
}

export function commandTarget(match: Match, command: Command): Point | undefined {
  const player = athleteById(match, command.athlete)
  const holder = athleteById(match, match.holder)
  if (command.kind === 'cut-and-finish') return runDestination(match, player, command.target)
  if (command.kind === 'box-run') return boxTarget(match, holder, command.target)
  if (command.kind === 'burst-behind') return burstTarget(match, player, command.target)
  if (command.kind === 'check-feet') return checkTarget(holder, player)
  if (command.kind === 'rotate-box') return rotationTarget(match, holder, command.target)
  if (command.kind === 'mark-runner') return markSpot(match, holder, athleteById(match, command.target))
  if (command.kind === 'overlap') return overlapDestination(match, player, holder)
  if (command.kind === 'track-overlap') return overlapDestination(match, athleteById(match, command.target), holder)
  if (command.kind === 'show-wide') return wideTarget(player)
  if (command.kind === 'run') return runTarget(match, player, command.target)
  if (command.kind === 'press') return holder.position
  if (command.kind === 'shoot') return attackGoal(match, player.team)
  if ('target' in command) return athleteById(match, command.target).position
  return undefined
}

function directRunner(match: Match, holder: Footballer) {
  const pace = (player: Footballer) => player.pace * movementMultiplier(player) * (.65 + player.stamina * .0035)
  return match.athletes.filter(player => player.team === 0 && player.slot >= 8 && player.id !== holder.id
    && !startsOffside(match, holder, player)).sort((a, b) => pace(b) - pace(a))[0]
}

function transitionAssignment(match: Match, player: Footballer, holder: Footballer): { label: string; target: Point } | undefined {
  if (player.team !== 0 || player.slot === 0 || player.id === holder.id) return
  const tactics = match.homeTactics
  const forward = direction(match, player.team)
  const home = formationPoint(match, player)
  if (holder.team === 0 && tactics?.attack === 'counter' && depth(match, 0, holder.position) < 72) {
    if (directRunner(match, holder)?.id === player.id) {
      const limit = offsideBoundary(match, holder)
      const space = Math.min(depth(match, 0, { x: limit, y: 0 }) - 1, depth(match, 0, player.position) + 12)
      return { label: 'Lead the counter', target: { x: forward === 1 ? space : PITCH.width - space,
        y: (player.position.y + home.y) / 2 } }
    }
    if (player.slot === 6 || player.slot === 7) {
      const lane = player.slot === 6 ? -8 : 8
      return { label: 'Offer the first pass', target: { x: holder.position.x - forward * 7, y: holder.position.y + lane } }
    }
  }
  if (holder.team !== 0 && tactics?.defense === 'wide-trap' && Math.abs(holder.position.y - MIDFIELD.y) >= 17) {
    const flank = Math.sign(holder.position.y - MIDFIELD.y)
    if ([1, 4, 8, 10].includes(player.slot) && Math.sign(home.y - MIDFIELD.y) === flank) {
      const backing = player.slot < 5
      return { label: backing ? 'Block the line down the flank' : 'Close the wide carrier',
        target: { x: holder.position.x - forward * (backing ? 5 : 2), y: holder.position.y - flank * (backing ? 2 : 5) } }
    }
    return { label: 'Shift toward the trap', target: { x: home.x + clamp((holder.position.x - MIDFIELD.x) * .34, -15, 15), y: home.y + flank * 8 } }
  }
}

function formationAssignment(match: Match, player: Footballer, holder: Footballer, holdLine: boolean): Point {
  const home = formationPoint(match, player)
  const ownGoal = attackGoal(match, otherTeam(player.team))
  if (player.slot === 0) {
    const advance = clamp((PITCH.width - distance(holder.position, ownGoal)) * 0.07, 2.5, 7)
    return {
      x: ownGoal.x + advance * direction(match, player.team),
      y: MIDFIELD.y + clamp((holder.position.y - MIDFIELD.y) * 0.19, -6, 6),
    }
  }
  const dx = clamp((holder.position.x - MIDFIELD.x) * 0.36, -17, 17)
  const dy = clamp((holder.position.y - MIDFIELD.y) * 0.26, -7, 7)
  const defending = player.team !== holder.team
  const tactics = player.team === 0 ? currentTactics(match) : undefined
  const defense = defending ? tactics?.defense ?? match.shapes[player.team] : 'balanced'
  const attack = defending ? 'balanced' : tactics?.attack ?? 'balanced'
  const shift = defense === 'press' ? 7 : defense === 'compact' ? -9 : attack === 'central' && player.slot >= 5 ? 3 : 0
  const width = defense === 'compact' ? 0.7 : attack === 'wide' ? 1.28 : attack === 'central' ? 0.65 : 1
  return {
    x: home.x + dx + direction(match, player.team) * shift,
    y: MIDFIELD.y + (home.y - MIDFIELD.y) * width + (holdLine ? 0 : dy),
  }
}

function moveRange(player: Footballer, ordered = false, movement?: AttackingMovement, drilled = false): number {
  return (7 + player.pace * 0.65) * (0.65 + player.stamina * 0.0035) * movementMultiplier(player, ordered, movement, drilled)
}

export function runDestination(match: Match, player: Footballer, lane: number): Point {
  return stepToward(player.position, runTarget(match, player, lane), moveRange(player, true, 'route', lane !== 1))
}

function attackingMovement(command: Command | undefined): AttackingMovement | undefined {
  if (command?.kind === 'carry') return 'carry'
  if (command?.kind === 'overlap' || command?.kind === 'show-wide' || command?.kind === 'run'
    || command?.kind === 'cut-and-finish' || command?.kind === 'box-run'
    || command?.kind === 'burst-behind' || command?.kind === 'check-feet') return 'route'
}

function movement(match: Match, player: Footballer, holder: Footballer, command?: Command, orders?: ReadonlyMap<string, Command>): Point {
  const speed = moveRange(player, Boolean(command), attackingMovement(command))
  let target: Point
  let travel: number
  switch (command?.kind) {
    case 'carry':
      target = attackGoal(match, player.team)
      travel = speed * 0.83
      break
    case 'overlap':
      return overlapDestination(match, player, holder)
    case 'track-overlap':
      return stepToward(player.position, overlapDestination(match, athleteById(match, command.target), holder), speed)
    case 'box-run':
      return boxDestination(match, holder, player, command.target)
    case 'burst-behind':
      return stepToward(player.position, burstTarget(match, player, command.target), speed * 1.42)
    case 'check-feet':
      return stepToward(player.position, checkTarget(holder, player), speed)
    case 'rotate-box':
      return stepToward(player.position, rotationTarget(match, holder, command.target), speed)
    case 'mark-runner': {
      const runner = athleteById(match, command.target)
      const route = orders ? orders.get(runner.id) ?? undefined : undefined
      const spot = orders && !route ? stepToward(movement(match, runner, holder), attackGoal(match, holder.team), 1.5)
        : markSpot(match, holder, runner, route)
      return stepToward(player.position, spot, speed + (masteryOrder(player, 'mark-runner') ? 4 : 0))
    }
    case 'show-wide':
      return stepToward(player.position, wideTarget(player), speed)
    case 'relay':
      return player.position
    case 'run':
    case 'cut-and-finish':
      return runDestination(match, player, command.target)
    case 'press':
      target = stepToward(holder.position, player.position, 1)
      travel = speed + (masteryOrder(player, 'press') ? 4 : 0)
      break
    default:
      if (holder.id === player.id) return player.position
      target = (!command ? transitionAssignment(match, player, holder)?.target : undefined)
        ?? formationAssignment(match, player, holder, command?.kind === 'hold')
      travel = command?.kind === 'hold' ? speed * 0.7 : speed * 0.43
  }
  return stepToward(player.position, {
    x: clamp(target.x, 2.5, PITCH.width - 2.5), y: clamp(target.y, 3, PITCH.length - 3),
  }, travel)
}

// Exact projected defensive reach for the versioned career opponent planner.
export function previewPress(match: Match, command: Command): Point | undefined {
  if(command.kind!=='press')return
  return movement(match,athleteById(match,command.athlete),athleteById(match,match.holder),command)
}

export function previewMovement(match: Match, command: Command, plan?: readonly Command[]): Point | undefined {
  if (command.kind !== 'overlap' && command.kind !== 'track-overlap' && command.kind !== 'run' && command.kind !== 'cut-and-finish'
    && command.kind !== 'show-wide' && command.kind !== 'carry' && command.kind !== 'box-run' && command.kind !== 'mark-runner'
    && command.kind !== 'burst-behind' && command.kind !== 'check-feet' && command.kind !== 'rotate-box') return
  return movement(match, athleteById(match, command.athlete), athleteById(match, match.holder), command,
    plan && new Map(plan.map(order => [order.athlete, order])))
}

export function baseAssignment(match: Match, id: string) {
  const player = athleteById(match, id)
  const holder = athleteById(match, match.holder)
  const tactics = player.team === 0 ? currentTactics(match) : undefined
  const support = tactics?.attack === 'wide' ? 'Stretch the buildup' : tactics?.attack === 'central' ? 'Offer an inside outlet' : 'Support possession'
  const cover = tactics?.defense === 'press' ? 'Step the line forward' : tactics?.defense === 'compact' ? 'Protect the middle' : 'Hold defensive shape'
  return {
    label: player.id === holder.id ? 'Shield the ball' : player.slot === 0 ? 'Track the ball in goal'
      : transitionAssignment(match, player, holder)?.label ?? (player.team === holder.team ? support : cover),
    target: movement(match, player, holder),
  }
}

export function shotEstimate(match: Match, player: Footballer, direct = false) {
  const goal = attackGoal(match, player.team)
  const range = distance(player.position, goal)
  const pressure = nearBall(match, player, 5).length
  const wide = Math.abs(player.position.y - MIDFIELD.y)
  const keeper = athleteById(match, `${otherTeam(player.team)}-0`)
  const cleanLook = player.technique === 'clean-look' && pressure === 0 ? 8 : 0
  const mastery = direct && !pressure && masteryOrder(player, 'shoot') ? 8 : 0
  const onTarget = clamp(91 + cleanLook + mastery - 1.18 * range - 0.54 * wide + (player.finishing - 6) * 4
    - pressure * 8 - fatiguePenalty(player, 65, 0.35), 10, 95)
  const save = clamp(31 + range * 0.65 + wide * 0.5 + (keeper.keeping - 6) * 4
    - Math.abs(keeper.position.y - MIDFIELD.y) * 2 + (keeper.technique === 'read-play' ? 5 : 0), 19, 86)
  return { range, pressure, onTarget, save, goal: Math.round(onTarget * (100 - save) / 100) }
}

export function forecastShot(match: Match, command: Command, plan: readonly Command[]) {
  const holder = athleteById(match, match.holder)
  const orders = new Map(plan.concat(command).map(order => [order.athlete, order]))
  const projected = { ...match, athletes: match.athletes.map(player => ({ ...player,
    position: movement(match, player, holder, orders.get(player.id), orders),
  })) }
  return shotEstimate(projected, athleteById(projected, command.athlete), true)
}

function offsideDepth(match: Match, from: Footballer): number {
  const line = opponents(match, from).map(player => depth(match, from.team, player.position)).sort((a, b) => b - a)[1]
  return Math.max(line, depth(match, from.team, from.position), MIDFIELD.x) + 0.5
}

export function offsideBoundary(match: Match, from: Footballer): number {
  const edge = offsideDepth(match, from)
  return direction(match, from.team) === 1 ? edge : PITCH.width - edge
}

export function startsOffside(match: Match, from: Footballer, receiver: Footballer): boolean {
  return depth(match, from.team, receiver.position) > offsideDepth(match, from)
}

export function passEstimate(match: Match, from: Footballer, target: Point, kind: Pass['kind'], matched = false, markers: readonly Footballer[] = []) {
  const range = distance(from.position, target)
  const lane = opponents(match, from).filter(player => distanceToSegment(player.position, from.position, target) <= 2.7)
    .sort((a, b) => distanceToSegment(a.position, from.position, target) - distanceToSegment(b.position, from.position, target))
  const defenders = kind === 'switch-field'
    ? opponents(match, from).filter(player => distance(player.position, target) <= 9)
      .sort((a, b) => distance(a.position, target) - distance(b.position, target))
    : kind === 'cross' ? lane.filter(player => distance(player.position, target) <= 7) : lane
  for (const marker of markers) {
    if (!defenders.includes(marker)) defenders.unshift(marker)
  }
  const tempo = kind === 'pass' && defenders.length === 0 && range <= 16 && from.technique === 'tempo-control'
  const base = kind === 'switch-field' ? 98 : kind === 'cross' ? 90 : kind === 'through' ? 94 : 105
  const mastery = masteryOrder(from, kind)?.signature === 'field-vision' && matched && defenders.length === 0 ? 8 : 0
  const chance = clamp(base - range * 0.55 - defenders.reduce((cost, defender) => cost + 13 + (defender.defense ?? 0) + (defender.technique === 'read-play' ? 3 : 0), 0)
    + (from.passing - 7) * 3 + ((from.awareness ?? 6) - 6) * 1.5
    + (defenders.length > 0 && from.technique === 'thread-pass' ? 12 : 0)
    + (tempo ? 8 : 0) + combinationBonus(from, matched) + mastery
    - fatiguePenalty(from, 65, 0.35), 14, 98)
  return { chance, defenders, range, tempo, mastery }
}

type Pass = Extract<Command, { kind: 'pass' | 'through' | 'cross' | 'switch-field' | 'cutback' }>

export function isPass(command: Command): command is Pass {
  return command.kind === 'pass' || command.kind === 'through' || command.kind === 'cross'
    || command.kind === 'switch-field' || command.kind === 'cutback'
}

function passArrival(match: Match, from: Footballer, position: Point, kind: Pass['kind']): Point {
  const lead = kind === 'through' ? direction(match, from.team) * 4 : 0
  return { x: clamp(position.x + lead, 2.5, PITCH.width - 2.5), y: position.y }
}

function matchesRun(kind: Pass['kind'], order: Command | undefined, movement: number): boolean {
  return movement >= 3 && (kind === 'pass' && order?.kind === 'overlap'
    || kind === 'switch-field' && order?.kind === 'show-wide'
    || kind === 'through' && (order?.kind === 'run' || order?.kind === 'cut-and-finish')
    || kind === 'through' && order?.kind === 'burst-behind'
    || kind === 'pass' && order?.kind === 'check-feet'
    || matchesBoxRun(kind, order))
}

function matchesBoxRun(kind: Pass['kind'], order: Command | undefined) {
  return order?.kind === 'box-run' && (order.target === 2 ? kind === 'cutback' : kind === 'cross')
}

function serviceAvailable(match: Match, from: Footballer, to: Point, kind: Pass['kind']) {
  if (kind === 'cutback') return cutbackAvailable(match, from.team, from.position, to)
  return match.rulesVersion !== RULES_VERSION || kind !== 'cross' || crossingTarget(match, from.team, to)
}

export function previewPass(match: Match, command: Pass, plan: readonly Command[]) {
  const from = athleteById(match, command.athlete)
  const receiver = athleteById(match, command.target)
  const ownOrder = plan.find(order => order.athlete === receiver.id)
  const receivingPosition = movement(match, receiver, from, ownOrder)
  const destination = passArrival(match, from, receivingPosition, command.kind)
  const offside = startsOffside(match, from, receiver)
  const matched = !offside && matchesRun(command.kind, ownOrder, distance(receiver.position, receivingPosition))
  const projected = {
    ...match,
    athletes: match.athletes.map(player => player.team === from.team
      ? player : { ...player, position: movement(match, player, from) }),
  }
  return { ...passEstimate(projected, from, destination, command.kind, matched), destination, offside, matched,
    available: serviceAvailable(match, from, destination, command.kind) }
}

export function previewCutback(match: Match, command: Extract<Command, { kind: 'overlap' }>, plan: readonly Command[]) {
  if (!command.target) return
  const winger = athleteById(match, match.holder)
  const runner = athleteById(match, command.athlete)
  const target = athleteById(match, command.target)
  const from = overlapDestination(match, runner, winger)
  const to = movement(match, target, winger, plan.find(order => order.athlete === target.id))
  if (depth(match, runner.team, from) <= depth(match, runner.team, winger.position)
    || !cutbackAvailable(match, runner.team, from, to)) return
  const projected = { ...match, athletes: match.athletes.map(player => player.team === winger.team
    ? player : { ...player, position: movement(match, player, winger) }) }
  return { from, to, ...passEstimate(projected, { ...runner, position: from }, to, 'pass') }
}

export function coversBoxCatch(match: Match, attack: Team, defender: Point, catchPoint: Point) {
  return distance(defender, catchPoint) <= BOX_MARK_RANGE
    && depth(match, attack, defender) >= depth(match, attack, catchPoint) - 0.5
}

export function coversBoxRotation(match: Match, attack: Team, defender: Point, catchPoint: Point) {
  return distance(defender, catchPoint) <= BOX_ROTATION_RANGE
    && depth(match, attack, defender) >= depth(match, attack, catchPoint) - 0.5
}

function coveringRunners(match: Match, target: Footballer, orders: ReadonlyMap<string, Command>, service: 'cross' | 'cutback') {
  return nearBall(match, target, BOX_ROTATION_RANGE).filter(player => {
    const order = orders.get(player.id)
    if (order?.kind === 'rotate-box') return (order.target === 2 ? service === 'cutback' : service === 'cross')
      && coversBoxRotation(match, target.team, player.position, target.position)
    return order?.kind === 'mark-runner' && order.target === target.id
      && coversBoxCatch(match, target.team, player.position, target.position)
  })
}

function resolvePass(
  match: Match, initial: Match, holder: Footballer, command: Pass,
  roll: () => number, emit: (kind: Exclude<EventKind, 'score'>, text: string, achievement?: FocusAchievement, cue?: PlayCue, ability?: TurnEvent['ability']) => void,
  react: (passer: Footballer, reception: Point) => void,
  rewards: { events: TurnEvent[]; efficientPassers: Set<string>; playRefunds: Map<string, number> },
  orders: ReadonlyMap<string, Command>, cutback = false,
): Footballer | undefined {
  const target = athleteById(match, command.target)
  const startPosition = athleteById(initial, target.id)
  if (startsOffside(initial, athleteById(initial, holder.id), startPosition)) {
    const defender = nearBall(match, target, Infinity)[0]
    match.holder = defender.id
    emit('turnover', `${target.name} started beyond the defensive line. ${defender.name} takes the offside restart.`,
      undefined, { type: 'reset', moves: [], holder: defender.id, reason: 'offside' })
    return
  }
  const reception = passArrival(match, holder, target.position, command.kind)
  if (!serviceAvailable(match, holder, reception, command.kind)) {
    emit('ball', `${holder.name} keeps the ball. ${target.name} does not reach the ${command.kind === 'cutback' ? 'cutback lane' : 'crossing area'}.`)
    return
  }
  if (command.kind === 'pass' || command.kind === 'through' || command.kind === 'cutback') react(holder, reception)
  const receiverOrder = orders.get(target.id)
  const matched = matchesRun(command.kind, cutback && command.kind === 'pass' ? undefined : receiverOrder,
    distance(startPosition.position, target.position))
  const service = command.kind === 'cross' ? 'cross' : command.kind === 'cutback' || cutback ? 'cutback' : undefined
  const markers = match.rulesVersion === RULES_VERSION && service ? coveringRunners(match, target, orders, service) : []
  const { chance, defenders, range, tempo, mastery } = passEstimate(match, holder, reception, command.kind, matched, markers)
  if (mastery) logMasteryOrder(rewards.events, holder, command.kind)
  const coverage = defenders.length ? `${defenders.map(player => player.name).join(' and ')} in the lane` : 'clear lane'
  const detail = `${Math.round(range)} m, ${coverage}, ${Math.round(chance)}% completion`
  if (roll() < chance) {
    if (tempo) rewards.efficientPassers.add(holder.id)
    const receive = target.position.x !== reception.x || target.position.y !== reception.y
      ? { athlete: target.id, from: target.position, to: reception } : undefined
    target.position = reception
    match.holder = target.id
    const delivery = cutback ? 'a cutback' : command.kind === 'switch-field' ? 'a switch of play' : 'a ' + ACTIONS[command.kind].label.toLowerCase()
    emit('ball', `${holder.name} finds ${target.name} with ${delivery} (${detail}).`,
      command.kind === 'switch-field' && receiverOrder?.kind === 'show-wide' ? focusAchievement('wide-switch', holder) : undefined,
      { type: 'ball', action: 'pass', from: holder.position, to: reception, holder: target.id, ...(receive ? { receive } : {}),
        ...(match.rulesVersion === RULES_VERSION && command.kind === 'cross' ? { delivery: 'cross' as const } : {}) })
    rewards.playRefunds.set(target.id, callPlayRefund(rewards.events, holder, target, matched))
    return target
  }
  const defender = defenders[0] ?? nearBall(match, target, Infinity)[0]
  match.holder = defender.id
  emit('turnover', defenders.length
    ? `${defender.name} intercepts ${holder.name}'s ${cutback ? 'cutback' : ACTIONS[command.kind].label.toLowerCase()} (${detail}).`
    : `${holder.name}'s ${cutback || command.kind === 'cutback' ? 'cutback' : command.kind === 'cross' && match.rulesVersion === RULES_VERSION ? 'cross' : 'pass'} runs loose. ${defender.name} collects it (${detail}).`,
  undefined, { type: 'ball', action: 'interception', from: holder.position, to: defender.position, holder: defender.id,
    ...(match.rulesVersion === RULES_VERSION && command.kind === 'cross' ? { delivery: 'cross' as const } : {}) },
  markers.includes(defender) && orders.get(defender.id)?.kind === 'rotate-box' ? { signature: 'box-rotation', athlete: defender.id } : undefined)
  if (defenders.length) {
    creditPlay(rewards.events, 'defense', defender)
    creditStat(rewards.events, 'interceptions', defender, holder)
  }
}

export function resolveTurn(match: Match, plans: Plans<Command>) {
  if (![RULES_VERSION, OVERLAP_RULES_VERSION, PREVIOUS_RULES_VERSION].includes(match.rulesVersion)) throw new Error('Unsupported rules version.')
  if (finished(match)) throw new Error('This match is over.')
  validatePlans(match, plans, match.commandLimit, legalCommands)

  const next = structuredClone(match)
  const random = seededRandom(match.randomState)
  const roll = () => random.next() * 100
  const events: TurnEvent[] = revealPlans(match, plans, commandLabel)
  if (match.rivalEvidence === 1) recordRivalStats(events)
  const emit = (kind: Exclude<EventKind, 'score'>, text: string, achievement?: FocusAchievement, cue?: PlayCue, ability?: TurnEvent['ability']) =>
    events.push({ kind, text, ...(achievement ? { achievement } : {}), ...(cue ? { cue } : {}), ...(ability ? { ability } : {}) })
  if (match.homeTactics) {
    const { attack, defense } = match.homeTactics
    emit('plan', `${teamNames(match)[0]} team shape · ${ATTACK_SHAPES[attack].name} in possession · ${DEFENSE_SHAPES[defense].name} without the ball.`)
  }
  const commands = new Map(plans.flat().map(command => [command.athlete, command]))
  const originalHolder = athleteById(match, match.holder)
  const holder = athleteById(next, match.holder)

  const movementStart = events.length
  for (const player of next.athletes) {
    const initial = athleteById(match, player.id)
    const command = commands.get(player.id)
    player.position = movement(match, initial, originalHolder, command, commands)
    const traveled = distance(initial.position, player.position)
    logAcceleration(events, initial, attackingMovement(command), traveled)
    if (traveled && (command?.kind === 'press' || command?.kind === 'box-run' || command?.kind === 'mark-runner')) logMasteryOrder(events, player, command.kind)
    if (command?.kind === 'overlap') emit('movement', `${player.name} overlaps outside ${holder.name}.`)
    if (command?.kind === 'track-overlap') emit('movement', `${player.name} tracks ${athleteById(match, command.target).name} down the flank.`)
    if (command?.kind === 'box-run') {
      const runs = ['attacks the near post', 'attacks the far post', 'arrives for a cutback']
      emit('movement', `${player.name} ${runs[command.target]}.`)
    }
    if (command?.kind === 'mark-runner') emit('movement', `${player.name} follows ${athleteById(match, command.target).name}'s run.`)
    if (command?.kind === 'rotate-box') emit('movement', `${player.name} rotates toward the ${ROTATION_AREAS[command.target]}.`)
    if (command?.kind === 'burst-behind' || command?.kind === 'check-feet') {
      const meters = Math.round(distance(initial.position, player.position))
      emit('movement', `${player.name} ${command.kind === 'burst-behind' ? 'bursts behind' : 'checks to feet'} for ${meters} m.`,
        undefined, undefined, { signature: 'change-of-pace', athlete: player.id })
    }
    if (command?.kind === 'show-wide') emit('movement', `${player.name} moves toward the touchline to hold the width.`)
    if (command?.kind === 'carry' || command?.kind === 'run' || command?.kind === 'cut-and-finish' || command?.kind === 'press') {
      const meters = Math.round(distance(initial.position, player.position))
      emit('movement', `${player.name} ${command.kind === 'carry' ? 'carries' : command.kind === 'press' ? 'closes down' : 'runs'} ${meters} m.`)
    }
  }

  const moves = resolvedMoves(match.athletes, next.athletes)
  if (moves.length) {
    const first = events[movementStart]
    const cue = { type: 'move', moves } as const
    if (first) first.cue = cue
    else emit('movement', 'Players run their orders and hold their shape.', undefined, cue)
  }

  function restartAt(team: Team, text: string, reason: RestartKind) {
    const before = next.athletes.map(player => ({ ...player }))
    kickoff(next, team)
    emit('restart', text, undefined, { type: 'reset', moves: resolvedMoves(before, next.athletes), holder: next.holder, reason })
  }

  let reacted: string | undefined
  const rewards = { events, efficientPassers: new Set<string>(), playRefunds: new Map<string, number>() }
  let contactReward: { id: string; stamina: number } | undefined
  function react(passer: Footballer, reception: Point) {
    if (reacted !== undefined) return
    const action = laneReaction(opponents(next, passer).filter(player => player.slot !== 0 && !commands.has(player.id)),
      passer.position, reception, moveRange)
    if (!action) return
    const from = action.athlete.position
    action.athlete.position = action.point
    reacted = action.athlete.id
    emit('movement', `${action.athlete.name} jumps the passing lane.`, undefined,
      { type: 'move', moves: [{ athlete: action.athlete.id, from, to: action.point }] })
  }

  function takeShot(shooter: Footballer, firstTime = false, creator?: Footballer) {
    const direct = !firstTime && !creator
    const shot = shotEstimate(next, shooter, direct)
    if (direct && !shot.pressure) logMasteryOrder(events, shooter, 'shoot')
    const defense = otherTeam(shooter.team)
    const keeper = athleteById(next, `${defense}-0`)
    const goal = attackGoal(next, shooter.team)
    const detail = `${Math.round(shot.range)} m, ${shot.pressure} closing, ${shot.goal}% goal chance`
    const flight = { type: 'ball', action: 'shot', from: shooter.position, ...(firstTime ? { firstTime: true as const } : {}) } as const
    if (roll() >= shot.onTarget) {
      const from = keeper.position
      keeper.position = oriented(next, defense, { x: 5.5, y: MIDFIELD.y })
      next.holder = keeper.id
      const wide = { x: goal.x, y: goal.y + (shooter.position.y < goal.y ? -5.5 : 5.5) }
      emit('ball', `${shooter.name} shoots wide (${detail}).`, undefined,
        { ...flight, to: wide })
      creditStat(events, 'shots', shooter)
      if (creator) {
        creditPlay(events, 'creation', creator)
        creditStat(events, 'chances', creator)
      }
      emit('restart', `Goal kick for ${teamNames(next)[defense]}.`, undefined,
        { type: 'reset', moves: [{ athlete: keeper.id, from, to: keeper.position }], holder: keeper.id, reason: 'goal-kick' })
    } else if (roll() < shot.save) {
      next.holder = keeper.id
      emit('save', `${keeper.name} saves ${shooter.name}'s shot and holds it (${detail}).`, undefined,
        { ...flight, to: keeper.position, holder: keeper.id })
      creditStat(events, 'shots', shooter)
      if (creator) {
        creditPlay(events, 'creation', creator)
        creditStat(events, 'chances', creator)
      }
      creditPlay(events, 'defense', keeper)
      creditStat(events, 'saves', keeper, shooter)
    } else {
      next.score[shooter.team] += 1
      events.push({ kind: 'score', team: shooter.team, points: 1,
        text: `${shooter.name} scores for ${teamNames(next)[shooter.team]} (${detail}).`,
        cue: { ...flight, to: goal } })
      creditPlay(events, 'scoring', shooter)
      creditStat(events, 'goals', shooter)
      if (creator) creditStat(events, 'assists', creator)
      creditStat(events, 'shots', shooter)
      if (creator) {
        creditPlay(events, 'creation', creator)
        creditStat(events, 'chances', creator)
      }
      restartAt(defense, `${teamNames(next)[defense]} restart at midfield.`, 'kickoff')
    }
  }

  const ballCommand = commands.get(holder.id)
  if (ballCommand?.kind === 'shoot') {
    takeShot(holder)
  } else if (ballCommand && isPass(ballCommand)) {
    let receiver = resolvePass(next, match, holder, ballCommand, roll, emit, react, rewards, commands)
    let creator = holder
    let service = ballCommand.kind
    const nextOrder = receiver && commands.get(receiver.id)
    if (receiver && nextOrder?.kind === 'overlap' && nextOrder.target) {
      const target = athleteById(next, nextOrder.target)
      const runner = receiver
      const tracker = opponents(next, runner).find(defender => {
        const order = commands.get(defender.id)
        return order?.kind === 'track-overlap' && order.target === runner.id && distance(defender.position, runner.position) <= TRACK_OVERLAP_RANGE
      })
      if (tracker) {
        emit('ball', `${tracker.name} closes off the cutback. ${receiver.name} keeps possession on the flank.`)
        creditPlay(events, 'defense', tracker)
      } else if (depth(next, receiver.team, receiver.position) > depth(next, holder.team, holder.position)
        && cutbackAvailable(next, receiver.team, receiver.position, target.position)) {
        service = 'cutback'
        creator = receiver
        const kind = matchesBoxRun(service, commands.get(target.id)) ? 'cutback' : 'pass'
        receiver = resolvePass(next, next, receiver, { athlete: receiver.id, kind, target: target.id },
          roll, emit, react, rewards, commands, true)
      } else {
        emit('ball', `${receiver.name} holds the ball. ${target.name} is outside the cutback lane.`)
      }
    } else if (receiver && nextOrder?.kind === 'relay') {
      const target = athleteById(next, nextOrder.target)
      if (distance(receiver.position, target.position) <= 37) {
        emit('ball', `${receiver.name} relays the ball to ${target.name}.`)
        // The second pass checks the offside line when the relay starts.
        service = 'pass'
        creator = receiver
        receiver = resolvePass(next, next, receiver, { ...nextOrder, kind: 'pass' }, roll, emit, react, rewards, new Map())
      } else {
        emit('ball', `${receiver.name} holds the ball because ${target.name} is beyond relay range.`)
      }
    }
    if (receiver && (service === 'cross' || service === 'cutback') && matchesBoxRun(service, commands.get(receiver.id))) {
      const marker = coveringRunners(next, receiver, commands, service)[0]
      if (marker) {
        emit('ball', `${marker.name} gets goal-side of ${receiver.name}. ${receiver.name} keeps the ball instead of shooting.`,
          undefined, { type: 'box-coverage', defender: marker.id, receiver: receiver.id },
          commands.get(marker.id)?.kind === 'rotate-box' ? { signature: 'box-rotation', athlete: marker.id } : undefined)
        creditPlay(events, 'defense', marker)
      } else if (distance(receiver.position, attackGoal(next, receiver.team)) <= SHOT_RANGE) {
        emit('ball', `${receiver.name} meets the ${service} and shoots first time.`)
        takeShot(receiver, true, creator)
      } else emit('ball', `${receiver.name} receives outside shooting range and keeps the ball.`)
    } else if (receiver && commands.get(receiver.id)?.kind === 'cut-and-finish') {
      if (distance(receiver.position, attackGoal(next, receiver.team)) <= SHOT_RANGE) {
        emit('ball', `${receiver.name} cuts into space and shoots first time.`)
        takeShot(receiver, false, creator)
      } else {
        emit('ball', `${receiver.name} receives outside shooting range and holds the ball.`)
      }
    }
  } else {
    const challenger = nearBall(next, holder, 3.4).find(player => commands.get(player.id)?.kind === 'press')
    if (challenger) {
      const holding = ballCommand?.kind === 'carry' && masteryOrder(holder, 'carry')
      if (holding) logMasteryOrder(events, holder, 'carry')
      const contact = contactBonus(challenger) + closeDownBonus(challenger) - contactBonus(holder) - holdGroundBonus(holder) - (holding ? 4 : 0)
      const coveredPress = challenger.technique === 'cover-press' && next.athletes.some(partner =>
        partner.team === challenger.team && commands.get(partner.id)?.kind === 'hold'
        && distance(partner.position, holder.position) <= 14
        && direction(next, challenger.team) * (partner.position.x - holder.position.x) <= 0)
      const chance = clamp(32 + (challenger.pace - holder.pace) * 4 + fatiguePenalty(holder, 100, 0.22)
        + (challenger.defense ?? 0) * 3 + contact * 4 + (challenger.contact ?? 0) * 3 + (coveredPress ? COVER_PRESS_BONUS : 0), 15, 75)
      if (roll() < chance) {
        next.holder = challenger.id
        emit('turnover', `${challenger.name} wins the ball from ${holder.name} (${Math.round(chance)}% tackle chance${coveredPress ? ' · covered press' : ''}).`,
          focusAchievement('press-recovery', challenger),
          { type: 'ball', action: 'strip', from: holder.position, to: challenger.position, holder: challenger.id })
        creditPlay(events, 'defense', challenger)
        creditStat(events, 'tackles', challenger, holder)
        contactReward = { id: challenger.id, stamina: secondEffortRefund(events, challenger) }
      } else {
        emit('ball', `${holder.name} shields the ball from ${challenger.name}${coveredPress ? ' and the covered press' : ''}.`)
      }
    } else {
      emit('ball', `${holder.name} keeps the ball while both teams adjust their shape.`)
    }
  }

  for (const player of next.athletes) {
    const command = commands.get(player.id)
    const recovery = (player.technique === 'second-wind' ? 9 : 5) + recoveryBonus(player)
    const tempo = rewards.efficientPassers.has(player.id) ? TEMPO_CONTROL_REFUND : 0
    const refund = (contactReward?.id === player.id ? contactReward.stamina : 0) + (rewards.playRefunds.get(player.id) ?? 0)
    player.stamina = clamp(player.stamina + (command ? tempo + refund - signatureOrderCost(player, command, ACTIONS[command.kind].stamina)
      : player.id === reacted ? -LANE_REACTION_COST : recovery), 0, 100)
  }
  next.randomState = random.state
  next.turn += 1
  if (next.turn === HALF_TURNS + 1) {
    const startingTeam = otherTeam(match.openingTeam)
    restartAt(startingTeam, `Half-time. Teams switch ends. ${teamNames(next)[startingTeam]} start the second half.`, 'halftime')
  }
  if (finished(next)) emit('finish', finalScore(next))
  return { match: next, events }
}
