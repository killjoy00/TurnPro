import { CALL_PLAY_REFUND, CALL_PLAY_STAMINA } from './team-play.ts'
import { ACCELERATION_STAMINA, SECOND_EFFORT_REFUND, SECOND_EFFORT_STAMINA } from './athletics.ts'
import { closestPointOnSegment, distance, type Point } from './math.ts'
import type { Sport } from './league.ts'
import type { AthleteSnapshot, PlanCommand, Technique, TurnEvent } from './match.ts'
import { ADVANCED_MASTERY, SIGNATURE_MASTERY, type TechnicalSkill } from './progression.ts'

export const SIGNATURES = {
  'field-vision': { label: 'Field vision', sports: ['soccer'], specialty: 'Playmaker', slot: 'Active',
    detail: 'Thread the pass improves a timed through ball. Tempo control improves an unmarked switch to a wide runner.' },
  'breakout-vision': { label: 'Breakout vision', sports: ['hockey'], specialty: 'Playmaker', slot: 'Active',
    detail: 'Thread the pass improves a bank outlet to a matching boards run. Tempo control improves short, unobstructed direct passes.' },
  'pocket-command': { label: 'Pocket command', sports: ['football'], specialty: 'Playmaker', slot: 'Active',
    detail: 'Thread the pass improves a protected play-action throw against run fits. Tempo control improves a quick slant without matched coverage.' },
  'scoring-instinct': { label: 'Scoring instinct', sports: ['basketball'], specialty: 'Finisher', slot: 'Active',
    detail: 'Clean look improves open shots. Quick step extends an off-ball cut; traffic and close contests can stop either.' },
  'sniper-instinct': { label: 'Sniper instinct', sports: ['hockey'], specialty: 'Finisher', slot: 'Active',
    detail: 'Clean look improves an open shot. Quick step extends a back-post run for a feed; a defender covering the post can stop the one-timer.' },
  'route-finisher': { label: 'Route finisher', sports: ['football'], specialty: 'Finisher', slot: 'Active',
    detail: 'Clean look improves a matched slant without underneath coverage. Quick step improves a matched go route without deep coverage. Correct coverage counters both.' },
  'paint-reader': { label: 'Paint reader', sports: ['basketball'], specialty: 'Defender', slot: 'Active',
    detail: 'Read play extends a denial assignment. Anchor extends recovery to protect the paint; a different passing lane or a perimeter shot can counter these.' },
  'last-line': { label: 'Last line', sports: ['soccer'], specialty: 'Defender', slot: 'Active',
    detail: 'Read play extends a mark on a box runner. Anchor extends a press on the carrier. A change of target or quick outlet counters these assignments.' },
  'gap-reader': { label: 'Gap reader', sports: ['football'], specialty: 'Defender', slot: 'Active',
    detail: 'Read play strengthens correctly matched underneath coverage. Anchor strengthens a correctly filled run gap. Throw deep or run away from the gap to counter.' },
  'burst-cut': { label: 'Burst cut', sports: ['basketball'], specialty: 'Speedster', slot: 'Active',
    detail: 'Lane runner extends cuts into open space. First step improves a lead pass to a moving cutter. Defenders can occupy the landing spot.' },
  'weak-side-rotation': { label: 'Weak-side rotation', sports: ['basketball'], specialty: 'Tactician', slot: 'Active',
    detail: 'Cover the press extends help on a drive. Combination play lets the defender reach deeper into a denial lane. A kick-out or a different passing lane can beat the rotation.' },
  'court-vision': { label: 'Court vision', sports: ['basketball'], specialty: 'Playmaker', slot: 'Active',
    detail: 'Thread the pass improves a lead pass paired with a cut. Tempo control improves a short clear pass. Deny the lane or stay attached to the cutter.' },
  'hold-up': { label: 'Hold-up play', sports: ['soccer'], specialty: 'Enforcer', slot: 'Active',
    detail: 'Hold ground protects an ordered carry against a tackle. Close down extends an ordered press. Pass or switch before the challenge arrives.' },
  'finishing-runs': { label: 'Finishing runs', sports: ['soccer'], specialty: 'Finisher', slot: 'Active',
    detail: 'Clean look rewards a clean direct shot. Quick step extends a box run to a timed delivery. Keep the shooter covered or mark the runner.' },
  'net-front': { label: 'Net-front battle', sports: ['hockey'], specialty: 'Enforcer', slot: 'Active',
    detail: 'Hold ground gets the skater closer to a screening spot. Close down extends the forecheck. Move the puck before contact or contest the pass before the screen sets.' },
  'slot-rotation': { label: 'Slot rotation', sports: ['hockey'], specialty: 'Tactician', slot: 'Active',
    detail: 'Cover the press extends a rotation to the back post. Combination play extends a guard’s recovery into the slot. A pass back across the middle can punish the coverage choice.' },
  'crease-reader': { label: 'Crease reader', sports: ['hockey'], specialty: 'Defender', slot: 'Active',
    detail: 'Read the play extends a guard in the slot. Anchor extends back-post coverage. Attack in the lane the defender gives up.' },
  'double-move': { label: 'Double move', sports: ['football'], specialty: 'Speedster', slot: 'Active',
    detail: 'Lane runner gives a matched go route more depth. First step adds yards to a sweep on an open edge. Deep coverage and correct edge fits counter these choices.' },
  'coverage-handoff': { label: 'Coverage handoff', sports: ['football'], specialty: 'Tactician', slot: 'Active',
    detail: 'Cover the press strengthens correctly matched short coverage. Combination play adds support in the deep lane. Throw away from the coverage or attack underneath it.' },
  'change-of-pace': {
    label: 'Change of pace', sports: ['soccer'], specialty: 'Speedster', slot: 'Active',
    detail: 'Lane runner unlocks Burst behind for a through ball. First step unlocks Check to feet for a short outlet. At 15 mastery this signature grants both orders.',
  },
  'paint-control': {
    label: 'Paint control', sports: ['basketball'], specialty: 'Enforcer', slot: 'Active',
    detail: 'Hold ground unlocks Seal the post. Close down unlocks Wall at the rim against a roll. At 15 mastery this signature grants both orders.',
  },
  'box-rotation': {
    label: 'Box rotation', sports: ['soccer'], specialty: 'Tactician', slot: 'Active',
    detail: 'Cover the press unlocks rotation to either post. Combination play unlocks rotation to the cutback spot. At 15 mastery this signature grants both options.',
  },
  'edge-work': {
    label: 'Edge work', sports: ['hockey'], specialty: 'Speedster', slot: 'Active',
    detail: 'Lane runner unlocks Burst to the back post for a far-side feed. First step unlocks Flash to the wall for a breakout bank pass. At 15 mastery the slot grants both.',
  },
  'front-control': {
    label: 'Front control', sports: ['football'], specialty: 'Enforcer', slot: 'Active',
    detail: 'Hold ground unlocks Plug the middle. Close down unlocks Set the near edge. A wrong-side run or play-action can exploit the commitment. At 15 mastery the slot grants both.',
  },
  'call-play': {
    label: 'Call the play',
    sports: ['basketball', 'soccer', 'hockey', 'football'],
    specialty: 'Tactician',
    slot: 'Conditional',
    detail: `Start at ${CALL_PLAY_STAMINA} stamina or higher. Complete a pass paired with the receiver’s matching order to refund ${CALL_PLAY_REFUND} stamina to the receiver.`,
  },
  'second-effort': {
    label: 'Second effort',
    sports: ['basketball', 'soccer', 'hockey', 'football'],
    specialty: 'Enforcer',
    slot: 'Conditional',
    detail: `Begin at ${SECOND_EFFORT_STAMINA} stamina or higher and win a defensive contest with a matching order to refund ${SECOND_EFFORT_REFUND} stamina. In football, fill the run lane and hold it to two yards or less without a first down.`,
  },
  acceleration: {
    label: 'Acceleration',
    sports: ['basketball', 'soccer', 'hockey', 'football'],
    specialty: 'Speedster',
    slot: 'Conditional',
    detail: `At ${ACCELERATION_STAMINA} stamina or higher, ordered carries and attacking routes gain 10% base movement. In football, this adds one yard to sweeps with an open edge and two to slants, go routes, and comebacks.`,
  },
  relay: {
    label: 'One-touch relay',
    sports: ['basketball', 'soccer'],
    specialty: 'Playmaker',
    slot: 'Active',
    detail: 'Pick a second teammate. If the first pass reaches this athlete, they immediately pass to that teammate. A turn can use one relay.',
  },
  'cut-and-finish': {
    label: 'Cut and finish',
    sports: ['basketball', 'soccer'],
    specialty: 'Finisher',
    slot: 'Active',
    detail: 'Queue an off-ball cut. If a teammate completes a pass to this athlete in shooting range, they shoot immediately.',
  },
  'jump-lane': {
    label: 'Jump the lane',
    sports: ['basketball', 'soccer'],
    specialty: 'Defender',
    slot: 'Reaction',
    detail: 'Leave this athlete unassigned. They can step into a nearby passing lane for 8 stamina, giving up recovery. Lofted crosses and switches bypass the reaction.',
  },
  'walk-point': {
    label: 'Walk the point',
    sports: ['hockey'],
    specialty: 'Playmaker',
    slot: 'Active',
    detail: 'Move laterally near the offensive blue line and shoot from the new lane. Costs more stamina than a wrist shot.',
  },
  'backdoor-tip': {
    label: 'Backdoor tip',
    sports: ['hockey'],
    specialty: 'Finisher',
    slot: 'Active',
    detail: 'Skate to the far post. If a teammate delivers the puck once you reach the post, shoot immediately.',
  },
  'read-the-boards': {
    label: 'Read the boards',
    sports: ['hockey'],
    specialty: 'Defender',
    slot: 'Reaction',
    detail: 'Leave this skater unassigned to step into a nearby bank outlet for 8 stamina. A direct pass bypasses the reaction.',
  },
  'hot-read': {
    label: 'Hot read',
    sports: ['football'],
    specialty: 'Playmaker',
    slot: 'Active',
    detail: 'A quarterback gets the ball out early against a blitz. Gains are short, and underneath defenders can sit on the route.',
  },
  comeback: {
    label: 'Comeback route',
    sports: ['football'],
    specialty: 'Finisher',
    slot: 'Active',
    detail: 'Break back toward the quarterback after threatening deep. Trades yards for a better window against deep coverage.',
  },
  'chip-release': {
    label: 'Chip and release',
    sports: ['football'],
    specialty: 'Defender',
    slot: 'Active',
    detail: 'A tight end can slow the rush and become a short outlet. A full pass protector offers stronger protection.',
  },
} as const

export type Signature = keyof typeof SIGNATURES
type BranchSide = 'primary' | 'alternate'
export type SignatureVariant = BranchSide | 'both' | `focused-${BranchSide}`
export const SIGNATURE_FOCUS_SAVING = 3
export const SIGNATURE_FOCUS_DRILLS = {
  'thread-pass': 'timing', 'tempo-control': 'passing',
  'clean-look': 'finishing', 'quick-step': 'footwork',
  'read-play': 'defense', anchor: 'contact',
  'lane-runner': 'footwork', 'first-step': 'footwork',
  'hold-ground': 'contact', 'close-down': 'defense',
  'cover-press': 'defense', 'combination-play': 'timing',
} as const satisfies Partial<Record<Technique, TechnicalSkill>>
export const ADVANCED_SIGNATURES: Partial<Record<Signature, { primary: Technique; alternate: Technique; moves: readonly [string, string] }>> = {
  'field-vision': { primary: 'thread-pass', alternate: 'tempo-control', moves: ['Thread the run', 'Switch the field'] },
  'breakout-vision': { primary: 'thread-pass', alternate: 'tempo-control', moves: ['Read the bank', 'Quick puck outlet'] },
  'pocket-command': { primary: 'thread-pass', alternate: 'tempo-control', moves: ['Exploit the fake', 'Quick rhythm throw'] },
  'scoring-instinct': { primary: 'clean-look', alternate: 'quick-step', moves: ['Set and score', 'Explosive cut'] },
  'sniper-instinct': { primary: 'clean-look', alternate: 'quick-step', moves: ['Pick the corner', 'Back-post burst'] },
  'route-finisher': { primary: 'clean-look', alternate: 'quick-step', moves: ['Win the slant', 'Win over the top'] },
  'paint-reader': { primary: 'read-play', alternate: 'anchor', moves: ['Anticipate the lane', 'Anchor the paint'] },
  'last-line': { primary: 'read-play', alternate: 'anchor', moves: ['Track the runner', 'Close the carrier'] },
  'gap-reader': { primary: 'read-play', alternate: 'anchor', moves: ['Read underneath', 'Anchor the gap'] },
  'burst-cut': { primary: 'lane-runner', alternate: 'first-step', moves: ['Burst cut', 'Lead on the break'] },
  'weak-side-rotation': { primary: 'cover-press', alternate: 'combination-play', moves: ['Rotate to the drive', 'Deny the weak-side feed'] },
  'court-vision': { primary: 'thread-pass', alternate: 'tempo-control', moves: ['Lead the cutter', 'Quick outlet'] },
  'hold-up': { primary: 'hold-ground', alternate: 'close-down', moves: ['Shield the carry', 'Close the outlet'] },
  'finishing-runs': { primary: 'clean-look', alternate: 'quick-step', moves: ['Set for the shot', 'Sprint into the box'] },
  'net-front': { primary: 'hold-ground', alternate: 'close-down', moves: ['Establish the screen', 'Close the boards'] },
  'slot-rotation': { primary: 'cover-press', alternate: 'combination-play', moves: ['Recover to the post', 'Rotate into the slot'] },
  'crease-reader': { primary: 'read-play', alternate: 'anchor', moves: ['Read the slot', 'Anchor the back post'] },
  'double-move': { primary: 'lane-runner', alternate: 'first-step', moves: ['Sell the go route', 'Accelerate on the sweep'] },
  'coverage-handoff': { primary: 'cover-press', alternate: 'combination-play', moves: ['Hand off underneath', 'Hand off deep'] },
  'edge-work': { primary: 'lane-runner', alternate: 'first-step', moves: ['Burst to the back post', 'Flash to the wall'] },
  'front-control': { primary: 'hold-ground', alternate: 'close-down', moves: ['Plug the middle', 'Set the near edge'] },
  'change-of-pace': { primary: 'lane-runner', alternate: 'first-step', moves: ['Burst behind', 'Check to feet'] },
  'paint-control': { primary: 'hold-ground', alternate: 'close-down', moves: ['Seal the post', 'Wall at the rim'] },
  'box-rotation': { primary: 'cover-press', alternate: 'combination-play', moves: ['Rotate to either post', 'Rotate to the cutback spot'] },
}
const masteryOrders: Partial<Record<Signature, readonly [readonly string[], readonly string[]]>> = {
  'field-vision': [["through"], ["switch-field"]],
  'breakout-vision': [["wall-outlet"], ["pass"]],
  'pocket-command': [["play-action"], ["quick-pass"]],
  'scoring-instinct': [["shoot","catch-shoot"], ["cut"]],
  'sniper-instinct': [["shoot"], ["back-post-run"]],
  'route-finisher': [["slant"], ["go"]],
  'paint-reader': [["deny"], ["protect"]],
  'last-line': [["mark-runner"], ["press"]],
  'gap-reader': [["cover-short"], ["fill"]],
  'burst-cut': [['cut'], ['lead']],
  'weak-side-rotation': [['help'], ['deny']],
  'court-vision': [['lead'], ['pass']],
  'hold-up': [['carry'], ['press']],
  'finishing-runs': [['shoot'], ['box-run']],
  'net-front': [['screen'], ['forecheck']],
  'slot-rotation': [['cover-back-post'], ['guard']],
  'crease-reader': [['guard'], ['cover-back-post']],
  'double-move': [['go'], ['sweep-left', 'sweep-right']],
  'coverage-handoff': [['cover-short'], ['cover-deep']],
}

export function masteryOrder(athlete: AthleteSnapshot, kind: string | undefined) {
  const signature = athlete.signature
  const moves = signature && masteryOrders[signature]
  if (!signature || !moves || !kind) return
  const side = moves[0].includes(kind) && hasSignatureMove(athlete, signature, 'primary') ? 0
    : moves[1].includes(kind) && hasSignatureMove(athlete, signature, 'alternate') ? 1 : undefined
  if (side !== undefined) return { signature, label: ADVANCED_SIGNATURES[signature]!.moves[side] }
}

export function masteryLabel(athlete: AthleteSnapshot, kind: string, label: string) {
  const mastery = masteryOrder(athlete, kind)
  return mastery ? `${mastery.label} · ${label}` : label
}

export function logMasteryOrder(events: TurnEvent[], athlete: AthleteSnapshot, kind?: string) {
  const mastery = masteryOrder(athlete, kind)
  if (!mastery) return
  events.push({ kind: 'movement', text: `${athlete.name} uses ${mastery.label}.`,
    ability: { signature: mastery.signature, athlete: athlete.id } })
}

export const SIGNATURE_XP = 3
export const LANE_REACTION_COST = 8

export function signatureMastery(signature: Signature) {
  return ADVANCED_SIGNATURES[signature] ? ADVANCED_MASTERY : SIGNATURE_MASTERY
}

export function hasSignatureMove(athlete: AthleteSnapshot, signature: Signature, move: BranchSide) {
  return athlete.signature === signature && (athlete.signatureVariant === 'both' || athlete.signatureVariant === move
    || athlete.signatureVariant === `focused-${move}`)
}

const dedicatedOrders: Partial<Record<Signature, readonly [string, string]>> = {
  'change-of-pace': ['burst-behind', 'check-feet'],
  'paint-control': ['seal-post', 'wall-rim'],
  'edge-work': ['edge-burst', 'wall-flash'],
  'front-control': ['plug-middle', 'set-edge'],
}

export function signatureOrderCost(athlete: AthleteSnapshot, order: PlanCommand, base: number) {
  const variant = athlete.signatureVariant
  if (variant !== 'focused-primary' && variant !== 'focused-alternate') return base
  const signature = athlete.signature
  if (!signature) return base
  const side = variant === 'focused-primary' ? 0 : 1
  const matches = signature === 'box-rotation' && order.kind === 'rotate-box'
    ? (order.target === 0 || order.target === 1 ? side === 0 : order.target === 2 && side === 1)
    : masteryOrders[signature]?.[side].includes(order.kind) || dedicatedOrders[signature]?.[side] === order.kind
  return matches ? Math.max(1, base - SIGNATURE_FOCUS_SAVING) : base
}

export function signatureAvailable(signature: Signature, sport: Sport): boolean {
  const sports: readonly Sport[] = SIGNATURES[signature].sports
  return sports.includes(sport)
}

export function laneReaction<A extends AthleteSnapshot>(
  defenders: readonly A[], from: Point, to: Point, capacity: (athlete: A) => number,
) {
  if (distance(from, to) < 8) return undefined
  const options = defenders.flatMap(athlete => {
    if (athlete.signature !== 'jump-lane' || athlete.stamina < LANE_REACTION_COST) return []
    const point = closestPointOnSegment(athlete.position, from, to)
    const gap = distance(athlete.position, point)
    if (distance(from, point) < 3 || distance(to, point) < 3 || gap <= 3 || gap > Math.min(capacity(athlete), 7)) return []
    return [{ athlete, point, gap }]
  })
  return options.sort((a, b) => a.gap - b.gap || a.athlete.id.localeCompare(b.athlete.id))[0]
}
