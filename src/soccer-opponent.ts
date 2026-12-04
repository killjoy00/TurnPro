import { masteryOrder } from './athlete-abilities.ts'
import { clamp, distance } from './math.ts'
import { findAthlete, type Team } from './match.ts'
import { laneReaders, threatensLane } from './opponent-lanes.ts'
import {
  attackGoal, baseAssignment, commandTarget, direction, isPass, legalCommands, passEstimate,
  overlappingBack, previewCutback, previewMovement, previewPass, runDestination, shotEstimate, startsOffside, HALF_TURNS, PITCH, SHOT_RANGE,
  coversBoxCatch, coversBoxRotation, PREVIOUS_RULES_VERSION, RULES_VERSION, TRACK_OVERLAP_RANGE,
  type Command, type Footballer, type Match, TURN_LIMIT,
} from './soccer.ts'

export function planTurnV1(match: Match, team: Team): Command[] {
  if (match.turn > TURN_LIMIT) return []
  const holder = findAthlete(match.athletes, match.holder)
  const squad = match.athletes.filter(player => player.team === team)
  const options = squad.flatMap(player => legalCommands(match, player.id))
  const plan: Command[] = []
  if (holder.team === team) {
    const legacy = match.rulesVersion === PREVIOUS_RULES_VERSION
    const attack = direction(match, team)
    const passes = options.filter(command => command.kind === 'pass' || command.kind === 'through' || command.kind === 'cross')
    const runs = options.filter(command => command.kind === 'run')
    const preferredRun = (athlete: string) => {
      const player = findAthlete(squad, athlete)
      const channel = player.slot === 8 ? 0 : player.slot === 10 ? 2 : 1
      return runs.find(command => command.athlete === athlete && command.target === channel)
    }
    const rankedPasses = passes.filter(command => !startsOffside(match, holder, findAthlete(squad, command.target))).map(command => {
      const player = findAthlete(squad, command.target)
      const setup = command.kind === 'pass' ? undefined : preferredRun(player.id)
      const receive = setup ? runDestination(match, player, setup.target) : player.position
      const lead = command.kind === 'through' ? attack * 4 : 0
      const projected = legacy ? null : previewPass(match, command, setup ? [setup] : [])
      const arrival = projected?.destination ?? { x: clamp(receive.x + lead, 2.5, PITCH.width - 2.5), y: receive.y }
      const estimate = projected ?? passEstimate(match, holder, arrival, command.kind)
      const progress = attack * (arrival.x - holder.position.x)
      const goal = shotEstimate(match, { ...player, position: arrival }).goal
      const value = estimate.chance * 0.84 + progress * 0.9 + goal * 0.5
        + (command.kind === 'cross' ? 7 : command.kind === 'through' ? -5 : 0)
      return { command, setup, value, progress, chance: estimate.chance }
    }).sort((a, b) => b.value - a.value)
    const forward = rankedPasses.find(({ command, chance, progress }) =>
      chance >= (command.kind === 'through' ? (legacy ? 70 : 64) : 60) && progress >= 5)
    const safe = rankedPasses.find(pass => pass.command.kind === 'pass' && pass.chance >= 60)
    const shot = options.find(command => command.kind === 'shoot')
    const carry = options.find(command => command.kind === 'carry')
    const look = shotEstimate(match, holder)
    const pass = forward ?? (look.pressure > 0 ? safe : undefined)
    const ball = shot && (look.goal >= (legacy ? 21 : 16) || match.turn % HALF_TURNS === 0)
      ? shot : pass?.command ?? carry ?? shot ?? safe?.command ?? rankedPasses[0]?.command
    if (ball) plan.push(ball)
    if (ball === pass?.command && pass?.setup) plan.push(pass.setup)

    const goal = attackGoal(match, team)
    const support = runs.map(command => {
      const player = findAthlete(squad, command.athlete)
      const to = commandTarget(match, command)!
      const wing = player.slot === 8 ? 0 : player.slot === 10 ? 2 : 1
      const receiver = ball && 'target' in ball && ball.target === player.id
      const value = (player.slot >= 7 ? 12 : 0) + (command.target === wing ? 14 : 0)
        + (receiver && ball.kind !== 'pass' ? 15 : 0) - distance(to, goal) * 0.12
      return { command, value }
    }).sort((a, b) => b.value - a.value)
    for (const { command } of support) {
      if (plan.length === match.commandLimit) break
      if (!plan.some(placed => placed.athlete === command.athlete)) plan.push(command)
    }
  } else {
    const pressers = options.filter(command => command.kind === 'press')
      .sort((a, b) => distance(findAthlete(squad, a.athlete).position, holder.position)
        - distance(findAthlete(squad, b.athlete).position, holder.position))
    const shape = match.shapes[team]
    const close = pressers[0] && distance(findAthlete(squad, pressers[0].athlete).position, holder.position) <= 13
    const count = shape === 'press' ? (close ? 3 : 2) : shape === 'compact' ? 0 : close ? 2 : 1
    plan.push(...pressers.slice(0, count))
    const cover = options.filter(command => command.kind === 'hold' && !plan.some(placed => placed.athlete === command.athlete))
      .sort((a, b) => {
        const left = findAthlete(squad, a.athlete)
        const right = findAthlete(squad, b.athlete)
        return (shape === 'compact' ? (left.slot <= 5 ? 0 : 30) - (right.slot <= 5 ? 0 : 30) : 0)
          + Math.abs(left.position.y - holder.position.y) - Math.abs(right.position.y - holder.position.y)
      })
    plan.push(...cover.slice(0, match.commandLimit - plan.length))
  }
  return plan
}

function attackWithSignatures(match: Match, holder: Footballer, squad: Footballer[], defense: Footballer[], baseline: Command[]): Command[] {
  const available = legalCommands(match, holder.id)
  const passes = available.filter(isPass)
  const projected = defense.map(player => ({ ...player, position: baseAssignment(match, player.id).target }))
  const readers = laneReaders(projected, player => player.position)
  const approaches = { ...match, athletes: [...squad, ...projected] }
  const delivery = (pass: ReturnType<typeof previewPass>, kind: (typeof passes)[number]['kind']) =>
    pass.offside || ((kind === 'pass' || kind === 'through') && threatensLane(readers, holder.position, pass.destination))
      ? 0 : pass.chance / 100
  const shot = shotEstimate(match, holder)
  let bestValue = baseline[0]?.kind === 'shoot' ? shot.goal + 2 : 8
  let best: Command[] | undefined

  for (const runner of squad.filter(player => player.id !== holder.id && player.signature === 'cut-and-finish')) {
    for (const cut of legalCommands(match, runner.id).filter(command => command.kind === 'cut-and-finish')) {
      for (const pass of passes.filter(command => command.target === runner.id)) {
        if (match.commandLimit < 2) break
        const reception = previewPass(match, pass, [cut])
        const look = shotEstimate(approaches, { ...runner, position: reception.destination })
        const chance = delivery(reception, pass.kind)
        if (look.range <= SHOT_RANGE && chance >= 0.62 && look.goal * chance > bestValue) {
          bestValue = look.goal * chance
          best = [pass, cut]
        }
      }
      if (match.commandLimit < 3) continue
      for (const first of passes.filter(command => command.kind === 'pass')) {
        const relay = findAthlete(squad, first.target)
        const second = legalCommands(match, relay.id).find(order => order.kind === 'relay' && order.target === runner.id)
        if (!second) continue
        const reception = previewPass(match, first, [second])
        const start = delivery(reception, first.kind)
        const source = { ...relay, position: reception.destination }
        const end = runDestination(match, runner, cut.target)
        if (start < 0.66 || distance(source.position, end) > 37 || threatensLane(readers, source.position, end)) continue
        const relayField = { ...approaches, athletes: approaches.athletes.map(player => player.id === runner.id
          ? { ...runner, position: end } : player) }
        if (startsOffside(relayField, source, { ...runner, position: end })) continue
        const finish = passEstimate(relayField, source, end, 'pass').chance / 100
        const look = shotEstimate(relayField, { ...runner, position: end })
        const value = look.goal * start * finish - 1
        if (look.range <= SHOT_RANGE && finish >= 0.66 && value > bestValue) {
          bestValue = value
          best = [first, second, cut]
        }
      }
    }
  }
  if (best) return best

  const initial = baseline[0]
  if (initial && (initial.kind === 'pass' || initial.kind === 'through')) {
    const reception = previewPass(match, initial, baseline)
    if (threatensLane(readers, holder.position, reception.destination)) {
      const alternatives = passes.map(pass => {
        const preview = previewPass(match, pass, [])
        const chance = delivery(preview, pass.kind)
        const progress = direction(match, holder.team) * (preview.destination.x - holder.position.x)
        return { pass, chance, value: chance * 60 + progress * 0.9 }
      }).filter(candidate => candidate.chance >= 0.62).sort((a, b) => b.value - a.value)
      const otherPlay = available.find(command => command.kind === 'shoot' && shot.goal >= 16)
        ?? alternatives[0]?.pass ?? available.find(command => command.kind === 'carry' || command.kind === 'shoot')
      if (otherPlay) return [otherPlay]
    }
  }
  return baseline
}

export function planTurnV2(match: Match, team: Team): Command[] {
  const baseline = planTurnV1(match, team)
  if (match.turn > TURN_LIMIT || match.rulesVersion === PREVIOUS_RULES_VERSION
    || !match.athletes.some(player => player.signature === 'cut-and-finish' || player.signature === 'jump-lane')) return baseline
  const holder = findAthlete(match.athletes, match.holder)
  const squad = match.athletes.filter(player => player.team === team)
  const opposition = match.athletes.filter(player => player.team !== team)
  if (holder.team === team) return attackWithSignatures(match, holder, squad, opposition, baseline)

  const lanes = legalCommands(match, holder.id).filter(command => command.kind === 'pass' || command.kind === 'through')
    .map(pass => previewPass(match, pass, []).destination)
  const readers = laneReaders(squad.filter(player => player.slot !== 0), player => baseAssignment(match, player.id).target)
  const reserved = readers.find(player => lanes.some(to => threatensLane([player], holder.position, to)))
  const plan = baseline.filter(order => order.athlete !== reserved?.id)
  const goal = attackGoal(match, holder.team)
  const cutter = opposition.filter(player => player.signature === 'cut-and-finish'
    && legalCommands(match, player.id).some(command => command.kind === 'cut-and-finish'))
    .sort((a, b) => distance(a.position, goal) - distance(b.position, goal))[0]
  if (cutter) {
    const eligible = squad.filter(player => player.id !== reserved?.id
      && direction(match, holder.team) * (player.position.x - cutter.position.x) >= -2
      && legalCommands(match, player.id).some(order => order.kind === 'hold'))
      .sort((a, b) => distance(a.position, cutter.position) - distance(b.position, cutter.position))
    const marker = eligible[0]
    if (marker) {
      const index = plan.findIndex(order => order.athlete === marker.id)
      const hold = { athlete: marker.id, kind: 'hold' } as const
      if (index >= 0) plan[index] = hold
      else if (plan.length < match.commandLimit) plan.push(hold)
      else plan[plan.length - 1] = hold
    }
  }
  return plan
}

export function planTurnV4(match: Match, team: Team): Command[] {
  const baseline = planTurnV2(match, team)
  if (match.rulesVersion === PREVIOUS_RULES_VERSION || match.turn > TURN_LIMIT) return baseline
  const holder = findAthlete(match.athletes, match.holder)
  const primary = baseline.find(order => order.athlete === holder.id)
  if (holder.team !== team || primary?.kind === 'shoot'
    || baseline.some(order => order.kind === 'relay' || order.kind === 'cut-and-finish')) return baseline

  const opposition = match.athletes.filter(player => player.team !== team && player.slot !== 0)
  const readers = laneReaders(opposition, player => baseAssignment(match, player.id).target)
  const nearest = (point: Footballer['position']) => Math.min(14, ...opposition.map(player => distance(point, player.position)))
  if (nearest(holder.position) > 10) return baseline
  const forward = direction(match, team)
  const ranges = (point: Footballer['position']) => forward * (point.x - holder.position.x)
  const score = (chance: number, to: Footballer['position']) => chance * 0.75 + ranges(to) + nearest(to) * 2
  const old = primary && isPass(primary) ? previewPass(match, primary, baseline) : undefined
  const threshold = old ? score(old.chance, old.destination) + 6 : 67
  const alternatives = legalCommands(match, holder.id).filter(order => order.kind === 'switch-field' || order.kind === 'through')
    .flatMap(order => {
      const support = legalCommands(match, order.target).filter(option => order.kind === 'switch-field'
        ? option.kind === 'show-wide' : option.kind === 'run')
      return [[], ...support.map(option => [option])].map(setup => {
        const preview = previewPass(match, order, setup)
        return { order, setup, preview, value: score(preview.chance, preview.destination) - setup.length * 2 }
      })
    }).filter(({ order, preview }) => !preview.offside && preview.chance >= 66
      && (order.kind === 'switch-field' || !threatensLane(readers, holder.position, preview.destination))
      && nearest(preview.destination) >= 8 && ranges(preview.destination) >= (order.kind === 'switch-field' ? -5 : 5))
    .sort((a, b) => b.value - a.value)
  const better = alternatives[0]
  if (!better || better.value < threshold) return baseline
  return [better.order, ...better.setup, ...baseline.filter(order => order.athlete !== holder.id && order.athlete !== better.order.target)]
    .slice(0, match.commandLimit)
}

export function planTurnV5(match: Match, team: Team): Command[] {
  const baseline = planTurnV4(match, team)
  if (match.turn > TURN_LIMIT || match.rulesVersion === PREVIOUS_RULES_VERSION) return baseline
  const winger = findAthlete(match.athletes, match.holder)
  const back = overlappingBack(match, winger)
  if (!back) {
    // Start the supporting run when a teammate plays out to the wing.
    const feed = baseline.find(order => order.athlete === winger.id && isPass(order))
    if (winger.team !== team || !feed || !isPass(feed)) return baseline
    const receiver = findAthlete(match.athletes, feed.target)
    if (receiver.slot !== 8 && receiver.slot !== 10) return baseline
    const left = receiver.slot === 8
    const supporting = findAthlete(match.athletes, `${team}-${left ? 1 : 4}`)
    const run = legalCommands(match, supporting.id).find(order => order.kind === 'run' && order.target === (left ? 0 : 2))
    if (!run || baseline.some(order => order.kind === 'relay' || order.kind === 'cut-and-finish')) return baseline
    return [feed, ...baseline.filter(order => order.athlete === receiver.id), run,
      ...baseline.filter(order => ![winger.id, receiver.id, supporting.id].includes(order.athlete))].slice(0, match.commandLimit)
  }
  const overlaps = legalCommands(match, back.id).filter((order): order is Extract<Command, { kind: 'overlap' }> & { target: string } =>
    order.kind === 'overlap' && order.target !== undefined)
  if (winger.team === team && baseline.some(order => order.kind === 'shoot' || order.kind === 'relay' || order.kind === 'cut-and-finish')) return baseline
  if (!overlaps.length) {
    const run = legalCommands(match, back.id).find(order => order.kind === 'overlap')
    if (winger.team !== team || !run || distance(winger.position, back.position) > 36) return baseline
    const pressured = match.athletes.some(player => player.team !== team && distance(player.position, winger.position) <= 7)
    const keep = baseline.filter(order => order.athlete !== back.id && (order.athlete !== winger.id || pressured))
    return [run, ...keep].slice(0, match.commandLimit)
  }
  const outlet = { athlete: winger.id, kind: 'pass', target: back.id } as const
  const first = previewPass(match, outlet, [overlaps[0]])
  if (first.offside || direction(match, winger.team) * (first.destination.x - winger.position.x) <= 0
    || !legalCommands(match, winger.id).some(order => order.kind === 'pass' && order.target === back.id)) return baseline

  if (team !== winger.team) {
    const trackers = match.athletes.filter(player => player.team === team && player.slot !== 0)
      .sort((left, right) => distance(left.position, first.destination) - distance(right.position, first.destination))
    // Keep the first presser on the ball. A covering teammate can take the overlapping runner.
    const presser = baseline.find(order => order.kind === 'press')?.athlete
    for (const defender of trackers) {
      if (presser === defender.id) continue
      const track = legalCommands(match, defender.id).find(order => order.kind === 'track-overlap')
      if (track && distance(previewMovement(match, track)!, first.destination) <= TRACK_OVERLAP_RANGE) {
        return [track, ...baseline.filter(order => order.athlete !== defender.id)].slice(0, match.commandLimit)
      }
    }
    return baseline
  }

  if (first.chance < 65) return baseline
  // The third order can bring a midfielder into the return lane as the fullback goes outside.
  const options = overlaps.flatMap(overlap => {
    const target = findAthlete(match.athletes, overlap.target)
    const centralRun = legalCommands(match, target.id).find(order => order.kind === 'run' && order.target === 1)
    const setups: Command[][] = centralRun ? [[], [centralRun]] : [[]]
    return setups.flatMap(setup => {
      const second = previewCutback(match, overlap, setup)
      if (!second || second.chance < 62) return []
      const range = distance(second.to, attackGoal(match, team))
      return range <= SHOT_RANGE + 8 ? [{ target, overlap, setup, value: second.chance - range * 1.5 - setup.length }] : []
    })
  }).sort((a, b) => b.value - a.value)
  const best = options[0]
  if (!best) return baseline
  return [outlet, best.overlap, ...best.setup, ...baseline.filter(order =>
    order.athlete !== winger.id && order.athlete !== back.id && order.athlete !== best.target.id)].slice(0, match.commandLimit)
}

function boxPlays(match: Match, ball: Footballer) {
  const goal = attackGoal(match, ball.team)
  const legal = legalCommands(match, ball.id)
  const services = legal.filter(order => order.kind === 'cross' || order.kind === 'cutback')
  const back = overlappingBack(match, ball)
  const feed = back && legal.find((order): order is Extract<Command, { kind: 'pass' }> =>
    order.kind === 'pass' && order.target === back.id)
  const overlaps = feed && back ? legalCommands(match, back.id)
    .filter((order): order is Extract<Command, { kind: 'overlap' }> & { target: string } =>
      order.kind === 'overlap' && order.target !== undefined) : []
  return [...services, ...overlaps].flatMap(delivery => {
    const runner = findAthlete(match.athletes, delivery.target)
    const runs = legalCommands(match, runner.id).filter(order => order.kind === 'box-run'
      && (delivery.kind === 'cross' ? order.target !== 2 : order.target === 2))
    const order = delivery.kind === 'overlap' ? feed : delivery
    if (!order) return []
    return runs.flatMap(run => {
      const setup = delivery.kind === 'overlap' ? [delivery, run] : [run]
      const first = previewPass(match, order, setup)
      if (first.offside || !first.available || first.chance < 56) return []
      const cutback = delivery.kind === 'overlap' ? previewCutback(match, delivery, setup) : undefined
      if (delivery.kind === 'overlap' && (!cutback || cutback.chance < 52)) return []
      const arrival = cutback?.to ?? first.destination
      if (distance(arrival, goal) > SHOT_RANGE) return []
      const chance = (cutback?.chance ?? 100) * first.chance / 100
      const shot = shotEstimate(match, { ...runner, position: arrival })
      const room = Math.min(12, ...match.athletes.filter(player => player.team !== ball.team && player.slot !== 0)
        .map(defender => distance(defender.position, arrival)))
      return [{ runner, arrival, run, plan: [order, ...setup], value: chance * shot.goal / 100, room }]
    })
  })
}

function changeOfPace(match: Match, holder: Footballer, baseline: Command[]) {
  if (baseline.some(order => order.kind === 'shoot' || order.kind === 'relay' || order.kind === 'cut-and-finish')
    || !match.athletes.some(player => player.team === holder.team && player.signature === 'change-of-pace')) return
  const passes = legalCommands(match, holder.id).filter(order => order.kind === 'pass' || order.kind === 'through')
  const options = passes.flatMap(pass => legalCommands(match, pass.target).flatMap(order => {
    if (pass.kind === 'through' ? order.kind !== 'burst-behind' : order.kind !== 'check-feet') return []
    const preview = previewPass(match, pass, [order])
    if (preview.offside || preview.chance < 59) return []
    const original = previewPass(match, pass, [])
    const advance = direction(match, holder.team) * (preview.destination.x - original.destination.x)
    if (pass.kind === 'through' ? advance < 6 : preview.chance - original.chance < 9) return []
    return [{ pass, order, value: preview.chance + (pass.kind === 'through' ? advance * 2 : 0) }]
  })).sort((a, b) => b.value - a.value)
  const best = options[0]
  if (best) return [best.pass, best.order, ...baseline.filter(order =>
    order.athlete !== best.pass.athlete && order.athlete !== best.order.athlete)].slice(0, match.commandLimit)
}

export function planTurn(match: Match, team: Team): Command[] {
  const baseline = planTurnV5(match, team)
  if (match.rulesVersion !== RULES_VERSION || match.turn > TURN_LIMIT) return baseline
  const holder = findAthlete(match.athletes, match.holder)
  if (holder.team === team && masteryOrder(holder, 'shoot') && shotEstimate(match, holder, true).goal >= 24) {
    const shot = legalCommands(match, holder.id).find(order => order.kind === 'shoot')
    if (shot) return [shot]
  }
  const speedOption = holder.team === team ? changeOfPace(match, holder, baseline) : undefined
  if (Math.abs(holder.position.y - PITCH.length / 2) < 16 || distance(holder.position, attackGoal(match, holder.team)) > 52) return speedOption ?? baseline
  const plays = boxPlays(match, holder).sort((a, b) => b.value - a.value)

  if (holder.team === team) {
    if (baseline.some(order => order.kind === 'relay' || order.kind === 'cut-and-finish')) return baseline
    const threshold = baseline[0]?.kind === 'shoot' ? shotEstimate(match, holder).goal + 4 : 12
    const quality = (play: typeof plays[number]) => play.value - (12 - play.room) * 0.65
    const play = plays.sort((a, b) => quality(b) - quality(a))[0]
    if (!play || quality(play) <= threshold) return speedOption ?? baseline
    return [...play.plan, ...baseline.filter(order => !play.plan.some(chosen => chosen.athlete === order.athlete))]
      .slice(0, match.commandLimit)
  }

  const presser = baseline.find(order => order.kind === 'press')
  const tracker = baseline.find(order => order.kind === 'track-overlap')
  for (const play of plays.filter(option => option.value >= 8)) {
    const run = play.run.kind === 'box-run' ? play.run.target : undefined
    const marks = match.athletes.filter(player => player.team === team && player.id !== presser?.athlete && player.id !== tracker?.athlete
      && (player.signature !== 'jump-lane' || baseline.some(order => order.athlete === player.id)))
      .flatMap(player => legalCommands(match, player.id).filter(order =>
        order.kind === 'mark-runner' && order.target === play.runner.id || order.kind === 'rotate-box' && order.target === run))
      .map(order => ({ order, to: previewMovement(match, order, [play.run])! }))
      .filter(({ order, to }) => (order.kind === 'rotate-box' ? coversBoxRotation : coversBoxCatch)(match, holder.team, to, play.arrival))
      .map(({ order, to }) => ({ order, gap: distance(to, play.arrival) }))
      .sort((a, b) => Number(b.order.kind === 'rotate-box') - Number(a.order.kind === 'rotate-box') || a.gap - b.gap)
    const mark = marks[0]
    if (mark) {
      return [mark.order, ...baseline.filter(order => order.athlete !== mark.order.athlete)].slice(0, match.commandLimit)
    }
  }
  return baseline
}
