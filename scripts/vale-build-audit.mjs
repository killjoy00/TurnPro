import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import { planTurn as basketballAI, planTurnV1 as basketballV1 } from '../src/opponent.ts'
import { planTurn as soccerAI, planTurnV1 as soccerV1 } from '../src/soccer-opponent.ts'
import { clubAthlete, createClub, readClub, setStarter } from '../src/club.ts'
import { beginClubFixture } from '../src/club-fixture.ts'
import { quickStep, recoveryBonus } from '../src/athletics.ts'

const pairs = Number(process.argv[2] ?? 240)
const seedBase = Number(process.argv[3] ?? 1900001)
if (!Number.isSafeInteger(pairs) || pairs < 1) throw new Error('Supply a positive number of paired seeds.')
if (!Number.isSafeInteger(seedBase) || seedBase < 0 || seedBase + (pairs - 1) * 65537 > 0xffffffff) {
  throw new Error('Supply a starting seed that keeps the requested band within the 32-bit seed range.')
}

const builds = {
  Playmaker: { signature: 'relay', passive: 'thread-pass', skill: 'passing', trait: 'composure' },
  Finisher: { signature: 'cut-and-finish', passive: 'quick-step', skill: 'finishing', trait: 'speed' },
  Defender: { signature: 'jump-lane', passive: 'second-wind', skill: 'defense', trait: 'endurance' },
}

function clubMatch(sport, build, seed, role, component) {
  const { signature, passive, skill, trait } = builds[build]
  const club = setStarter(createClub(sport), sport, role, 'vale')
  club.league.seedOffset = seed
  const vale = clubAthlete(club, 'vale')
  Object.assign(vale, { specialty: build })
  vale.xp[sport] = 6
  vale.mastery[build] = 3
  if (component === 'full' || component === 'signature') {
    vale.learned[sport] = [signature]
    vale.signature[sport] = signature
  }
  if (component === 'full' || component === 'training') {
    vale.technical[sport][skill] = 1
    vale.athletics[trait] = 1
  }
  if (component === 'full' || component === 'passive') vale.equipped[sport] = passive
  const reed = clubAthlete(club, 'reed')
  if (component !== 'no-signatures') {
    reed.xp[sport] = 3
    reed.mastery.Playmaker = 3
    reed.learned[sport] = ['relay']
    reed.signature[sport] = 'relay'
  }
  const match = beginClubFixture(readClub(JSON.stringify(club))).pending.start.match
  if (component !== 'full' && component !== 'job') {
    const player = match.athletes.find(athlete => athlete.clubId === 'vale')
    player.passing -= build === 'Playmaker' ? 2 : build === 'Finisher' ? -1 : 0
    player[sport === 'basketball' ? 'shooting' : 'finishing'] -= build === 'Finisher' ? 2 : -1
    if (build === 'Defender') player.defense -= 2
  }
  return match
}

function distributionPlan(match, team, style) {
  const baseline = basketballV1(match, team, style)
  const holder = basketball.athleteById(match, match.holder)
  if (holder.team !== team || basketball.shotEstimate(match, holder).chance >= 65) return baseline
  const passes = basketball.legalCommands(match, holder.id).filter(order => order.kind === 'pass')
    .map(order => {
      const receiver = basketball.athleteById(match, order.target)
      const followUp = basketball.legalCommands(match, receiver.id).find(next => next.kind === 'catch-shoot')
      return { order, followUp, shot: basketball.shotEstimate(match, receiver).chance }
    }).filter(({ followUp }) => followUp).sort((a, b) => b.shot - a.shot)
  const pass = passes[0]
  return pass ? [pass.order, pass.followUp] : baseline
}

function play(sport, build, seed, scenario, component) {
  const isCourt = sport === 'basketball'
  const engine = isCourt ? basketball : soccer
  const homePolicy = isCourt ? basketballAI : soccerAI
  const awayPolicy = scenario.distribution ? distributionPlan : isCourt
    ? (scenario.adaptive ? basketballAI : basketballV1) : (scenario.adaptive ? soccerAI : soccerV1)
  let match = clubMatch(sport, build, seed, scenario.role, component)
  if (!isCourt) match.shapes[1] = scenario.style
  const id = `0-${scenario.role}`
  const stats = { win: 0, draw: 0, for: 0, against: 0, shots: 0, chance: 0, turnovers: 0,
    valeCuts: 0, valeFinishes: 0, valeLaneReads: 0, valeTurnoversForced: 0, valeUnassigned: 0,
    valeRecovered: 0, secondWindStamina: 0, quickStepOrders: 0, valeEndStamina: 0, relayFinishes: 0, completedRelays: 0, catchShots: 0, redirected: 0,
    cededProgression: 0, concededExpectedPoints: 0, divertedProgression: 0, divertedExpectedPoints: 0 }
  while (!engine.finished(match)) {
    const home = homePolicy(match, 0)
    const away = awayPolicy(match, 1, scenario.style)
    const possession = engine.athleteById(match, match.holder).team
    const vale = engine.athleteById(match, id)
    const order = home.find(command => command.athlete === id)
    const next = engine.resolveTurn(match, [home, away])
    const outcomes = next.events.flatMap(event => event.outcome ? [event.outcome] : [])
    const shots = outcomes.filter(event => event.type === 'shot')
    const deliveries = outcomes.filter(event => event.type === 'delivery')
    const homeShots = shots.filter(shot => shot.actor.team === 0)
    stats.shots += homeShots.length
    stats.chance += homeShots.reduce((total, shot) => total + shot.chance, 0)
    stats.catchShots += homeShots.filter(shot => shot.source === 'catch-shoot').length
    stats.valeFinishes += homeShots.filter(shot => shot.actor.id === id && shot.source === 'cut-and-finish').length
    stats.completedRelays += deliveries.filter(pass => pass.completed && pass.action === 'relay' && pass.actor.team === 0).length
    if (homeShots.some(shot => shot.actor.id === id && shot.source === 'cut-and-finish')
      && deliveries.some(pass => pass.action === 'relay' && pass.completed)) stats.relayFinishes++
    const laneReads = deliveries.filter(pass => pass.reaction?.actor.id === id)
    stats.valeLaneReads += laneReads.length
    stats.valeTurnoversForced += laneReads.filter(pass => pass.reaction.decisive).length
    if (possession === 0 && next.events.some(event => event.kind === 'turnover')) stats.turnovers++
    if (order?.kind === 'cut-and-finish') {
      stats.valeCuts++
      if (quickStep(vale, true)) stats.quickStepOrders++
    }
    const attackValue = plays => ({
      territory: plays.filter(event => event.type === 'delivery' && event.actor.team === 1 && event.completed)
        .reduce((total, pass) => total + pass.progression, 0),
      points: plays.filter(event => event.type === 'shot' && event.actor.team === 1)
        .reduce((total, chance) => total + chance.chance * chance.points / 100, 0),
    })
    const actual = attackValue(outcomes)
    stats.cededProgression += actual.territory
    stats.concededExpectedPoints += actual.points
    if (possession === 1 && vale.signature === 'jump-lane' && scenario.adaptive) {
      const masked = { ...match, athletes: match.athletes.map(player => player.id === id ? { ...player, signature: undefined } : player) }
      const withoutRead = awayPolicy(masked, 1, scenario.style)
      if (JSON.stringify(away[0]) !== JSON.stringify(withoutRead[0])) {
        stats.redirected++
        const alternative = engine.resolveTurn(match, [home, withoutRead])
        const counterfactual = attackValue(alternative.events.flatMap(event => event.outcome ? [event.outcome] : []))
        stats.divertedProgression += counterfactual.territory - actual.territory
        stats.divertedExpectedPoints += counterfactual.points - actual.points
      }
    }
    if (!order) {
      stats.valeUnassigned++
      const gain = Math.max(0, engine.athleteById(next.match, id).stamina - vale.stamina)
      stats.valeRecovered += gain
      if (vale.technique === 'second-wind') stats.secondWindStamina += Math.max(0, gain - (isCourt ? 6 : 5) - recoveryBonus(vale))
    }
    match = next.match
  }
  const [own, rival] = match.score
  Object.assign(stats, { win: Number(own > rival), draw: Number(own === rival),
    for: own, against: rival, valeEndStamina: engine.athleteById(match, id).stamina })
  return stats
}

function summarize(matches) {
  const sums = Object.fromEntries(Object.keys(matches[0]).map(key =>
    [key, matches.reduce((total, match) => total + match[key], 0)]))
  const rounded = number => Number(number.toFixed(2))
  return {
    wins: sums.win, draws: sums.draw, losses: matches.length - sums.win - sums.draw,
    scoreFor: rounded(sums.for / matches.length), scoreAgainst: rounded(sums.against / matches.length),
    shots: sums.shots, meanShotChance: sums.shots ? rounded(sums.chance / sums.shots) : null, turnovers: sums.turnovers,
    valeCuts: sums.valeCuts, valeFinishes: sums.valeFinishes, valeLaneReads: sums.valeLaneReads,
    causalLaneTurnovers: sums.valeTurnoversForced, relayFinishes: sums.relayFinishes, valeUnassigned: sums.valeUnassigned,
    valeRecoveredPerUnassigned: rounded(sums.valeRecovered / Math.max(1, sums.valeUnassigned)),
    valeEndStamina: rounded(sums.valeEndStamina / matches.length),
    completedRelays: sums.completedRelays, catchShots: sums.catchShots, redirected: sums.redirected,
    cededProgression: rounded(sums.cededProgression / matches.length),
    concededExpectedPoints: rounded(sums.concededExpectedPoints / matches.length),
    divertedProgression: rounded(sums.divertedProgression), divertedExpectedPoints: rounded(sums.divertedExpectedPoints),
    quickStepOnCutOrders: sums.quickStepOrders, extraStaminaFromSecondWind: sums.secondWindStamina,
  }
}

function winDifference(finisher, defender) {
  const deltas = finisher.map(({ win }, index) => win - defender[index].win)
  const mean = deltas.reduce((a, b) => a + b, 0) / pairs
  const spread = pairs > 1
    ? 1.96 * Math.sqrt(deltas.reduce((total, delta) => total + (delta - mean) ** 2, 0) / (pairs * (pairs - 1))) : 0
  return { percentagePoints: +(mean * 100).toFixed(1), approximate95PercentInterval: spread
    ? [+(100 * (mean - spread)).toFixed(1), +(100 * (mean + spread)).toFixed(1)] : null }
}

const scenarios = {
  basketball: [
    { label: 'Switch defense with the earlier policy', style: 'switch', role: 1, adaptive: false },
    { label: 'Switch defense with signature awareness', style: 'switch', role: 1, adaptive: true },
    { label: 'Pass denial with signature awareness', style: 'pressure', role: 1, adaptive: true },
    { label: 'Pass-first rival; Vale at small forward', style: 'pressure', role: 2, distribution: true },
  ],
  soccer: [
    { label: 'High press with the earlier policy', style: 'press', role: 8, adaptive: false },
    { label: 'High press with signature awareness', style: 'press', role: 8, adaptive: true },
    { label: 'Compact shape with signature awareness', style: 'compact', role: 8, adaptive: true },
    { label: 'High press with the earlier policy; Vale at attacking midfield', style: 'press', role: 7, adaptive: false },
    { label: 'High press with signature awareness; Vale at attacking midfield', style: 'press', role: 7, adaptive: true },
  ],
}

const components = ['no-signatures', 'control', 'job', 'signature', 'passive', 'training', 'full']
const report = Object.entries(scenarios).flatMap(([sport, scripts]) => scripts.map(scenario => {
  const variants = []
  for (const build of Object.keys(builds)) {
    for (const component of components) {
      const matches = Array.from({ length: pairs }, (_, i) => play(sport, build, seedBase + i * 65537, scenario, component))
      variants.push({ build, component, ...summarize(matches), matches })
    }
  }
  const find = (build, component) => variants.find(variant => variant.build === build && variant.component === component).matches
  return { sport, scenario: scenario.label, pairs, seedBase,
    swing: winDifference(find('Finisher', 'full'), find('Defender', 'full')),
    variants: variants.map(({ matches, ...variant }) => variant),
  }
}))

console.log(JSON.stringify(report, null, 2))
