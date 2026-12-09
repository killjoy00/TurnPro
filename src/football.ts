import { logMasteryOrder, masteryLabel, masteryOrder, signatureOrderCost } from './athlete-abilities.ts'
import { rivalAttributes, type RivalMatchLineups } from './rival-rosters.ts'
import { creditStat, recordRivalStats } from './match-stats.ts'
import { creditPlay } from './career-contributions.ts'
import { hasSignatureMove } from './athlete-abilities.ts'
import { callPlayRefund, combinationBonus, COVER_PRESS_BONUS } from './team-play.ts'
import { focusAchievement, type FocusAchievement } from './match-focus.ts'
import { accelerates, canUseSecondEffort, closeDownBonus, contactBonus, holdGroundBonus, secondEffortRefund, fatiguePenalty, footballPace, logAcceleration, quickStep, recoveryBonus } from './athletics.ts'
import { clamp, seededRandom, type Point } from './math.ts'
import {
  COMMAND_LIMIT, TEMPO_CONTROL_REFUND, finalScore, findAthlete, otherTeam, revealPlans, teamNames, validatePlans,
  type Appearance, type AthleteBuild, type AthleteSnapshot, type EventKind, type MatchSnapshot, type Plans, type PlayCue, type Team, type TurnEvent,
} from './match.ts'

export const FIELD = { width: 120, height: 54, goal: 10 }
export const QUARTER_SNAPS = 6
export const TURN_LIMIT = QUARTER_SNAPS * 4
export const PREVIOUS_RULES_VERSION = 1
export const FORMATION_RULES_VERSION = 2
export const RULES_VERSION = 3
export const FORMATIONS = {
  balanced: { name: 'Balanced', detail: 'Standard spacing with room to run or pass.', width: 1, run: 0, pass: 0 },
  power: { name: 'Power', detail: 'Tighter spacing helps inside runs. Passes have less room.', width: 0.7, run: 2, pass: -5 },
  spread: { name: 'Spread', detail: 'Wider receivers open passing lanes. Inside runs get less support.', width: 1.23, run: -2, pass: 6 },
  pistol: { name: 'Pistol', detail: 'The back starts directly behind the quarterback for a sweep or run fake. Long dropback passes lose room.', width: .94, run: 1, pass: 0 },
  bunch: { name: 'Bunch right', detail: 'Three receivers cluster right. Pair a shallow cross with a teammate’s go route to pull short coverage apart.', width: 1, run: -1, pass: -3 },
} as const
export type Formation = keyof typeof FORMATIONS

export function isFormation(value: unknown): value is Formation {
  return typeof value === 'string' && Object.hasOwn(FORMATIONS, value)
}

export const DEFENSIVE_SCHEMES = {
  balanced: { name: 'Balanced', detail: 'Use standard run fits and coverage depth.' },
  contain: { name: 'Edge contain', detail: 'Widen the ends and outside linebackers against sweeps and flat passes. The inside gap opens.' },
  box: { name: 'Stack the box', detail: 'Bring linebackers forward to plug inside runs. Sweeps can get around the front.' },
  'two-high': { name: 'Two-high shell', detail: 'Keep both safeties deep to take away long passes. Short throws and inside runs have room underneath.' },
} as const
export type DefensiveScheme = keyof typeof DEFENSIVE_SCHEMES

export function isDefensiveScheme(value: unknown): value is DefensiveScheme {
  return typeof value === 'string' && Object.hasOwn(DEFENSIVE_SCHEMES, value)
}

export const RIVAL_SIGNATURE_SLOTS = { 'hot-read': 0, comeback: 7, 'chip-release': 10 } as const
export type RivalSignature = keyof typeof RIVAL_SIGNATURE_SLOTS

const RECEIVERS = [7, 8, 9, 10]
const OFFENSE = [
  ['QB', '8', 'Reed', 'Quinn', -5, 27], ['RB', '22', 'Imani', 'Park', -8, 31],
  ['LT', '71', 'Blake', 'Sato', -1, 17], ['LG', '63', 'Diaz', 'Wells', -1, 22],
  ['C', '54', 'Chen', 'James', -1, 27], ['RG', '66', 'Rowan', 'Ford', -1, 32],
  ['RT', '75', 'Mora', 'Roy', -1, 37], ['WR', '11', 'Vale', 'Vega', -1, 8],
  ['WR', '81', 'Okafor', 'Grant', -1, 47], ['WR', '15', 'Ito', 'Silva', -2.5, 12],
  ['TE', '87', 'Adeyemi', 'Lane', -2.5, 41],
] as const
const BUNCH_LANES = { 8: 37, 9: 43, 10: 31 } as const
const DEFENSE_LINEUP = [2, 3, 5, 6, 4, 1, 10, 7, 8, 0, 9] as const
const DEFENSE = [
  ['DE', '94', 'Brooks', 'Pike', 3, 16], ['DT', '98', 'Ellis', 'Jensen', 3, 24],
  ['DT', '95', 'Holt', 'Mills', 3, 31], ['DE', '91', 'Patel', 'Solis', 3, 39],
  ['LB', '53', 'Reyes', 'Perry', 8, 18], ['LB', '55', 'Morgan', 'Price', 7, 27],
  ['LB', '59', 'Foster', 'Stone', 8, 37], ['CB', '25', 'Bell', 'Lewis', 6, 7],
  ['CB', '29', 'Ng', 'Reid', 6, 48], ['S', '31', 'Taylor', 'Dunn', 15, 16],
  ['S', '36', 'Parker', 'Marin', 15, 38],
] as const

type Unit = 'o' | 'd'
interface Player extends AthleteSnapshot {
  slot: number
  passing?: number
  finishing?: number
}

export interface Match extends MatchSnapshot {
  rulesVersion: number
  randomState: number
  openingTeam: Team
  offense: Team
  yard: number
  sticks: number
  down: number
  formation?: Formation
  homeScheme?: DefensiveScheme
  awaySignature?: RivalSignature
  athletes: Player[]
  energy: [{ o: number[]; d: number[] }, { o: number[]; d: number[] }]
  club?: { lineup: readonly AthleteBuild[]; orders: number[] }
  rivalLineups?: RivalMatchLineups
}

export type Play =
  | { athlete: string; kind: 'inside' | 'sweep-left' | 'sweep-right' | 'punt' | 'field-goal' }
  | { athlete: string; kind: 'quick-pass' | 'deep-pass' | 'play-action' | 'hot-read' | 'cross-pass' | 'flat-pass'; target: string }
export type Support = {
  athlete: string
  kind: 'slant' | 'shallow-cross' | 'go' | 'comeback' | 'run-block' | 'protect' | 'chip-release' | 'pick-up-left' | 'pick-up-right' | 'release-flat' | 'blitz' | 'fill' | 'plug-middle' | 'set-edge' | 'cover-short' | 'cover-deep' | 'rush-kick'
}
export type Command = Play | Support

export const ACTIONS = {
  inside: { label: 'Inside handoff', stamina: 3 },
  'sweep-left': { label: 'Sweep left', stamina: 4 },
  'sweep-right': { label: 'Sweep right', stamina: 4 },
  'quick-pass': { label: 'Quick pass to', stamina: 6 },
  'deep-pass': { label: 'Deep pass to', stamina: 9 },
  'hot-read': { label: 'Hot read to', stamina: 7 },
  'flat-pass': { label: 'Flat pass to', stamina: 5 },
  'release-flat': { label: 'Release to the flat', stamina: 8 },
  'pick-up-left': { label: 'Pick up left edge', stamina: 9 },
  'pick-up-right': { label: 'Pick up right edge', stamina: 9 },
  'cross-pass': { label: 'Shallow pass to', stamina: 6 },
  comeback: { label: 'Run a comeback', stamina: 11 },
  'play-action': { label: 'Play-action to', stamina: 10 },
  punt: { label: 'Punt', stamina: 1 },
  'field-goal': { label: 'Attempt field goal', stamina: 1 },
  slant: { label: 'Cut on a slant', stamina: 8 },
  'shallow-cross': { label: 'Run a shallow cross', stamina: 8 },
  go: { label: 'Run a go route', stamina: 12 },
  'run-block': { label: 'Lead the run block', stamina: 8 },
  protect: { label: 'Pass protect', stamina: 8 },
  'chip-release': { label: 'Chip and release', stamina: 12 },
  blitz: { label: 'Blitz the quarterback', stamina: 12 },
  fill: { label: 'Fill the run gap', stamina: 8 },
  'plug-middle': { label: 'Plug the middle', stamina: 11 },
  'set-edge': { label: 'Set the near edge', stamina: 11 },
  'cover-short': { label: 'Jump short routes', stamina: 8 },
  'cover-deep': { label: 'Drop deep', stamina: 7 },
  'rush-kick': { label: 'Rush the kick', stamina: 9 },
} satisfies Record<Command['kind'], { label: string; stamina: number }>

export function finished(match: Match): boolean {
  return match.turn > TURN_LIMIT
}

export function quarter(match: Match): number {
  return Math.min(4, 1 + Math.floor((match.turn - 1) / QUARTER_SNAPS))
}

export function direction(match: Match, team: Team): 1 | -1 {
  return team === (quarter(match) <= 2 ? 0 : 1) ? 1 : -1
}

function orient(match: Match, depth: number, lane: number): Point {
  const x = FIELD.goal + depth
  return direction(match, match.offense) === 1 ? { x, y: lane } : { x: FIELD.width - x, y: FIELD.height - lane }
}

export function fieldLines(match: Match) {
  return { scrimmage: orient(match, match.yard, 27).x, firstDown: orient(match, match.sticks, 27).x }
}

export function spotLabel(yard: number): string {
  return yard === 50 ? 'Midfield' : yard < 50 ? `Own ${yard}` : `Opp ${100 - yard}`
}

export function downLabel(match: Match): string {
  return `${['1st', '2nd', '3rd', '4th'][match.down - 1]} & ${match.sticks === 100 ? 'goal' : match.sticks - match.yard}`
}

function align(match: Match) {
  match.athletes = ([0, 1] as const).flatMap(team => {
    const unit = team === match.offense ? 'o' : 'd'
    const rivals = match.rivalLineups?.[team]
    const signature = !rivals && team === 1 && unit === 'o' ? match.awaySignature : undefined
    return (unit === 'o' ? OFFENSE : DEFENSE).map(([role, number, home, away, offset], slot) => ({
      id: `${team}-${unit}-${slot}`, team, number, role, slot, name: team === 0 ? home : away,
      position: unit === 'o' ? orient(match, clamp(match.yard + offensiveDepth(match, slot, offset), -8, 108), formationLane(match, slot))
        : orient(match, clamp(match.yard + defensiveDepth(match, team, slot, offset), -8, 108), defensiveLane(match, team, slot)),
      ...(team === 0 ? match.club?.lineup[unit === 'o' ? slot : DEFENSE_LINEUP[slot]]
        : signature && RIVAL_SIGNATURE_SLOTS[signature] === slot ? { signature } : undefined),
      ...(rivals ? rivalAttributes(rivals[unit === 'o' ? slot : 11 + slot]) : {}),
      stamina: team === 0 && match.club ? match.energy[0].o[unit === 'o' ? slot : DEFENSE_LINEUP[slot]]
        : match.energy[team][unit][slot],
    }))
  })
  match.holder = `${match.offense}-o-0`
}

function bunchReceiver(slot: number): slot is keyof typeof BUNCH_LANES {
  return Object.hasOwn(BUNCH_LANES, slot)
}

function offensiveDepth(match: Match, slot: number, offset: number) {
  if (match.formation !== 'pistol') return offset
  return slot === 0 ? -4 : slot === 1 ? -7 : offset
}

function formationLane(match: Match, slot: number) {
  if (match.formation === 'pistol' && slot === 1) return 27
  if (match.formation === 'bunch' && bunchReceiver(slot)) return BUNCH_LANES[slot]
  const lane = OFFENSE[slot][5]
  return clamp(27 + (lane - 27) * FORMATIONS[match.formation ?? 'balanced'].width, 2, FIELD.height - 2)
}

export function setFormation(match: Match, formation: Formation): Match {
  if (!isFormation(formation) || finished(match) || match.offense !== 0) throw new Error('Choose a formation on your offensive snap.')
  if ((match.formation ?? 'balanced') === formation) return match
  const next = { ...match }
  if (formation === 'balanced') delete next.formation
  else next.formation = formation
  align(next)
  return next
}

function defensiveLane(match: Match, team: Team, slot: number) {
  const lane = DEFENSE[slot][5]
  if (team === 0 && match.homeScheme === 'contain' && [0, 3, 4, 6].includes(slot)) return 27 + (lane - 27) * 1.38
  return team === 0 && match.homeScheme === 'box' && slot < 7 ? 27 + (lane - 27) * 0.72 : lane
}

function defensiveDepth(match: Match, team: Team, slot: number, offset: number) {
  if (team !== 0) return offset
  if (match.homeScheme === 'contain' && (slot === 4 || slot === 6)) return offset - 1
  if (match.homeScheme === 'box' && slot >= 4 && slot <= 6) return offset - 3
  if (match.homeScheme === 'two-high' && slot >= 9) return offset + 7
  return offset
}

export function currentDefensiveScheme(match: Match): DefensiveScheme | undefined {
  return match.offense === 1 ? match.homeScheme ?? 'balanced' : undefined
}

export function setDefensiveScheme(match: Match, scheme: unknown): Match {
  if (!isDefensiveScheme(scheme) || finished(match) || match.offense !== 1) throw new Error('Choose a scheme on your defensive snap.')
  if (currentDefensiveScheme(match) === scheme) return match
  const next = { ...match, homeScheme: scheme }
  align(next)
  return next
}

function startDrive(match: Match, team: Team, yard: number) {
  if (match.offense !== team) delete match.formation
  match.offense = team
  match.yard = clamp(yard, 1, 99)
  match.down = 1
  match.sticks = Math.min(100, match.yard + 10)
}

export function createMatch(seed: number, openingTeam: Team = 0, lineup?: readonly AthleteBuild[], awaySignature?: RivalSignature,
  rivalLineups?: RivalMatchLineups,
): Match {
  const unit = () => Array<number>(11).fill(100)
  const match: Match = {
    rulesVersion: RULES_VERSION, randomState: seed >>> 0, seed: seed >>> 0, turn: 1,
    score: [0, 0], teams: ['Comets', 'Sentinels'], openingTeam, holder: '', athletes: [],
    ...(awaySignature ? { awaySignature } : {}),
    ...(rivalLineups ? { rivalLineups } : {}),
    offense: openingTeam, yard: 25, sticks: 35, down: 1,
    energy: [{ o: unit(), d: unit() }, { o: unit(), d: unit() }],
  }
  if (lineup) {
    match.club = { lineup, orders: Array<number>(11).fill(0) }
    match.energy[0].o = lineup.map(player => player.stamina)
  }
  align(match)
  return match
}

export function clubPosition(match: Match, player: Player): number {
  return player.team === match.offense ? player.slot : DEFENSE_LINEUP[player.slot]
}

export function clubAppearances(match: Match): Appearance[] {
  return match.club?.orders.map((orders, slot) => ({ slot, stamina: match.energy[0].o[slot], orders })) ?? []
}

export function createThirdDownPractice(): Match {
  const match = createMatch(27)
  match.yard = 62
  match.sticks = 67
  match.down = 3
  align(match)
  return match
}

export function createPlayActionPractice(): Match {
  const match = createMatch(0)
  match.yard = 44
  match.sticks = 50
  match.down = 2
  return setFormation(match, 'power')
}

export function createEdgePractice(): Match {
  const match = createMatch(0)
  match.yard = 46
  match.sticks = 54
  match.down = 3
  align(match)
  return match
}

export function createFlatPractice(): Match {
  const match = createMatch(0)
  match.yard = 56
  match.sticks = 59
  match.down = 3
  align(match)
  return match
}

export function legalCommands(match: Match, id: string): Command[] {
  if (finished(match)) return []
  const player = findAthlete(match.athletes, id)
  let options: Command[]
  if (player.team === match.offense) {
    if (player.slot === 0) {
      options = []
      if (match.down === 4) {
        if (match.yard >= 58) options.push({ athlete: id, kind: 'field-goal' })
        options.push({ athlete: id, kind: 'punt' })
      }
      options.push({ athlete: id, kind: 'inside' }, { athlete: id, kind: 'sweep-left' }, { athlete: id, kind: 'sweep-right' })
      for (const slot of RECEIVERS) {
        const target = `${player.team}-o-${slot}`
        options.push({ athlete: id, kind: 'quick-pass', target }, { athlete: id, kind: 'deep-pass', target },
          { athlete: id, kind: 'play-action', target })
        if (match.formation === 'bunch' && bunchReceiver(slot)) options.push({ athlete: id, kind: 'cross-pass', target })
        if (player.signature === 'hot-read') options.push({ athlete: id, kind: 'hot-read', target })
      }
      const back = findAthlete(match.athletes, `${player.team}-o-1`)
      if (match.rulesVersion >= RULES_VERSION && back.stamina >= ACTIONS['release-flat'].stamina) {
        options.push({ athlete: id, kind: 'flat-pass', target: back.id })
      }
    } else if (player.slot <= 6) {
      options = [{ athlete: id, kind: 'run-block' }, { athlete: id, kind: 'protect' }]
      if (player.slot === 1 && match.rulesVersion >= RULES_VERSION) {
        options = options.filter(order => order.kind !== 'protect')
        options.push({ athlete: id, kind: 'pick-up-left' }, { athlete: id, kind: 'pick-up-right' }, { athlete: id, kind: 'release-flat' })
      }
    } else {
      options = [{ athlete: id, kind: 'slant' }, { athlete: id, kind: 'go' }]
      if (match.formation === 'bunch' && bunchReceiver(player.slot)) options.push({ athlete: id, kind: 'shallow-cross' })
      if (player.signature === 'comeback') options.push({ athlete: id, kind: 'comeback' })
      if (player.slot === 10 && player.signature === 'chip-release') options.push({ athlete: id, kind: 'chip-release' })
    }
  } else if (player.slot < 7) {
    options = [{ athlete: id, kind: 'blitz' }, { athlete: id, kind: 'fill' }]
    if (hasSignatureMove(player, 'front-control', 'primary')) options.push({ athlete: id, kind: 'plug-middle' })
    if (hasSignatureMove(player, 'front-control', 'alternate') && edgeSide(match, player)) options.push({ athlete: id, kind: 'set-edge' })
    if (match.down === 4) options.push({ athlete: id, kind: 'rush-kick' })
  } else {
    options = [{ athlete: id, kind: 'cover-short' }, { athlete: id, kind: 'cover-deep' }]
  }
  return options.filter(order => signatureOrderCost(player, order, ACTIONS[order.kind].stamina) <= player.stamina)
}

export function commandLabel(match: Match, order: Command): string {
  const label = ACTIONS[order.kind].label
  const player = order.kind === 'sweep-left' || order.kind === 'sweep-right'
    ? findAthlete(match.athletes, `${match.offense}-o-1`) : findAthlete(match.athletes, order.athlete)
  return 'target' in order ? `${label} ${findAthlete(match.athletes, order.target).name}`
    : masteryLabel(player, order.kind, label)
}

export function calledPlay(match: Match, plan: readonly Command[]): Play {
  const order = plan.find(command => command.athlete === match.holder)
  // Only the quarterback can call an offensive play. The base call is an inside handoff.
  return order as Play | undefined ?? { athlete: match.holder, kind: 'inside' }
}

export function baseAssignment(match: Match, id: string) {
  const player = findAthlete(match.athletes, id)
  if (player.team !== match.offense) {
    const edge = player.team === 0 && match.homeScheme === 'contain' && [0, 3, 4, 6].includes(player.slot)
    return { label: edge ? 'Keep the runner inside' : player.slot < 7 ? 'Hold the front' : 'Hold base coverage' }
  }
  if (player.slot === 0) return { label: 'Call the inside handoff' }
  if (player.slot === 1) return { label: 'Take the base handoff' }
  return { label: player.slot <= 6 ? 'Block from the formation' : 'Stay available as a receiver' }
}

function laneFor(kind: Play['kind']): number {
  if (kind === 'sweep-left') return 10
  if (kind === 'sweep-right') return 44
  return 27
}

function attacksRoute(play: Play['kind'], route: Command['kind'] | undefined): boolean {
  if (play === 'cross-pass') return route === 'shallow-cross'
  return play !== 'hot-read' && (route === 'slant' || route === 'go' || route === 'comeback')
}

function routeReach(kind: Play['kind'], route: Command['kind'] | undefined, receiver: Player): number {
  const base = kind === 'flat-pass' ? 5 : kind === 'cross-pass' ? (route === 'shallow-cross' ? 6 : 3)
    : kind === 'hot-read' ? (route === 'slant' ? 7 : 5)
    : route === 'comeback' ? (kind === 'deep-pass' ? 15 : kind === 'play-action' ? 12 : 9)
      : route === 'chip-release' ? 5 : kind === 'deep-pass' ? (route === 'go' ? 29 : route === 'slant' ? 19 : 22)
    : kind === 'play-action' ? (route === 'slant' ? 17 : route === 'go' ? 11 : 13)
      : (route === 'slant' ? 11 : route === 'go' ? 6 : 8)
  return base + (receiver.athletics?.speed ?? 0) + (quickStep(receiver, Boolean(route)) ? 2 : 0)
    + footballPace(receiver, attacksRoute(kind, route) ? 'route' : undefined, kind !== 'hot-read' && (route === 'slant' || route === 'go' || (kind === 'cross-pass' && route === 'shallow-cross')))
}

// Persistent-roster fixtures opt into the shared trained-speed rule. Older
// snapshots and stock matches keep their historical sweep outcomes.
function sweepPace(match: Match, runner: Player, openEdge: boolean): number {
  return footballPace(runner, openEdge ? 'carry' : undefined)
    + (match.rivalLineups ? runner.athletics?.speed ?? 0 : 0)
}

const CROSS_LANE = 16
const FLAT_LANE = 44

function edgeSide(match: Match, player: Player): 'left' | 'right' | undefined {
  const lane = defensiveLane(match, player.team, player.slot)
  if (lane <= 20) return 'left'
  if (lane >= 34) return 'right'
}

function gapLane(match: Match, player: Player, kind: 'fill' | 'plug-middle' | 'set-edge') {
  if (kind === 'plug-middle') return laneFor('inside')
  if (kind === 'set-edge') return laneFor(edgeSide(match, player) === 'left' ? 'sweep-left' : 'sweep-right')
  return defensiveLane(match, player.team, player.slot)
}

function runFit(order: Command): order is Support & { kind: 'fill' | 'plug-middle' | 'set-edge' } {
  return order.kind === 'fill' || order.kind === 'plug-middle' || order.kind === 'set-edge'
}

function edgePickup(match: Match, offense: readonly Command[], defense: readonly Command[]) {
  const backOrder = offense.find(order => order.kind === 'pick-up-left' || order.kind === 'pick-up-right')
  if (!backOrder) return
  const side = backOrder.kind === 'pick-up-left' ? 'left' : 'right'
  const rushers = defense.filter(order => order.kind === 'blitz')
    .map(order => findAthlete(match.athletes, order.athlete))
    .filter(player => edgeSide(match, player) === side)
  const back = findAthlete(match.athletes, backOrder.athlete)
  const rusher = rushers.sort((a, b) => a.slot - b.slot)[0]
  return { side, back, rusher }
}

export function commandTarget(match: Match, order: Command, plan: readonly Command[]): Point | undefined {
  if ('target' in order) {
    const receiver = findAthlete(match.athletes, order.target)
    const route = plan.find(command => command.athlete === receiver.id)?.kind
    const lane = formationLane(match, receiver.slot)
    const destination = order.kind === 'flat-pass' ? FLAT_LANE : order.kind === 'cross-pass' && route === 'shallow-cross' ? CROSS_LANE
      : route === 'slant' ? (lane + 27) / 2 : lane
    return orient(match, Math.min(104, match.yard + routeReach(order.kind, route, receiver)), destination)
  }
  const player = findAthlete(match.athletes, order.athlete)
  switch (order.kind) {
    case 'inside': return orient(match, Math.min(103, match.yard + 8), laneFor(order.kind))
    case 'sweep-left': case 'sweep-right': {
      const runner = findAthlete(match.athletes, `${match.offense}-o-1`)
      return orient(match, Math.min(103, match.yard + 8 + sweepPace(match, runner, true)), laneFor(order.kind))
    }
    case 'pick-up-left': return orient(match, Math.max(-5, match.yard - 3), 16)
    case 'pick-up-right': return orient(match, Math.max(-5, match.yard - 3), 39)
    case 'release-flat':
      return orient(match, Math.min(104, match.yard + routeReach('flat-pass', order.kind, player)), FLAT_LANE)
    case 'chip-release':
      return orient(match, Math.min(104, match.yard + routeReach('quick-pass', order.kind, player)), formationLane(match, player.slot))
    case 'shallow-cross':
      return orient(match, Math.min(104, match.yard + routeReach('cross-pass', order.kind, player)), CROSS_LANE)
    case 'comeback':
      return orient(match, Math.min(104, match.yard + routeReach('deep-pass', order.kind, player)), formationLane(match, player.slot))
    case 'slant': case 'go':
      return orient(match, Math.min(104, match.yard + routeReach(order.kind === 'go' ? 'deep-pass' : 'quick-pass', order.kind, player)),
        order.kind === 'slant' ? (formationLane(match, player.slot) + 27) / 2 : formationLane(match, player.slot))
    case 'blitz': return findAthlete(match.athletes, match.holder).position
    case 'fill': case 'plug-middle': case 'set-edge':
      return orient(match, match.yard + 2, gapLane(match, player, order.kind))
    case 'cover-short': case 'cover-deep':
      return orient(match, Math.min(106, match.yard + (order.kind === 'cover-deep' ? 25 : 8)), defensiveLane(match, player.team, player.slot))
    case 'field-goal': return orient(match, 109, 27)
    case 'punt': return orient(match, Math.min(101, match.yard + 43), 27)
    default: return undefined
  }
}

interface PlayEstimate {
  doubleMove?: Player
  handoff?: Player
  coverKind?: 'cover-short' | 'cover-deep'
  sweepMastery?: Player
  pocketMastery?: Player
  routeMastery?: { player: Player; kind: 'slant' | 'go' }
  gapMastery?: Player[]
  chance: number
  yards: number
  sack: number
  pick: number
  factors: string[]
  tempo?: boolean
  matched?: boolean
  runStop?: string
  frontStops?: string[]
  runFit?: Player
  coverageDefender?: Player
  outletUnavailable?: boolean
  pickup?: ReturnType<typeof edgePickup>
}

export function playEstimate(match: Match, play: Play, offense: readonly Command[], defense: readonly Command[] = []): PlayEstimate {
  const count = (orders: readonly Command[], kind: Command['kind']) => orders.filter(order => order.kind === kind).length
  const scheme = currentDefensiveScheme(match)
  const rush = count(defense, 'blitz')
  const blocks = count(offense, 'protect')
  const chips = count(offense, 'chip-release')
  if ('target' in play) {
    const receiver = findAthlete(match.athletes, play.target)
    const passer = findAthlete(match.athletes, match.holder)
    const route = offense.find(order => order.athlete === play.target)?.kind
    const deep = play.kind === 'deep-pass'
    const fake = play.kind === 'play-action'
    const hot = play.kind === 'hot-read'
    const crossPass = play.kind === 'cross-pass'
    const flat = play.kind === 'flat-pass'
    const availableOutlet = flat && route === 'release-flat'
    const pickup = edgePickup(match, offense, defense)
    const pickupDetail = pickup ? (pickup.rusher
      ? `${pickup.back.name} picks up ${pickup.rusher.name} on the ${pickup.side} edge`
      : `${pickup.back.name} sets on the ${pickup.side} edge without a rusher`) : ''
    const crossing = crossPass && route === 'shallow-cross'
    const clearOut = crossing && offense.some(order => order.kind === 'go' && order.athlete !== receiver.id
      && bunchReceiver(findAthlete(match.athletes, order.athlete).slot))
    const comeback = route === 'comeback' && (deep || fake)
    const runFits = fake ? defense.filter(runFit).length : 0
    const deception = Math.min(runFits, 2) * 8
      + (runFits > 0 && count(offense, 'run-block') > 0 ? 5 : 0)
    const lane = flat ? FLAT_LANE : crossing ? CROSS_LANE : formationLane(match, receiver.slot)
    const outlet = route === 'chip-release'
    const shortCoverage = outlet || comeback || !(deep || fake)
    const shellAdjustment = scheme === 'two-high' ? (shortCoverage ? 6 : -12) : scheme === 'contain' && flat ? -7 : 0
    const shellDetail = scheme === 'contain' && flat ? 'wide front covers the flat' : scheme === 'two-high'
      ? (shortCoverage ? 'room underneath the shell' : 'two-high closes the deep window') : ''
    const pistol = match.formation === 'pistol' ? (deep ? -5 : fake && runFits > 0 ? 6 : 0) : 0
    const cover = defense.filter(order => order.kind === (shortCoverage ? 'cover-short' : 'cover-deep'))
      .map(order => findAthlete(match.athletes, order.athlete))
    const coveringLane = (defender: Player) => Math.abs(defensiveLane(match, defender.team, defender.slot) - lane) <= (flat ? 9 : 17)
    const coverageDefender = cover.filter(coveringLane)
      .sort((a, b) => Math.abs(defensiveLane(match, a.team, a.slot) - lane) - Math.abs(defensiveLane(match, b.team, b.slot) - lane))[0]
    const coverKind = shortCoverage ? 'cover-short' : 'cover-deep'
    const handoff = coverageDefender && masteryOrder(coverageDefender, coverKind) ? coverageDefender : undefined
    const doubleMove = deep && route === 'go' && masteryOrder(receiver, route)?.signature === 'double-move' && !coverageDefender ? receiver : undefined
    const assignedCoverage = cover.reduce((sum, defender) => {
      const technique = defender.technique === 'read-play' ? 0.4 : 0
      return sum + (coveringLane(defender) ? (flat ? 1.45 : 1) : flat ? 0 : 0.5) + (defender.defense ?? 0) * 0.1 + technique + (defender === handoff ? 0.65 : 0)
    }, 0)
    // The go route can pull one defender away. A second short assignment still covers the cross.
    const coverage = Math.max(0, assignedCoverage - (clearOut ? Math.min(0.85, assignedCoverage * 0.8) : 0))
    const pressure = Math.max(0, rush + (deep || fake ? 1 : 0) - blocks - chips * 0.6
      - Number(Boolean(pickup?.rusher)) - (hot ? 1.5 : crossPass ? 0.75 : availableOutlet ? 0.8 : 0))
    const fit = flat ? availableOutlet : crossPass ? crossing : comeback || (deep ? route === 'go' : route === 'slant' || (!fake && outlet))
    const matched = availableOutlet || crossing || play.kind === 'quick-pass' && route === 'slant' || deep && route === 'go'
    const coveredPress = shortCoverage && rush > 0 && cover.some(defender => defender.technique === 'cover-press' && coveringLane(defender))
    const fatigue = Math.max(fatiguePenalty(receiver, 70, 0.32), fatiguePenalty(passer, 70, 0.32))
    const talent = ((passer.passing ?? 7) - 7) * 2 + ((passer.awareness ?? 7) - 7) * 1.7 + ((receiver.finishing ?? 7) - 7) * 1.5
    const quickTempo = !deep && !fake && coverage === 0 && passer.technique === 'tempo-control'
    const underneathWindow = comeback ? Math.min(2, count(defense, 'cover-deep')) * 6 : 0
    const pocketMastery = masteryOrder(passer, play.kind)?.signature === 'pocket-command'
      && pressure === 0 && !coverageDefender && (fake ? runFits > 0 : matched) ? passer : undefined
    const routeMastery: PlayEstimate['routeMastery'] = (route === 'slant' && play.kind === 'quick-pass' || route === 'go' && deep)
      && !coverageDefender && masteryOrder(receiver, route)?.signature === 'route-finisher' ? { player: receiver, kind: route } : undefined
    const matchup = (coverage > 0 && passer.technique === 'thread-pass' ? 7 : 0)
      + (coverage === 0 && receiver.technique === 'clean-look' ? 7 : 0) + (quickTempo ? 8 : 0) + (pocketMastery ? 8 : 0) + (routeMastery ? 7 : 0)
    return {
      chance: flat && !availableOutlet ? 0 : Math.round(clamp((deep ? 56 : fake ? 61 : hot ? 67 : crossPass ? 72 : flat ? 77 : 74) + (fit ? 13 : 0) + deception + underneathWindow - pressure * 9 - coverage * 12 - fatigue + talent + matchup
        + FORMATIONS[match.formation ?? 'balanced'].pass + combinationBonus(passer, matched) + shellAdjustment + pistol
        - (coveredPress ? COVER_PRESS_BONUS : 0), 20, 94)),
      ...(matched ? { matched } : {}), tempo: quickTempo, yards: routeReach(play.kind, route, receiver) + (doubleMove ? 4 : 0),
      ...(pocketMastery ? { pocketMastery } : {}), ...(routeMastery ? { routeMastery } : {}),
      ...(doubleMove ? { doubleMove } : {}), ...(handoff ? { handoff, coverKind } : {}), sack: clamp((deep || fake ? 7 : 3) + pressure * 7 - blocks * 2, 2, 35),
      pick: clamp((comeback ? 9 : deep ? 15 : fake ? 11 : 7) + coverage * 14 + pressure * 5, 4, 52),
      ...(pickup ? { pickup } : {}), ...(coverageDefender ? { coverageDefender } : {}), ...(flat && !availableOutlet ? { outletUnavailable: true } : {}),
      factors: [pickupDetail, availableOutlet ? `${receiver.name} is available in the flat` : '', flat && coverage ? 'short coverage closes the flat' : '', shellDetail, attacksRoute(play.kind, route) && accelerates(receiver, 'route') ? 'receiver accelerates' : '', hot && rush ? 'hot read beats the rush' : '', clearOut && cover.length ? 'go route pulls coverage from the cross' : '', comeback ? 'receiver breaks back underneath' : '', fit ? 'route matched' : '', blocks ? 'pass protection' : '', chips ? 'tight end chips the rush' : '', outlet ? 'short outlet' : '', match.formation ? FORMATIONS[match.formation].name + ' spacing' : '',
        runFits ? `run fake draws ${runFits} ${runFits === 1 ? 'defender' : 'defenders'}` : '', rush ? `${rush} ${rush === 1 ? 'blitzer' : 'blitzers'}` : '', coverage ? 'defender coverage' : '', fatigue > 0 ? 'fatigue' : '', coveredPress ? 'blitz backed by short coverage' : ''].filter(Boolean),
    }
  }
  if (play.kind === 'field-goal') {
    return { chance: Math.round(clamp(96 - ((117 - match.yard) - 30) * 2.15 - count(defense, 'rush-kick') * 9, 16, 96)),
      yards: 0, sack: 0, pick: 0, factors: [] }
  }
  const runner = findAthlete(match.athletes, `${match.offense}-o-1`)
  const lane = laneFor(play.kind)
  const fills = defense.filter(runFit).map(order => {
    const player = findAthlete(match.athletes, order.athlete)
    const gap = Math.abs(gapLane(match, player, order.kind) - lane)
    return { player, gap, advanced: order.kind !== 'fill', matched: order.kind === 'fill' ? gap <= 10 : gap === 0 }
  })
  const runFits = fills.filter(fit => fit.matched)
  const primaryFit = [...runFits].sort((a, b) => a.gap - b.gap || Number(b.advanced) - Number(a.advanced) || a.player.slot - b.player.slot)[0]?.player
  const gapMastery = runFits.filter(fit => !fit.advanced && masteryOrder(fit.player, 'fill')?.signature === 'gap-reader').map(fit => fit.player)
  const gap = fills.reduce((sum, { player, advanced, matched }) => sum + (matched
    ? 2.8 + (player.defense ?? 0) * 0.3 + (contactBonus(player) + closeDownBonus(player) + (player.contact ?? 0)) * 0.6
      + (player.technique === 'read-play' ? 0.8 : 0) + (advanced ? 2 : 0) + (gapMastery.includes(player) ? 2 : 0) : advanced ? 0 : 0.6), 0)
  const lead = offense.filter(order => order.kind === 'run-block').reduce((sum, order) => {
    const blocker = findAthlete(match.athletes, order.athlete)
    return sum + (Math.abs(formationLane(match, blocker.slot) - lane) <= 11 ? 1.8 : 0.9)
  }, 0)
  const fatigue = fatiguePenalty(runner, 65, 0.085)
  const holdGround = play.kind === 'inside' && runFits.length ? holdGroundBonus(runner) : 0
  const running = ((runner.finishing ?? 7) - 7) * 0.55 + (contactBonus(runner) + holdGround) * 0.8
  const fit = play.kind === 'inside' ? FORMATIONS[match.formation ?? 'balanced'].run : 0
  const isSweep = play.kind === 'sweep-left' || play.kind === 'sweep-right'
  const schemeYards = scheme === 'box' ? (isSweep ? 2 : -2) : scheme === 'contain' ? (isSweep ? -3 : 2)
    : scheme === 'two-high' && !isSweep ? 1 : 0
  const pistolEdge = isSweep && match.formation === 'pistol' ? 1 : 0
  const openEdge = isSweep && !runFits.length
  const sweepMastery = openEdge && masteryOrder(runner, play.kind) ? runner : undefined
  const burst = isSweep ? sweepPace(match, runner, openEdge) + (sweepMastery ? 3 : 0) : 0
  const runStop = runFits.filter(fit => canUseSecondEffort(fit.player))
    .sort((a, b) => a.gap - b.gap || a.player.slot - b.player.slot)[0]?.player
  return { chance: 100, yards: Math.round(clamp(4 + running + fit + lead - gap - fatigue + burst + schemeYards + pistolEdge + (play.kind === 'inside' ? -rush * 0.8 : rush * 0.55), -5, 12)),
    sack: 0, pick: 0, factors: [
      openEdge && accelerates(runner, 'carry') ? 'runner accelerates' : '',
      scheme === 'box' ? (isSweep ? 'edge outside the box' : 'stacked front closes the inside gap')
        : scheme === 'contain' ? (isSweep ? 'wide front sets the edge' : 'space inside the wide front')
          : schemeYards ? 'light box under two-high' : '',
      pistolEdge ? 'back sweeps from the pistol' : '',
    ].filter(Boolean),
    ...(gapMastery.length ? { gapMastery } : {}),
    ...(runStop ? { runStop: runStop.id } : {}),
    ...(sweepMastery ? { sweepMastery } : {}),
    ...(primaryFit ? { runFit: primaryFit } : {}),
    ...(runFits.some(fit => fit.advanced) ? { frontStops: runFits.filter(fit => fit.advanced).map(fit => fit.player.id) } : {}) }
}

// These public scenarios use the current away lineup and one matching route.
// They never inspect a rival plan or roll the resolver's random state.
export function forecastDefense(match: Match, defense: readonly Command[]) {
  if (match.offense !== 1 || finished(match)) return []
  const calls = legalCommands(match, match.holder).filter((order): order is Play => order.athlete === match.holder)
  const reads = [
    { kind: 'inside', label: 'Inside' }, { kind: 'sweep-left', label: 'Sweep left' }, { kind: 'sweep-right', label: 'Sweep right' },
    { kind: 'quick-pass', label: 'Quick pass', route: 'slant' }, { kind: 'deep-pass', label: 'Deep pass', route: 'go' },
    { kind: 'flat-pass', label: 'Flat pass', route: 'release-flat' },
  ] as const
  return reads.flatMap(read => {
    const play = calls.find(order => order.kind === read.kind)
    if (!play) return []
    const route = 'route' in read && 'target' in play ? legalCommands(match, play.target).find(order => order.kind === read.route) : undefined
    const offense = route ? [play, route] : [play]
    const base = playEstimate(match, play, offense)
    const planned = playEstimate(match, play, offense, defense)
    return [{ label: read.label, base: 'target' in play ? `${base.chance}% catch` : `${base.yards} yd`,
      planned: 'target' in play ? `${planned.chance}% catch` : `${planned.yards} yd` }]
  })
}

export function resolveTurn(match: Match, plans: Plans<Command>) {
  if (![PREVIOUS_RULES_VERSION, FORMATION_RULES_VERSION, RULES_VERSION].includes(match.rulesVersion)) throw new Error('Unsupported football rules version.')
  if (finished(match)) throw new Error('This game is over.')
  validatePlans(match, plans, COMMAND_LIMIT, legalCommands)
  const next = structuredClone(match)
  const attack = match.offense
  const defending = otherTeam(attack)
  const names = teamNames(match)
  const play = calledPlay(match, plans[attack])
  const estimate = playEstimate(match, play, plans[attack], plans[defending])
  const random = seededRandom(match.randomState)
  const roll = () => random.next() * 100
  const events: TurnEvent[] = revealPlans(match, plans, commandLabel)
  if (match.rivalEvidence === 1) recordRivalStats(events)
  if (estimate.doubleMove) logMasteryOrder(events, estimate.doubleMove, 'go')
  if (estimate.handoff) logMasteryOrder(events, estimate.handoff, estimate.coverKind)
  if (estimate.sweepMastery) logMasteryOrder(events, estimate.sweepMastery, play.kind)
  if (estimate.pocketMastery) logMasteryOrder(events, estimate.pocketMastery, play.kind)
  if (estimate.routeMastery) logMasteryOrder(events, estimate.routeMastery.player, estimate.routeMastery.kind)
  for (const defender of estimate.gapMastery ?? []) logMasteryOrder(events, defender, 'fill')
  const emit = (kind: Exclude<EventKind, 'score'>, text: string, achievement?: FocusAchievement, cue?: PlayCue) =>
    events.push({ kind, text, ...(achievement ? { achievement } : {}), ...(cue ? { cue } : {}) })
  if (match.formation) emit('plan', `${names[attack]} line up in ${FORMATIONS[match.formation].name}.`)
  if (defending === 0 && match.homeScheme) emit('plan', `${names[defending]} defend in ${DEFENSIVE_SCHEMES[match.homeScheme].name}.`)
  if (!plans[attack].some(order => order.athlete === match.holder)) {
    emit('plan', `${names[attack]} snap their base inside handoff.`)
  }
  const quarterback = findAthlete(match.athletes, match.holder)
  const at = (yards: number, lane = 27) => orient(match, clamp(match.yard + yards, -5, 105), lane)
  const forward = direction(match, attack)
  const orders = new Map(plans.flat().map(order => [order.athlete, order]))
  for (const player of match.athletes) {
    const order = orders.get(player.id)
    const unit = player.team === attack ? 'o' : 'd'
    const carryCost = unit === 'o' && player.slot === 1 && ['inside', 'sweep-left', 'sweep-right'].includes(play.kind) ? 8 : 0
    const recovery = (player.technique === 'second-wind' ? 7 : 4) + recoveryBonus(player)
    const cost = (order ? signatureOrderCost(player, order, ACTIONS[order.kind].stamina) : -recovery) + carryCost
    const stamina = clamp(player.stamina - cost, 0, 100)
    if (player.team === 0 && next.club) {
      const slot = clubPosition(match, player)
      next.energy[0].o[slot] = stamina
      if (order) next.club.orders[slot] += 1
    } else {
      next.energy[player.team][unit][player.slot] = stamina
    }
  }
  for (const order of plans[defending]) {
    if (order.kind !== 'plug-middle' && order.kind !== 'set-edge') continue
    const defender = findAthlete(match.athletes, order.athlete)
    events.push({ kind: 'movement', text: `${defender.name} commits to the ${order.kind === 'plug-middle' ? 'middle' : 'near edge'}.`,
      cue: { type: 'move', moves: [{ athlete: defender.id, from: defender.position, to: commandTarget(match, order, [])! }] } })
  }
  for (const team of [0, 1] as const) {
    if (team === 0 && next.club) continue
    const idle = team === attack ? 'd' : 'o'
    next.energy[team][idle] = next.energy[team][idle].map(stamina => Math.min(100, stamina + 9))
  }

  function giveBall(yard: number) {
    startDrive(next, defending, yard)
    emit('possession', `${names[defending]} take over · ${spotLabel(next.yard)}.`)
  }
  function advance(yards: number, scorer?: Player) {
    const spot = match.yard + yards
    if (spot >= 100) {
      next.score[attack] += 7
      events.push({ kind: 'score', team: attack, points: 7, text: `Touchdown, ${names[attack]}! Seven points including the extra point.` })
      if (scorer) {
        creditPlay(events, 'scoring', scorer)
        creditStat(events, 'touchdowns', scorer)
      }
      giveBall(25)
    } else if (spot <= 0) {
      next.score[defending] += 2
      events.push({ kind: 'score', team: defending, points: 2, text: `Safety. ${names[defending]} score two and get the ball.` })
      giveBall(35)
    } else if (spot >= match.sticks) {
      startDrive(next, attack, spot)
      emit('restart', `First down, ${names[attack]} · ${spotLabel(spot)}.`)
    } else if (match.down === 4) {
      emit('turnover', `${names[attack]} turn it over on downs.`)
      giveBall(100 - spot)
    } else {
      next.down += 1
      next.yard = spot
      emit('restart', `${downLabel(next)} · ${spotLabel(spot)}.`)
    }
  }

  if (play.kind === 'punt') {
    const rush = plans[defending].filter(order => order.kind === 'rush-kick').length
    const net = 34 + Math.floor(roll() * 0.16) - rush * 5
    const touchback = match.yard + net >= 100
    emit('ball', touchback ? 'Punt reaches the end zone for a touchback.' : `Punt nets ${net} yards.`,
      undefined, { type: 'ball', action: 'kick', from: quarterback.position, to: at(net) })
    giveBall(touchback ? 20 : 100 - match.yard - net)
  } else if (play.kind === 'field-goal') {
    const distance = 117 - match.yard
    if (roll() < estimate.chance) {
      next.score[attack] += 3
      events.push({ kind: 'score', team: attack, points: 3,
        text: `${names[attack]} make a ${distance}-yard field goal (${estimate.chance}% make chance).`,
        cue: { type: 'ball', action: 'kick', from: quarterback.position, to: at(105 - match.yard) } })
      creditPlay(events, 'scoring', quarterback)
      giveBall(25)
    } else {
      emit('turnover', `${names[attack]} miss a ${distance}-yard field goal (${estimate.chance}% make chance).`,
        undefined, { type: 'ball', action: 'kick', from: quarterback.position, to: at(105 - match.yard, 16) })
      giveBall(Math.max(20, 107 - match.yard))
    }
  } else if ('target' in play) {
    const receiver = findAthlete(match.athletes, play.target)
    const lane = play.kind === 'flat-pass' ? FLAT_LANE
      : play.kind === 'cross-pass' && orders.get(receiver.id)?.kind === 'shallow-cross' ? CROSS_LANE
      : forward === 1 ? receiver.position.y : FIELD.height - receiver.position.y
    const factors = match.rulesVersion !== PREVIOUS_RULES_VERSION && estimate.factors.length
      ? ` · ${estimate.factors.join(', ')}` : ''
    const completion = `${estimate.chance}% catch chance${factors}`
    if (play.kind === 'hot-read' && plans[defending].some(order => order.kind === 'blitz')) {
      events.push({ kind: 'ball', text: `${quarterback.name} turns immediately to ${receiver.name} on the hot read.`,
        ability: { signature: 'hot-read', athlete: quarterback.id } })
    }
    if ((play.kind === 'deep-pass' || play.kind === 'play-action')
      && orders.get(receiver.id)?.kind === 'comeback') {
      events.push({ kind: 'movement', text: `${receiver.name} breaks back toward the throw.`,
        ability: { signature: 'comeback', athlete: receiver.id } })
    }
    const { back, rusher, side } = estimate.pickup ?? {}
    if (back && rusher) {
      emit('movement', `${back.name} accounts for ${rusher.name} off the ${side} edge.`)
      creditPlay(events, 'support', back)
      creditStat(events, 'pickups', back)
    }
    if (play.kind === 'flat-pass' && !estimate.outletUnavailable) {
      emit('movement', `${receiver.name} releases into the flat as the short outlet.`)
    }
    if (play.kind === 'play-action') emit('ball', `${quarterback.name} fakes the handoff and looks for ${receiver.name} behind the run defense.`)
    if (roll() < estimate.sack) {
      const yards = 4 + Math.floor(roll() * 0.05)
      const pressure = match.rulesVersion !== PREVIOUS_RULES_VERSION ? ` (${estimate.sack}% sack chance${factors})` : ''
      const blitzer = plans[defending].find(order => order.kind === 'blitz' && order.athlete !== estimate.pickup?.rusher?.id)
      emit('ball', `${quarterback.name} is sacked for a loss of ${yards} yards${pressure}.`,
        blitzer ? focusAchievement('blitz-sack', findAthlete(match.athletes, blitzer.athlete)) : undefined,
        { type: 'ball', action: 'carry', from: quarterback.position, to: at(-yards), holder: quarterback.id,
          receive: { athlete: quarterback.id, from: quarterback.position, to: at(-yards) } })
      if (blitzer) {
        const defender = findAthlete(match.athletes, blitzer.athlete)
        creditPlay(events, 'defense', defender)
        creditStat(events, 'sacks', defender, quarterback)
      }
      advance(-yards)
    } else if (estimate.outletUnavailable) {
      emit('ball', `${quarterback.name} throws the ball away. ${receiver.name} did not release into the flat.`,
        undefined, { type: 'ball', action: 'pass', from: quarterback.position, to: at(3, FIELD.height) })
      advance(0)
    } else if (roll() < estimate.chance) {
      if (estimate.tempo) {
        const energy = next.energy[attack].o
        energy[0] = Math.min(100, energy[0] + TEMPO_CONTROL_REFUND)
      }
      const yards = Math.min(100 - match.yard, Math.max(1, estimate.yards + Math.floor(roll() * 0.07) - 3))
      const spot = match.yard + yards
      if (attacksRoute(play.kind, orders.get(receiver.id)?.kind)) logAcceleration(events, receiver, 'route', yards)
      emit('ball', `${quarterback.name} finds ${receiver.name} for ${yards} yards (${completion}).`,
        play.kind === 'play-action' && (spot >= match.sticks || spot >= 100)
          ? focusAchievement('fake-conversion', quarterback) : undefined,
        { type: 'ball', action: 'pass', from: quarterback.position, to: at(yards, lane), holder: receiver.id,
          receive: { athlete: receiver.id, from: receiver.position, to: at(yards, lane) } })
      creditStat(events, 'passes', quarterback)
      creditStat(events, 'completions', quarterback)
      creditStat(events, 'targets', receiver)
      creditStat(events, 'catches', receiver)
      if (spot >= match.sticks || spot >= 100) {
        creditPlay(events, 'creation', quarterback)
        if (spot < 100) creditPlay(events, 'support', receiver)
      }
      const refund = callPlayRefund(events, quarterback, receiver, estimate.matched === true)
      if (refund) {
        const energy = next.energy[attack].o
        energy[receiver.slot] = Math.min(100, energy[receiver.slot] + refund)
      }
      advance(yards, receiver)
    } else if (roll() < estimate.pick) {
      const spot = Math.min(100, match.yard + estimate.yards)
      emit('turnover', `${names[defending]} intercept the pass intended for ${receiver.name}.`,
        undefined, { type: 'ball', action: 'interception', from: quarterback.position, to: at(spot - match.yard, lane) })
      creditStat(events, 'passes', quarterback)
      creditStat(events, 'targets', receiver)
      if (estimate.coverageDefender) {
        creditPlay(events, 'defense', estimate.coverageDefender)
        creditStat(events, 'interceptions', estimate.coverageDefender, quarterback)
      }
      giveBall(spot === 100 ? 20 : 100 - spot + Math.floor(roll() * 0.12))
    } else {
      emit('ball', `${quarterback.name} throws incomplete to ${receiver.name} (${completion}).`,
        undefined, { type: 'ball', action: 'pass', from: quarterback.position, to: at(estimate.yards, lane) })
      creditStat(events, 'passes', quarterback)
      creditStat(events, 'targets', receiver)
      advance(0)
    }
  } else {
    const runner = findAthlete(match.athletes, `${attack}-o-1`)
    const yards = estimate.yards + Math.floor(roll() * 0.07) - 3
    const gain = yards < 0 ? `loses ${-yards}` : `gains ${Math.min(100 - match.yard, yards)}`
    const lane = play.kind === 'sweep-left' ? 16 : play.kind === 'sweep-right' ? 38 : 27
    if (estimate.factors.includes('runner accelerates')) logAcceleration(events, runner, 'carry', yards)
    const schemeRead = defending === 0 && match.homeScheme
      ? estimate.factors.find(factor => factor !== 'runner accelerates') : undefined
    emit('ball', `${runner.name} ${gain} yards on the ${play.kind === 'inside' ? 'inside handoff' : play.kind.replace('-', ' ')}${schemeRead ? ` · ${schemeRead}` : ''}.`,
      undefined, { type: 'ball', action: 'carry', from: quarterback.position, via: runner.position, to: at(yards, lane), holder: runner.id,
        receive: { athlete: runner.id, from: runner.position, to: at(yards, lane) } })
    if (match.yard + yards >= match.sticks && match.yard + yards < 100) creditPlay(events, 'creation', runner)
    if (estimate.runFit && yards <= 2 && match.yard + yards < match.sticks) {
      creditPlay(events, 'defense', estimate.runFit)
      creditStat(events, 'stops', estimate.runFit, runner)
    }
    for (const id of estimate.frontStops ?? []) {
      events.push({ kind: 'movement', text: `${findAthlete(match.athletes, id).name} meets the runner at the called gap · Front control.`,
        ability: { signature: 'front-control', athlete: id } })
    }
    if (estimate.runStop && yards <= 2 && match.yard + yards < match.sticks) {
      const defender = findAthlete(match.athletes, estimate.runStop)
      const playsBothWays = defender.team === 0 && Boolean(next.club)
      const slot = playsBothWays ? DEFENSE_LINEUP[defender.slot] : defender.slot
      const pool = next.energy[defender.team][playsBothWays ? 'o' : 'd']
      pool[slot] = Math.min(100, pool[slot] + secondEffortRefund(events, defender))
    }
    advance(yards, runner)
  }
  next.turn += 1
  next.randomState = random.state
  if (finished(next)) {
    emit('finish', finalScore(next))
  } else if (next.turn === TURN_LIMIT / 2 + 1) {
    const receiver = otherTeam(match.openingTeam)
    startDrive(next, receiver, 25)
    emit('restart', `Halftime. Teams switch ends. ${names[receiver]} open the second half at their own 25.`)
  } else if ((next.turn - 1) % QUARTER_SNAPS === 0) {
    emit('restart', `Quarter ${quarter(next)}. The drive continues.`)
  }
  align(next)
  // The result is a spot and formation. The resolver does not model individual paths back to the huddle.
  events.at(-1)!.cue = {
    type: 'formation', athletes: next.athletes, holder: next.holder,
    reason: finished(next) ? 'final' : next.turn === TURN_LIMIT / 2 + 1 ? 'halftime' : 'next-snap',
  }
  return { match: next, events }
}
