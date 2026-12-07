import { activeClubAthlete, athleteIdentity, CAMP_SESSIONS, campSessions, canBookCamp, canTrainTechnical, clubAthlete, nextFixture, train, trainTechnical, type Club } from './club.ts'
import { seasonSchedule, seasonSports, type Sport } from './league.ts'
import { TECHNICAL_SKILLS, type TechnicalSkill } from './progression.ts'
import { technicalCeiling } from './prospects.ts'

interface Course {
  athlete: string
  sport: Sport
  skill: TechnicalSkill
  secondary?: Sport
  weeks: number[]
}

export interface Coaching {
  completed: { specialist: number; crossSport: number }
  active: Course | null
}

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

export function enrollCourse(club: Club, athlete: string, sport: Sport, skill: TechnicalSkill, secondary?: Sport): Club {
  const unavailable = courseAvailability(club, athlete, sport, skill, secondary)
  if (unavailable) throw new Error(unavailable)
  const active: Course = { athlete, sport, skill, ...(secondary ? { secondary } : {}), weeks: [] }
  return { ...club, coaching: { ...current(club), active } }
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
  else if (next.kind === 'drill' && !canTrainTechnical(clubAthlete(club, course.athlete), next.sport, next.skill)) {
    blocked = 'This athlete has reached the drill limit or needs more sport XP.'
  }
  return { course, syllabus, next, week, blocked }
}

export function runCourseSession(club: Club): Club {
  const progress = courseProgress(club)
  if (!progress || !progress.week || progress.blocked) throw new Error(progress?.blocked ?? 'Enroll an athlete first.')
  const { course, next, week } = progress
  const trained = next.kind === 'training' ? train(club, course.athlete, next.focus) : trainTechnical(club, course.athlete, next.sport, next.skill)
  const { completed } = current(club)
  if (course.weeks.length + 1 < progress.syllabus.length) {
    return { ...trained, coaching: { completed, active: { ...course, weeks: [...course.weeks, week] } } }
  }
  const path = course.secondary ? 'crossSport' : 'specialist'
  return { ...trained, coaching: { completed: { ...completed, [path]: completed[path] + 1 }, active: null } }
}

export function cancelCourse(club: Club): Club {
  if (club.pending) throw new Error('Finish the active fixture before changing the course.')
  return { ...club, coaching: { ...current(club), active: null } }
}

export function validCoaching(input: unknown, club: Club, ids: ReadonlySet<string>): input is Coaching {
  if (!input || typeof input !== 'object') return false
  const { active, completed } = input as Partial<Coaching>
  if (!completed || ![completed.specialist, completed.crossSport].every(count => Number.isSafeInteger(count) && count >= 0)
    || completed.crossSport > 0 && !completed.specialist) return false
  if (active === null) return true
  if (!active || !ids.has(active.athlete) || !TECHNICAL_SKILLS.includes(active.skill)) return false
  const sports = seasonSports(club.mode)
  const week = nextFixture(club)?.week ?? seasonSchedule(club, club.season).at(-1)?.week ?? 0
  return sports.includes(active.sport) && (active.secondary === undefined || completed.specialist > 0
    && active.sport !== active.secondary && sports.includes(active.secondary))
    && Array.isArray(active.weeks) && active.weeks.length < 3 && active.weeks.every((entry, index) =>
      Number.isInteger(entry) && entry >= 1 && entry <= week && (index === 0 || entry > active.weeks[index - 1]))
}
