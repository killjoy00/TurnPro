import type { AthleteSnapshot, TurnEvent } from './match.ts'

export const ATHLETIC_TRAITS = {
  speed: { name: 'Speed', detail: 'Extends movement and football routes.' },
  strength: { name: 'Strength', detail: 'Improves rebounds, tackles, forechecks, and run contact.' },
  endurance: { name: 'Endurance', detail: 'Recovers more stamina when unassigned.' },
  composure: { name: 'Composure', detail: 'Reduces the accuracy penalty from low stamina.' },
} as const
export type AthleticTrait = keyof typeof ATHLETIC_TRAITS
export type Athletics = Record<AthleticTrait, number>
export const MAX_TRAIT = 2
export const UNTRAINED: Athletics = { speed: 0, strength: 0, endurance: 0, composure: 0 }

export function isAthleticTrait(value: unknown): value is AthleticTrait {
  return typeof value === 'string' && Object.hasOwn(ATHLETIC_TRAITS, value)
}

export function quickStep(player: AthleteSnapshot, ordered: boolean): boolean {
  return ordered && player.technique === 'quick-step' && player.stamina >= 50
}

export type AttackingMovement = 'carry' | 'route'
export const ACCELERATION_STAMINA = 65

export function accelerates(player: AthleteSnapshot, movement: AttackingMovement | undefined): boolean {
  return movement !== undefined && player.signature === 'acceleration' && player.stamina >= ACCELERATION_STAMINA
}

export function logAcceleration(events: TurnEvent[], player: AthleteSnapshot, movement: AttackingMovement | undefined, distance: number) {
  if (distance <= 0 || !accelerates(player, movement)) return
  events.push({ kind: 'movement', text: `${player.name} uses Acceleration.`,
    ability: { signature: 'acceleration', athlete: player.id } })
}

function paceMastery(player: AthleteSnapshot, movement: AttackingMovement | undefined): boolean {
  return movement === 'carry' && player.technique === 'first-step' || movement === 'route' && player.technique === 'lane-runner'
}

export function movementMultiplier(player: AthleteSnapshot, ordered = false, movement?: AttackingMovement, drilled = false): number {
  const speed = (player.athletics?.speed ?? 0) + Number(player.speedster === true)
  return 1 + speed * 0.055 + (quickStep(player, ordered) ? 0.15 : 0)
    + (paceMastery(player, movement) ? 0.2 : 0) + (accelerates(player, movement) ? 0.1 : 0)
    + (drilled ? (player.footwork ?? 0) * 0.05 : 0)
}

export function footballPace(player: AthleteSnapshot, movement?: AttackingMovement, drilled = false): number {
  const sweep = movement === 'carry'
  return Number(player.speedster === true) + (paceMastery(player, movement) ? (sweep ? 2 : 3) : 0)
    + (accelerates(player, movement) ? (sweep ? 1 : 2) : 0) + (drilled ? player.footwork ?? 0 : 0)
    + (player.rivalId ? player.athletics?.speed ?? 0 : 0)
}

export function contactBonus(player: AthleteSnapshot): number {
  return (player.athletics?.strength ?? 0) + Number(player.enforcer === true) + (player.technique === 'anchor' ? 1.5 : 0)
}

export function holdGroundBonus(player: AthleteSnapshot): number {
  return player.technique === 'hold-ground' ? 2 : 0
}

export function closeDownBonus(player: AthleteSnapshot): number {
  return player.technique === 'close-down' ? 2 : 0
}

export const SECOND_EFFORT_STAMINA = 60
export const SECOND_EFFORT_REFUND = 4

export function canUseSecondEffort(player: AthleteSnapshot): boolean {
  return player.signature === 'second-effort' && player.stamina >= SECOND_EFFORT_STAMINA
}

export function secondEffortRefund(events: TurnEvent[], player: AthleteSnapshot): number {
  if (!canUseSecondEffort(player)) return 0
  events.push({ kind: 'movement', text: `${player.name} uses Second effort · +${SECOND_EFFORT_REFUND} STA.`,
    ability: { signature: 'second-effort', athlete: player.id } })
  return SECOND_EFFORT_REFUND
}

export function recoveryBonus(player: AthleteSnapshot): number {
  return (player.athletics?.endurance ?? 0) * 2
}

export function fatiguePenalty(player: AthleteSnapshot, threshold: number, rate: number): number {
  return Math.max(0, threshold - player.stamina) * rate * (1 - (player.athletics?.composure ?? 0) * 0.2)
}
