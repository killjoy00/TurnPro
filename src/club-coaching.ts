import { activeClubAthlete, athleteIdentity, CAMP_SESSIONS, campSessions, canBookCamp, canTrainTechnical, clubAthlete, fixtureLineup, graduateTransfer, nextFixture, ROLES, train, trainTechnical, type Club } from './club.ts'
import { transferSyllabus, validTransferSyllabus, TRANSFER_LEVEL, type TransferSyllabus } from './cross-sport-development.ts'
import { seasonSchedule, seasonSports, SPORTS, type Fixture, type Sport } from './league.ts'
import { isFocusForSport, MATCH_FOCUSES, type FocusId } from './match-focus.ts'
import type { TurnEvent } from './match.ts'
import { TECHNICAL_SKILLS, type TechnicalSkill } from './progression.ts'
import { technicalCeiling } from './prospects.ts'

interface Course {
  athlete: string
  sport: Sport
  skill: TechnicalSkill
  secondary?: Sport
  transfer?: TransferSyllabus
  weeks: number[]
  autoBook?: true
}

export interface Coaching {
  completed: { specialist: number; crossSport: number }
  active: Course | null
  assignment?: FieldAssignment
  certifications?: Partial<Record<Sport, FieldCertification>>
}

interface FieldAssignment { athlete: string; focus: FocusId; from: number; fixtures: number[] }
interface FieldCertification { athlete: string; focus: FocusId; season: number; fixtures: [number, number] }
const FIELD_WEEKS = 2

function current(club: Club): Coaching {
  return club.coaching ?? { completed: { specialist: 0, crossSport: 0 }, active: null }
}

function steps(course: Course) {
  const { athlete, sport, secondary, skill } = course
  const practice = { kind: 'training', athlete, focus: sport } as const
  const drill = { kind: 'drill', athlete, sport: secondary ?? sport, skill } as const
  return secondary ? [practice, { ...practice, focus: secondary }, drill] : [practice, drill, drill]
}

export function eligibleCourseWeeks(club: Club) {
  return [...new Set(seasonSchedule(club, club.season).slice(club.results.length).map(fixture => fixture.week))]
}

export function courseAvailability(club: Club, athlete: string, sport: Sport, skill: TechnicalSkill, secondary?: Sport) {
  const coaching = current(club)
  const player = activeClubAthlete(club, athlete)
  const scheduled = seasonSports(club.mode)
  if (!nextFixture(club) || club.pending || coaching.active) return 'Finish the active fixture or course before enrolling.'
  if (!scheduled.includes(sport) || secondary && (!scheduled.includes(secondary) || secondary === sport || !coaching.completed.specialist)) {
    return 'Choose scheduled sports. Complete a specialist course to unlock cross-training.'
  }
  if (!TECHNICAL_SKILLS.includes(skill)) return 'Choose an eligible technical skill.'
  const weeks = eligibleCourseWeeks(club)
  const practice = { kind: 'training', athlete, focus: sport } as const
  const weeksAvailable = weeks.length - Number(!canBookCamp(club, practice))
  if (weeksAvailable < 3) return 'This course needs a camp session in three different weeks.'
  const destination = secondary ?? sport
  const room = technicalCeiling(athleteIdentity(player), destination, skill) - player.technical[destination][skill]
  if (room < (secondary ? 1 : 2)) return 'Choose a skill with room for all course drills.'
}

export function enrollCourse(club: Club, athlete: string, sport: Sport, skill: TechnicalSkill, secondary?: Sport, application = false): Club {
  const preview = previewCourse(club, athlete, sport, skill, secondary, application)
  if (!preview.course) throw new Error(preview.reason)
  return { ...club, coaching: { ...current(club), active: preview.course } }
}

export function previewCourse(club: Club, athlete: string, sport: Sport, skill: TechnicalSkill, secondary?: Sport, application = false) {
  const reason = courseAvailability(club, athlete, sport, skill, secondary)
  if (reason) return { reason }
  const applied = application ? transferSyllabus(club, activeClubAthlete(club, athlete), sport, secondary, skill) : undefined
  if (applied?.reason) return { reason: applied.reason }
  const course: Course = { athlete, sport, skill, ...(secondary ? { secondary } : {}), ...(applied?.transfer ? { transfer: applied.transfer } : {}), weeks: [] }
  return { course, schedule: courseSchedule(club, course, steps(course)) }
}

function courseSchedule(club: Club, course: Course, syllabus: ReturnType<typeof steps>) {
  const done = course.weeks.length
  const weeks = eligibleCourseWeeks(club).filter(week => week > (course.weeks.at(-1) ?? 0))
  if (weeks.length && weeks[0] === nextFixture(club)?.week && (club.pending || !canBookCamp(club, syllabus[done]))) weeks.shift()
  return syllabus.map((step, i) => ({ step, week: course.weeks[i] ?? weeks[i - done] }))
}

export function courseProgress(club: Club) {
  const course = club.coaching?.active
  if (!course) return
  const syllabus = steps(course)
  const next = syllabus[course.weeks.length]
  const week = nextFixture(club)?.week
  let blocked: string | undefined
  if (!week || club.pending) blocked = 'Training resumes when the fixture is complete.'
  else if ((course.weeks.at(-1) ?? 0) >= week) blocked = 'The next session opens next week.'
  else if (!canBookCamp(club, next)) blocked = campSessions(club).length >= CAMP_SESSIONS ? 'Both camp sessions are booked.' : 'This activity is already booked this week.'
  else if (next.kind === 'drill' && course.transfer && clubAthlete(club, course.athlete).technical[next.sport][next.skill] >= TRANSFER_LEVEL) {
    blocked = 'The target sport already uses this skill at rank 2 or higher.'
  } else if (next.kind === 'drill' && !course.transfer && !canTrainTechnical(clubAthlete(club, course.athlete), next.sport, next.skill)) {
    blocked = 'This athlete has reached the drill limit or needs more sport XP.'
  }
  return { course, syllabus, schedule: courseSchedule(club, course, syllabus), next, week, blocked }
}

export function runCourseSession(club: Club): Club {
  const progress = courseProgress(club)
  if (!progress || !progress.week || progress.blocked) throw new Error(progress?.blocked ?? 'Enroll an athlete first.')
  const { course, next, week } = progress
  const trained = next.kind === 'training' ? train(club, course.athlete, next.focus)
    : course.transfer ? graduateTransfer(club) : trainTechnical(club, course.athlete, next.sport, next.skill)
  const coaching = current(club)
  if (course.weeks.length + 1 < progress.syllabus.length) {
    return { ...trained, coaching: { ...coaching, active: { ...course, weeks: [...course.weeks, week] } } }
  }
  const path = course.secondary ? 'crossSport' : 'specialist'
  return { ...trained, coaching: { ...coaching, completed: { ...coaching.completed, [path]: coaching.completed[path] + 1 }, active: null } }
}

export function setCourseAutoBooking(club: Club, enabled: boolean): Club {
  const coaching = current(club)
  if (!coaching.active || club.pending || !nextFixture(club)) throw new Error('Finish the fixture before changing bookings.')
  const { autoBook: _, ...course } = coaching.active
  return { ...club, coaching: { ...coaching, active: enabled ? { ...course, autoBook: true } : course } }
}

export function bookNewWeekCourse(club: Club): Club {
  if (!club.coaching?.active?.autoBook) return club
  const progress = courseProgress(club)
  return progress?.week && !progress.blocked ? runCourseSession(club) : club
}

export function cancelCourse(club: Club): Club {
  if (club.pending) throw new Error('Finish the active fixture before changing the course.')
  return { ...club, coaching: { ...current(club), active: null } }
}

function fieldworkFixtures(club: Club, sport: Sport) {
  return seasonSchedule(club, club.season).slice(club.results.length).filter(fixture => fixture.sport === sport)
}

function eligibleFieldSlot(focus: FocusId, slot: number) {
  if (slot < 0) return false
  if (focus === 'fake-conversion') return slot === 0
  if (focus === 'blitz-sack') return /\/ (?:LB|DE|DT)$/.test(ROLES.football[slot])
  if (focus === 'press-recovery' || focus === 'wide-switch') return slot !== 0
  if (focus === 'screened-goal' || focus === 'bank-breakout') return slot !== 10
  return true
}

export function fieldworkOptions(club: Club, athlete: string): FocusId[] {
  if (!club.coaching?.completed.specialist || club.pending || club.coaching.assignment) return []
  return (Object.keys(MATCH_FOCUSES) as FocusId[]).filter(focus => {
    const { sport } = MATCH_FOCUSES[focus]
    if (club.coaching?.certifications?.[sport] || !eligibleFieldSlot(focus, club.lineups[sport].indexOf(athlete))) return false
    return new Set(fieldworkFixtures(club, sport).map(fixture => fixture.week)).size >= FIELD_WEEKS
  })
}

export function startFieldwork(club: Club, athlete: string, focus: FocusId): Club {
  activeClubAthlete(club, athlete)
  if (!fieldworkOptions(club, athlete).includes(focus)) throw new Error('Choose a suitable starter and an uncertified sport with two remaining fixture weeks.')
  return { ...club, coaching: { ...current(club), assignment: { athlete, focus, from: club.results.length, fixtures: [] } } }
}

export function cancelFieldwork(club: Club): Club {
  if (club.pending) throw new Error('Finish the active fixture before changing the assignment.')
  const { assignment, ...coaching } = current(club)
  return { ...club, coaching }
}

export function fieldworkProgress(club: Club) {
  const assignment = club.coaching?.assignment
  if (!assignment) return
  const sport = MATCH_FOCUSES[assignment.focus].sport
  const fixture = nextFixture(club)
  const schedule = seasonSchedule(club, club.season)
  const last = assignment.fixtures.at(-1)
  const lastWeek = last === undefined ? 0 : schedule[last].week
  const weeks = [...new Set(fieldworkFixtures(club, sport).map(game => game.week))].filter(week => week > lastWeek)
  const starters = fixture?.sport === sport && (club.pending?.start?.starters ?? fixtureLineup(club, fixture).starters)
  const available = Boolean(fixture && fixture.week > lastWeek && starters && eligibleFieldSlot(assignment.focus, starters.indexOf(assignment.athlete)))
  return { ...assignment, sport, weeks, available, required: FIELD_WEEKS }
}

export function fieldworkAchievement(assignment: FieldAssignment, events: readonly TurnEvent[]) {
  return events.some(({ achievement }) => achievement?.team === 0
    && achievement.id === assignment.focus && achievement.athleteId === assignment.athlete)
}

export function settleFieldwork(club: Club, settled: Club, events: readonly TurnEvent[]): Club {
  const progress = fieldworkProgress(club)
  if (!progress?.available || club.pending?.focus?.id !== progress.focus || !fieldworkAchievement(progress, events)) return settled
  const coaching = current(settled)
  const index = club.results.length
  const first = progress.fixtures[0]
  if (first === undefined) {
    return { ...settled, coaching: { ...coaching, assignment: { ...coaching.assignment!, fixtures: [index] } } }
  }
  const { assignment, ...completed } = coaching
  return { ...settled, coaching: { ...completed, certifications: { ...completed.certifications,
    [progress.sport]: { athlete: progress.athlete, focus: progress.focus, season: club.season, fixtures: [first, index] } } } }
}

function fieldFixtures(value: unknown, sport: Sport, schedule: readonly Fixture[], until: number, limit: number, from = 0): boolean {
  return Array.isArray(value) && value.length <= limit && value.every((index, i) => Number.isSafeInteger(index)
    && index >= from && index < until && schedule[index]?.sport === sport && (!i || schedule[value[i - 1]].week < schedule[index].week))
}

export function validCoaching(input: unknown, club: Club, ids: ReadonlySet<string>): input is Coaching {
  if (!input || typeof input !== 'object') return false
  const { active, completed, assignment, certifications } = input as Partial<Coaching>
  if (!completed || ![completed.specialist, completed.crossSport].every(count => Number.isSafeInteger(count) && count >= 0)
    || completed.crossSport > 0 && !completed.specialist) return false
  if ((assignment !== undefined || certifications !== undefined) && !completed.specialist) return false
  if (certifications !== undefined && (!certifications || typeof certifications !== 'object' || Array.isArray(certifications)
    || Object.entries(certifications).some(([key, entry]) => {
      const sport = key as Sport
      if (!SPORTS.includes(sport) || !entry || !isFocusForSport(entry.focus, sport)
        || !club.roster.some(player => player.id === entry.athlete) || !Number.isSafeInteger(entry.season)
        || entry.season < 1 || entry.season > club.season || entry.fixtures?.length !== FIELD_WEEKS) return true
      const record = entry.season === club.season ? club : club.history[entry.season - 1]
      return !fieldFixtures(entry.fixtures, sport, seasonSchedule(record, entry.season), record.results.length, FIELD_WEEKS)
    }))) return false
  if (assignment !== undefined) {
    if (!assignment || !ids.has(assignment.athlete) || !Object.hasOwn(MATCH_FOCUSES, assignment.focus)
      || !Number.isSafeInteger(assignment.from) || assignment.from < 0 || assignment.from > club.results.length) return false
    const sport = MATCH_FOCUSES[assignment.focus].sport
    if (!seasonSports(club.mode).includes(sport) || certifications?.[sport]
      || !fieldFixtures(assignment.fixtures, sport, seasonSchedule(club, club.season), club.results.length, FIELD_WEEKS - 1, assignment.from)) return false
  }
  if (active === null) return true
  if (!active || !ids.has(active.athlete) || !TECHNICAL_SKILLS.includes(active.skill)
    || (active.autoBook !== undefined && active.autoBook !== true)) return false
  const sports = seasonSports(club.mode)
  const week = nextFixture(club)?.week ?? seasonSchedule(club, club.season).at(-1)?.week ?? 0
  return sports.includes(active.sport) && (active.secondary === undefined || completed.specialist > 0
    && active.sport !== active.secondary && sports.includes(active.secondary))
    && (active.transfer === undefined || (active.transfer?.source === active.sport && active.transfer.destination === active.secondary
      && active.transfer.skill === active.skill && validTransferSyllabus(active.transfer, club, clubAthlete(club, active.athlete))))
    && Array.isArray(active.weeks) && active.weeks.length < 3 && active.weeks.every((entry, index) =>
      Number.isInteger(entry) && entry >= 1 && entry <= week && (index === 0 || entry > active.weeks[index - 1]))
}
