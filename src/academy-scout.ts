import { initialIdentity, intrinsicRatings } from './athlete-profile.ts'
import { athleteCanKeep, athleteIdentity, clubAthlete, development, keeperSlot, profile, prospectAtIntake, ratings,
  ROLES, type Club, type ClubAthlete } from './club.ts'
import { athleteCareerRecords } from './career-records.ts'
import { seasonSchedule, seasonSports, type Sport } from './league.ts'
import { defaultLineupFit } from './scout-preparation.ts'
import type { Profile } from './prospects.ts'
import { prospectPartnership } from './team-building.ts'

function opportunity(club: Club, player: ClubAthlete, sport: Sport, remaining: number) {
  const ids = club.lineups[sport]
  const keeper = keeperSlot(sport)
  const options = ids.flatMap((id, slot) => {
    if (slot === keeper && !athleteCanKeep(player)) return []
    const candidate = ratings(player, sport, slot)
    const incumbent = clubAthlete(club, id)
    const improvement = Number((defaultLineupFit(candidate, sport, slot) - defaultLineupFit(ratings(incumbent, sport, slot), sport, slot)).toFixed(1))
    return [{ id, slot, role: ROLES[sport][slot], improvement }]
  })
  const rows = options.sort((a, b) => b.improvement - a.improvement || a.slot - b.slot)
  const primary = rows[0]
  const currentSlot = ids.indexOf(player.id)
  const line = sport === 'hockey' && primary.slot >= 5 && primary.slot < 10 ? 'reserve line'
    : primary.improvement >= 0 && primary.id !== player.id ? 'competitive for starter' : 'depth option'
  const complement = prospectPartnership(club, player, sport, primary.slot)
  return { sport, row: primary, currentSlot, remaining, line, complement,
    ratings: ratings(player, sport, primary.slot), aptitude: intrinsicRatings(athleteIdentity(player), sport),
    potential: athleteIdentity(player).potential === sport, development: development(player, sport), eligible: rows.length }
}

export function academyScouting(club: Club, candidate: Profile, member = false) {
  const player = member ? clubAthlete(club, candidate.id) : prospectAtIntake(club, candidate.id)
  const fixtures = seasonSchedule(club, club.season).slice(club.results.length)
  const sports = seasonSports(club.mode).map(sport => opportunity(club, player, sport, fixtures.filter(game => game.sport === sport).length))
  return { id: candidate.id, name: candidate.name, member, fatigue: player.fatigue, specialty: player.specialty,
    potential: member ? athleteIdentity(player).technicalPotential : initialIdentity(candidate).technicalPotential,
    sports, history: member ? athleteCareerRecords(club, player.id) : undefined,
    priority: club.priority?.athlete === player.id,
    goal: club.athleteLog?.goals?.[player.id],
    coached: club.coaching?.active?.athlete === player.id,
    assignment: club.coaching?.assignment?.athlete === player.id }
}

export function academyMember(club: Club, id: string) {
  return academyScouting(club, profile(id), true)
}
