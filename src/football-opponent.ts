import { masteryOrder } from './athlete-abilities.ts'
import { COMMAND_LIMIT, otherTeam, type Team } from './match.ts'
import { clamp } from './math.ts'
import { ACTIONS, commandTarget, finished, legalCommands, playEstimate, PREVIOUS_RULES_VERSION, RULES_VERSION, TURN_LIMIT, type Command, type Match, type Play } from './football.ts'

export const FOOTBALL_STYLES = { balanced: 'Situational defense', pressure: 'Blitz-heavy', shell: 'Deep coverage' } as const
export type FootballStyle = keyof typeof FOOTBALL_STYLES

function defensiveCalls(match: Match, style: FootballStyle, needed: number): Command['kind'][] {
  if (match.down === 4 && match.yard >= 58 && needed >= 4) return ['rush-kick', 'fill', 'cover-short']
  if (match.formation === 'power') return ['fill', 'fill', style === 'pressure' ? 'blitz' : 'cover-short']
  if (match.formation === 'spread') return [style === 'pressure' ? 'blitz' : 'cover-deep', 'cover-deep', 'cover-short']
  if (match.formation === 'bunch' && style === 'balanced') return ['blitz', 'cover-short', 'cover-short']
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

  const calls = options.filter((order): order is Play => order.athlete === match.holder && !['play-action', 'hot-read', 'flat-pass'].includes(order.kind))
  const kick = kickingPlan(match, team, calls)
  if (kick.length) return kick
  const urgent = match.turn >= TURN_LIMIT - 3 && match.score[otherTeam(team)] > match.score[team]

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

function kickingPlan(match: Match, team: Team, calls: readonly Play[]): Play[] {
  const needed = match.sticks - match.yard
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
  return []
}

function defensePlan(match: Match, team: Team, style: FootballStyle): Command[] {
  const needed = match.sticks - match.yard
  const options = match.athletes.filter(player => player.team === team).sort((a, b) => b.stamina - a.stamina)
    .flatMap(player => legalCommands(match, player.id))
  const plan: Command[] = []
  for (const kind of defensiveCalls(match, style, needed)) {
    const eligible = options.filter(order => order.kind === kind && !plan.some(previous => previous.athlete === order.athlete))
    if (!eligible.length) continue
    const first = plan.find(order => order.kind === kind)
    const lane = first && commandTarget(match, first, [])?.y
    if (lane !== undefined && kind !== 'blitz') {
      const spacing = (order: Command) => Math.abs((commandTarget(match, order, [])?.y ?? lane) - lane)
      eligible.sort((a, b) => spacing(b) - spacing(a))
    }
    if (match.rulesVersion >= RULES_VERSION && kind === 'blitz') {
      const firstRusher = match.athletes.find(player => player.id === first?.athlete)
      const slots = firstRusher?.slot === 0 || firstRusher?.slot === 4 ? [3, 6] : [0, 4, 3, 6]
      const otherEdge = eligible.find(order => slots.some(slot => order.athlete === `${team}-d-${slot}`))
      if (otherEdge) {
        plan.push(otherEdge)
        continue
      }
    }
    const specialist = eligible.find(order => {
      const player = match.athletes.find(athlete => athlete.id === order.athlete)!
      return masteryOrder(player, order.kind)?.signature === 'coverage-handoff'
    })
    if (specialist) {
      plan.push(specialist)
      continue
    }
    if (match.rulesVersion >= RULES_VERSION && kind === 'cover-short' && !first && needed <= 6) {
      const flatDefender = eligible.find(order => order.athlete === `${team}-d-8`)
      if (flatDefender) {
        plan.push(flatDefender)
        continue
      }
    }
    plan.push(eligible[0])
  }
  return plan
}

export function planTurn(match: Match, team: Team, style: FootballStyle = 'balanced'): Command[] {
  if (finished(match) || match.rulesVersion === PREVIOUS_RULES_VERSION) return planTurnV1(match, team, style)
  if (match.offense !== team) return defensePlan(match, team, style)
  const options = match.athletes.filter(player => player.team === team).sort((a, b) => b.stamina - a.stamina)
    .flatMap(player => legalCommands(match, player.id))
  const calls = options.filter((order): order is Play => order.athlete === match.holder)
  const kicks = kickingPlan(match, team, calls)
  if (kicks.length) return kicks

  // Infer likely responses from public down, formation and defensive personnel.
  const defense = defensePlan(match, otherTeam(team), 'balanced')
  const pressure = defensePlan(match, otherTeam(team), 'pressure')
  const shell = defensePlan(match, otherTeam(team), 'shell')
  const needed = match.sticks - match.yard
  const urgent = match.turn >= TURN_LIMIT - 3 && match.score[otherTeam(team)] > match.score[team]
  const limit = Math.max(6, needed + (urgent || needed >= 12 ? 14 : 5))
  const optionsFor = (kind: Command['kind']) => options.filter(order => order.kind === kind)
  const protection = options.filter(order => order.kind === 'protect' && match.athletes.some(player => player.id === order.athlete && player.slot >= 2))
  const runBlocks = optionsFor('run-block')
  const chips = optionsFor('chip-release')
  const pickups = [...optionsFor('pick-up-left'), ...optionsFor('pick-up-right')]
  const evaluate = (play: Play, plan: Command[], against: Command[]) => {
    const estimate = playEstimate(match, play, plan, against)
    const chance = estimate.chance / 100 * (1 - estimate.sack / 100)
    const yards = Math.min(estimate.yards, 100 - match.yard, limit)
    const conversion = clamp((estimate.yards - needed + 4) / 7, 0, 1)
    return yards * chance * 0.52 + conversion * chance * (match.down >= 3 ? 15 : 7)
      - (1 - chance) * (3 + estimate.pick * 0.22)
  }

  const candidates = calls.filter(play => play.kind !== 'punt' && play.kind !== 'field-goal').flatMap(play => {
    const passing = 'target' in play
    const routes = passing ? options.filter(order => order.athlete === play.target) : []
    const protect = protection.slice(0, 2)
    const fake = play.kind === 'play-action' ? [[...runBlocks.slice(0, 1), ...protection.slice(1, 2)]] : []
    const supports = passing ? [protect, ...fake, ...chips.map(chip => [chip, ...protect]), ...pickups.map(pickup => [pickup, ...protect])]
      : [runBlocks.slice(0, 2)]
    const receivers = play.kind === 'flat-pass' ? routes.filter(route => route.kind === 'release-flat') : [undefined, ...routes]
    const plans = receivers.flatMap(route => supports.map(support => [play, ...(route ? [route] : []),
      ...support.filter(order => order.athlete !== route?.athlete)].slice(0, COMMAND_LIMIT)))
    return plans.map(plan => {
      const normal = evaluate(play, plan, defense)
      const blitz = evaluate(play, plan, pressure)
      const deep = evaluate(play, plan, shell)
      const firstDownRun = !passing && match.down === 1 && !urgent ? 2.2 : 0
      const deepRisk = play.kind === 'deep-pass' && !urgent && needed < 12 ? 1.8 : 0
      return { plan, score: normal * 0.62 + blitz * 0.23 + deep * 0.15 + firstDownRun - deepRisk
        - plan.slice(1).reduce((cost, order) => cost + ACTIONS[order.kind].stamina * 0.025, 0) }
    })
  })
  return candidates.sort((a, b) => b.score - a.score)[0]?.plan ?? []
}
