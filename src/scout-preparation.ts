import { activeRoster, athleteCanKeep, clubAthlete, fixtureLineup, keeperSlot, profile, ratings, ROLES, setStarter, type Club } from './club.ts'
import { type Fixture, type Sport } from './league.ts'
import type { AthleteBuild } from './match.ts'
import type { FocusId } from './match-focus.ts'
import { scoutFixture } from './rival-scouting.ts'

type Attribute = 'passing' | 'finishing' | 'defense' | 'keeping' | 'awareness' | 'speed' | 'strength' | 'footwork' | 'contact'
type Weights = Partial<Record<Attribute, number>>
type Prep = { slots: readonly number[]; weights: Weights; reason: string; focus?: FocusId }
export interface ScoutRecommendation {
  slot: number
  athlete: string
  current: string
  fromSlot: number
  improvement: number
  reason: string
  focus?: FocusId
}

const TARGETS: { [S in Sport]: Record<Fixture[S], Prep> } = {
  basketball: {
    balanced: { slots: [0], weights: { passing: 2, awareness: 1 }, reason: 'Create a passing outlet to punish help.' },
    pressure: { slots: [0, 1], weights: { passing: 2, speed: 1, awareness: 1 }, reason: 'Use a quick, reliable outlet against pressure.' },
    switch: { slots: [3, 4], weights: { finishing: 2, strength: 1, contact: 1 }, reason: 'Put a strong finishing screener on the roll or pop.', focus: 'roll-basket' },
    help: { slots: [1, 2], weights: { finishing: 2, awareness: 1, footwork: 1 }, reason: 'Place a finisher wide for the kick-out.' },
    stay: { slots: [3, 4], weights: { finishing: 2, strength: 1, contact: 1 }, reason: 'Attack the rim with a finishing screener.', focus: 'roll-basket' },
  },
  soccer: {
    balanced: { slots: [5, 6, 7], weights: { passing: 2, awareness: 1 }, reason: 'Use a reliable central distributor.' },
    press: { slots: [5, 6, 7], weights: { passing: 2, awareness: 1, speed: 1 }, reason: 'Select a quick distributor to beat the press.' },
    compact: { slots: [8, 10], weights: { passing: 2, speed: 1, footwork: 1 }, reason: 'Provide a wide outlet against a packed middle.', focus: 'wide-switch' },
  },
  hockey: {
    balanced: { slots: [0], weights: { passing: 2, awareness: 1 }, reason: 'Use a center who can read both outlet lanes.' },
    pressure: { slots: [3, 4], weights: { passing: 2, awareness: 1, defense: 1 }, reason: 'Use a puck-moving defenseman to beat the forecheck.', focus: 'bank-breakout' },
    slot: { slots: [1, 2], weights: { finishing: 2, awareness: 1, footwork: 1 }, reason: 'Put a finisher on the outside lane for a screened one-timer.', focus: 'screened-goal' },
  },
  football: {
    balanced: { slots: [0], weights: { passing: 2, awareness: 1 }, reason: 'Use a quarterback who can read the run fit.', focus: 'fake-conversion' },
    pressure: { slots: [0], weights: { passing: 2, awareness: 2, footwork: 1 }, reason: 'Use a quarterback with reliable short passing under the rush.' },
    shell: { slots: [1], weights: { finishing: 2, strength: 1, speed: 1, contact: 1 }, reason: 'Attack the light box with a strong, fast runner.' },
  },
}

// Prioritize the actual roster's equipped signature where a direct positional
// counter exists; do not assume that every displayed rival job has engine bonuses.
export function scoutingTarget(fixture: Fixture, club: Club): Prep {
  const scout = scoutFixture(fixture, club, club.season, club.history.at(-1), club.pending?.start)
  const threat = scout.lineup?.find(player => player.signature === scout.signature && player.signature)
  const name = threat?.name ?? 'the rival signature'
  const counters: Partial<Record<NonNullable<typeof scout.signature>, Partial<Record<Sport, Prep>>>> = {
    'cut-and-finish': {
      basketball: { slots: [3, 4], weights: { defense: 2, strength: 1, awareness: 1 }, reason: `Protect the rim against ${name}'s cutting finish.`, focus: 'defensive-glass' },
      soccer: { slots: [2, 3], weights: { defense: 2, speed: 1, awareness: 1 }, reason: `Track ${name}'s runs with a quick central defender.` },
    },
    'jump-lane': {
      basketball: { slots: [0], weights: { passing: 2, awareness: 2, speed: 1 }, reason: `Avoid ${name}'s lane interception with a reliable creator.` },
      soccer: { slots: [6, 7], weights: { passing: 2, awareness: 2 }, reason: `Select a distributor who can switch away from ${name}'s lane.`, focus: 'wide-switch' },
    },
    'walk-point': { hockey: { slots: [3, 4], weights: { defense: 2, awareness: 1, speed: 1 }, reason: `Close ${name}'s lateral shooting lane.` } },
    'backdoor-tip': { hockey: { slots: [3, 4], weights: { defense: 2, speed: 1, awareness: 1 }, reason: `Guard the far post against ${name}'s tip.` } },
    'read-the-boards': { hockey: { slots: [0], weights: { passing: 2, awareness: 1 }, reason: `Use a direct outlet to bypass ${name}'s boards read.` } },
    'hot-read': { football: { slots: [1, 4, 10], weights: { defense: 2, awareness: 1 }, reason: `Pair the rush with underneath coverage against ${name}.` } },
    comeback: { football: { slots: [7, 8, 9], weights: { defense: 2, awareness: 1, speed: 1 }, reason: `Place a reliable coverage defender underneath ${name}'s route.` } },
    'chip-release': { football: { slots: [1, 4, 10], weights: { defense: 2, awareness: 1 }, reason: `Keep an underneath defender ready for ${name}'s outlet.` } },
  }
  const counter = scout.signature && counters[scout.signature]?.[fixture.sport]
  const target = counter || schemeTarget(scout.preparedFixture)
  return { ...target, focus: target.focus ?? scout.focus }
}

function schemeTarget(fixture: Fixture): Prep {
  switch (fixture.sport) {
    case 'basketball': return TARGETS.basketball[fixture.basketball]
    case 'soccer': return TARGETS.soccer[fixture.soccer]
    case 'hockey': return TARGETS.hockey[fixture.hockey]
    case 'football': return TARGETS.football[fixture.football]
  }
}

function attribute(build: AthleteBuild, key: Attribute): number {
  if (key === 'speed') return (build.athletics?.speed ?? 0) + Number(build.speedster === true)
  if (key === 'strength') return (build.athletics?.strength ?? 0) + Number(build.enforcer === true)
  return build[key] ?? 0
}

function fit(build: AthleteBuild, weights: Weights) {
  return Object.entries(weights).reduce((total, [key, weight]) => total + attribute(build, key as Attribute) * weight, 0)
    - (100 - (build.stamina ?? 100)) * .07
}

function value(club: Club, sport: Sport, id: string, slot: number, weights: Weights) {
  return fit(ratings(clubAthlete(club, id), sport, slot), weights)
}

function defaultWeights(sport: Sport, slot: number): Weights {
  if (keeperSlot(sport) === slot) return { keeping: 2, awareness: 1 }
  const role = ROLES[sport][slot]
  if (sport === 'football') return slot === 0 ? { passing: 2, awareness: 1 }
    : slot >= 7 ? { finishing: 1, defense: 1, speed: 1 }
      : { defense: 1, strength: 1, contact: 1 }
  if (sport === 'basketball' && role === 'C') return { defense: 1, strength: 1 }
  if (['PG', 'DM', 'CM', 'AM', 'C', 'Reserve C'].includes(role)) return { passing: 1, awareness: 1 }
  if (['PF', 'LB', 'CB', 'RB', 'LD', 'RD', 'Reserve LD', 'Reserve RD'].includes(role)) return { defense: 1, strength: 1 }
  return { finishing: 1, speed: 1 }
}

export function defaultLineupFit(build: AthleteBuild, sport: Sport, slot: number) {
  return fit(build, defaultWeights(sport, slot))
}

export function recommendLineup(fixture: Fixture, club: Club): ScoutRecommendation | undefined {
  // A rest priority is a deliberate player decision. Leave it intact, and do
  // not change any committed fixture or its captured lineup.
  if (club.pending || club.priority || fixtureLineup(club, fixture).rotation) return
  const sport = fixture.sport
  const ids = club.lineups[sport]
  const target = scoutingTarget(fixture, club)
  const options: ScoutRecommendation[] = []
  for (const slot of target.slots) {
    const current = ids[slot]
    const baseline = value(club, sport, current, slot, target.weights)
    for (const athlete of activeRoster(club)) {
      const id = athlete.id
      if (id === current || (slot === keeperSlot(sport) && !athleteCanKeep(clubAthlete(club, id)))) continue
      const fromSlot = ids.indexOf(id)
      let projected: Club
      try { projected = setStarter(club, sport, slot, id) } catch { continue }
      const candidate = value(projected, sport, id, slot, target.weights)
      // Account for the other position if this is an exchange, rather than
      // recommending a star for every role and leaving a hole elsewhere.
      const swapLoss = fromSlot < 0 ? 0 : Math.max(0,
        value(club, sport, id, fromSlot, defaultWeights(sport, fromSlot))
        - value(projected, sport, current, fromSlot, defaultWeights(sport, fromSlot)))
      const improvement = candidate - baseline - swapLoss
      if (improvement >= 1) options.push({ slot, athlete: id, current, fromSlot,
        improvement: Math.round(improvement * 10) / 10, reason: target.reason, focus: target.focus })
    }
  }
  return options.sort((a, b) => b.improvement - a.improvement || a.slot - b.slot || a.athlete.localeCompare(b.athlete))[0]
}

export function applyScoutRecommendation(club: Club, fixture: Fixture, slot: number, athlete: string) {
  const recommendation = recommendLineup(fixture, club)
  if (!recommendation || recommendation.slot !== slot || recommendation.athlete !== athlete) {
    throw new Error('The scouting recommendation has changed. Review the current lineup first.')
  }
  return setStarter(club, fixture.sport, slot, athlete)
}
