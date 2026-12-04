import { masteryOrder } from './athlete-abilities.ts'
import {
  athleteById, attackingBasket, fullCourt, COURT, LANDMARKS, finished, legalCommands, passCompletion, possessionTeam, projectAssignment, shotEstimate, TURN_LIMIT,
  defenderFrontsPost, POST_FINISH_RANGE, projectScreen, rollShotRange, RULES_VERSION, SCREEN_CONTEST_RANGE,
  type Athlete, type Command, type Match, type Team,
} from './basketball.ts'
import { distance, distanceToSegment, type Point } from './math.ts'
import { laneReaders, threatensLane } from './opponent-lanes.ts'

function choose<T>(candidates: readonly T[], value: (candidate: T) => number): T | undefined {
  let best: T | undefined
  let bestValue = -Infinity
  for (const candidate of candidates) {
    const score = value(candidate)
    if (score > bestValue) {
      best = candidate
      bestValue = score
    }
  }
  return best
}

export type DefenseStyle = 'balanced' | 'pressure' | 'switch' | 'help' | 'stay'
export const DEFENSE_NAMES: Record<DefenseStyle, string> = {
  balanced: 'Balanced', pressure: 'Deny passes', switch: 'Switch screens', help: 'Help in the paint', stay: 'Stay with shooters',
}

export function planTurnV1(match: Match, team: Team, style: DefenseStyle = 'balanced'): Command[] {
  const athletes = match.athletes.filter(athlete => athlete.team === team)
  const holder = athleteById(match, match.holder)
  const commands: Command[] = []
  const available = (athlete: Athlete) => legalCommands(match, athlete.id)
  const unassigned = (athlete: Athlete) => !commands.some(command => command.athlete === athlete.id)
  const add = (command: Command | undefined) => {
    if (command) commands.push(command)
  }

  if (possessionTeam(match) === team) {
    const current = shotEstimate(match, holder)
    const expected = current.chance * current.points
    const pass = choose(available(holder).filter(command => command.kind === 'pass'), command => {
      const shot = shotEstimate(match, athleteById(match, command.target))
      return shot.chance * shot.points
    })
    const receiver = pass && athleteById(match, pass.target)
    const receivingShot = receiver && shotEstimate(match, receiver)
    const shoot = available(holder).find(command => command.kind === 'shoot')
    const drive = available(holder).find(command => command.kind === 'drive')
    const finish = available(holder).find(command => command.kind === 'finish')
    const kickout = choose(available(holder).filter(command => command.kind === 'kickout'), command => {
      const shot = shotEstimate(match, athleteById(match, command.target))
      return shot.chance * shot.points
    })
    const outlet = kickout && shotEstimate(match, athleteById(match, kickout.target))
    if (kickout && outlet && current.pressure >= 25 && outlet.points * outlet.chance > expected + 20) {
      add(kickout)
      add(available(athleteById(match, kickout.target)).find(command => command.kind === 'catch-shoot'))
    } else if (shoot && (expected >= 125 || current.range <= 11 || holder.stamina < 55 || match.turn === TURN_LIMIT)) {
      add(shoot)
    } else if (pass && receivingShot && receivingShot.chance * receivingShot.points >= expected + 27) {
      add(pass)
    } else {
      add((finish && current.range <= 23 ? finish : drive) ?? shoot ?? pass)
    }

    const screener = choose(athletes.filter(athlete => unassigned(athlete) && available(athlete).some(command => command.kind === 'screen')),
      athlete => 2 * athlete.strength - distance(athlete.position, holder.position))
    if (screener && commands[0]?.kind !== 'pass') {
      add(available(screener).find(command => command.kind === 'screen'))
    }

    const runner = choose(athletes.filter(athlete => athlete.id !== holder.id && unassigned(athlete)),
    athlete => athlete.shooting + (receiver?.id === athlete.id ? 4 : 0))
    if (runner && commands.length < 3) {
      const cuts = available(runner).filter(command => command.kind === 'cut')
      add(choose(cuts, command => {
        const target = LANDMARKS[command.target]
        const separation = Math.min(...match.athletes.filter(athlete => athlete.id !== runner.id)
          .map(athlete => distance(athlete.position, target)))
        return separation - distance(runner.position, target) * 0.35
      }))
    }
  } else {
    const defender = choose(athletes.filter(athlete => available(athlete).some(command => command.kind === 'mark')),
      athlete => athlete.speed - distance(athlete.position, holder.position))
    if (defender) {
      const mark = available(defender).find(command => command.kind === 'mark' && command.target === holder.id)
      add(mark)
    }
    const help = choose(athletes.filter(athlete => athlete !== defender
      && available(athlete).some(command => command.kind === 'protect')),
    athlete => athlete.strength - distance(athlete.position, COURT.hoop) * 0.3)
    if (help) {
      const nearbyThreat = choose(match.athletes.filter(athlete => athlete.team === holder.team && athlete.id !== holder.id),
        athlete => shotEstimate(match, athlete).chance - distance(athlete.position, help.position))
      const deny = available(help).find(command => command.kind === 'deny' && command.target === nearbyThreat?.id)
      const protect = available(help).find(command => command.kind === 'protect')
      const response = available(help).find(command => command.kind === style)
      add(style === 'pressure' ? deny ?? protect : response ?? protect)
    }
  }

  return commands
}

function basketPass(passer: Athlete, destination: Point, defense: readonly Athlete[]): number {
  return passCompletion(passer, distance(passer.position, destination), defense.filter(player =>
    distanceToSegment(player.position, passer.position, destination) <= 3)) / 100
}

function attackWithSignatures(match: Match, holder: Athlete, squad: Athlete[], defense: Athlete[], baseline: Command[]): Command[] {
  const available = legalCommands(match, holder.id)
  const passes = available.filter(command => command.kind === 'pass')
  const projected = defense.map(player => ({ ...player, position: projectAssignment(match, player) }))
  const readers = laneReaders(projected, player => player.position)
  const safeDelivery = (passer: Athlete, to: Point) => threatensLane(readers, passer.position, to) ? 0
    : basketPass(passer, to, projected)
  const shooting = shotEstimate(match, holder)
  let bestValue = baseline[0]?.kind === 'shoot' ? shooting.chance * shooting.points + 5 : 45
  let best: Command[] | undefined
  const projections = { ...match, athletes: [...squad, ...projected] }

  for (const runner of squad.filter(player => player.id !== holder.id && player.signature === 'cut-and-finish')) {
    const feed = passes.find(command => command.target === runner.id)
    for (const cut of legalCommands(match, runner.id).filter(command => command.kind === 'cut-and-finish')) {
      const position = projectAssignment(match, runner, cut)
      const shot = shotEstimate(projections, { ...runner, position })
      if (shot.range > 34) continue
      const value = shot.chance * shot.points
      const direct = feed && safeDelivery(holder, position)
      if (feed && direct && direct >= 0.60 && value * direct > bestValue) {
        best = [feed, cut]
        bestValue = value * direct
      }

      for (const first of passes) {
        const relay = athleteById(match, first.target)
        const second = legalCommands(match, relay.id).find(order => order.kind === 'relay' && order.target === runner.id)
        if (!second) continue
        const start = safeDelivery(holder, relay.position)
        const finish = safeDelivery(relay, position)
        const combined = value * start * finish - 5
        if (start >= 0.68 && finish >= 0.68 && combined > bestValue) {
          best = [first, second, cut]
          bestValue = combined
        }
      }
    }
  }
  if (best) return best

  const initial = baseline[0]
  const court = fullCourt(match)
  const landing = (target: string) => {
    const receiver = athleteById(match, target)
    const order = baseline.find(command => command.athlete === target)
    return court ? projectAssignment(match, receiver, order) : receiver.position
  }
  if ((initial?.kind === 'pass' || initial?.kind === 'kickout' || court && initial?.kind === 'lead')
    && threatensLane(readers, holder.position, landing(initial.target))) {
    const alternatives = court ? available.filter(order => order.kind === 'pass' || order.kind === 'lead') : passes
    const pass = choose(alternatives.filter(pass => safeDelivery(holder, landing(pass.target)) >= 0.60),
      pass => {
        const target = athleteById(match, pass.target)
        const position = landing(pass.target)
        const shot = shotEstimate(projections, { ...target, position })
        return shot.chance * shot.points * safeDelivery(holder, position)
      })
    const otherPlay = available.find(command => command.kind === 'shoot' && shooting.chance >= 45)
      ?? pass ?? available.find(command => command.kind === 'drive' || command.kind === 'shoot')
    if (otherPlay) return [otherPlay]
  }
  return baseline
}

function fullCourtPlan(match: Match, team: Team, style: DefenseStyle): Command[] {
  const holder = athleteById(match, match.holder)
  const teammates = match.athletes.filter(player => player.team === team && player.id !== holder.id)
  const otherSide = match.athletes.filter(player => player.team !== team)
  const legal = (player: Athlete) => legalCommands(match, player.id)
  const target = attackingBasket(match, holder.team)
  if (holder.team !== team) {
    const primary = choose(teammates, player => -distance(player.position, holder.position) + player.speed * .5)
    const matchup = primary && legal(primary).find(order => order.kind === 'mark' && order.target === holder.id)
    const extra = choose(teammates.filter(player => player !== primary), player => -distance(player.position, target))
    const runner = choose(otherSide.filter(player => player !== holder), player => -distance(player.position, target))
    const cover = extra && legal(extra).find(order => style === 'pressure'
      ? order.kind === 'deny' && order.target === runner?.id : order.kind === 'protect')
    return [matchup, cover].filter(order => order !== undefined)
  }
  const options = legal(holder)
  const shot = shotEstimate(match, holder)
  const release = () => options.find(order => order.kind === 'shoot')
  if (release() && (shot.chance >= 50 || (match.possessionClock ?? 5) <= 2 || shot.range < 10)) return [release()!]
  const drives = options.find(order => order.kind === 'drive' && order.target === undefined)
  const delivery = choose(options.filter(order => order.kind === 'pass' || order.kind === 'lead'), order => {
    const receiver = athleteById(match, order.target)
    const projected = projectAssignment(match, receiver)
    const defenders = otherSide.filter(player => distanceToSegment(player.position, holder.position, projected) <= 3.4)
    const chance = passCompletion(holder, distance(holder.position, projected), defenders)
    const progress = shot.range - distance(projected, target)
    const quality = shotEstimate(match, { ...receiver, position: projected }).chance
    return chance >= 58 ? (progress * 2.3 + quality * .48) * chance / 100 : -100
  })
  if (delivery) {
    const receiver = athleteById(match, delivery.target)
    const goal = projectAssignment(match, receiver)
    const clear = !otherSide.some(player => distanceToSegment(player.position, holder.position, goal) <= 2.5)
    const gained = shot.range - distance(goal, target)
    const catchShot = legal(receiver).find(order => order.kind === 'catch-shoot')
    const look = shotEstimate(match, receiver)
    if (clear && (shot.range > 38 && gained >= 13 || catchShot && look.chance > shot.chance + 12)) {
      return catchShot && look.chance >= 56 ? [delivery, catchShot] : [delivery]
    }
  }
  if (shot.range <= 43) {
    for (const runner of teammates.filter(player => player.signature === 'cut-and-finish')) {
      const feed = options.find(order => order.kind === 'pass' && order.target === runner.id)
      if (!feed) continue
      const cuts = legal(runner).filter(order => order.kind === 'cut-and-finish')
      const cut = choose(cuts, order => {
        const projected = projectAssignment(match, runner, order)
        return shotEstimate(match, { ...runner, position: projected }).chance
      })
      if (cut && shotEstimate(match, { ...runner, position: projectAssignment(match, runner, cut) }).chance > Math.max(52, shot.chance + 10)) {
        return [feed, cut]
      }
    }
  }
  if (drives && shot.range >= 15) {
    const helper = shot.range < 35 && teammates.find(player => legal(player).some(order => order.kind === 'screen'))
    const screen = helper && legal(helper).find(order => order.kind === 'screen')
    return screen ? [drives, screen] : [drives]
  }
  const shotOrder = release()
  return shotOrder ? [shotOrder] : delivery ? [delivery] : drives ? [drives] : []
}

export function planTurnV2(match: Match, team: Team, style: DefenseStyle = 'balanced'): Command[] {
  if (fullCourt(match)) return fullCourtPlan(match, team, style)
  const baseline = planTurnV1(match, team, style)
  if (match.turn > TURN_LIMIT || !match.athletes.some(player => player.signature === 'cut-and-finish' || player.signature === 'jump-lane')) return baseline
  const holder = athleteById(match, match.holder)
  const squad = match.athletes.filter(player => player.team === team)
  const opposition = match.athletes.filter(player => player.team !== team)
  if (holder.team === team) return attackWithSignatures(match, holder, squad, opposition, baseline)

  return defendAgainstSignatures(match, holder, squad, opposition, baseline)
}

function defendAgainstSignatures(match: Match, holder: Athlete, squad: Athlete[], opposition: Athlete[], baseline: Command[]) {
  const court = fullCourt(match)
  const passes = legalCommands(match, holder.id).filter(command => command.kind === 'pass' || command.kind === 'lead')
    .filter(command => court || command.kind === 'pass')
  const readers = laneReaders(squad, player => projectAssignment(match, player))
  const reserved = readers.find(player => passes.some(pass => {
    const target = athleteById(match, pass.target)
    return threatensLane([player], holder.position, court ? projectAssignment(match, target) : target.position)
  }))
  const plan = baseline.filter(order => order.athlete !== reserved?.id)
  if (!opposition.some(player => player.signature === 'cut-and-finish')) return plan
  const attack = attackWithSignatures(match, holder, opposition, squad,
    court ? fullCourtPlan(match, holder.team, 'balanced') : planTurnV1(match, holder.team))
  const cut = attack.find(order => order.kind === 'cut-and-finish')
  if (!cut || plan.length >= 3) return plan
  const runner = athleteById(match, cut.athlete)
  const destination = projectAssignment(match, runner, cut)
  const relay = attack.find(order => order.kind === 'relay')
  const passer = relay ? athleteById(match, relay.athlete) : holder
  const candidates = squad.filter(player => player.id !== reserved?.id
    && !plan.some(order => order.athlete === player.id))
    .flatMap(player => legalCommands(match, player.id).filter(order => order.kind === 'deny' && order.target === runner.id))
  const response = choose(candidates, order => {
    const defender = athleteById(match, order.athlete)
    const at = projectAssignment(match, defender, order)
    const lane = distanceToSegment(at, passer.position, destination)
    const contest = distance(at, destination)
    return (lane <= 3 ? 12 : 0) - lane - contest * 0.4
  })
  if (response) plan.push(response)
  return plan
}

export function planTurnV3(match: Match, team: Team, style: DefenseStyle = 'balanced'): Command[] {
  if (!fullCourt(match)) return planTurnV2(match, team, style)
  if (finished(match)) return []
  const holder = athleteById(match, match.holder)
  const squad = match.athletes.filter(player => player.team === team)
  const opposition = match.athletes.filter(player => player.team !== team)
  const baseline = fullCourtPlan(match, team, style)
  const signatures = match.athletes.some(player => player.signature === 'cut-and-finish' || player.signature === 'jump-lane')
  if (holder.team === team) return signatures ? attackWithSignatures(match, holder, squad, opposition, baseline) : baseline

  if (style === 'switch' || style === 'help' || style === 'stay') {
    const mark = baseline.find(order => order.kind === 'mark')
    const role = choose(squad.filter(player => player.id !== mark?.athlete && legalCommands(match, player.id).some(order => order.kind === style)),
      player => player.strength - distance(player.position, style === 'switch' ? holder.position : attackingBasket(match, holder.team)) * .48)
    const response = role && legalCommands(match, role.id).find(order => order.kind === style)
    if (response) baseline.splice(mark ? 1 : 0, baseline.length, response)
  }
  return signatures ? defendAgainstSignatures(match, holder, squad, opposition, baseline) : baseline
}

function screenPlays(match: Match, holder: Athlete) {
  const projected = { ...match, athletes: match.athletes.map(player => player.team === holder.team ? player
    : { ...player, position: projectAssignment(match, player) }) }
  const passes = legalCommands(match, holder.id).filter(order => order.kind === 'pass')
  return passes.flatMap(pass => {
    const receiver = athleteById(match, pass.target)
    return legalCommands(match, receiver.id).flatMap(support => {
      if (support.kind !== 'pop-screen' && support.kind !== 'roll-screen') return []
      const route = projectScreen(match, receiver, support.kind)
      if (!route || route.travel < 2) return []
      const shot = shotEstimate(projected, { ...receiver, position: route.position }, new Set([route.defender]))
      const pop = support.kind === 'pop-screen'
      if (pop ? shot.points !== 3 || shot.range > 34 : shot.range > rollShotRange(match)) return []
      const defense = projected.athletes.filter(player => player.team !== holder.team && player.id !== route.defender)
      const completion = basketPass(holder, route.position, defense)
      return [{ pass, support, route, value: shot.chance * shot.points * completion }]
    })
  })
}

export function planTurn(match: Match, team: Team, style: DefenseStyle = 'balanced'): Command[] {
  const baseline = planTurnV3(match, team, style)
  if (match.rulesVersion !== RULES_VERSION || finished(match) || match.phase !== 'half-court') return baseline
  const holder = athleteById(match, match.holder)
  const shot = shotEstimate(match, holder)
  if (holder.team === team && baseline[0]?.kind !== 'shoot') {
    const cuts = match.athletes.filter(player => player.team === team && masteryOrder(player, 'cut'))
      .flatMap(player => legalCommands(match, player.id).flatMap(order => {
        if (order.kind !== 'cut') return []
        const position = projectAssignment(match, player, order)
        const defense = match.athletes.filter(defender => defender.team !== team)
        const chance = basketPass(holder, position, defense)
        const pass = legalCommands(match, holder.id).find(command => command.kind === 'lead' && command.target === player.id)
        const value = shotEstimate(match, { ...player, position }).chance
        return pass && chance >= 0.72 && value >= shot.chance + 12 ? [{ pass, order, value }] : []
      }))
    const burst = choose(cuts, option => option.value)
    if (burst) return [burst.pass, burst.order]
  }
  const postOptions = match.athletes.filter(player => player.team === holder.team && player.signature === 'paint-control')
    .flatMap(post => legalCommands(match, post.id).flatMap(order => {
      if (order.kind !== 'seal-post') return []
      const pass = legalCommands(match, holder.id).find(delivery => delivery.kind === 'pass' && delivery.target === post.id)
      const defender = athleteById(match, order.target)
      const position = projectAssignment(match, post, order)
      if (!pass || distance(position, attackingBasket(match, holder.team)) > POST_FINISH_RANGE
        || distance(position, defender.position) > 4.5) return []
      return [{ post, order, pass, defender, value: shotEstimate(match, { ...post, position }, new Set([defender.id])).chance }]
    }))
  if (holder.team === team && baseline[0]?.kind !== 'shoot' && !baseline.some(order => order.kind === 'relay')) {
    const seal = choose(postOptions.filter(play => play.value >= 52 && !defenderFrontsPost(holder, play.post, play.defender)), play => play.value)
    if (seal) return [seal.pass, seal.order]
  } else if (holder.team !== team) {
    const front = choose(postOptions.filter(play => defenderFrontsPost(holder, play.post, play.defender)), play => play.value)
    const deny = front && legalCommands(match, front.defender.id).find(order => order.kind === 'deny' && order.target === front.post.id)
    if (deny) return [deny, ...baseline.filter(order => order.athlete !== deny.athlete)].slice(0, 3)
  }
  if (shot.range > 34 || !match.athletes.some(player => player.team !== holder.team && distance(player.position, holder.position) <= 8)) return baseline

  const plays = screenPlays(match, holder)
  if (holder.team === team) {
    // Keep a strong direct look or signature combination in preference to a more expensive play.
    let value = baseline[0]?.kind === 'shoot' ? shot.chance * shot.points + 8 : 66
    const delivery = baseline[0]
    if (delivery?.kind === 'pass' || delivery?.kind === 'lead') {
      const receiver = athleteById(match, delivery.target)
      const support = baseline.find(order => order.athlete === receiver.id)
      if (support?.kind === 'catch-shoot' || support?.kind === 'cut-and-finish') {
        const position = projectAssignment(match, receiver, support)
        const look = shotEstimate(match, { ...receiver, position })
        const defense = match.athletes.filter(player => player.team !== team)
        value = Math.max(value, look.chance * look.points * basketPass(holder, position, defense) + 4)
      }
      if (baseline.some(order => order.kind === 'relay')) return baseline
    }
    const play = choose(plays.filter(play => play.value > value), play => play.value)
    return play ? [play.pass, play.support] : baseline
  }

  const marker = baseline.find(order => order.kind === 'mark')
  const candidates = plays.filter(play => play.value >= 45).flatMap(play => {
    const kind = play.support.kind === 'pop-screen' ? 'track-pop' : 'tag-roll'
    return match.athletes.flatMap(defender => {
      if (defender.team !== team || defender.id === play.route.defender || defender.id === marker?.athlete) return []
      const previous = baseline.find(order => order.athlete === defender.id)
      if (!previous && defender.signature === 'jump-lane') return []
      const options = legalCommands(match, defender.id)
      const wall = kind === 'tag-roll' && options.find(command => command.kind === 'wall-rim'
        && distance(projectAssignment(match, defender, command), play.route.position) <= SCREEN_CONTEST_RANGE)
      const order = wall || options.find(command => command.kind === kind && command.target === play.pass.target)
      if (!order) return []
      const destination = projectAssignment(match, defender, order)
      const gap = distance(destination, play.route.position)
      if (gap > SCREEN_CONTEST_RANGE) return []
      const from = distance(defender.position, destination)
      return [{ order, value: play.value - gap * 4 - from + (order.kind === 'wall-rim' ? 5 : 0) }]
    })
  })
  const response = choose(candidates, candidate => candidate.value)
  if (!response) return baseline
  const remaining = baseline.filter(order => order.athlete !== response.order.athlete)
  const routine = remaining.findIndex(order => order.kind !== 'mark' && order.kind !== 'deny')
  if (remaining.length === 3 && routine >= 0) remaining.splice(routine, 1)
  return remaining.length === 3 ? baseline : [...remaining, response.order]
}
