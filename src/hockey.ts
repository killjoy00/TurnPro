import { logMasteryOrder, masteryLabel, masteryOrder, signatureOrderCost } from './athlete-abilities.ts'
import { rivalAttributes, type RivalMatchLineups } from './rival-rosters.ts'
import { creditStat, recordRivalStats } from './match-stats.ts'
import { creditPlay } from './career-contributions.ts'
import { callPlayRefund, combinationBonus, COVER_PRESS_BONUS } from './team-play.ts'
import { focusAchievement, type FocusAchievement } from './match-focus.ts'
import { hasSignatureMove, LANE_REACTION_COST } from './athlete-abilities.ts'
import { closeDownBonus, contactBonus, holdGroundBonus, secondEffortRefund, fatiguePenalty, logAcceleration, movementMultiplier, recoveryBonus, type AttackingMovement } from './athletics.ts'
import { clamp, closestPointOnSegment, distance, distanceToSegment, seededRandom, stepToward, type Point } from './math.ts'
import {
  COMMAND_LIMIT, TEMPO_CONTROL_REFUND, finalScore, findAthlete, otherTeam, revealPlans, resolvedMoves, teamNames, validatePlans,
  type Appearance, type AthleteBuild, type AthleteSnapshot, type EventKind, type MatchSnapshot, type Plans, type PlayCue, type Team, type TurnEvent,
} from './match.ts'

export const RINK = { width: 100, height: 48 }
export const PERIOD_TURNS = 6
export const TURN_LIMIT = PERIOD_TURNS * 3
export const RULES_VERSION = 1
const MID = RINK.height / 2
const LANES = ['Left wing', 'Middle', 'Right wing'] as const
const LINE = [
  ['C', 47, 24], ['LW', 47, 10], ['RW', 47, 38], ['LD', 33, 15], ['RD', 33, 33],
] as const

export const ATTACK_SHAPES = {
  balanced: { name: 'Balanced', detail: 'Skaters keep their usual support lanes.' },
  crease: { name: 'Crash the crease', detail: 'A forward goes net-front once you enter the attacking zone. A clear shooting lane can gain a partial screen, with one fewer outlet.' },
  cycle: { name: 'Puck support', detail: 'Wings come closer and defenders trail the puck for shorter passes.' },
  stretch: { name: 'Stretch the rink', detail: 'Wings spread toward the boards and push up for longer outlets.' },
} as const
export const DEFENSE_SHAPES = {
  balanced: { name: 'Balanced', detail: 'Skaters cover their usual lanes.' },
  trap: { name: 'Neutral-zone trap', detail: 'One forward angles the carrier toward the boards while the rest block the middle. Wide passes and quick regroups can escape.' },
  forecheck: { name: 'High forecheck', detail: 'Forwards step up to challenge the breakout. Space opens behind them.' },
  slot: { name: 'Protect the slot', detail: 'Skaters drop and narrow around the middle. The boards are easier to use.' },
} as const

export interface HockeyTactics {
  attack: keyof typeof ATTACK_SHAPES
  defense: keyof typeof DEFENSE_SHAPES
}

export function isHockeyTactics(value: unknown): value is HockeyTactics {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).length === 2
    && 'attack' in value && typeof value.attack === 'string' && Object.hasOwn(ATTACK_SHAPES, value.attack)
    && 'defense' in value && typeof value.defense === 'string' && Object.hasOwn(DEFENSE_SHAPES, value.defense)
}

const NAMES = [
  [
    ['Reed', 'Vale', 'Okafor', 'Blake', 'Diaz'],
    ['Rowan', 'Santos', 'Ito', 'Chen', 'Mora'],
  ],
  [
    ['Quinn', 'Park', 'Grant', 'Silva', 'Wells'],
    ['James', 'Vega', 'Ford', 'Roy', 'Lane'],
  ],
] as const

export const RIVAL_SIGNATURE_SLOTS = { 'walk-point': 3, 'backdoor-tip': 1, 'read-the-boards': 4 } as const
export type RivalSignature = keyof typeof RIVAL_SIGNATURE_SLOTS

type Line = 0 | 1

interface Skater extends AthleteSnapshot {
  slot: number
  speed: number
  passing: number
  finishing: number
  keeping?: number
}

export interface Match extends MatchSnapshot {
  rulesVersion: number
  randomState: number
  openingTeam: Team
  athletes: Skater[]
  homeTactics?: HockeyTactics
  lineChangePending?: true
  awaySignature?: RivalSignature
  lines: [Line, Line]
  bench: [[number[], number[]], [number[], number[]]]
  club?: { lineup: readonly AthleteBuild[]; orders: number[]; played: boolean[] }
  rivalLineups?: RivalMatchLineups
}

export type Command =
  | { athlete: string; kind: 'carry' | 'shoot' | 'screen' | 'one-timer' | 'backdoor-tip' | 'back-post-run' | 'cover-back-post' | 'forecheck' | 'guard' | 'change' | 'schedule-change' | 'cancel-change' | 'show-outlet' | 'edge-burst' | 'wall-flash' }
  | { athlete: string; kind: 'pass'; target: string }
  | { athlete: string; kind: 'wall-outlet'; target: string }
  | { athlete: string; kind: 'skate'; target: number }
  | { athlete: string; kind: 'walk-point'; target: 0 | 1 }

export const ACTIONS = {
  carry: { label: 'Skate with the puck', stamina: 15 },
  shoot: { label: 'Wrist shot', stamina: 11 },
  'walk-point': { label: 'Walk the point', stamina: 17 },
  screen: { label: 'Screen the goalie', stamina: 10 },
  'back-post-run': { label: 'Attack the back post', stamina: 15 },
  'cover-back-post': { label: 'Cover the back post', stamina: 9 },
  'backdoor-tip': { label: 'Arrive at the back post', stamina: 18 },
  'one-timer': { label: 'Ready one-timer', stamina: 12 },
  forecheck: { label: 'Forecheck', stamina: 13 },
  guard: { label: 'Guard the slot', stamina: 7 },
  change: { label: 'Call line change', stamina: 0 },
  'schedule-change': { label: 'Schedule line change', stamina: 0 },
  'cancel-change': { label: 'Cancel scheduled change', stamina: 0 },
  pass: { label: 'Pass to', stamina: 7 },
  'wall-outlet': { label: 'Bank outlet to', stamina: 10 },
  'show-outlet': { label: 'Show at the boards', stamina: 8 },
  'edge-burst': { label: 'Burst to the back post', stamina: 17 },
  'wall-flash': { label: 'Flash to the wall', stamina: 11 },
  skate: { label: 'Skate to', stamina: 10 },
} satisfies Record<Command['kind'], { label: string; stamina: number }>

export function period(match: Match): number {
  return Math.min(3, Math.floor((match.turn - 1) / PERIOD_TURNS) + 1)
}

export function direction(match: Match, team: Team): 1 | -1 {
  return team === (period(match) - 1) % 2 ? 1 : -1
}

function orient(match: Match, team: Team, { x, y }: Point): Point {
  return direction(match, team) === 1 ? { x, y } : { x: RINK.width - x, y: RINK.height - y }
}

function attackGoal(match: Match, team: Team): Point {
  return orient(match, team, { x: 95, y: MID })
}

function depth(match: Match, team: Team, point: Point): number {
  return orient(match, team, point).x
}

export function athleteById(match: Match, id: string): Skater {
  return findAthlete(match.athletes, id)
}

function bySlot(match: Match, team: Team, slot: number): Skater {
  return athleteById(match, `${team}-${slot}`)
}

function makeSkater(match: Match, team: Team, slot: number, position: Point): Skater {
  const line = match.lines[team]
  const rival = match.rivalLineups?.[team]?.[line * 5 + slot]
  const signature = !rival && team === 1 && line === 0 && match.awaySignature
    && RIVAL_SIGNATURE_SLOTS[match.awaySignature] === slot ? match.awaySignature : undefined
  return {
    id: `${team}-${slot}`, team, slot, position, role: LINE[slot][0],
    name: NAMES[team][line][slot], number: String(10 + line * 20 + slot),
    speed: slot < 3 ? 9 - line : 7 + line,
    passing: slot === 0 ? 9 - line : 7, finishing: slot < 3 ? 8 - line : 6,
    ...(team === 0 ? match.club?.lineup[line * 5 + slot] : signature ? { signature } : undefined),
    ...(rival ? rivalAttributes(rival) : {}),
    stamina: match.bench[team][line][slot],
  }
}

function faceoff(match: Match, team: Team) {
  for (const athlete of match.athletes) {
    const position = athlete.slot === 5 ? { x: 7, y: MID }
      : { x: LINE[athlete.slot][1], y: LINE[athlete.slot][2] }
    athlete.position = orient(match, athlete.team, position)
  }
  const centre = bySlot(match, team, 0)
  centre.position = { x: RINK.width / 2, y: MID }
  match.holder = centre.id
}

export function createMatch(seed: number, openingTeam: Team = 0, lineup?: readonly AthleteBuild[], awaySignature?: RivalSignature,
  rivalLineups?: RivalMatchLineups, homeLine: Team = 0,
): Match {
  const line = () => Array<number>(5).fill(100)
  const match: Match = {
    rulesVersion: RULES_VERSION, seed: seed >>> 0, randomState: seed >>> 0, openingTeam,
    turn: 1, holder: '', score: [0, 0], teams: ['Comets', 'Frost'],
    ...(awaySignature ? { awaySignature } : {}),
    ...(rivalLineups ? { rivalLineups } : {}),
    lines: [homeLine, 0], bench: [[line(), line()], [line(), line()]], athletes: [],
  }
  if (lineup) {
    match.club = { lineup, orders: Array<number>(11).fill(0), played: Array<boolean>(11).fill(false) }
    match.bench[0] = [lineup.slice(0, 5).map(player => player.stamina), lineup.slice(5, 10).map(player => player.stamina)]
  }
  for (const team of [0, 1] as const) {
    for (let slot = 0; slot < 5; slot++) match.athletes.push(makeSkater(match, team, slot, { x: 0, y: 0 }))
    const rival = rivalLineups?.[team]?.[10]
    match.athletes.push({
      id: `${team}-5`, team, slot: 5, role: 'GK', name: team === 0 ? 'Shaw' : 'Hart',
      number: '01', position: { x: 0, y: MID }, stamina: 100, speed: 5, passing: 6, finishing: 0,
      ...(team === 0 ? lineup?.[10] : undefined),
      ...(rival ? rivalAttributes(rival) : {}),
    })
  }
  faceoff(match, openingTeam)
  return match
}

export function clubAppearances(match: Match): Appearance[] {
  const club = match.club
  if (!club) return []
  return club.played.flatMap((played, index) => {
    if (!played) return []
    const slot = index === 10 ? 5 : index % 5
    const line = index < 5 ? 0 : 1
    const stamina = slot === 5 || line === match.lines[0] ? bySlot(match, 0, slot).stamina : match.bench[0][line][slot]
    return [{ slot: index, stamina, orders: club.orders[index] }]
  })
}

export function createRushPractice(): Match {
  const match = createMatch(2)
  bySlot(match, 0, 0).position = { x: 75, y: 16 }
  bySlot(match, 0, 1).position = { x: 82, y: 12 }
  bySlot(match, 0, 2).position = { x: 84, y: 25 }
  bySlot(match, 1, 3).position = { x: 83, y: 22 }
  bySlot(match, 1, 4).position = { x: 80, y: 32 }
  return match
}

export function createBreakoutPractice(): Match {
  const match = createMatch(0)
  match.holder = '0-3'
  bySlot(match, 0, 3).position = { x: 22, y: 12 }
  bySlot(match, 0, 1).position = { x: 39, y: 12 }
  bySlot(match, 1, 0).position = { x: 28, y: 11 }
  bySlot(match, 1, 2).position = { x: 33, y: 15 }
  return match
}

export function createBackPostPractice(): Match {
  const match = createRushPractice()
  bySlot(match, 0, 2).position = { x: 83, y: 35 }
  bySlot(match, 0, 1).position = { x: 78, y: 8 }
  bySlot(match, 1, 4).position = { x: 83, y: 40 }
  return match
}

export function finished(match: Match): boolean {
  return match.turn > TURN_LIMIT
}

export function currentTactics(match: Match): HockeyTactics {
  return match.homeTactics ?? { attack: 'balanced', defense: 'balanced' }
}

export function setTactics(match: Match, value: unknown): Match {
  if (finished(match) || !isHockeyTactics(value)) throw new Error('Choose valid team tactics during a hockey match.')
  return { ...match, homeTactics: { attack: value.attack, defense: value.defense } }
}

export function lineupLines(match: Match, team: Team = 0) {
  return ([0, 1] as const).map(line => ({
    number: line + 1,
    active: match.lines[team] === line,
    skaters: LINE.map(([role], slot) => {
      if (match.lines[team] === line) {
        const { name, stamina, signature } = bySlot(match, team, slot)
        return { role, name, stamina, signature }
      }
      const index = line * 5 + slot
      const reserve = match.rivalLineups?.[team]?.[index] ?? (team === 0 ? match.club?.lineup[index] : undefined)
      return { role, name: reserve?.name ?? NAMES[team][line][slot], signature: reserve?.signature,
        stamina: match.bench[team][line][slot] }
    }),
  }))
}

function opponents(match: Match, team: Team): Skater[] {
  return match.athletes.filter(player => player.team !== team)
}

function nearby(match: Match, player: Skater, radius: number): Skater[] {
  return opponents(match, player.team).filter(other => distance(player.position, other.position) <= radius)
    .sort((a, b) => distance(a.position, player.position) - distance(b.position, player.position))
}

export const postRun = (kind: Command['kind'] | undefined) => kind === 'back-post-run' || kind === 'edge-burst'
const boardRun = (kind: Command['kind'] | undefined) => kind === 'show-outlet' || kind === 'wall-flash'

export function weakSideWinger(match: Match, burst = false): Skater | undefined {
  const puck = athleteById(match, match.holder)
  const spot = orient(match, puck.team, puck.position)
  if (puck.slot === 5 || spot.x < 65 || Math.abs(spot.y - MID) < 6) return
  const winger = bySlot(match, puck.team, spot.y < MID ? 2 : 1)
  if (winger.id === puck.id || burst && (winger.stamina < signatureOrderCost(winger, { athlete: winger.id, kind: 'edge-burst' }, ACTIONS['edge-burst'].stamina)
    || !hasSignatureMove(winger, 'edge-work', 'primary'))) return
  const wingSpot = orient(match, winger.team, winger.position)
  const post = backPost(match, puck)
  if ((wingSpot.y - MID) * (spot.y - MID) < 0
    && distance(winger.position, post) <= orderedRange(winger, { athlete: winger.id, kind: burst ? 'edge-burst' : 'back-post-run' }) + 1.5) return winger
}

export function legalCommands(match: Match, id: string): Command[] {
  if (finished(match)) return []
  const player = athleteById(match, id)
  const holder = athleteById(match, match.holder)
  const options: Command[] = []
  if (holder.id === id) {
    if (player.slot < 5) {
      if (depth(match, player.team, player.position) < 91) options.push({ athlete: id, kind: 'carry' })
      if (distance(player.position, attackGoal(match, player.team)) <= 35) options.push({ athlete: id, kind: 'shoot' })
      const zone = depth(match, player.team, player.position)
      if (player.signature === 'walk-point' && zone >= 60 && zone <= 80) {
        for (const target of [0, 1] as const) {
          const arrival = pointShotPosition(match, player, target)
          if (distance(player.position, arrival) >= 3 && distance(arrival, attackGoal(match, player.team)) <= 35) {
            options.push({ athlete: id, kind: 'walk-point', target })
          }
        }
      }
    }
    for (const teammate of match.athletes) {
      if (teammate.id === id || teammate.team !== player.team || teammate.slot >= 5) continue
      if (distance(teammate.position, player.position) <= 37) options.push({ athlete: id, kind: 'pass', target: teammate.id })
      const side = player.position.y - MID
      const wing = teammate.position.y - MID
      if (depth(match, player.team, player.position) <= 34 && teammate.slot < 3 && Math.abs(wing) >= 9
        && side * wing > 0 && depth(match, player.team, teammate.position) <= 57) {
        options.push({ athlete: id, kind: 'wall-outlet', target: teammate.id })
      }
    }
  } else if (player.slot === 5) {
    options.push({ athlete: id, kind: 'change' })
    if (player.team === 0) options.push({ athlete: id, kind: match.lineChangePending ? 'cancel-change' : 'schedule-change' })
  } else if (player.team === holder.team) {
    if (player.slot < 3 && depth(match, player.team, holder.position) <= 34
      && distance(player.position, outletTarget(match, player)) >= 4) {
      options.push({ athlete: id, kind: 'show-outlet' })
      if (hasSignatureMove(player, 'edge-work', 'alternate')) options.push({ athlete: id, kind: 'wall-flash' })
    }
    for (let lane = 0; lane < LANES.length; lane++) options.push({ athlete: id, kind: 'skate', target: lane })
    if (depth(match, player.team, player.position) >= 64) options.push({ athlete: id, kind: 'screen' })
    if (distance(player.position, attackGoal(match, player.team)) <= 35) options.push({ athlete: id, kind: 'one-timer' })
    if (weakSideWinger(match)?.id === player.id) options.push({ athlete: id, kind: 'back-post-run' })
    if (weakSideWinger(match, true)?.id === player.id) options.push({ athlete: id, kind: 'edge-burst' })
    if (player.signature === 'backdoor-tip' && distance(player.position, backPost(match, holder)) <= movementRange(player, true, 'route')) {
      options.push({ athlete: id, kind: 'backdoor-tip' })
    }
  } else {
    if (distance(player.position, holder.position) <= 34) options.push({ athlete: id, kind: 'forecheck' })
    options.push({ athlete: id, kind: 'guard' })
    if ((weakSideWinger(match) || weakSideWinger(match, true)) && distance(player.position, backPost(match, holder)) <= orderedRange(player, { athlete: id, kind: 'cover-back-post' }) + 3) {
      options.push({ athlete: id, kind: 'cover-back-post' })
    }
  }
  return options.filter(order => signatureOrderCost(player, order, ACTIONS[order.kind].stamina) <= player.stamina)
}

export function commandLabel(match: Match, order: Command): string {
  if (order.kind === 'pass' || order.kind === 'wall-outlet') return `${ACTIONS[order.kind].label} ${athleteById(match, order.target).name}`
  if (order.kind === 'walk-point') return `Walk the point ${order.target === 0 ? 'left' : 'right'} and shoot`
  if (order.kind === 'skate') return `Skate to ${LANES[order.target].toLowerCase()}`
  if (order.kind === 'change') return `Call line change to line ${2 - match.lines[athleteById(match, order.athlete).team]}`
  return masteryLabel(athleteById(match, order.athlete), order.kind, ACTIONS[order.kind].label)
}

export function reserveStamina(match: Match, team: Team): number {
  const line = match.bench[team][otherTeam(match.lines[team])]
  return Math.round(line.reduce((sum, stamina) => sum + stamina, 0) / line.length)
}

function outletTarget(match: Match, athlete: Skater, flash = false): Point {
  const spot = orient(match, athlete.team, athlete.position)
  return orient(match, athlete.team, { x: Math.min(57, spot.x + (flash ? 13 : 8)), y: spot.y < MID ? 4 : RINK.height - 4 })
}

function pointShotPosition(match: Match, athlete: Skater, lane: 0 | 1): Point {
  const x = Math.min(81, depth(match, athlete.team, athlete.position) + 4)
  const target = orient(match, athlete.team, { x, y: MID + (lane === 0 ? -12 : 12) })
  return stepToward(athlete.position, target, movementRange(athlete, true))
}

function backPost(match: Match, holder: Skater): Point {
  const side = orient(match, holder.team, holder.position).y <= MID ? 1 : -1
  return orient(match, holder.team, { x: 93, y: MID + side * 5 })
}

export function commandTarget(match: Match, order: Command): Point | undefined {
  const athlete = athleteById(match, order.athlete)
  const holder = athleteById(match, match.holder)
  switch (order.kind) {
    case 'pass': return athleteById(match, order.target).position
    case 'wall-outlet': return bankPoint(athlete.position, athleteById(match, order.target).position)
    case 'wall-flash':
    case 'show-outlet': return outletTarget(match, athlete, order.kind === 'wall-flash')
    case 'backdoor-tip':
    case 'edge-burst':
    case 'back-post-run': return backPost(match, holder)
    case 'cover-back-post': return stepToward(backPost(match, holder), holder.position, 1)
    case 'walk-point': return pointShotPosition(match, athlete, order.target)
    case 'skate': return orient(match, athlete.team, { x: Math.min(93, depth(match, athlete.team, athlete.position) + 19),
      y: [7, MID, 41][order.target] })
    case 'forecheck': return stepToward(holder.position, athlete.position, 2)
    case 'guard': return stepToward(attackGoal(match, otherTeam(athlete.team)), holder.position, 11)
    case 'carry': return orient(match, athlete.team, { x: 93, y: (orient(match, athlete.team, athlete.position).y + MID) / 2 })
    case 'screen': return orient(match, athlete.team, { x: 87, y: MID })
    case 'shoot': return attackGoal(match, athlete.team)
    default: return undefined
  }
}

function creaseForward(match: Match, holder: Skater): Skater | undefined {
  if (holder.team !== 0 || match.homeTactics?.attack !== 'crease' || depth(match, 0, holder.position) < 63) return
  const goal = attackGoal(match, 0)
  const readiness = (player: Skater) => contactBonus(player) * 2 + (player.contact ?? 0) + player.stamina * .06
    - distance(player.position, goal) * .25
  return match.athletes.filter(player => player.team === 0 && player.slot < 3 && player.id !== holder.id)
    .sort((a, b) => readiness(b) - readiness(a))[0]
}

function trapForward(match: Match, holder: Skater): Skater | undefined {
  if (holder.team !== 1 || match.homeTactics?.defense !== 'trap' || Math.abs(holder.position.x - 50) > 23) return
  const cover = (player: Skater) => (player.defense ?? 0) * 1.2 + (player.awareness ?? 7) * .3 + player.stamina * .04
    - distance(player.position, holder.position) * .4
  return match.athletes.filter(player => player.team === 0 && player.slot < 3).sort((a, b) => cover(b) - cover(a))[0]
}

function assignment(match: Match, athlete: Skater, holder: Skater): Point {
  if (athlete.slot === 5) {
    const own = attackGoal(match, otherTeam(athlete.team))
    return { x: own.x + 2 * direction(match, athlete.team), y: MID + clamp((holder.position.y - MID) * 0.2, -4, 4) }
  }
  const [, x, y] = LINE[athlete.slot]
  const attacking = athlete.team === holder.team
  const tactics = athlete.team === 0 ? match.homeTactics : undefined
  if (tactics?.attack === 'crease' && creaseForward(match, holder)?.id === athlete.id) {
    const goal = attackGoal(match, 0)
    const y = clamp(MID + (holder.position.y - MID) * .12, MID - 3, MID + 3)
    return { x: goal.x - 6 * direction(match, 0), y }
  }
  if (tactics?.defense === 'trap' && holder.team === 1) {
    const anchor = trapForward(match, holder)
    if (anchor?.id === athlete.id) return { x: holder.position.x - 6 * direction(match, 0),
      y: MID + (holder.position.y - MID) * .61 }
    if (anchor) return orient(match, 0, { x: athlete.slot < 3 ? 43 : 30, y: MID + (y - MID) * .57 })
  }
  let advance = attacking ? 12 : 0
  let width = 1
  if (attacking && tactics?.attack === 'cycle') {
    advance -= 5
    width = 0.72
  } else if (attacking && tactics?.attack === 'stretch') {
    advance += athlete.slot < 3 ? 8 : 0
    width = athlete.slot < 3 ? 1.42 : 1
  } else if (!attacking && tactics?.defense === 'forecheck') {
    advance += athlete.slot < 3 ? 11 : 2
  } else if (!attacking && tactics?.defense === 'slot') {
    advance -= 8
    width = 0.6
  }
  const base = orient(match, athlete.team, { x: x + advance, y: MID + (y - MID) * width })
  return { x: clamp(base.x + (holder.position.x - 50) * 0.48, 4, 96), y: base.y }
}

export function shotEstimate(match: Match, player: Skater, screened: boolean | 'partial' = false, oneTimer = false) {
  const goal = attackGoal(match, player.team)
  const range = distance(player.position, goal)
  const pressure = nearby(match, player, 5).filter(defender => defender.slot !== 5).length
  const keeper = bySlot(match, otherTeam(player.team), 5)
  const mastery = pressure === 0 && masteryOrder(player, 'shoot')?.signature === 'sniper-instinct' ? 7 : 0
  const onTarget = clamp(92 - range * 1.4 - pressure * 9 + (player.finishing - 6) * 4
    - fatiguePenalty(player, 70, 0.25) + (pressure === 0 && player.technique === 'clean-look' ? 8 : 0) + mastery, 15, 94)
  const save = clamp(58 + range * 0.37 - Math.abs(keeper.position.y - MID) - (screened === 'partial' ? 11 : screened ? 23 : 0)
    - (oneTimer ? 15 : 0) + ((keeper.keeping ?? 8) - 8) * 3 + (keeper.technique === 'read-play' ? 8 : 0), 25, 90)
  return { range, pressure, onTarget, save, goal: Math.round(onTarget * (100 - save) / 100) }
}

function movementRange(player: Skater, ordered = false, movement?: AttackingMovement, drilled = false) {
  return (8 + player.speed) * (0.67 + player.stamina * 0.0033) * movementMultiplier(player, ordered, movement, drilled)
}

function attackingMovement(order: Command | undefined): AttackingMovement | undefined {
  if (order?.kind === 'carry') return 'carry'
  if (order?.kind === 'skate' || boardRun(order?.kind) || order?.kind === 'backdoor-tip' || postRun(order?.kind)) return 'route'
}

function orderedRange(player: Skater, order?: Command) {
  const base = movementRange(player, Boolean(order), attackingMovement(order), order?.kind === 'skate' && order.target !== 1)
  return base + (order?.kind === 'edge-burst' ? 5 : order?.kind === 'wall-flash' ? 4 : masteryOrder(player, order?.kind) ? 5 : 0)
}

export function previewSkating(match: Match, order: Command): Point | undefined {
  if (order.kind !== 'carry' && order.kind !== 'skate' && !boardRun(order.kind)
    && !postRun(order.kind) && order.kind !== 'cover-back-post'
    && order.kind !== 'screen' && order.kind !== 'guard' && order.kind !== 'forecheck') return
  const athlete = athleteById(match, order.athlete)
  return stepToward(athlete.position, commandTarget(match, order)!, orderedRange(athlete, order))
}

export function baseAssignment(match: Match, id: string) {
  const player = athleteById(match, id)
  const holder = athleteById(match, match.holder)
  if (player.id === holder.id) return { label: 'Hold the puck' }
  const attacking = player.team === holder.team
  const tactics = player.team === 0 ? currentTactics(match) : undefined
  const screen = attacking && tactics?.attack === 'crease' && creaseForward(match, holder)?.id === id
  const trap = !attacking && tactics?.defense === 'trap' ? trapForward(match, holder) : undefined
  const label = screen ? 'Go net-front' : trap?.id === id ? 'Angle the puck toward the boards'
    : trap && player.slot < 5 ? 'Take away the middle' : player.slot === 5 ? 'Track the puck in goal'
    : attacking ? (tactics && tactics.attack !== 'balanced' ? ATTACK_SHAPES[tactics.attack].name : 'Support the puck carrier')
    : tactics && tactics.defense !== 'balanced' ? DEFENSE_SHAPES[tactics.defense].name : 'Keep defensive shape'
  return {
    label,
    target: stepToward(player.position, assignment(match, player, holder), movementRange(player) * 0.4),
  }
}

function screensGoal(match: Match, shooter: Skater, position: Point) {
  return distance(position, attackGoal(match, shooter.team)) <= 11 && distance(position, shooter.position) > 2
}

function projectedSkater(match: Match, player: Skater, holder: Skater, order?: Command): Point {
  const target = order && commandTarget(match, order)
  const passing = order?.kind === 'pass' || order?.kind === 'wall-outlet'
  const holding = order?.kind === 'shoot' || passing || order?.kind === 'one-timer' || player.id === holder.id
  return target && !passing && order?.kind !== 'shoot' ? stepToward(player.position, target, orderedRange(player, order))
    : holding ? player.position : stepToward(player.position, assignment(match, player, holder), orderedRange(player, order) * .4)
}

function partialScreen(match: Match, shooter: Skater, candidate: string | undefined, orders: ReadonlyMap<string, Command>) {
  if (!candidate || candidate === shooter.id || orders.has(candidate)) return
  const skater = athleteById(match, candidate)
  const goal = attackGoal(match, shooter.team)
  if (!screensGoal(match, shooter, skater.position) || distanceToSegment(skater.position, shooter.position, goal) > 2.6) return
  const cleared = opponents(match, shooter.team).some(defender => defender.slot < 5 && distance(defender.position, skater.position) <= 2.4
    && (defender.defense ?? 0) + contactBonus(defender) >= (skater.defense ?? 0) + contactBonus(skater))
  return cleared ? undefined : skater
}

export function forecastShot(match: Match, command: Command, plan: readonly Command[]) {
  const holder = athleteById(match, match.holder)
  const orders = new Map(plan.concat(command).map(order => [order.athlete, order]))
  const projected = { ...match, athletes: match.athletes.map(player => ({ ...player,
    position: projectedSkater(match, player, holder, orders.get(player.id)),
  })) }
  const shooter = athleteById(projected, command.athlete)
  const deliberate = projected.athletes.find(player => player.team === shooter.team && orders.get(player.id)?.kind === 'screen'
    && screensGoal(projected, shooter, player.position))
  const partial = deliberate ? undefined : partialScreen(projected, shooter, creaseForward(match, holder)?.id, orders)
  const oneTimer = command.kind === 'one-timer' || command.kind === 'backdoor-tip' || postRun(command.kind)
  const pass = orders.get(holder.id)
  const receivingPass = pass && (pass.kind === 'pass' || pass.kind === 'wall-outlet') && pass.target === shooter.id
  const atPost = !postRun(command.kind) && command.kind !== 'backdoor-tip' || distance(shooter.position, backPost(match, holder)) <= 2
  return { ...shotEstimate(projected, shooter, partial ? 'partial' : Boolean(deliberate), oneTimer),
    screen: (deliberate ?? partial)?.name, partial: Boolean(partial), receivingPass, atPost }
}

export function forecastDelivery(match: Match, order: Extract<Command, { kind: 'pass' | 'wall-outlet' }>, plan: readonly Command[]) {
  const passer = athleteById(match, order.athlete)
  const orders = new Map(plan.concat(order).map(command => [command.athlete, command]))
  const projected = { ...match, athletes: match.athletes.map(player => ({ ...player,
    position: projectedSkater(match, player, passer, orders.get(player.id)),
  })) }
  const receiver = athleteById(projected, order.target)
  const banked = order.kind === 'wall-outlet'
  const from = athleteById(match, receiver.id).position
  const matched = banked && boardRun(orders.get(receiver.id)?.kind) && distance(from, receiver.position) >= 3
  const reader = banked ? boardReader(projected, passer, receiver, new Set(orders.keys())) : undefined
  if (reader) reader.athlete.position = reader.point
  const bank = banked ? bankPoint(passer.position, receiver.position) : undefined
  const lane = passLane(projected, passer, receiver, bank)
  return { ...passEstimate(projected, passer, receiver, banked, matched), matched, destination: receiver.position,
    defenders: lane.length, reader: reader?.athlete.name }
}

export function previewShot(match: Match, command: Command, plan: readonly Command[]) {
  const player = athleteById(match, command.athlete)
  const postArrival = postRun(command.kind) ? previewSkating(match, command) : undefined
  const movingShot = command.kind === 'walk-point' || command.kind === 'backdoor-tip'
  const arrival = postArrival ?? (movingShot ? commandTarget(match, command) : undefined)
  const shooter = arrival ? { ...player, position: arrival } : player
  const oneTimer = command.kind === 'one-timer' || command.kind === 'backdoor-tip' || postRun(command.kind)
  const receivingPass = plan.some(order => order.athlete === match.holder
    && (order.kind === 'pass' || order.kind === 'wall-outlet') && order.target === shooter.id)
  const screened = plan.some(order => {
    if (order.kind !== 'screen') return false
    const player = athleteById(match, order.athlete)
    const target = commandTarget(match, order)!
    return player.team === shooter.team && screensGoal(match, shooter, stepToward(player.position, target, orderedRange(player, order)))
  })
  return { ...shotEstimate(match, shooter, screened, oneTimer), screened, receivingPass }
}

export function previewDirectTarget(match: Match, order: Extract<Command, { kind: 'pass' }>, plan: readonly Command[]) {
  const target = athleteById(match, order.target)
  const runner = plan.find(command => command.athlete === target.id && postRun(command.kind))
  return runner ? previewSkating(match, runner)! : target.position
}

export function bankPoint(from: Point, to: Point): Point {
  return { x: (from.x + to.x) / 2, y: to.y < MID ? 1 : RINK.height - 1 }
}

function passLane(match: Match, player: Skater, receiver: Skater, bank?: Point): Skater[] {
  return opponents(match, player.team).filter(defender => defender.slot < 5
    && (bank ? Math.min(distanceToSegment(defender.position, player.position, bank),
      distanceToSegment(defender.position, bank, receiver.position))
      : distanceToSegment(defender.position, player.position, receiver.position)) <= 2.3)
    .sort((a, b) => distance(a.position, player.position) - distance(b.position, player.position))
}

export function boardReader(match: Match, passer: Skater, receiver: Skater, assigned: ReadonlySet<string>) {
  const bank = bankPoint(passer.position, receiver.position)
  return opponents(match, passer.team).flatMap(athlete => {
    if (athlete.slot === 5 || athlete.signature !== 'read-the-boards' || assigned.has(athlete.id)
      || athlete.stamina < LANE_REACTION_COST) return []
    const point = closestPointOnSegment(athlete.position, bank, receiver.position)
    const gap = distance(athlete.position, point)
    if (distance(bank, point) < 2 || distance(receiver.position, point) < 3
      || gap <= 2.3 || gap > Math.min(movementRange(athlete), 7)) return []
    return [{ athlete, point, gap }]
  }).sort((a, b) => a.gap - b.gap || a.athlete.id.localeCompare(b.athlete.id))[0]
}

function passEstimate(match: Match, player: Skater, receiver: Skater, banked: boolean, matched = false) {
  const bank = banked ? bankPoint(player.position, receiver.position) : undefined
  const blockers = passLane(match, player, receiver, bank)
  const range = bank ? distance(player.position, bank) + distance(bank, receiver.position)
    : distance(player.position, receiver.position)
  const read = ((player.awareness ?? 7) - 7) * 2 + (blockers.length && player.technique === 'thread-pass' ? 8 : 0)
  const tempo = !banked && blockers.length === 0 && range <= 18 && player.technique === 'tempo-control'
  const mastery = masteryOrder(player, banked ? 'wall-outlet' : 'pass')?.signature === 'breakout-vision'
    && blockers.length === 0 && (banked ? matched : range <= 18) ? 8 : 0
  const chance = clamp(106 - range * 0.7 - (banked ? 5 : 0)
    - blockers.reduce((cost, defender) => cost + 15 + (defender.defense ?? 0) + (defender.technique === 'read-play' ? 4 : 0), 0)
    + (player.passing - 7) * 2 + read
    + (tempo ? 8 : 0) + combinationBonus(player, matched) + mastery, 22, 98)
  return { chance, tempo, mastery }
}

export function passChance(match: Match, player: Skater, receiver: Skater, banked = false): number {
  return passEstimate(match, player, receiver, banked).chance
}

function projectedOutlet(match: Match, order: Extract<Command, { kind: 'wall-outlet' }>, plan: readonly Command[]) {
  const receiver = athleteById(match, order.target)
  const support = plan.find(command => command.athlete === receiver.id && boardRun(command.kind))
  const position = support ? stepToward(receiver.position, commandTarget(match, support)!, orderedRange(receiver, support))
    : receiver.position
  return { ...receiver, position }
}

export function previewOutletTarget(match: Match, order: Extract<Command, { kind: 'wall-outlet' }>, plan: readonly Command[]): Point {
  return projectedOutlet(match, order, plan).position
}

export function previewOutletRead(match: Match, order: Extract<Command, { kind: 'wall-outlet' }>, plan: readonly Command[]) {
  const start = athleteById(match, order.target)
  const receiver = projectedOutlet(match, order, plan)
  const matched = distance(start.position, receiver.position) >= 3
  return { ...passEstimate(match, athleteById(match, order.athlete), receiver, true, matched), matched }
}

export function previewOutlet(match: Match, order: Extract<Command, { kind: 'wall-outlet' }>, plan: readonly Command[]): number {
  return previewOutletRead(match, order, plan).chance
}

export function resolveTurn(match: Match, plans: Plans<Command>) {
  if (match.rulesVersion !== RULES_VERSION) throw new Error('Unsupported hockey rules version.')
  if (finished(match)) throw new Error('This match is over.')
  validatePlans(match, plans, COMMAND_LIMIT, legalCommands)
  const next = structuredClone(match)
  const random = seededRandom(match.randomState)
  const roll = () => random.next() * 100
  const events: TurnEvent[] = revealPlans(match, plans, commandLabel)
  if (match.rivalEvidence === 1) recordRivalStats(events)
  const emit = (kind: Exclude<EventKind, 'score'>, text: string, achievement?: FocusAchievement, cue?: PlayCue) =>
    events.push({ kind, text, ...(achievement ? { achievement } : {}), ...(cue ? { cue } : {}) })
  const orders = new Map(plans.flat().map(order => [order.athlete, order]))
  const original = athleteById(match, match.holder)
  let reactingSkater: string | undefined
  let efficientPasser: string | undefined
  let playReward: { id: string; stamina: number } | undefined
  let contactReward: { id: string; stamina: number } | undefined

  if (match.homeTactics) {
    const { attack, defense } = match.homeTactics
    emit('plan', `${teamNames(match)[0]} set ${ATTACK_SHAPES[attack].name} with the puck and ${DEFENSE_SHAPES[defense].name} without it.`)
  }
  const assignedScreen = creaseForward(match, original)?.id
  const movementStart = events.length
  for (const player of next.athletes) {
    const before = athleteById(match, player.id)
    const order = orders.get(before.id)
    player.position = projectedSkater(match, before, original, order)
    const traveled = distance(before.position, player.position)
    logAcceleration(events, before, attackingMovement(order), traveled)
    if (traveled) logMasteryOrder(events, player, order?.kind)
    if (order?.kind === 'edge-burst' || order?.kind === 'wall-flash') {
      const maneuver = order.kind === 'edge-burst' ? 'bursts toward the back post' : 'flashes to the boards'
      events.push({ kind: 'movement', text: `${player.name} ${maneuver} · Edge work.`,
        ability: { signature: 'edge-work', athlete: player.id } })
    }
    if (order?.kind === 'back-post-run') emit('movement', `${player.name} drives the weak side toward the back post.`)
    if (order?.kind === 'cover-back-post') emit('movement', `${player.name} skates across to cover the back post.`)
    if (order?.kind === 'backdoor-tip') emit('movement', `${player.name} skates to the back post.`)
    if (order?.kind === 'walk-point') emit('movement', `${player.name} walks the point for a new shooting lane.`)
    if (order?.kind === 'show-outlet') emit('movement', `${player.name} offers an outlet along the boards.`)
    if (order?.kind === 'forecheck' || order?.kind === 'skate' || order?.kind === 'carry') {
      const distanceMoved = Math.round(distance(before.position, player.position) * 0.61)
      emit('movement', `${player.name} ${order.kind === 'forecheck' ? 'closes' : 'skates'} ${distanceMoved} m.`)
    }
  }

  const moves = resolvedMoves(match.athletes, next.athletes)
  if (moves.length) {
    const first = events[movementStart]
    const cue = { type: 'move', moves } as const
    if (first) first.cue = cue
    else emit('movement', 'Skaters take their lanes.', undefined, cue)
  }

  function restartAt(team: Team, text: string, reason: 'faceoff' | 'period') {
    const before = next.athletes.map(player => ({ ...player }))
    faceoff(next, team)
    emit('restart', text, undefined, { type: 'reset', moves: resolvedMoves(before, next.athletes), holder: next.holder, reason })
  }

  function shoot(shooter: Skater, oneTimer: boolean, creator?: Skater) {
    const goal = attackGoal(next, shooter.team)
    const deliberate = next.athletes.find(player => player.team === shooter.team && orders.get(player.id)?.kind === 'screen'
      && screensGoal(next, shooter, player.position))
    const partial = deliberate ? undefined : partialScreen(next, shooter, assignedScreen, orders)
    const screen = deliberate ?? partial
    const shot = shotEstimate(next, shooter, partial ? 'partial' : Boolean(deliberate), oneTimer)
    if (!shot.pressure && masteryOrder(shooter, 'shoot')?.signature === 'sniper-instinct') logMasteryOrder(events, shooter, 'shoot')
    const keeper = bySlot(next, otherTeam(shooter.team), 5)
    const detail = `${shot.goal}% goal chance${screen ? ` · ${screen.name} screens ${keeper.name}` : ''}`
    let impact: Point
    if (roll() < shot.onTarget) {
      if (roll() >= shot.save) {
        next.score[shooter.team] += 1
        events.push({ kind: 'score', team: shooter.team, points: 1,
          text: `${shooter.name} scores${oneTimer ? ' on the one-timer' : ''} (${detail}).`,
          ...(oneTimer && screen ? { achievement: focusAchievement('screened-goal', shooter) } : {}),
          cue: { type: 'ball', action: 'shot', from: shooter.position, to: goal } })
        creditPlay(events, 'scoring', shooter)
        creditStat(events, 'shots', shooter)
        creditStat(events, 'goals', shooter)
        if (creator) creditStat(events, 'assists', creator)
        if (creator) creditPlay(events, 'creation', creator)
        if (screen) {
          creditPlay(events, 'support', screen)
          creditStat(events, 'screens', screen)
        }
        restartAt(keeper.team, `Centre-ice faceoff. ${teamNames(next)[keeper.team]} take the puck.`, 'faceoff')
        return
      }
      if (roll() < 65) {
        next.holder = keeper.id
        emit('save', `${keeper.name} holds ${shooter.name}’s ${oneTimer ? 'one-timer' : 'shot'} (${detail}).`, undefined,
          { type: 'ball', action: 'shot', from: shooter.position, to: keeper.position, holder: keeper.id })
        creditPlay(events, 'defense', keeper)
        creditStat(events, 'saves', keeper, shooter)
        creditStat(events, 'shots', shooter)
        if (screen) {
          creditPlay(events, 'support', screen)
          creditStat(events, 'screens', screen)
        }
        if (creator) creditPlay(events, 'creation', creator)
        return
      }
      impact = keeper.position
      emit('save', `${keeper.name} stops the shot and leaves a rebound (${detail}).`, undefined,
        { type: 'ball', action: 'shot', from: shooter.position, to: impact })
      creditPlay(events, 'defense', keeper)
      creditStat(events, 'saves', keeper, shooter)
    } else {
      impact = { x: goal.x, y: MID + 4 }
      emit('ball', `${shooter.name}’s ${oneTimer ? 'one-timer' : 'shot'} goes wide (${detail}).`, undefined,
        { type: 'ball', action: 'shot', from: shooter.position, to: impact })
    }
    creditStat(events, 'shots', shooter)
    if (creator) creditPlay(events, 'creation', creator)
    if (screen) {
      creditPlay(events, 'support', screen)
      creditStat(events, 'screens', screen)
    }
    const rebound = { x: goal.x - 8 * direction(next, shooter.team), y: MID + (roll() - 50) * 0.29 }
    const first = next.athletes.filter(player => player.slot < 5).sort((a, b) =>
      distance(a.position, rebound) - distance(b.position, rebound))[0]
    next.holder = first.id
    events.push({ kind: 'rebound', offensive: first.team === shooter.team, text: `${first.name} gets to the loose puck first.`,
      cue: { type: 'ball', action: 'rebound', from: impact, via: rebound, to: first.position, holder: first.id } })
  }

  const carrier = athleteById(next, original.id)
  const order = orders.get(carrier.id)
  if (order?.kind === 'shoot' || order?.kind === 'walk-point') {
    shoot(carrier, false)
  } else if (order?.kind === 'pass' || order?.kind === 'wall-outlet') {
    const receiver = athleteById(next, order.target)
    const banked = order.kind === 'wall-outlet'
    const bank = banked ? bankPoint(carrier.position, receiver.position) : undefined
    const reader = banked ? boardReader(next, carrier, receiver, new Set(orders.keys())) : undefined
    if (reader) {
      const from = reader.athlete.position
      reader.athlete.position = reader.point
      reactingSkater = reader.athlete.id
      events.push({
        kind: 'movement', text: `${reader.athlete.name} reads the boards and steps into the bank outlet.`,
        ability: { signature: 'read-the-boards', athlete: reader.athlete.id },
        cue: { type: 'move', moves: [{ athlete: reader.athlete.id, from, to: reader.point }] },
      })
    }
    const finish = orders.get(receiver.id)?.kind
    const matched = banked && boardRun(finish) && distance(athleteById(match, receiver.id).position, receiver.position) >= 3
    const { chance, tempo, mastery } = passEstimate(next, carrier, receiver, banked, matched)
    if (mastery) logMasteryOrder(events, carrier, order.kind)
    if (roll() < chance) {
      if (tempo) efficientPasser = carrier.id
      next.holder = receiver.id
      emit('ball', banked
        ? `${carrier.name} banks the puck along the boards to ${receiver.name} (${Math.round(chance)}% completion).`
        : `${carrier.name} finds ${receiver.name} (${Math.round(chance)}% completion).`,
      banked && boardRun(orders.get(receiver.id)?.kind) ? focusAchievement('bank-breakout', carrier) : undefined,
      { type: 'ball', action: 'pass', from: carrier.position, to: receiver.position, holder: receiver.id, via: bank })
      if (matched) creditPlay(events, 'support', receiver)
      playReward = { id: receiver.id, stamina: callPlayRefund(events, carrier, receiver, matched) }
      if (finish === 'backdoor-tip' && distance(receiver.position, backPost(match, original)) <= 2) {
        events.push({ kind: 'ball', text: `${receiver.name} redirects the puck from the back post.`,
          ability: { signature: 'backdoor-tip', athlete: receiver.id } })
        shoot(receiver, true, carrier)
      }
      if (postRun(finish)) {
        const defender = nearby(next, receiver, 3).find(player => orders.get(player.id)?.kind === 'cover-back-post')
        if (defender) {
          emit('ball', `${defender.name} takes away the back-post one-timer. ${receiver.name} holds the puck.`)
          creditPlay(events, 'defense', defender)
        } else if (distance(receiver.position, backPost(match, original)) <= 2) {
          emit('ball', `${receiver.name} reaches the back post and takes a one-timer.`)
          shoot(receiver, true, carrier)
        }
      }
      if (finish === 'one-timer') shoot(receiver, true, carrier)
    } else {
      const byLane = passLane(next, carrier, receiver, bank)[0]
      const interceptor = byLane ?? nearby(next, receiver, Infinity)[0]
      next.holder = interceptor.id
      emit('turnover', `${interceptor.name} takes the puck from ${carrier.name}’s ${banked ? 'bank outlet' : 'pass'} (${Math.round(chance)}% completion).`,
        undefined, { type: 'ball', action: 'interception', from: carrier.position, to: interceptor.position, holder: interceptor.id })
      if (byLane) {
        creditPlay(events, 'defense', byLane)
        creditStat(events, 'recoveries', byLane, carrier)
      }
    }
  } else {
    const pressure = nearby(next, carrier, 4).find(player => orders.get(player.id)?.kind === 'forecheck')
    const contact = pressure ? contactBonus(pressure) + closeDownBonus(pressure) - contactBonus(carrier) - holdGroundBonus(carrier) : 0
    const coveredPress = pressure?.technique === 'cover-press' && next.athletes.some(partner =>
      partner.team === pressure.team && orders.get(partner.id)?.kind === 'guard'
      && distance(partner.position, carrier.position) <= 16
      && direction(next, pressure.team) * (partner.position.x - carrier.position.x) <= 0)
    if (pressure && roll() < 37 + fatiguePenalty(carrier, 100, 0.25) + (pressure.defense ?? 0) * 3 + contact * 4 + (pressure.contact ?? 0) * 3 + (coveredPress ? COVER_PRESS_BONUS : 0)) {
      next.holder = pressure.id
      emit('turnover', `${pressure.name} wins the puck on the ${coveredPress ? 'covered ' : ''}forecheck.`, undefined,
        { type: 'ball', action: 'strip', from: carrier.position, to: pressure.position, holder: pressure.id })
      creditPlay(events, 'defense', pressure)
      creditStat(events, 'recoveries', pressure, carrier)
      contactReward = { id: pressure.id, stamina: secondEffortRefund(events, pressure) }
    } else {
      emit('ball', `${carrier.name} ${pressure ? `holds the puck under pressure from ${pressure.name}` : 'keeps the puck'}.`)
    }
  }

  for (const athlete of next.athletes) {
    const order = orders.get(athlete.id)
    const recovery = (athlete.technique === 'second-wind' ? 7 : 4) + recoveryBonus(athlete)
    const tempo = efficientPasser === athlete.id ? TEMPO_CONTROL_REFUND : 0
    const refund = (contactReward?.id === athlete.id ? contactReward.stamina : 0)
      + (playReward?.id === athlete.id ? playReward.stamina : 0)
    athlete.stamina = clamp(athlete.stamina + (order ? tempo + refund - signatureOrderCost(athlete, order, ACTIONS[order.kind].stamina)
      : reactingSkater === athlete.id ? -LANE_REACTION_COST : recovery), 0, 100)
    if (next.club && athlete.team === 0) {
      const slot = athlete.slot === 5 ? 10 : next.lines[0] * 5 + athlete.slot
      next.club.played[slot] = true
      if (order) next.club.orders[slot] += 1
    }
  }
  for (const team of [0, 1] as const) {
    const active = next.lines[team]
    const reserve = otherTeam(active)
    next.bench[team][reserve] = next.bench[team][reserve].map(value => Math.min(value + 13, 100))
    const call = orders.get(`${team}-5`)?.kind
    const home = team === 0
    if (home && call === 'schedule-change') next.lineChangePending = true
    if (home && call === 'cancel-change') {
      delete next.lineChangePending
      emit('movement', `${teamNames(next)[team]} cancel their scheduled line change.`)
    }
    const scheduled = home && next.lineChangePending
    if (call !== 'change' && !scheduled) continue
    const intermission = next.turn % PERIOD_TURNS === 0 && next.turn < TURN_LIMIT
    if (athleteById(next, next.holder).team === team && !(scheduled && intermission)) {
      if (call === 'schedule-change') emit('movement', `${teamNames(next)[team]} schedule line ${reserve + 1} for the next change window.`)
      else if (call === 'change') emit('movement', `${teamNames(next)[team]} keep their line on while they have the puck.`)
      continue
    }
    if (home) delete next.lineChangePending
    next.lines[team] = reserve
    next.athletes = next.athletes.map(athlete => {
      if (athlete.team !== team || athlete.slot === 5) return athlete
      next.bench[team][active][athlete.slot] = athlete.stamina
      return makeSkater(next, team, athlete.slot, athlete.position)
    })
    emit('movement', `${teamNames(next)[team]} send out line ${reserve + 1}.`, undefined,
      { type: 'line-change', team, line: reserve + 1,
        athletes: next.athletes.filter(athlete => athlete.team === team && athlete.slot < 5)
          .map(athlete => ({ ...athlete })) })
  }
  next.turn += 1
  next.randomState = random.state
  if (finished(next)) {
    delete next.lineChangePending
    emit('finish', finalScore(next))
  } else if ((next.turn - 1) % PERIOD_TURNS === 0) {
    const taking = period(next) === 2 ? otherTeam(next.openingTeam) : next.openingTeam
    restartAt(taking, `Period ${period(next)}. Teams switch ends. ${teamNames(next)[taking]} take the faceoff.`, 'period')
  }
  return { match: next, events }
}
