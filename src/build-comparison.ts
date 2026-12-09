import { technicalCeiling } from './prospects.ts'
import { equippedTransfer, TRANSFER_LEVEL } from './cross-sport-development.ts'
import * as basketball from './basketball.ts'
import * as soccer from './soccer.ts'
import * as hockey from './hockey.ts'
import * as football from './football.ts'
import { ADVANCED_SIGNATURES, SIGNATURES, SIGNATURE_XP, signatureAvailable, signatureMastery, signatureOrderCost, type Signature } from './athlete-abilities.ts'
import {
  athleteCanKeep, athleteIdentity, CAMP_SESSIONS, campSessions, canBookCamp, canLearnSignature, canSpecialize, canTrainTechnical, clubAthlete, keeperSlot, profile,
  expertSignatureFocus, ratings, ROLES, signatureVariant, TECHNIQUES, type Club, type ClubAthlete, unlocked, unlockRequirement,
} from './club.ts'
import { seasonSports, type Sport } from './league.ts'
import { BRANCH_MASTERY, type Specialty, type TechnicalSkill } from './progression.ts'
import type { AthleteBuild, AthleteSnapshot, PlanCommand, Technique } from './match.ts'

export interface Loadout {
  passive: Technique | null
  signature: Signature | null
  specialty?: Specialty
  branch?: Technique
  drill?: TechnicalSkill
  transfer?: boolean
  focus?: boolean
}

interface ExampleOrder {
  label: string
  stamina: number
}

export type BuildTrial =
  | { sport: 'basketball'; match: basketball.Match; athleteId: string }
  | { sport: 'soccer'; match: soccer.Match; athleteId: string }
  | { sport: 'hockey'; match: hockey.Match; athleteId: string }
  | { sport: 'football'; match: football.Match; athleteId: string }

interface Scenario {
  trial: BuildTrial
  label: string
  orders: Map<string, ExampleOrder>
  example?: { label: string; value: string }
}

export function equippedLoadout(athlete: ClubAthlete, sport: Sport): Loadout {
  const transfer = equippedTransfer(athlete, sport)
  const signature = athlete.signature[sport]
  return { passive: transfer ? null : athlete.equipped[sport], signature, ...(transfer ? { transfer: true } : {}),
    ...(signature && athlete.expertFocus?.[sport] === signature ? { focus: true } : {}) }
}

export function previewPositions(athlete: ClubAthlete, sport: Sport): number[] {
  return ROLES[sport].flatMap((_, slot) =>
    slot === keeperSlot(sport) && !athleteCanKeep(athlete) ? [] : [slot])
}

export function comparisonReadiness(club: Club, player: ClubAthlete, sport: Sport, loadout: Loadout) {
  const { passive, signature } = loadout
  const projected = Boolean(loadout.specialty || loadout.branch || loadout.drill)
  const passiveReady = loadout.transfer ? !passive && player.transfer?.destination === sport : unlocked(player, sport, passive)
  const signatureReady = signature === null || player.learned[sport].includes(signature)
  const focusReady = !loadout.focus || Boolean(signature && expertSignatureFocus(player, sport, signature)?.available)
  const ability = signature === null ? undefined : SIGNATURES[signature]
  const canBook = signature !== null && seasonSports(club.mode).includes(sport) && canLearnSignature(player, sport, signature)
    && canBookCamp(club, { athlete: player.id, kind: 'lesson', sport, signature })
  const remaining = CAMP_SESSIONS - campSessions(club).length
  return {
    ready: !projected && passiveReady && signatureReady && focusReady,
    canLearnAndEquip: !projected && passiveReady && canBook && !loadout.focus,
    passive: passiveReady ? 'Ready to equip · no camp session'
      : loadout.transfer ? 'Earn a transfer for this sport in Training' : passive && unlockRequirement(passive),
    signature: signatureReady ? 'Ready to equip · no camp session' : ability && {
      specialty: ability.specialty, specialtyMet: player.specialty === ability.specialty,
      mastery: player.mastery[ability.specialty], masteryNeeded: signatureMastery(signature!),
      branchNeeded: Boolean(signature && ADVANCED_SIGNATURES[signature] && !player.branches[ability.specialty]),
      xp: player.xp[sport], xpNeeded: SIGNATURE_XP, canBook, remaining,
    },
  }
}

export function comparisonPassives(player: ClubAthlete, sport: Sport): Technique[] {
  return (Object.keys(TECHNIQUES) as Technique[]).filter(key => {
    const ability = TECHNIQUES[key]
    return unlocked(player, sport, key) || !ability.specialty || ability.specialty === player.specialty
      || player.mastery[ability.specialty] >= BRANCH_MASTERY
  })
}

export function comparisonSignatures(sport: Sport): Signature[] {
  return (Object.keys(SIGNATURES) as Signature[]).filter(key => signatureAvailable(key, sport))
}

function orders<Command extends PlanCommand>(label: string, legal: readonly Command[],
  describe: (order: Command) => string, actions: Readonly<Record<string, { stamina: number }>>, trial: BuildTrial, example?: Scenario['example']): Scenario {
  const options = new Map<string, ExampleOrder>()
  const athlete = trial.match.athletes.find(player => player.id === trial.athleteId)!
  for (const order of legal) {
    const key = order.kind === 'rotate-box' ? `${order.kind}-${order.target}` : order.kind
    if (!options.has(key)) options.set(key, { label: describe(order), stamina: signatureOrderCost(athlete, order, actions[order.kind].stamina) })
  }
  return { label, orders: options, trial, example }
}

function placeBuild<A extends AthleteSnapshot>(player: A, build: AthleteBuild) {
  const { finishing, ...other } = build
  Object.assign(player, other, 'shooting' in player ? { shooting: finishing } : { finishing })
}

function previewLineup(club: Club, id: string, sport: Sport, slot: number, build: AthleteBuild) {
  const lineup = [...club.lineups[sport]]
  const previous = lineup.indexOf(id)
  if (previous >= 0) lineup[previous] = lineup[slot]
  lineup[slot] = id
  return lineup.map((member, index) => index === slot ? build : ratings(clubAthlete(club, member), sport, index))
}

function sameSportExamples(club: Club, athlete: string, sport: Exclude<Sport, 'football'>, slot: number, build: AthleteBuild): Scenario[] {
  const lineup = previewLineup(club, athlete, sport, slot, build)
  const line = sport === 'hockey' && slot >= 5 && slot < 10 ? 1 : 0
  const id = `0-${sport === 'hockey' ? slot === 10 ? 5 : slot % 5 : slot}`
  const examples = ['With possession', 'Supporting the ball or puck', 'Defending']
  if (sport === 'basketball') examples.push('Posting up', 'Defending a roll')
  if (sport === 'soccer') examples.push('Defending a cross')
  if (sport === 'hockey') examples.push('Breaking out along the boards')
  return examples.map((label, situation) => {
    if (sport === 'basketball') {
      const match = situation === 4 ? basketball.createScreenDefensePractice('tag-roll')
        : situation === 2 ? basketball.createMatch(19, 1) : basketball.createPickAndPopPractice()
      const player = basketball.athleteById(match, id)
      for (const teammate of match.athletes.filter(athlete => athlete.team === 0)) {
        placeBuild(teammate, lineup[Number(teammate.id.slice(2))])
      }
      if (situation === 0) {
        match.holder = id
        player.position = { x: 14, y: 25 }
      } else if (situation === 1) {
        match.holder = id === '0-0' ? '0-4' : '0-0'
        player.position = { x: 12, y: 22 }
      } else if (situation === 3) {
        match.holder = id === '0-0' ? '0-1' : '0-0'
        player.position = { x: 29, y: 14 }
      } else if (situation === 4) {
        player.position = { x: 30, y: 80 }
      }
      const legal = basketball.legalCommands(match, id)
      const shot = legal.some(order => order.kind === 'shoot') ? basketball.shotEstimate(match, player) : undefined
      const example = shot && { label: 'Shot from this position', value: `${shot.chance}%` }
      return orders(label, legal, order => basketball.commandLabel(match, order), basketball.ACTIONS, { sport, match, athleteId: id }, example)
    }
    if (sport === 'soccer') {
      const match = situation === 3 ? soccer.createBoxMarkPractice()
        : situation === 2 ? soccer.createMatch(19, 1) : soccer.createCrossingPractice()
      const player = soccer.athleteById(match, id)
      for (const teammate of match.athletes.filter(athlete => athlete.team === 0)) placeBuild(teammate, lineup[teammate.slot])
      if (situation === 0) {
        match.holder = id
        if (slot !== 0) player.position = { x: 81, y: 20 }
      } else if (situation === 1) {
        match.holder = id === '0-8' ? '0-6' : '0-8'
        if (slot !== 0) player.position = { x: 83, y: 28 }
      } else if (situation === 3 && slot !== 0) {
        player.position = { x: 14, y: 28 }
      }
      const legal = soccer.legalCommands(match, id)
      const shot = legal.some(order => order.kind === 'shoot') ? soccer.shotEstimate(match, player) : undefined
      const example = shot && { label: 'Shot from this position', value: `${shot.goal}%` }
      return orders(label, legal, order => soccer.commandLabel(match, order), soccer.ACTIONS, { sport, match, athleteId: id }, example)
    }
    const match = situation === 2 ? hockey.createMatch(19, 1)
      : situation === 3 ? hockey.createBreakoutPractice() : hockey.createRushPractice()
    const player = hockey.athleteById(match, id)
    for (const teammate of match.athletes.filter(athlete => athlete.team === 0)) {
      placeBuild(teammate, lineup[teammate.slot === 5 ? 10 : teammate.slot + line * 5])
    }
    // The scenario starts with the chosen line on the ice. Use the club's actual bench and stamina.
    match.lines[0] = line
    match.bench[0] = [lineup.slice(0, 5).map(player => player.stamina), lineup.slice(5, 10).map(player => player.stamina)]
    match.club = { lineup, orders: Array<number>(11).fill(0), played: Array<boolean>(11).fill(false) }
    if (situation === 0) {
      match.holder = id
      if (player.slot !== 5) player.position = { x: 74, y: 14 }
    } else if (situation === 1) {
      match.holder = id === '0-0' ? '0-1' : '0-0'
      if (player.slot !== 5) player.position = { x: 82, y: 33 }
    } else if (situation === 3 && player.slot < 3) {
      player.position = { x: 39, y: 12 }
    }
    const legal = hockey.legalCommands(match, id)
    const shot = legal.some(order => order.kind === 'shoot') ? hockey.shotEstimate(match, player) : undefined
    const example = shot && { label: 'Shot from this position', value: `${shot.goal}%` }
    return orders(label, legal, order => hockey.commandLabel(match, order), hockey.ACTIONS, { sport, match, athleteId: id }, example)
  })
}

function footballExamples(club: Club, id: string, slot: number, build: AthleteBuild): Scenario[] {
  const lineup = previewLineup(club, id, 'football', slot, build)
  return ([0, 1] as const).map(team => {
    const match = football.createMatch(19, team, lineup)
    const player = match.athletes.find(athlete => athlete.team === 0 && football.clubPosition(match, athlete) === slot)!
    const legal = football.legalCommands(match, player.id)
    const outlet = player.slot === 1 && legal.find(order => order.kind === 'release-flat')
    const flat = outlet && football.legalCommands(match, match.holder).find(order => order.kind === 'flat-pass')
    const quick = legal.find(order => order.kind === 'quick-pass')
    const example = flat && 'target' in flat && outlet ? { label: 'Catch chance with release to the flat',
      value: `${football.playEstimate(match, flat, [flat, outlet]).chance}%` }
      : quick && 'target' in quick ? { label: 'Quick-pass catch chance without a route order',
        value: `${football.playEstimate(match, quick, [quick]).chance}%` } : undefined
    return orders(team === 0 ? 'Offensive snap' : 'Defensive snap',
      legal, order => football.commandLabel(match, order), football.ACTIONS, { sport: 'football', match, athleteId: player.id }, example)
  })
}

function projectedAthlete(player: ClubAthlete, sport: Sport, candidate: Loadout): ClubAthlete {
  const specialty = candidate.specialty ?? player.specialty
  const branch = candidate.branch
  const drill = candidate.drill
  const ceiling = drill ? technicalCeiling(athleteIdentity(player), sport, drill) : 0
  return { ...player, specialty, branches: branch ? { ...player.branches, [specialty]: branch } : player.branches,
    ...(player.transfer?.destination === sport ? { transfer: { ...player.transfer, equipped: Boolean(candidate.transfer) } } : {}),
    technical: drill ? { ...player.technical,
      [sport]: { ...player.technical[sport], [drill]: Math.min(ceiling, player.technical[sport][drill] + 1) } } : player.technical }
}

function buildScenarios(club: Club, player: ClubAthlete, sport: Sport, slot: number, loadout: Loadout) {
  if (!previewPositions(player, sport).includes(slot)) throw new Error('Choose an eligible position for this athlete.')
  const forecast = projectedAthlete(player, sport, loadout)
  const { technique: _technique, signature: _signature, signatureVariant: _variant, ...base } = ratings(forecast, sport, slot)
  const variant = loadout.signature && signatureVariant(forecast, sport, loadout.signature, true, Boolean(loadout.focus))
  const build: AthleteBuild = {
    ...base, ...(!loadout.transfer && loadout.passive ? { technique: loadout.passive } : {}),
    ...(loadout.signature ? { signature: loadout.signature } : {}),
    ...(variant ? { signatureVariant: variant } : {}),
  }
  return sport === 'football' ? footballExamples(club, player.id, slot, build) : sameSportExamples(club, player.id, sport, slot, build)
}

export function createBuildTrial(club: Club, id: string, sport: Sport, slot: number, loadout: Loadout, index: number): BuildTrial {
  const scenario = buildScenarios(club, clubAthlete(club, id), sport, slot, loadout)[index]
  if (!scenario) throw new Error('Choose a match situation to practice.')
  return scenario.trial
}

export function compareBuilds(club: Club, id: string, sport: Sport, slot: number, candidate: Loadout) {
  const player = clubAthlete(club, id)
  const current = equippedLoadout(player, sport)
  const original = buildScenarios(club, player, sport, slot, current)
  const alternative = buildScenarios(club, player, sport, slot, candidate)
  const forecast = projectedAthlete(player, sport, candidate)
  const drill = candidate.drill
  const trialRank = drill ? forecast.technical[sport][drill] : undefined
  return {
    current, candidate, base: athleteIdentity(player).base,
    currentRatings: ratings(player, sport, slot), trialRatings: ratings(forecast, sport, slot), trialRank,
    transferLevel: player.transfer?.destination === sport ? TRANSFER_LEVEL : undefined,
    jobEligible: canSpecialize(player, forecast.specialty),
    drillEligible: Boolean(drill && seasonSports(club.mode).includes(sport) && canTrainTechnical(player, sport, drill)
      && canBookCamp(club, { athlete: player.id, kind: 'drill', sport, skill: drill })),
    stamina: 100 - player.fatigue, role: ROLES[sport][slot],
    prerequisites: comparisonReadiness(club, player, sport, candidate),
    changed: current.passive !== candidate.passive || Boolean(current.transfer) !== Boolean(candidate.transfer)
      || current.signature !== candidate.signature || Boolean(current.focus) !== Boolean(candidate.focus)
      || Boolean(candidate.specialty || candidate.branch || candidate.drill),
    examples: original.map((before, index) => {
      const after = alternative[index]
      return {
        label: before.label, currentCount: before.orders.size, candidateCount: after.orders.size,
        comparison: before.example && after.example ? { label: before.example.label, before: before.example.value, after: after.example.value } : undefined,
        removed: [...before.orders].filter(([kind, order]) => after.orders.get(kind)?.label !== order.label).map(([, order]) => order),
        added: [...after.orders].filter(([kind, order]) => before.orders.get(kind)?.label !== order.label).map(([, order]) => order),
        costs: [...after.orders].flatMap(([kind, order]) => {
          const prior = before.orders.get(kind)
          return prior?.label === order.label && prior.stamina !== order.stamina
            ? [{ label: order.label, before: prior.stamina, after: order.stamina }] : []
        }),
      }
    }),
  }
}
