import { distance } from './math.ts'
import { COMMAND_LIMIT, type Team } from './match.ts'
import {
  ACTIONS, athleteById, direction, finished, legalCommands, passChance, previewOutlet, previewShot, reserveStamina, shotEstimate, type Command, type Match,
} from './hockey.ts'

export const HOCKEY_STYLES = { balanced: 'Balanced', pressure: 'Aggressive forecheck', slot: 'Protects the slot' } as const
export type HockeyStyle = keyof typeof HOCKEY_STYLES

export function planTurnV1(match: Match, team: Team, style: HockeyStyle = 'balanced'): Command[] {
  if (finished(match)) return []
  const puck = athleteById(match, match.holder)
  const squad = match.athletes.filter(player => player.team === team)
  const available = squad.flatMap(player => legalCommands(match, player.id))
  const towardPuck = (a: Command, b: Command) =>
    distance(athleteById(match, a.athlete).position, puck.position) - distance(athleteById(match, b.athlete).position, puck.position)

  if (puck.team !== team) {
    const change = available.find(order => order.kind === 'change')
    const tired = squad.filter(player => player.slot < 5 && player.stamina < 67).length >= 2
    const rotation = change && tired && reserveStamina(match, team) > 75 ? [change] : []
    const pressLimit = style === 'pressure' ? 3 : style === 'slot' ? 1 : 2
    const press = available.filter(order => order.kind === 'forecheck').sort(towardPuck)
      .slice(0, Math.min(pressLimit, COMMAND_LIMIT - rotation.length))
    if (rotation.length && style === 'balanced') return [...press, ...rotation]
    const guardLimit = Math.min(COMMAND_LIMIT - press.length - rotation.length, style === 'slot' ? 2 : 1)
    const guards = available.filter(order => order.kind === 'guard' && !press.some(player => player.athlete === order.athlete))
      .sort(towardPuck).slice(0, guardLimit)
    return [...press, ...rotation, ...guards]
  }

  const pass = available.filter(order => order.kind === 'pass').map(order => {
    const receiver = athleteById(match, order.target)
    const target = shotEstimate(match, receiver)
    return { order, receiver, target, score: passChance(match, puck, receiver) + target.goal * 1.6 }
  }).sort((a, b) => b.score - a.score)[0]
  const shot = available.find(order => order.kind === 'shoot')
  const carry = available.find(order => order.kind === 'carry')
  const look = shotEstimate(match, puck)
  const timer = pass && available.find(order => order.kind === 'one-timer' && order.athlete === pass.receiver.id)
  const passIntoShot = timer && look.goal + 5 < pass.target.goal && passChance(match, puck, pass.receiver) >= 58
  const primary = passIntoShot ? pass.order : shot && (look.goal >= 24 || !carry) ? shot : carry ?? pass?.order
  const plan: Command[] = primary ? [primary] : []
  if (passIntoShot) plan.push(timer)
  const screen = available.find(order => order.kind === 'screen' && !plan.some(placed => placed.athlete === order.athlete))
  if (screen && (primary?.kind === 'shoot' || passIntoShot)) plan.push(screen)
  if (plan.length < 3) {
    const support = available.find(order => order.kind === 'skate' && !plan.some(placed => placed.athlete === order.athlete)
      && order.target === (athleteById(match, order.athlete).slot === 1 ? 0 : 2))
    if (support) plan.push(support)
  }
  return plan
}

export function planTurn(match: Match, team: Team, style: HockeyStyle = 'balanced'): Command[] {
  const baseline = planTurnV1(match, team, style)
  if (finished(match)) return baseline
  const puck = athleteById(match, match.holder)
  const options = match.athletes.filter(player => player.team === team).flatMap(player => legalCommands(match, player.id))
  if (puck.team !== team) {
    const seal = options.find(order => order.kind === 'seal-boards')
    if (!seal || !legalCommands(match, puck.id).some(order => order.kind === 'wall-outlet')) return baseline
    const cover = baseline.filter(order => order.athlete !== seal.athlete)
    return [seal, ...cover].slice(0, COMMAND_LIMIT)
  }
  const momentum = (player: typeof puck) => distance(puck.position, player.position) * .18
  const onPressure = match.athletes.some(player => player.team !== team && player.slot < 5 && distance(player.position, puck.position) <= 7)
  function value(plan: Command[]): number {
    const order = plan[0]
    if (!order) return 0
    const effort = plan.reduce((sum, command) => sum + ACTIONS[command.kind].stamina * .15, 0)
    if (order.kind === 'shoot' || order.kind === 'walk-point' || order.kind === 'crash-crease') return previewShot(match, order, plan).goal - effort
    if (order.kind === 'pass' || order.kind === 'wall-outlet') {
      const target = athleteById(match, order.target)
      const chance = order.kind === 'wall-outlet' ? previewOutlet(match, order, plan) : passChance(match, puck, target)
      const timer = plan.find(command => command.kind === 'one-timer' && command.athlete === target.id)
      const benefit = timer ? previewShot(match, timer, plan).goal : 10 + momentum(target) + (order.kind === 'wall-outlet' ? 3 : 0)
      return chance / 100 * benefit - effort - (100 - chance) * .07
    }
    return 23 - effort
  }
  const candidates = [baseline]
  for (const order of legalCommands(match, puck.id)) {
    if (order.kind === 'walk-point' || order.kind === 'crash-crease') {
      const screen = options.find(support => support.kind === 'screen' && support.athlete !== puck.id)
      const shot = screen ? [order, screen] : [order]
      const regular = previewShot(match, { athlete: puck.id, kind: 'shoot' }, shot)
      const special = previewShot(match, order, shot)
      if (special.goal >= Math.max(27, regular.goal + 4)) candidates.push(shot)
    }
    if (order.kind === 'wall-outlet') {
      const outlet = options.find(support => support.athlete === order.target && support.kind === 'show-outlet')
      if (outlet) {
        const target = athleteById(match, order.target)
        const safe = previewOutlet(match, order, [outlet])
        const direct = passChance(match, puck, target)
        const gainsIce = direction(match, team) * (target.position.x - puck.position.x) >= 10
        if (safe >= 78 && (safe >= direct + 6 || onPressure && gainsIce && safe >= direct - 1)) candidates.push([order, outlet])
      }
    }
  }
  const best = candidates.slice(1).sort((a, b) => value(b) - value(a))[0]
  if (!best) return baseline
  if (best[0].kind === 'wall-outlet' && baseline[0]?.kind === 'carry') return best
  return value(best) > value(baseline) + 1 ? best : baseline
}
