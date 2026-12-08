import * as basketball from './basketball.ts'
import * as soccer from './soccer.ts'
import * as hockey from './hockey.ts'
import * as football from './football.ts'
import { otherTeam, COMMAND_LIMIT, type MatchSnapshot, type Team } from './match.ts'
import { distance, distanceToSegment } from './math.ts'
import type { DefenseStyle } from './opponent.ts'
import type { HockeyStyle } from './hockey-opponent.ts'
import type { FootballStyle } from './football-opponent.ts'
import { basketballRivalPlan, soccerRivalPlan, hockeyRivalPlan, footballRivalPlan } from './rival-policy.ts'

export const ENDGAME_POLICY = 10 as const

function endgameMargin(match: MatchSnapshot, team: Team, remaining: number) {
  return remaining >= 1 && remaining <= 4 ? match.score[team] - match.score[otherTeam(team)] : 0
}

export function basketballEndgamePlan(match: basketball.Match, team: Team, style: DefenseStyle) {
  const remaining = basketball.matchTurnLimit(match.rulesVersion) - match.turn + 1
  const margin = endgameMargin(match, team, remaining)
  if (!margin) return basketballRivalPlan(match, team, style)
  if (basketball.possessionTeam(match) !== team) {
    return basketballRivalPlan(match, team, margin < 0 ? 'pressure' : margin >= 3 ? 'stay' : 'help')
  }
  if (margin <= -3 && (remaining === 1 || match.possessionClock === 1) && match.phase === 'half-court') {
    const holder = basketball.athleteById(match, match.holder)
    const legal = basketball.legalCommands(match, holder.id)
    const shoot = legal.find(order => order.kind === 'shoot')
    const shot = basketball.shotEstimate(match, holder)
    const defense = match.athletes.filter(player => player.team !== team)
    const projected = defense.map(player => ({ ...player, position: basketball.projectAssignment(match, player) }))
    const projectedMatch = { ...match, athletes: [...match.athletes.filter(player => player.team === team), ...projected] }
    const looks = legal.flatMap(pass => {
      if (pass.kind !== 'pass') return []
      const target = basketball.athleteById(match, pass.target)
      const attempt = basketball.legalCommands(match, target.id).find(order => order.kind === 'catch-shoot')
      const three = basketball.shotEstimate(projectedMatch, target)
      if (!attempt || three.points !== 3) return []
      const lane = projected.filter(player => distanceToSegment(player.position, holder.position, target.position) <= 3.4)
      const delivery = basketball.passCompletion(holder, distance(holder.position, target.position), lane)
      return [{ plan: [pass, attempt], probability: delivery * three.chance / 100 }]
    }).sort((a, b) => b.probability - a.probability)
    const direct = shoot && shot.points === 3 ? shot.chance : 0
    if (looks[0] && looks[0].probability > Math.max(direct + 3, 23)) return looks[0].plan
    if (shoot && direct >= 24) return [shoot]
  }
  return basketballRivalPlan(match, team, style)
}

export function soccerEndgamePlan(match: soccer.Match, team: Team) {
  const margin = endgameMargin(match, team, soccer.TURN_LIMIT - match.turn + 1)
  if (!margin) return soccerRivalPlan(match, team)
  const holder = soccer.athleteById(match, match.holder)
  if (holder.team !== team) {
    // Choose legal press or hold orders within the current shape's actual movement rules.
    const shapes: soccer.Match['shapes'] = [...match.shapes]
    shapes[team] = margin > 0 ? 'compact' : 'press'
    return soccerRivalPlan({ ...match, shapes }, team)
  }
  const baseline = soccerRivalPlan(match, team)
  if (margin < 0 || baseline.some(order => order.kind === 'shoot') || !soccer.shotEstimate(match, holder).pressure) return baseline
  const passes = soccer.legalCommands(match, holder.id).filter(order => order.kind === 'pass')
  const outlet = passes.map(order => ({ order, look: soccer.previewPass(match, order, []) }))
    .filter(({ look }) => !look.offside && look.chance >= 84).sort((a, b) => b.look.chance - a.look.chance)[0]
  if (!outlet) return baseline
  const plannedPass = baseline.find(soccer.isPass)
  if (plannedPass) {
    const look = soccer.previewPass(match, plannedPass, baseline)
    if (!look.offside && look.chance >= outlet.look.chance - 4) return baseline
  }
  return [outlet.order]
}

export function hockeyEndgamePlan(match: hockey.Match, team: Team, style: HockeyStyle) {
  const remaining = hockey.TURN_LIMIT - match.turn + 1
  const margin = endgameMargin(match, team, remaining)
  if (!margin) return hockeyRivalPlan(match, team, style)
  const holder = hockey.athleteById(match, match.holder)
  if (holder.team !== team) return hockeyRivalPlan(match, team, margin > 0 ? 'slot' : 'pressure')
  const baseline = hockeyRivalPlan(match, team, style)
  if (margin > 0 || remaining > 2 || baseline.some(order => ['shoot', 'one-timer', 'walk-point', 'backdoor-tip', 'back-post-run'].includes(order.kind))) {
    return baseline
  }
  const shoot = hockey.legalCommands(match, holder.id).find(order => order.kind === 'shoot')
  if (!shoot) return baseline
  const plans: hockey.Command[][] = [[shoot]]
  for (const skater of match.athletes.filter(player => player.team === team && player.id !== holder.id)) {
    const screen = hockey.legalCommands(match, skater.id).find(order => order.kind === 'screen')
    if (screen) plans.push([shoot, screen])
  }
  const best = plans.map(plan => ({ plan, chance: hockey.previewShot(match, shoot, plan).goal }))
    .sort((a, b) => b.chance - a.chance)[0]
  return best.chance >= 16 ? best.plan : baseline
}

export function footballEndgamePlan(match: football.Match, team: Team, style: FootballStyle) {
  const remaining = football.TURN_LIMIT - match.turn + 1
  const margin = endgameMargin(match, team, remaining)
  if (!margin) return footballRivalPlan(match, team, style)
  const needed = match.sticks - match.yard
  if (match.offense !== team) {
    if (match.down >= 3 && needed <= 2) return footballRivalPlan(match, team, 'balanced')
    if (margin > 0 && needed >= 5) return footballRivalPlan(match, team, 'shell')
    if (margin < 0 && remaining <= 2) return footballRivalPlan(match, team, 'pressure')
    return footballRivalPlan(match, team, style)
  }
  // A safe run uses a real snap. Never decline a fourth-down kick automatically.
  if (margin > 0 && remaining <= 2 && match.down <= 2 && match.yard < 85) {
    const inside = football.legalCommands(match, match.holder).find(order => order.kind === 'inside')
    if (inside) {
      const blocks = match.athletes.filter(player => player.team === team && player.id !== match.holder)
        .sort((a, b) => b.stamina - a.stamina)
        .flatMap(player => football.legalCommands(match, player.id).filter(order => order.kind === 'run-block'))
      return [inside, ...blocks.slice(0, COMMAND_LIMIT - 1)]
    }
  }
  return footballRivalPlan(match, team, style)
}
