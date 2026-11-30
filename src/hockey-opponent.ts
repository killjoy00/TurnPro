import { distance } from './math.ts'
import { COMMAND_LIMIT, type Team } from './match.ts'
import {
  athleteById, boardReader, commandTarget, direction, finished, legalCommands, passChance, previewOutlet, previewOutletTarget, previewShot, reserveStamina, shotEstimate, type Command, type Match,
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
  const fallback = planTurnV1(match, team, style)
  if (finished(match)) return fallback
  const puck = athleteById(match, match.holder)
  const puckOrders = legalCommands(match, puck.id)
  if (puck.team !== team) {
    const reader = puckOrders.filter(order => order.kind === 'wall-outlet').map(order => {
      const receiver = athleteById(match, order.target)
      const outlet = legalCommands(match, receiver.id).filter(option => option.kind === 'show-outlet')
      return boardReader(match, puck, { ...receiver, position: previewOutletTarget(match, order, outlet) }, new Set())
    }).find(option => option?.athlete.team === team)
    return fallback.filter(order => order.athlete !== reader?.athlete.id)
  }

  const support = match.athletes.filter(player => player.team === team && player.id !== puck.id)
    .flatMap(player => legalCommands(match, player.id))
  const screens = support.filter(order => order.kind === 'screen')
  const forward = direction(match, team)
  const first = fallback[0]
  if (puck.signature === 'walk-point') {
    const walk = puckOrders.filter(order => order.kind === 'walk-point').flatMap(order =>
      [[], ...screens.map(screen => [screen])].map(setup => ({
        plan: [order, ...setup], chance: previewShot(match, order, setup).goal,
      }))).sort((a, b) => b.chance - a.chance)[0]
    const baselineShot = first?.kind === 'shoot' ? previewShot(match, first, fallback).goal : 21
    if (walk && walk.chance >= baselineShot + 3) return walk.plan
  }

  const tip = support.filter(order => order.kind === 'backdoor-tip').flatMap(order => {
    const pass = puckOrders.find(option => option.kind === 'pass' && option.target === order.athlete)
    if (!pass) return []
    const receiver = { ...athleteById(match, order.athlete), position: commandTarget(match, order)! }
    const plan = [pass, order, ...screens.filter(screen => screen.athlete !== order.athlete).slice(0, 1)]
    return [{ plan, chance: passChance(match, puck, receiver) * previewShot(match, order, plan).goal / 100 }]
  }).sort((a, b) => b.chance - a.chance)[0]
  if (tip && tip.chance >= Math.max(16, first?.kind === 'shoot' ? previewShot(match, first, fallback).goal + 3 : 0)) {
    return tip.plan
  }

  if (first?.kind !== 'shoot') {
    const pressured = match.athletes.some(player => player.team !== team && distance(player.position, puck.position) <= 10)
    const direct = puckOrders.filter(order => order.kind === 'pass').map(order => {
      const receiver = athleteById(match, order.target)
      return passChance(match, puck, receiver) * 0.65 + Math.max(0, forward * (receiver.position.x - puck.position.x))
    })
    const bank = puckOrders.filter(order => order.kind === 'wall-outlet').flatMap(order => {
      const show = support.filter(option => option.kind === 'show-outlet' && option.athlete === order.target)
      return [[], show].map(setup => {
        const to = previewOutletTarget(match, order, setup)
        const chance = previewOutlet(match, order, setup)
        const gains = forward * (to.x - puck.position.x)
        const sameSideOutlet = pressured && setup.length > 0 ? 4 : 0
        return { plan: [order, ...setup], score: chance * 0.65 + gains + sameSideOutlet, gains, chance }
      })
    }).filter(option => option.chance >= 60 && option.gains >= 9)
      .sort((a, b) => b.score - a.score)[0]
    if (bank && bank.score >= Math.max(pressured ? 52 : 64, ...direct)) return bank.plan
  }
  return fallback
}
