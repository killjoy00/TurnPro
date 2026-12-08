import type { BasketballTactics, Match as BasketballMatch } from './basketball.ts'
import type { DefensiveScheme, Formation, Match as FootballMatch } from './football.ts'
import type { HockeyTactics } from './hockey.ts'
import type { MatchSnapshot } from './match.ts'
import type { SoccerTactics } from './soccer.ts'
import type { Sport } from './league.ts'

type Call = { title: string; tradeoff: string }
export type SituationalCall = Call & (
  | { kind: 'shape'; tactics: Partial<BasketballTactics | SoccerTactics | HockeyTactics> }
  | { kind: 'formation'; formation: Formation }
  | { kind: 'scheme'; scheme: DefensiveScheme }
)

export function situationCall(sport: Sport, match: MatchSnapshot, end: number): SituationalCall | undefined {
  const remaining = end - match.turn + 1
  if (remaining < 1) return
  const margin = match.score[0] - match.score[1]
  if (sport === 'football') {
    const { down, sticks, yard, offense } = match as FootballMatch
    const yards = sticks - yard
    const short = down >= 3 && yards <= 2
    const long = down >= 3 && yards >= 7
    if (offense === 0) {
      if (short) return { kind: 'formation', formation: 'power', title: 'Short-yardage power',
        tradeoff: `${yards} yards to gain. Tighten the blocking angles for an inside run. An opponent stacking the box can plug the gap, and Power narrows passing lanes.` }
      if (long || remaining <= 4 && margin < 0) return { kind: 'formation', formation: 'spread', title: 'Spread the passing lanes',
        tradeoff: 'Wider receivers create more room for a throw. Extra width weakens inside run support, and a two-high shell can cover the deep lanes.' }
      if (yard >= 80) return { kind: 'formation', formation: 'pistol', title: 'Run or fake in the red zone',
        tradeoff: 'Pistol lines the back up behind the quarterback for a sweep or run fake. Edge contain can force the runner inside.' }
    } else {
      if (short) return { kind: 'scheme', scheme: 'box', title: 'Plug the short-yardage gaps',
        tradeoff: `They need ${yards} yards. Bring the linebackers up to close inside runs. A sweep can get around the front.` }
      if (long || remaining <= 4 && margin > 0) return { kind: 'scheme', scheme: 'two-high', title: 'Keep the play underneath',
        tradeoff: 'Keep both safeties deep against long routes. Short catches and inside runs have more room underneath.' }
    }
    return
  }
  if (sport === 'basketball') {
    const clock = (match as BasketballMatch).possessionClock
    const hasBall = match.athletes.some(player => player.id === match.holder && player.team === 0)
    if (hasBall && clock === 1 && (remaining > 4 || margin === 0)) {
      return { kind: 'shape', tactics: { attack: 'spread' }, title: 'Make room before the clock expires',
        tradeoff: 'One possession turn remains. Five out clears the driving lane and opens perimeter outlets. Fewer rebounders start near the basket.' }
    }
    if (!margin || remaining > 4) return
    return margin > 0
      ? { kind: 'shape', tactics: { attack: 'post', defense: 'paint' }, title: 'Protect the paint with the lead',
        tradeoff: 'Use the post as a short outlet and keep two physical players near the rim on defense. Leave less driving room and give weak-side shooters a cleaner look.' }
      : { kind: 'shape', tactics: { attack: 'spread', defense: 'perimeter' }, title: 'Pressure the perimeter',
        tradeoff: 'Space for a drive or kick-out, then close out to shooters. A backdoor cutter can take advantage, and the offense has fewer rebounders inside.' }
  }
  if (!margin || remaining > 4) return
  if (sport === 'soccer') return margin > 0
    ? { kind: 'shape', tactics: { attack: 'counter', defense: 'compact' }, title: 'Protect the middle and counter',
      tradeoff: 'Keep a forward ready for the outlet while the defense closes central gaps. The opponent can switch wide and the break has fewer wide runners.' }
    : { kind: 'shape', tactics: { attack: 'wide', defense: 'press' }, title: 'Chase a goal from wide areas',
      tradeoff: 'Stretch the outlets and step up to challenge their buildup. A through ball can exploit the space behind the press.' }
  return margin > 0
    ? { kind: 'shape', tactics: { attack: 'cycle', defense: 'slot' }, title: 'Protect the slot with puck support',
      tradeoff: 'Keep outlets close and defend the middle. The opponent has more room along the boards, and long breakouts have fewer early outlets.' }
    : { kind: 'shape', tactics: { attack: 'crease', defense: 'forecheck' }, title: 'Chase a goal at the crease',
      tradeoff: 'Send a forward to screen the goalie and press the breakout. You give up one puck outlet, and a fast bank pass can escape the forecheck.' }
}
