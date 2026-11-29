import { focusAchievement, type FocusAchievement } from './match-focus.ts'
import { contactBonus, fatiguePenalty, quickStep, recoveryBonus } from './athletics.ts'
import { clamp, seededRandom, type Point } from './math.ts'
import {
  COMMAND_LIMIT, finalScore, findAthlete, matchActor, otherTeam, revealPlans, teamNames, validatePlans,
  type Appearance, type AthleteBuild, type AthleteSnapshot, type EventKind, type MatchSnapshot, type Plans, type PlayOutcome, type PlayCue, type Team, type TurnEvent,
} from './match.ts'

export const FIELD = { width: 120, height: 54, goal: 10 }
export const QUARTER_SNAPS = 6
export const TURN_LIMIT = QUARTER_SNAPS * 4
export const PREVIOUS_RULES_VERSION = 1
export const RULES_VERSION = 2
export const FORMATIONS = {
  balanced: { name: 'Balanced', detail: 'Standard spacing with room to run or pass.', width: 1, run: 0, pass: 0 },
  power: { name: 'Power', detail: 'Tighter spacing helps inside runs. Passes have less room.', width: 0.7, run: 2, pass: -5 },
  spread: { name: 'Spread', detail: 'Wider receivers open passing lanes. Inside runs get less support.', width: 1.23, run: -2, pass: 6 },
} as const
export type Formation = keyof typeof FORMATIONS

export function isFormation(value: unknown): value is Formation {
  return typeof value === 'string' && Object.hasOwn(FORMATIONS, value)
}

const RECEIVERS = [7, 8, 9, 10]
const OFFENSE = [
  ['QB', '8', 'Reed', 'Quinn', -5, 27], ['RB', '22', 'Imani', 'Park', -8, 31],
  ['LT', '71', 'Blake', 'Sato', -1, 17], ['LG', '63', 'Diaz', 'Wells', -1, 22],
  ['C', '54', 'Chen', 'James', -1, 27], ['RG', '66', 'Rowan', 'Ford', -1, 32],
  ['RT', '75', 'Mora', 'Roy', -1, 37], ['WR', '11', 'Vale', 'Vega', -1, 8],
  ['WR', '81', 'Okafor', 'Grant', -1, 47], ['WR', '15', 'Ito', 'Silva', -2.5, 12],
  ['TE', '87', 'Adeyemi', 'Lane', -2.5, 41],
] as const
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
  rivalSignature?: 'chip-release' | 'alert-pass' | 'cutback-run'
  offense: Team
  yard: number
  sticks: number
  down: number
  formation?: Formation
  athletes: Player[]
  energy: [{ o: number[]; d: number[] }, { o: number[]; d: number[] }]
  club?: { lineup: readonly AthleteBuild[]; orders: number[] }
}

export type Play =
  | { athlete: string; kind: 'inside' | 'sweep-left' | 'sweep-right' | 'cutback-run' | 'punt' | 'field-goal' }
  | { athlete: string; kind: 'quick-pass' | 'deep-pass' | 'play-action' | 'alert-pass'; target: string }
export type Support = {
  athlete: string
  kind: 'slant' | 'go' | 'run-block' | 'protect' | 'chip-release' | 'blitz' | 'fill' | 'cover-short' | 'cover-deep' | 'rush-kick'
}
export type Command = Play | Support

export const ACTIONS = {
  'alert-pass': { label: 'Hot read to', stamina: 11 },
  'cutback-run': { label: 'Cutback run', stamina: 8 },
  inside: { label: 'Inside handoff', stamina: 3 },
  'sweep-left': { label: 'Sweep left', stamina: 4 },
  'sweep-right': { label: 'Sweep right', stamina: 4 },
  'quick-pass': { label: 'Quick pass to', stamina: 6 },
  'deep-pass': { label: 'Deep pass to', stamina: 9 },
  'play-action': { label: 'Play-action to', stamina: 10 },
  punt: { label: 'Punt', stamina: 1 },
  'field-goal': { label: 'Attempt field goal', stamina: 1 },
  slant: { label: 'Cut on a slant', stamina: 8 },
  go: { label: 'Run a go route', stamina: 12 },
  'run-block': { label: 'Lead the run block', stamina: 8 },
  protect: { label: 'Pass protect', stamina: 8 },
  'chip-release': { label: 'Chip and release', stamina: 12 },
  blitz: { label: 'Blitz the quarterback', stamina: 12 },
  fill: { label: 'Fill the run gap', stamina: 8 },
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
    return (unit === 'o' ? OFFENSE : DEFENSE).map(([role, number, home, away, offset, lane], slot) => ({
      id: `${team}-${unit}-${slot}`, team, number, role, slot, name: team === 0 ? home : away,
      position: orient(match, clamp(match.yard + offset, -8, 108), unit === 'o' ? formationLane(match, lane) : lane),
      ...(team === 0 ? match.club?.lineup[unit === 'o' ? slot : DEFENSE_LINEUP[slot]] : undefined),
      ...(team === 1 && unit === 'o' && match.rivalSignature
        && slot === (match.rivalSignature === 'chip-release' ? 10 : match.rivalSignature === 'alert-pass' ? 0 : 1) ? { signature: match.rivalSignature } : {}),
      stamina: team === 0 && match.club ? match.energy[0].o[unit === 'o' ? slot : DEFENSE_LINEUP[slot]]
        : match.energy[team][unit][slot],
    }))
  })
  match.holder = `${match.offense}-o-0`
}

function formationLane(match: Match, lane: number) {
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

function startDrive(match: Match, team: Team, yard: number) {
  if (match.offense !== team) delete match.formation
  match.offense = team
  match.yard = clamp(yard, 1, 99)
  match.down = 1
  match.sticks = Math.min(100, match.yard + 10)
}

export function createMatch(seed: number, openingTeam: Team = 0, lineup?: readonly AthleteBuild[]): Match {
  const unit = () => Array<number>(11).fill(100)
  const match: Match = {
    rulesVersion: RULES_VERSION, randomState: seed >>> 0, seed: seed >>> 0, turn: 1,
    score: [0, 0], teams: ['Comets', 'Sentinels'], openingTeam, holder: '', athletes: [],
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
      }
    } else if (player.slot <= 6) {
      options = [{ athlete: id, kind: 'run-block' }, { athlete: id, kind: 'protect' }]
    } else {
      options = [{ athlete: id, kind: 'slant' }, { athlete: id, kind: 'go' }]
      if (player.slot === 10 && player.signature === 'chip-release') options.push({ athlete: id, kind: 'chip-release' })
    }
  } else if (player.slot < 7) {
    options = [{ athlete: id, kind: 'blitz' }, { athlete: id, kind: 'fill' }]
    if (match.down === 4) options.push({ athlete: id, kind: 'rush-kick' })
  } else {
    options = [{ athlete: id, kind: 'cover-short' }, { athlete: id, kind: 'cover-deep' }]
  }
  if (player.id === match.holder) {
    const back = findAthlete(match.athletes, `${match.offense}-o-1`)
    if (back.signature === 'cutback-run' && back.stamina >= 16) options.push({ athlete: id, kind: 'cutback-run' })
    if (player.signature === 'alert-pass') {
      for (const play of options.slice()) if (play.kind === 'quick-pass') options.push({ ...play, kind: 'alert-pass' })
    }
  }
  return options.filter(order => ACTIONS[order.kind].stamina <= player.stamina)
}

export function commandLabel(match: Match, order: Command): string {
  return 'target' in order ? `${ACTIONS[order.kind].label} ${findAthlete(match.athletes, order.target).name}`
    : ACTIONS[order.kind].label
}

export function calledPlay(match: Match, plan: readonly Command[]): Play {
  const order = plan.find(command => command.athlete === match.holder)
  // Only the quarterback can call an offensive play. The base call is an inside handoff.
  return order as Play | undefined ?? { athlete: match.holder, kind: 'inside' }
}

export function baseAssignment(match: Match, id: string) {
  const player = findAthlete(match.athletes, id)
  if (player.team !== match.offense) return { label: player.slot < 7 ? 'Hold the front' : 'Hold base coverage' }
  if (player.slot === 0) return { label: 'Call the inside handoff' }
  if (player.slot === 1) return { label: 'Take the base handoff' }
  return { label: player.slot <= 6 ? 'Block from the formation' : 'Stay available as a receiver' }
}

function laneFor(kind: Play['kind']): number {
  if (kind === 'cutback-run') return 16
  if (kind === 'sweep-left') return 10
  if (kind === 'sweep-right') return 44
  return 27
}

function routeReach(kind: Play['kind'], route: Command['kind'] | undefined, receiver: Player): number {
  const base = route === 'chip-release' ? 5 : kind === 'alert-pass' ? 5 : kind === 'deep-pass' ? (route === 'go' ? 29 : route === 'slant' ? 19 : 22)
    : kind === 'play-action' ? (route === 'slant' ? 17 : route === 'go' ? 11 : 13)
      : (route === 'slant' ? 11 : route === 'go' ? 6 : 8)
  return base + (receiver.athletics?.speed ?? 0) + (quickStep(receiver, Boolean(route)) ? 2 : 0)
}

export function commandTarget(match: Match, order: Command, plan: readonly Command[]): Point | undefined {
  if ('target' in order) {
    const receiver = findAthlete(match.athletes, order.target)
    const route = plan.find(command => command.athlete === receiver.id)?.kind
    const lane = formationLane(match, OFFENSE[receiver.slot][5])
    return orient(match, Math.min(104, match.yard + routeReach(order.kind, route, receiver)), route === 'slant' ? (lane + 27) / 2 : lane)
  }
  const player = findAthlete(match.athletes, order.athlete)
  switch (order.kind) {
    case 'inside': case 'cutback-run': case 'sweep-left': case 'sweep-right':
      return orient(match, Math.min(103, match.yard + 8), laneFor(order.kind))
    case 'chip-release':
      return orient(match, Math.min(104, match.yard + routeReach('quick-pass', order.kind, player)), formationLane(match, OFFENSE[player.slot][5]))
    case 'slant': case 'go':
      return orient(match, Math.min(104, match.yard + routeReach(order.kind === 'go' ? 'deep-pass' : 'quick-pass', order.kind, player)),
        order.kind === 'slant' ? (formationLane(match, OFFENSE[player.slot][5]) + 27) / 2 : formationLane(match, OFFENSE[player.slot][5]))
    case 'blitz': return findAthlete(match.athletes, match.holder).position
    case 'fill': return orient(match, match.yard + 2, DEFENSE[player.slot][5])
    case 'cover-short': case 'cover-deep':
      return orient(match, Math.min(106, match.yard + (order.kind === 'cover-deep' ? 25 : 8)), DEFENSE[player.slot][5])
    case 'field-goal': return orient(match, 109, 27)
    case 'punt': return orient(match, Math.min(101, match.yard + 43), 27)
    default: return undefined
  }
}

export function playEstimate(match: Match, play: Play, offense: readonly Command[], defense: readonly Command[] = []) {
  const count = (orders: readonly Command[], kind: Command['kind']) => orders.filter(order => order.kind === kind).length
  const rush = count(defense, 'blitz')
  const blocks = count(offense, 'protect')
  const chips = count(offense, 'chip-release')
  if ('target' in play) {
    const receiver = findAthlete(match.athletes, play.target)
    const passer = findAthlete(match.athletes, match.holder)
    const route = offense.find(order => order.athlete === play.target)?.kind
    const deep = play.kind === 'deep-pass'
    const hot = play.kind === 'alert-pass'
    const fake = play.kind === 'play-action'
    const runFits = fake ? count(defense, 'fill') : 0
    const deception = Math.min(runFits, 2) * 8
      + (runFits > 0 && count(offense, 'run-block') > 0 ? 5 : 0)
    const lane = formationLane(match, OFFENSE[receiver.slot][5])
    const outlet = route === 'chip-release'
    const coverage = defense.filter(order => order.kind === (!outlet && (deep || fake) ? 'cover-deep' : 'cover-short')).reduce((sum, order) => {
      const defender = findAthlete(match.athletes, order.athlete)
      const technique = defender.technique === 'read-play' ? 0.4 : 0
      return sum + (Math.abs(DEFENSE[defender.slot][5] - lane) <= 17 ? 1 : 0.5) + (defender.defense ?? 0) * 0.1 + technique
    }, 0)
    const pressure = Math.max(0, rush + (deep || fake ? 1 : hot ? -1 : 0) - blocks - chips * 0.6)
    const fit = deep ? route === 'go' : route === 'slant' || (!fake && outlet)
    const fatigue = Math.max(fatiguePenalty(receiver, 70, 0.32), fatiguePenalty(passer, 70, 0.32))
    const talent = ((passer.passing ?? 7) - 7) * 2 + ((passer.awareness ?? 7) - 7) * 1.7 + ((receiver.finishing ?? 7) - 7) * 1.5
    const matchup = (coverage > 0 && passer.technique === 'thread-pass' ? 7 : 0)
      + (coverage === 0 && receiver.technique === 'clean-look' ? 7 : 0)
    return {
      chance: Math.round(clamp((deep ? 56 : fake ? 61 : hot ? 78 : 74) + (fit ? 13 : 0) + deception - pressure * 9 - coverage * 12 - fatigue + talent + matchup
        + FORMATIONS[match.formation ?? 'balanced'].pass, 20, 94)),
      yards: routeReach(play.kind, route, receiver), sack: clamp((deep || fake ? 7 : 3) + pressure * 7 - blocks * 2, 2, 35),
      pick: clamp((deep ? 15 : fake ? 11 : 7) + coverage * 14 + pressure * 5, 4, 52),
      factors: [fit ? 'route matched' : '', blocks ? 'pass protection' : '', chips ? 'tight end chips the rush' : '', outlet ? 'short outlet' : '', match.formation ? FORMATIONS[match.formation].name + ' spacing' : '',
        runFits ? `run fake draws ${runFits} ${runFits === 1 ? 'defender' : 'defenders'}` : '', rush ? `${rush} ${rush === 1 ? 'blitzer' : 'blitzers'}` : '', coverage ? 'defender coverage' : '', fatigue > 0 ? 'fatigue' : ''].filter(Boolean),
    }
  }
  if (play.kind === 'field-goal') {
    return { chance: Math.round(clamp(96 - ((117 - match.yard) - 30) * 2.15 - count(defense, 'rush-kick') * 9, 16, 96)),
      yards: 0, sack: 0, pick: 0, factors: [] }
  }
  const runner = findAthlete(match.athletes, `${match.offense}-o-1`)
  const lane = laneFor(play.kind)
  const gap = defense.filter(order => order.kind === 'fill').reduce((sum, order) => {
    const defender = findAthlete(match.athletes, order.athlete)
    return sum + (Math.abs(DEFENSE[defender.slot][5] - lane) <= 10 ? 2.8 + (defender.defense ?? 0) * 0.3 + contactBonus(defender) * 0.6
      + (defender.technique === 'read-play' ? 0.8 : 0) : 0.6)
  }, 0)
  const lead = offense.filter(order => order.kind === 'run-block').reduce((sum, order) => {
    const blocker = findAthlete(match.athletes, order.athlete)
    return sum + (Math.abs(formationLane(match, OFFENSE[blocker.slot][5]) - lane) <= 11 ? 1.8 : 0.9)
  }, 0)
  const fatigue = fatiguePenalty(runner, 65, 0.085)
  const running = ((runner.finishing ?? 7) - 7) * 0.55 + contactBonus(runner) * 0.8
  const fit = play.kind === 'inside' ? FORMATIONS[match.formation ?? 'balanced'].run
    : play.kind === 'cutback-run' && count(defense, 'fill') > 0 && gap < 2 ? 2.5 : 0
  return { chance: 100, yards: Math.round(clamp(4 + running + fit + lead - gap - fatigue + (play.kind === 'inside' ? -rush * 0.8 : rush * 0.55), -5, 12)),
    sack: 0, pick: 0, factors: [] }
}

export function resolveTurn(match: Match, plans: Plans<Command>) {
  if (match.rulesVersion !== RULES_VERSION && match.rulesVersion !== PREVIOUS_RULES_VERSION) throw new Error('Unsupported football rules version.')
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
  const emit = (kind: EventKind, text: string, achievement?: FocusAchievement, cue?: PlayCue, outcome?: PlayOutcome) =>
    events.push({ kind, text, ...(achievement ? { achievement } : {}), ...(cue ? { cue } : {}), ...(outcome ? { outcome } : {}) })
  if (match.formation) emit('plan', `${names[attack]} line up in ${FORMATIONS[match.formation].name}.`)
  if (!plans[attack].some(order => order.athlete === match.holder)) {
    emit('plan', `${names[attack]} snap their base inside handoff.`)
  }
  const quarterback = findAthlete(match.athletes, match.holder)
  const at = (yards: number, lane = 27) => orient(match, clamp(match.yard + yards, -5, 105), lane)
  const forward = direction(match, attack)
  const runningBack = findAthlete(match.athletes, `${attack}-o-1`)
  const assignments = plans.flat().filter(order => order.athlete !== match.holder).flatMap(order => {
    const player = findAthlete(match.athletes, order.athlete)
    const target = commandTarget(match, order, plans[player.team])
    const to = target ?? (order.kind === 'protect' || order.kind === 'run-block'
      ? { x: fieldLines(match).scrimmage + forward * (order.kind === 'run-block' ? 3 : 0), y: player.position.y } : undefined)
    return to ? [{ athlete: player.id, from: player.position, to, order: order.kind }] : []
  })
  if (assignments.length || play.kind === 'play-action') {
    const text = play.kind === 'play-action' ? 'Run fake and called routes' : 'Called routes and assignments'
    emit('movement', text, undefined, { type: 'snap', from: quarterback.position,
      ...(play.kind === 'play-action' ? { fakeTo: runningBack.position } : {}), assignments })
  }
  const orders = new Map(plans.flat().map(order => [order.athlete, order]))
  for (const player of match.athletes) {
    const order = orders.get(player.id)
    const unit = player.team === attack ? 'o' : 'd'
    const carryCost = unit === 'o' && player.slot === 1 && ['inside', 'sweep-left', 'sweep-right', 'cutback-run'].includes(play.kind)
      ? play.kind === 'cutback-run' ? 15 : 8 : 0
    const recovery = (player.technique === 'second-wind' ? 7 : 4) + recoveryBonus(player)
    const cost = (order ? ACTIONS[order.kind].stamina : -recovery) + carryCost
    const stamina = clamp(player.stamina - cost, 0, 100)
    if (player.team === 0 && next.club) {
      const slot = unit === 'o' ? player.slot : DEFENSE_LINEUP[player.slot]
      next.energy[0].o[slot] = stamina
      if (order) next.club.orders[slot] += 1
    } else {
      next.energy[player.team][unit][player.slot] = stamina
    }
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
  function advance(yards: number, ballCarrier?: Player) {
    const spot = match.yard + yards
    if (spot >= 100) {
      next.score[attack] += 7
      emit('score', `Touchdown, ${names[attack]}! Seven points including the extra point.`, undefined, undefined,
        ballCarrier ? { type: 'shot', actor: matchActor(ballCarrier), source: play.kind, chance: estimate.chance, points: 7, scored: true } : undefined)
      giveBall(25)
    } else if (spot <= 0) {
      next.score[defending] += 2
      emit('score', `Safety. ${names[defending]} score two and get the ball.`)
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
      emit('score', `${names[attack]} make a ${distance}-yard field goal (${estimate.chance}% make chance).`,
        undefined, { type: 'ball', action: 'kick', from: quarterback.position, to: at(105 - match.yard) })
      giveBall(25)
    } else {
      emit('turnover', `${names[attack]} miss a ${distance}-yard field goal (${estimate.chance}% make chance).`,
        undefined, { type: 'ball', action: 'kick', from: quarterback.position, to: at(105 - match.yard, 16) })
      giveBall(Math.max(20, 107 - match.yard))
    }
  } else if ('target' in play) {
    const receiver = findAthlete(match.athletes, play.target)
    const lane = forward === 1 ? receiver.position.y : FIELD.height - receiver.position.y
    const factors = match.rulesVersion !== PREVIOUS_RULES_VERSION && estimate.factors.length
      ? ` · ${estimate.factors.join(', ')}` : ''
    const completion = `${estimate.chance}% catch chance${factors}`
    if (play.kind === 'play-action') emit('ball', `${quarterback.name} fakes the handoff and looks for ${receiver.name} behind the run defense.`)
    if (roll() < estimate.sack) {
      const yards = 4 + Math.floor(roll() * 0.05)
      const pressure = match.rulesVersion !== PREVIOUS_RULES_VERSION ? ` (${estimate.sack}% sack chance${factors})` : ''
      const blitzer = plans[defending].find(order => order.kind === 'blitz')
      emit('ball', `${quarterback.name} is sacked for a loss of ${yards} yards${pressure}.`,
        blitzer ? focusAchievement('blitz-sack', findAthlete(match.athletes, blitzer.athlete)) : undefined,
        { type: 'ball', action: 'carry', from: quarterback.position, to: at(-yards), holder: quarterback.id }, blitzer ? { type: 'stop', actor: matchActor(findAthlete(match.athletes, blitzer.athlete)) } : undefined)
      advance(-yards)
    } else if (roll() < estimate.chance) {
      const yards = Math.min(100 - match.yard, Math.max(1, estimate.yards + Math.floor(roll() * 0.07) - 3))
      const spot = match.yard + yards
      emit('ball', `${quarterback.name} finds ${receiver.name} for ${yards} yards (${completion}).`,
        play.kind === 'play-action' && (spot >= match.sticks || spot >= 100)
          ? focusAchievement('fake-conversion', quarterback) : undefined,
        { type: 'ball', action: 'pass', from: quarterback.position, to: at(yards, lane), holder: receiver.id }, { type: 'delivery', actor: matchActor(quarterback), receiver: matchActor(receiver),
          action: play.kind, chance: estimate.chance, completed: true, progression: yards })
      advance(yards, receiver)
    } else if (roll() < estimate.pick) {
      const spot = Math.min(100, match.yard + estimate.yards)
      emit('turnover', `${names[defending]} intercept the pass intended for ${receiver.name}.`,
        undefined, { type: 'ball', action: 'interception', from: quarterback.position, to: at(spot - match.yard, lane) })
      giveBall(spot === 100 ? 20 : 100 - spot + Math.floor(roll() * 0.12))
    } else {
      emit('ball', `${quarterback.name} throws incomplete to ${receiver.name} (${completion}).`,
        undefined, { type: 'ball', action: 'pass', from: quarterback.position, to: at(estimate.yards, lane) })
      advance(0)
    }
  } else {
    const runner = runningBack
    const yards = estimate.yards + Math.floor(roll() * 0.07) - 3
    const gain = yards < 0 ? `loses ${-yards}` : `gains ${Math.min(100 - match.yard, yards)}`
    const lane = laneFor(play.kind)
    emit('ball', `${runner.name} ${gain} yards on the ${play.kind === 'inside' ? 'inside handoff' : play.kind.replace('-', ' ')}.`,
      undefined, { type: 'ball', action: 'carry', from: quarterback.position, via: runner.position, to: at(yards, lane), holder: runner.id })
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
  return { match: next, events }
}
