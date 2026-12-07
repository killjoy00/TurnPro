import { activeRoster, clubAthlete, fixtureLineup, nextFixture, ratings, roleName, type Club } from './club.ts'
import { goalFitsPosition, parseStatGoal } from './match-stats.ts'
import type { Fixture } from './league.ts'
import type { BasketballBenchChoice } from './club-fixture.ts'

export type RotationPlan = { version: 1; fixture: number } & (
  | { sport: 'basketball'; reserve: string; slot: number }
  | { sport: 'hockey'; openingLine: 1 }
)

export function availableBasketballReserves(club: Club, fixture: Fixture, starters = fixtureLineup(club, fixture).starters) {
  const held = club.priority && club.priority.fixture > club.results.length ? club.priority.athlete : undefined
  return activeRoster(club).filter(player => player.id !== held && !starters.includes(player.id))
}

export function fixtureRotation(club: Club, fixture: Fixture): RotationPlan | undefined {
  const plan = club.rotationPlan
  if (plan?.sport !== fixture.sport || plan.fixture !== club.results.length) return
  if (plan.sport === 'basketball' && !availableBasketballReserves(club, fixture).some(player => player.id === plan.reserve)) return
  return plan
}

export function planRotation(club: Club, selection: BasketballBenchChoice | 1 | undefined): Club {
  const fixture = nextFixture(club)
  if (!fixture || club.pending) throw new Error('Finish the active fixture before changing the rotation.')
  const { rotationPlan: _, ...withoutPlan } = club
  if (!selection) return withoutPlan
  const common = { version: 1, fixture: club.results.length } as const
  if (selection === 1 && fixture.sport === 'hockey') {
    return { ...club, rotationPlan: { ...common, sport: 'hockey', openingLine: 1 } }
  }
  if (selection !== 1 && fixture.sport === 'basketball' && Number.isInteger(selection.slot) && selection.slot >= 0 && selection.slot < 5
    && availableBasketballReserves(club, fixture).some(player => player.id === selection.reserve)) {
    return { ...club, rotationPlan: { ...common, sport: 'basketball', ...selection } }
  }
  throw new Error('Choose an available reserve and a position for this fixture.')
}

export function validRotationPlan(value: unknown, club: Club): value is RotationPlan {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const plan = value as RotationPlan
  const fixture = nextFixture(club)
  if (!fixture || plan.version !== 1 || plan.fixture !== club.results.length || plan.sport !== fixture.sport) return false
  if (plan.sport === 'hockey') return plan.openingLine === 1
  return plan.sport === 'basketball' && Number.isInteger(plan.slot) && plan.slot >= 0 && plan.slot < 5
    && club.roster.some(player => player.id === plan.reserve)
}

export function rotationAthlete(club: Club, id: string, sport: 'basketball' | 'hockey', slot: number) {
  const player = clubAthlete(club, id)
  const goal = club.athleteLog?.goals?.[id]?.focus
  const stat = parseStatGoal(goal)
  const development = stat?.sport === sport ? (goalFitsPosition(sport, stat.stat, slot) ? 'Fits development target' : 'Out of role for development target')
    : goal === sport || goal === 'multi-sport' ? 'Playing time supports development' : undefined
  const role = roleName(sport, slot)
  return { id, role, starts: player.roleStarts[sport][role] ?? 0, build: ratings(player, sport, slot), development }
}
