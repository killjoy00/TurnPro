import * as basketball from './basketball.ts'
import * as football from './football.ts'
import * as hockey from './hockey.ts'
import * as soccer from './soccer.ts'
import { nextFixture, type Club } from './club.ts'
import type { FixtureStart } from './fixture-start.ts'
import type { Fixture, Sport } from './league.ts'

interface FootballPlaybook { attack: football.Formation; defense: football.DefensiveScheme }
export interface ClubPlaybooks {
  basketball?: basketball.BasketballTactics
  soccer?: soccer.SoccerTactics
  hockey?: hockey.HockeyTactics
  football?: FootballPlaybook
}

type TeamSystem = { attack: string; defense: string }
export const PLAYBOOK_OPTIONS = {
  basketball: { attack: basketball.ATTACK_SHAPES, defense: basketball.DEFENSE_SHAPES },
  soccer: { attack: soccer.ATTACK_SHAPES, defense: soccer.DEFENSE_SHAPES },
  hockey: { attack: hockey.ATTACK_SHAPES, defense: hockey.DEFENSE_SHAPES },
  football: { attack: football.FORMATIONS, defense: football.DEFENSIVE_SCHEMES },
} satisfies Record<Sport, Record<keyof TeamSystem, Record<string, { name: string; detail: string }>>>

function isFootballPlaybook(value: unknown): value is FootballPlaybook {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).length === 2
    && 'attack' in value && football.isFormation(value.attack) && 'defense' in value && football.isDefensiveScheme(value.defense)
}

const validators = { basketball: basketball.isBasketballTactics, soccer: soccer.isSoccerTactics,
  hockey: hockey.isHockeyTactics, football: isFootballPlaybook } satisfies Record<Sport, (value: unknown) => boolean>

export function validPlaybooks(input: unknown): input is ClubPlaybooks {
  return typeof input === 'object' && input !== null && !Array.isArray(input)
    && Object.entries(input).every(([sport, plan]) => Object.hasOwn(validators, sport) && validators[sport as Sport](plan))
}

export function setClubPlaybook(club: Club, sport: Sport, plan: TeamSystem): Club {
  if (club.pending || nextFixture(club)?.sport !== sport) throw new Error('Set the playbook for the upcoming fixture before kickoff.')
  const playbooks = { ...club.playbooks, [sport]: { ...plan } }
  if (!validPlaybooks(playbooks)) throw new Error('Choose a valid team system for this sport.')
  return { ...club, playbooks }
}

export function openingPlaybook(club: Club, sport: Sport, start?: FixtureStart): TeamSystem {
  if (!start) return club.playbooks?.[sport] ?? { attack: 'balanced', defense: 'balanced' }
  switch (start.sport) {
    case 'basketball': return basketball.currentTactics(start.match)
    case 'soccer': return soccer.currentTactics(start.match)
    case 'hockey': return hockey.currentTactics(start.match)
    case 'football': return { attack: start.match.formation ?? 'balanced', defense: start.match.homeScheme ?? 'balanced' }
  }
}

export function scoutPlaybook(fixture: Fixture): { attack: string; detail: string } | undefined {
  switch (fixture.sport) {
    case 'basketball':
      if (fixture.basketball === 'help') return { attack: 'spread', detail: 'Help defenders can leave a perimeter outlet when they collapse on a drive.' }
      if (fixture.basketball === 'stay') return { attack: 'post', detail: 'Work inside while their defenders stay attached to shooters.' }
      return
    case 'soccer':
      if (fixture.soccer === 'press') return { attack: 'counter', detail: 'Run beyond the advanced line with a quick forward and a nearby first outlet.' }
      if (fixture.soccer === 'compact') return { attack: 'wide', detail: 'Find an outlet beyond the narrow block.' }
      return
    case 'hockey':
      if (fixture.hockey === 'pressure') return { attack: 'cycle', detail: 'Keep support close for short passes ahead of the forecheck.' }
      if (fixture.hockey === 'slot') return { attack: 'stretch', detail: 'Move the puck along the boards outside their slot coverage.' }
      return
    case 'football':
      if (fixture.football === 'shell') return { attack: 'pistol', detail: 'Use the middle or a sweep while their safeties defend deep.' }
      if (fixture.football === 'pressure') return { attack: 'spread', detail: 'Create quick outlets for the quarterback. Assign protection against the blitz.' }
  }
}
