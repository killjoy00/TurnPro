import { COMMAND_LIMIT, otherTeam, type Team } from './match.ts'
import { clamp } from './math.ts'
import { finished, legalCommands, playEstimate, PREVIOUS_RULES_VERSION, TURN_LIMIT, type Command, type Match, type Play } from './football.ts'

export const FOOTBALL_STYLES = { balanced: 'Situational defense', pressure: 'Blitz-heavy', shell: 'Deep coverage' } as const
export type FootballStyle = keyof typeof FOOTBALL_STYLES

function defensiveCalls(match: Match, style: FootballStyle, needed: number): Command['kind'][] {
  if (match.down === 4 && match.yard >= 58 && needed >= 4) return ['rush-kick', 'fill', 'cover-short']
  if (match.formation === 'power') return ['fill', 'fill', style === 'pressure' ? 'blitz' : 'cover-short']
  if (match.formation === 'spread') return [style === 'pressure' ? 'blitz' : 'cover-deep', 'cover-deep', 'cover-short']
  if (style === 'pressure') return ['blitz', 'blitz', 'cover-short']
  if (style === 'shell') return ['cover-deep', 'cover-deep', 'fill']
  return needed >= 8 ? ['blitz', 'cover-deep', 'cover-short'] : ['fill', 'fill', 'cover-short']
}

export function planTurnV1(match: Match, team: Team, style: FootballStyle = 'balanced'): Command[] {
  if (finished(match)) return []
  const squad = match.athletes.filter(player => player.team === team).sort((a, b) => b.stamina - a.stamina)
  const options = squad.flatMap(player => legalCommands(match, player.id))
  const needed = match.sticks - match.yard

  if (match.offense !== team) {
    const plan: Command[] = []
    for (const kind of defensiveCalls(match, style, needed)) {
      const option = options.find(order => order.kind === kind && !plan.some(previous => previous.athlete === order.athlete))
      if (option) plan.push(option)
    }
    return plan
  }

  // Keep the established opponent choices for saved fixtures that predate stored opponent orders.
  const calls = options.filter((order): order is Play => order.athlete === match.holder && order.kind !== 'play-action' && order.kind !== 'alert-pass' && order.kind !== 'cutback-run')
  const fieldGoal = calls.find(play => play.kind === 'field-goal')
  const punt = calls.find(play => play.kind === 'punt')
  const deficit = match.score[otherTeam(team)] - match.score[team]
  const late = match.turn >= TURN_LIMIT - 3
  const urgent = late && deficit > 0
  if (match.rulesVersion !== PREVIOUS_RULES_VERSION && fieldGoal && late && deficit >= 1 && deficit <= 3) {
    return [fieldGoal]
  }
  if (fieldGoal && !urgent && (needed > 3 || match.turn >= TURN_LIMIT - 1)) return [fieldGoal]
  if (punt && !fieldGoal && !urgent && (needed > 2 || match.yard < 50)) return [punt]

  const candidates = calls.filter(play => play.kind !== 'punt' && play.kind !== 'field-goal').map(play => {
    const passing = 'target' in play
    const route = passing ? options.find(order => order.athlete === play.target
      && order.kind === (play.kind === 'deep-pass' ? 'go' : 'slant')) : undefined
    const support = options.filter(order => order.kind === (passing ? 'protect' : 'run-block'))
    const plan = [play, ...(route ? [route] : []), ...support].slice(0, COMMAND_LIMIT)
    const estimate = playEstimate(match, play, plan)
    const catchChance = estimate.chance / 100 * (1 - estimate.sack / 100)
    const needsChunk = urgent || needed >= 12 || (match.down === 2 && match.yard >= 50 && needed >= 6)
    const yards = Math.min(estimate.yards, 100 - match.yard, Math.max(7, needed + (needsChunk ? 14 : 3)))
    const conversion = clamp((estimate.yards - needed + 4) / 7, 0, 1)
    const setupRun = !passing && match.down === 1 ? 0.7 : 0
    const deepRisk = play.kind === 'deep-pass' && !needsChunk ? 1.9 : 0
    const score = yards * catchChance * 0.46 + conversion * catchChance * (match.down >= 3 ? 13 : 4)
      + setupRun - deepRisk - (passing ? (1 - catchChance) * (3 + estimate.pick * 0.14) : 0)
    return { plan, score }
  })
  return candidates.sort((a, b) => b.score - a.score)[0]?.plan ?? []
}

export function planTurn(match: Match, team: Team, style: FootballStyle = 'balanced'): Command[] {
  const baseline = planTurnV1(match, team, style)
  if (finished(match) || match.offense !== team || match.rulesVersion === PREVIOUS_RULES_VERSION
    || baseline.some(order => order.kind === 'punt' || order.kind === 'field-goal')) return baseline
  const options = match.athletes.filter(player => player.team === team)
    .flatMap(player => legalCommands(match, player.id))
  const defense = planTurnV1(match, otherTeam(team), 'balanced')
  const pressure = planTurnV1(match, otherTeam(team), 'pressure')
  const shell = planTurnV1(match, otherTeam(team), 'shell')
  const needed = match.sticks - match.yard
  const chip = options.find(order => order.kind === 'chip-release')
  const support = (kind: Command['kind'], excluding?: string) =>
    options.find(order => order.kind === kind && order.athlete !== excluding)
  const candidates: Command[][] = [baseline]
  for (const play of options) {
    if (play.kind === 'cutback-run' && needed <= 8 && defense.some(order => order.kind === 'fill')) candidates.push([play, ...options.filter(order => order.kind === 'run-block').slice(0, 2)])
    if (play.kind === 'alert-pass' && needed <= 5 && (match.down >= 3 || match.formation === 'spread')) {
      const route = options.find(order => order.kind === 'slant' && order.athlete === play.target)
      const block = support('protect', play.target)
      candidates.push([play, ...[route, block].filter((order): order is Command => Boolean(order))])
    }
    if (play.kind === 'play-action') {
      const route = options.find(order => order.kind === 'slant' && order.athlete === play.target)
      const block = support(defense.some(order => order.kind === 'fill') ? 'run-block' : 'protect', play.target)
      candidates.push([play, ...[route, block].filter((order): order is Command => Boolean(order))])
    }
    if (chip && play.kind === 'quick-pass' && play.target === chip.athlete && needed <= 7) {
      const protect = support('protect', chip.athlete)
      candidates.push(protect ? [play, chip, protect] : [play, chip])
    }
    if (chip && play.kind === 'play-action' && chip.athlete !== play.target) {
      const route = options.find(order => order.kind === 'slant' && order.athlete === play.target)
      candidates.push(route ? [play, route, chip] : [play, chip])
    }
  }
  function estimateValue(plan: Command[], defense: readonly Command[]): number {
    const play = plan[0] as Play | undefined
    if (!play) return -50
    const estimate = playEstimate(match, play, plan, defense)
    const completion = estimate.chance / 100 * (1 - estimate.sack / 100)
    const yards = Math.min(100 - match.yard, estimate.yards, needed + (match.down >= 3 ? 3 : 9))
    const converts = clamp((estimate.yards - needed + 4) / 7, 0, 1)
    const isOutlet = plan.some(order => order.kind === 'chip-release' && 'target' in play && play.target === order.athlete)
    const outlet = isOutlet && defense.some(order => order.kind === 'blitz') && needed <= 7 ? .8 : 0
    return completion * (yards * .52 + converts * (match.down >= 3 ? 11 : 3))
      - (1 - completion) * (3 + estimate.pick * .14) - estimate.sack * .035 + outlet
      - plan.length * .16
  }
  const value = (plan: Command[]) => estimateValue(plan, defense) * .65
    + estimateValue(plan, pressure) * .2 + estimateValue(plan, shell) * .15
  const best = candidates.slice(1).sort((a, b) => value(b) - value(a))[0]
  return best && value(best) > value(baseline) + .85 ? best : baseline
}
