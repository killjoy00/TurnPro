import { CALL_PLAY_REFUND, CALL_PLAY_STAMINA } from './team-play.ts'
import { ACCELERATION_STAMINA, SECOND_EFFORT_REFUND, SECOND_EFFORT_STAMINA } from './athletics.ts'
import { closestPointOnSegment, distance, type Point } from './math.ts'
import type { Sport } from './league.ts'
import type { AthleteSnapshot, Technique } from './match.ts'
import { ADVANCED_MASTERY, SIGNATURE_MASTERY } from './progression.ts'

export const SIGNATURES = {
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
export type SignatureVariant = 'primary' | 'alternate' | 'both'
export const ADVANCED_SIGNATURES: Partial<Record<Signature, { primary: Technique; alternate: Technique; moves: readonly [string, string] }>> = {
  'edge-work': { primary: 'lane-runner', alternate: 'first-step', moves: ['Burst to the back post', 'Flash to the wall'] },
  'front-control': { primary: 'hold-ground', alternate: 'close-down', moves: ['Plug the middle', 'Set the near edge'] },
  'change-of-pace': { primary: 'lane-runner', alternate: 'first-step', moves: ['Burst behind', 'Check to feet'] },
  'paint-control': { primary: 'hold-ground', alternate: 'close-down', moves: ['Seal the post', 'Wall at the rim'] },
  'box-rotation': { primary: 'cover-press', alternate: 'combination-play', moves: ['Rotate to either post', 'Rotate to the cutback spot'] },
}
export const SIGNATURE_XP = 3
export const LANE_REACTION_COST = 8

export function signatureMastery(signature: Signature) {
  return ADVANCED_SIGNATURES[signature] ? ADVANCED_MASTERY : SIGNATURE_MASTERY
}

export function hasSignatureMove(athlete: AthleteSnapshot, signature: Signature, move: Exclude<SignatureVariant, 'both'>) {
  return athlete.signature === signature && (athlete.signatureVariant === 'both' || athlete.signatureVariant === move)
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
