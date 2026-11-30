import type { AthleteSnapshot, TurnEvent } from './match.ts'

export const CALL_PLAY_STAMINA = 55
export const CALL_PLAY_REFUND = 4
export const COVER_PRESS_BONUS = 8

export function combinationBonus(caller: AthleteSnapshot, matched: boolean): number {
  return matched ? (caller.technique === 'combination-play' ? 6 : 0) + (caller.timing ?? 0) * 2 : 0
}

export function canCallPlay(caller: AthleteSnapshot, matched: boolean): boolean {
  return matched && caller.signature === 'call-play' && caller.stamina >= CALL_PLAY_STAMINA
}

export function callPlayRefund(events: TurnEvent[], caller: AthleteSnapshot, receiver: AthleteSnapshot, matched: boolean): number {
  if (!canCallPlay(caller, matched)) return 0
  events.push({ kind: 'movement', text: `${caller.name} calls the play · ${receiver.name} recovers ${CALL_PLAY_REFUND} stamina.`,
    ability: { signature: 'call-play', athlete: caller.id } })
  return CALL_PLAY_REFUND
}
