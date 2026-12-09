import { validPlaybooks, type ClubPlaybooks } from './club-playbooks.ts'
import { reviewRivalDepartures, validAthleteRivalries, type AthleteRivalries } from './athlete-rivalries.ts'
import { equippedTransfer, TRANSFER_LEVEL, validAthleteTransfer, validTransferSyllabus, type AthleteTransfer } from './cross-sport-development.ts'
import { bookNewWeekCourse, validCoaching, type Coaching } from './club-coaching.ts'
import { validRotationPlan, type RotationPlan } from './rotation-planning.ts'
import { clinicAvailable, validObjective } from './season-objectives.ts'
import { consistentStatTotals, goalFitsPosition, positionStatGoals, parseStatGoal, SPORT_STATS, type MatchStats, type Stat } from './match-stats.ts'
import { baseSkill, initialIdentity, intrinsicRatings, validIdentity, type AthleteIdentity } from './athlete-profile.ts'
import { developRivals, initialRivalRosters, validRivalRosters } from './rival-rosters.ts'
import { contributionExperience, isContributionGoal, isContributionKind, type ContributionTotals } from './career-contributions.ts'
import {
  athleteSeason, athleteSeasonLog, availableDevelopmentGoals, type AthleteAppearance, type CampMilestone, type GoalFocus, type MasteryMilestone,
} from './athlete-season.ts'
import { isBasketballTactics, matchTurnLimit as basketballTurnLimit, RULES_VERSION as BASKETBALL_RULES, type BasketballTactics } from './basketball.ts'
import { FOCUS_XP, focusMatchesAthlete, isFocusForSport, MATCH_FOCUSES, type MatchFocus } from './match-focus.ts'
import { fixtureAthleteName, validFixtureStart, type FixtureStart } from './fixture-start.ts'
import { PROSPECTS, prospectClass, prospectProfile, prospectSeason, technicalCeiling, type Profile } from './prospects.ts'
import { clamp } from './math.ts'
import { ADVANCED_SIGNATURES, SIGNATURES, SIGNATURE_FOCUS_DRILLS, SIGNATURE_XP, signatureAvailable, signatureMastery, type Signature, type SignatureVariant } from './athlete-abilities.ts'
import type { Appearance, AthleteBuild, PlanCommand, Technique } from './match.ts'
import { isSoccerTactics, PREVIOUS_RULES_VERSION as ORIGINAL_SOCCER_RULES, type SoccerTactics } from './soccer.ts'
import { isHockeyTactics, type HockeyTactics } from './hockey.ts'
import { isDefensiveScheme, isFormation, type DefensiveScheme, type Formation } from './football.ts'
import {
  ADVANCED_MASTERY, BRANCH_MASTERY, canChooseBranch, COMPLETE_MASTERY, emptyProgression, masteryCap, SIGNATURE_MASTERY, SPECIALTY_NAMES, TECHNICAL_PREREQUISITE,
  TECHNICAL_SKILLS, type Mastery, type MasteryBranches, type Specialty, type TechnicalSkill, type TechnicalTraining,
} from './progression.ts'
import { ATHLETIC_TRAITS, isAthleticTrait, MAX_TRAIT, UNTRAINED, type Athletics, type AthleticTrait } from './athletics.ts'
import {
  BETWEEN_WEEK_RECOVERY, fixtureHonor, isCupCalendar, nextRivalDefenses, RIVALS, rivalSportPerformance, SAME_WEEK_RECOVERY, schedule, seasonCalendar, seasonSchedule, seasonSports, simulateRivals, SPORTS, TURN_LIMITS,
  type CupCalendar, type Fixture, type LeagueProgress, type Score, type SeasonMode, type SeasonRecord, type Sport,
} from './league.ts'

export { schedule } from './league.ts'
export { baseSkill } from './athlete-profile.ts'
export type { SeasonMode, Sport } from './league.ts'
export type { Specialty } from './progression.ts'
export const SPECIALTIES: Record<Specialty, string> = {
  Playmaker: '+2 passing, −1 finishing',
  Defender: '+2 defensive pressure, −1 finishing',
  Finisher: '+2 finishing, −1 passing',
  Speedster: '+1 effective Speed, −1 passing and finishing',
  Enforcer: '+1 effective Strength, −1 passing',
  Tactician: '+1 Awareness, −2 finishing',
}

export const TECHNIQUES: Record<Technique, { label: string; detail: string; specialty?: Specialty; trait?: AthleticTrait; branchOnly?: boolean }> = {
  'thread-pass': { label: 'Thread the pass', detail: 'Improves guarded passes.', specialty: 'Playmaker' },
  'tempo-control': { label: 'Tempo control', detail: 'Improves short, unguarded deliveries and refunds 3 stamina when they connect.', specialty: 'Playmaker', branchOnly: true },
  'combination-play': { label: 'Combination play', detail: '+6 percentage points on a pass paired with a matching order from the receiver.', specialty: 'Tactician', branchOnly: true },
  'cover-press': { label: 'Cover the press', detail: 'Strengthens an ordered challenge or passing-lane denial when another ordered defender covers nearby.', specialty: 'Tactician', branchOnly: true },
  'hold-ground': { label: 'Hold ground', detail: '+2 contact when protecting possession from a strip, tackle, or forecheck. Helps an inside football run through a filled gap.', specialty: 'Enforcer', branchOnly: true },
  'close-down': { label: 'Close down', detail: '+2 contact when ordered to help or mark the driver, press, forecheck, or fill the correct football gap.', specialty: 'Enforcer', branchOnly: true },
  'first-step': { label: 'First step', detail: '+20% base movement when driving or carrying the ball or puck. Adds two yards to football sweeps when the edge is open.', specialty: 'Speedster', branchOnly: true },
  'lane-runner': { label: 'Lane runner', detail: '+20% base movement on off-ball cuts, runs and skates. Adds three yards on ordered receiver routes.', specialty: 'Speedster', branchOnly: true },
  'read-play': { label: 'Read the play', detail: 'Improves contests, interceptions and saves.', specialty: 'Defender' },
  'clean-look': { label: 'Clean look', detail: 'Improves uncontested shots.', specialty: 'Finisher' },
  'second-wind': { label: 'Second wind', detail: 'Recovers more stamina on turns without an order.' },
  'quick-step': { label: 'Quick step', detail: 'Extends ordered movement and routes at 50 stamina or higher.', trait: 'speed' },
  anchor: { label: 'Anchor', detail: 'Improves contact on rebounds, tackles, forechecks, and runs.', trait: 'strength' },
}

const profiles: Profile[] = [
  { id: 'reed', name: 'Reed', awareness: 9, basketball: 3, soccer: 1, specialty: 'Playmaker', naturalTrait: 'composure' },
  { id: 'vale', name: 'Vale', awareness: 6, basketball: 2, soccer: 2, specialty: 'Finisher', naturalTrait: 'speed' },
  { id: 'blake', name: 'Blake', awareness: 7, basketball: 2, soccer: 3, specialty: 'Defender', naturalTrait: 'strength' },
  { id: 'diaz', name: 'Diaz', awareness: 6, basketball: 2, soccer: 2, specialty: 'Defender', naturalTrait: 'endurance' },
  { id: 'okafor', name: 'Okafor', awareness: 7, basketball: 3, soccer: 2, specialty: 'Defender', naturalTrait: 'strength' },
  { id: 'shaw', name: 'Shaw', awareness: 6, basketball: 1, soccer: 3, specialty: 'Defender', naturalTrait: 'composure', keeper: true },
  { id: 'mora', name: 'Mora', awareness: 5, basketball: 1, soccer: 3, specialty: 'Defender', naturalTrait: 'endurance' },
  { id: 'chen', name: 'Chen', awareness: 8, basketball: 1, soccer: 3, specialty: 'Playmaker', naturalTrait: 'composure' },
  { id: 'santos', name: 'Santos', awareness: 7, basketball: 1, soccer: 3, specialty: 'Playmaker', naturalTrait: 'endurance' },
  { id: 'adeyemi', name: 'Adeyemi', awareness: 6, basketball: 1, soccer: 3, specialty: 'Finisher', naturalTrait: 'speed' },
  { id: 'ito', name: 'Ito', awareness: 5, basketball: 1, soccer: 3, specialty: 'Finisher', naturalTrait: 'speed' },
  { id: 'rowan', name: 'Rowan', awareness: 6, basketball: 2, soccer: 2, specialty: 'Playmaker', naturalTrait: 'endurance' },
]

export { PROSPECTS } from './prospects.ts'

export const ROLES: Record<Sport, readonly string[]> = {
  basketball: ['PG', 'SG', 'SF', 'PF', 'C'],
  soccer: ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LW', 'ST', 'RW'],
  hockey: ['C', 'LW', 'RW', 'LD', 'RD', 'Reserve C', 'Reserve LW', 'Reserve RW', 'Reserve LD', 'Reserve RD', 'GK'],
  football: ['QB / S', 'RB / LB', 'LT / DE', 'LG / DT', 'C / LB', 'RG / DT', 'RT / DE', 'WR / CB', 'WR / CB', 'WR / S', 'TE / LB'],
}

const DEFAULT_LINEUPS: Record<Sport, string[]> = {
  basketball: ['reed', 'vale', 'blake', 'diaz', 'okafor'],
  soccer: ['shaw', 'mora', 'blake', 'okafor', 'diaz', 'chen', 'reed', 'santos', 'vale', 'adeyemi', 'ito'],
  hockey: ['reed', 'vale', 'okafor', 'blake', 'diaz', 'rowan', 'santos', 'ito', 'chen', 'mora', 'shaw'],
  football: ['reed', 'santos', 'blake', 'diaz', 'chen', 'rowan', 'mora', 'vale', 'okafor', 'ito', 'adeyemi'],
}
const INITIAL_XP: Record<Sport, number> = { basketball: 0, soccer: 0, hockey: 0, football: 0 }
const INITIAL_TECHNIQUES: Record<Sport, Technique | null> = { basketball: null, soccer: null, hockey: null, football: null }
export const MAX_FILM_BONUS = 2
export type TrainingFocus = Sport | AthleticTrait | 'film' | 'recovery'
export const ACADEMY_PLACES = 3
export const CAMP_SESSIONS = 2
export const RECOVERY_SESSION = 28
export const RESTED_FIXTURE_RECOVERY = 14
type CampActivity =
  | { athlete: string; kind: 'training'; focus: TrainingFocus }
  | { athlete: string; kind: 'drill'; sport: Sport; skill: TechnicalSkill }
  | { athlete: string; kind: 'lesson'; sport: Sport; signature: Signature }
type CampEntry = CampActivity | { kind: 'legacy' }
interface Camp { week: number; sessions: CampEntry[] }
interface FixturePriority { athlete: string; fixture: number }
const ROLE_THRESHOLD = 3
const MAX_ROLE_STARTS = ROLE_THRESHOLD * 2
type RoleRating = 'keeping' | 'passing' | 'defense' | 'finishing'
const ROLE_RATINGS: Record<Sport, Partial<Record<string, RoleRating>>> = {
  basketball: { PG: 'passing', PF: 'defense', C: 'defense' },
  soccer: { GK: 'keeping', LB: 'defense', CB: 'defense', RB: 'defense', DM: 'passing', CM: 'passing', AM: 'passing' },
  hockey: { GK: 'keeping', C: 'passing', LD: 'defense', RD: 'defense' },
  football: { 'QB / S': 'passing', 'LT / DE': 'defense', 'LG / DT': 'defense', 'C / LB': 'defense',
    'RG / DT': 'defense', 'RT / DE': 'defense' },
}

function emptyRoleStarts(): Record<Sport, Record<string, number>> {
  return { basketball: {}, soccer: {}, hockey: {}, football: {} }
}

export function roleName(sport: Sport, slot: number): string {
  return ROLES[sport][slot].replace(/^Reserve /, '')
}

export function roleProgress(sport: Sport, role: string, starts: number) {
  const rating = ROLE_RATINGS[sport][role] ?? 'finishing'
  const level = Math.min(2, Math.floor(starts / ROLE_THRESHOLD))
  return { rating, level, maxStarts: MAX_ROLE_STARTS, nextAt: level < 2 ? (level + 1) * ROLE_THRESHOLD : null }
}

export function keeperSlot(sport: Sport): number {
  return sport === 'soccer' ? 0 : sport === 'hockey' ? 10 : -1
}

export interface ClubAthlete {
  id: string
  identity?: AthleteIdentity
  specialty: Specialty
  xp: Record<Sport, number>
  fatigue: number
  film: number
  athletics: Athletics
  roleStarts: Record<Sport, Record<string, number>>
  equipped: Record<Sport, Technique | null>
  learned: Record<Sport, Signature[]>
  signature: Record<Sport, Signature | null>
  expertFocus?: Partial<Record<Sport, Signature>>
  mastery: Mastery
  branches: MasteryBranches
  technical: TechnicalTraining
  transfer?: AthleteTransfer
}

export const CLUB_VERSION = 18
export const MAX_CLUB_SAVE_SIZE = 512_000

export interface Club extends SeasonRecord {
  rotationPlan?: RotationPlan
  clinicUsed?: true
  version: typeof CLUB_VERSION
  season: number
  history: SeasonRecord[]
  recruitedSeason: number
  roster: ClubAthlete[]
  alumni?: Record<string, number>
  lineups: Record<Sport, string[]>
  camp: Camp
  coaching?: Coaching
  playbooks?: ClubPlaybooks
  athleteRivalries?: AthleteRivalries
  priority: FixturePriority | null
  pending: {
    rules: number
    turns: PlanCommand[][]
    formations?: (Formation | null)[]
    footballSchemes?: (DefensiveScheme | null)[]
    basketballTactics?: (BasketballTactics | null)[]
    soccerTactics?: (SoccerTactics | null)[]
    hockeyTactics?: (HockeyTactics | null)[]
    opponentPlans?: (PlanCommand[] | null)[]
    athletics?: Athletics[]
    start?: FixtureStart
    focus?: MatchFocus
  } | null
}

export function profile(id: string): Profile {
  const found = profiles.find(candidate => candidate.id === id) ?? prospectProfile(id)
  if (!found) throw new Error('Unknown club athlete.')
  return found
}

function emptySignatures(): Pick<ClubAthlete, 'learned' | 'signature'> {
  return {
    learned: { basketball: [], soccer: [], hockey: [], football: [] },
    signature: { basketball: null, soccer: null, hockey: null, football: null },
  }
}

function makeAthlete(entry: Profile): ClubAthlete {
  return { id: entry.id, identity: initialIdentity(entry), specialty: entry.specialty, xp: { ...INITIAL_XP }, fatigue: 0, film: 0, equipped: { ...INITIAL_TECHNIQUES },
    athletics: { ...UNTRAINED }, roleStarts: emptyRoleStarts(), ...emptySignatures(), ...emptyProgression(), branches: {} }
}

export function createClub(mode: SeasonMode): Club {
  return {
    version: CLUB_VERSION, season: 1, history: [], recruitedSeason: 0, mode,
    league: { seedOffset: 0, otherResults: [], rivals: initialRivalRosters(2) }, roster: profiles.map(makeAthlete),
    lineups: structuredClone(DEFAULT_LINEUPS),
    ...(mode === 'all' ? { calendar: 'cups' as const } : {}),
    camp: { week: 0, sessions: [] }, priority: null, results: [], pending: null,
  }
}

export function canPlanCupFortnight(club: Club): boolean {
  return Boolean(club.coaching?.completed.specialist && !club.pending && !nextFixture(club))
}

export function nextSeason(club: Club, mode: SeasonMode, nextCalendar: CupCalendar = 'cups'): Club {
  if (nextFixture(club) || club.pending) throw new Error('Finish the current season first.')
  if (nextCalendar === 'cup-fortnight-v1' && (mode !== 'all' || !canPlanCupFortnight(club))) {
    throw new Error('Finish a specialist coaching course to plan the four-sport cup fortnight.')
  }
  const { calendar, honorLineups, athleteLog, objective, clinicUsed: _, ...previous } = club
  const { assignment, ...staff } = club.coaching ?? { completed: undefined }
  const rivals = developRivals({ ...(club.league?.rivals ?? initialRivalRosters()), version: 2 }, club.season + 1,
    (rival, sport) => rivalSportPerformance(club, rival, sport))
  return {
    ...previous, mode, season: club.season + 1,
    ...(club.athleteRivalries ? { athleteRivalries: reviewRivalDepartures(club.athleteRivalries, rivals) } : {}),
    ...(staff.completed ? { coaching: { ...staff, completed: staff.completed, active: null } } : {}),
    history: [...club.history, { mode: club.mode, results: club.results, league: club.league, ...(honorLineups ? { honorLineups } : {}),
      ...(calendar ? { calendar } : {}), ...(athleteLog ? { athleteLog } : {}), ...(objective ? { objective } : {}) }],
    results: [], league: { seedOffset: (club.season * 257) >>> 0, otherResults: [], alternateDefenses: nextRivalDefenses(club), rivals }, pending: null,
    ...(mode === 'all' ? { calendar: nextCalendar } : {}),
    camp: { week: 0, sessions: [] }, priority: null,
    roster: club.roster.map(player => isAlumnus(club, player.id) ? player : { ...player, fatigue: Math.max(0, player.fatigue - 30) }),
  }
}

export function nextFixture(club: Club): Fixture | undefined {
  return seasonSchedule(club, club.season)[club.results.length]
}

export function clubAthlete(club: Club, id: string): ClubAthlete {
  const athlete = club.roster.find(player => player.id === id)
  if (!athlete) throw new Error('That athlete is outside your club.')
  return athlete
}

export function isAlumnus(club: Club, id: string): boolean {
  return Boolean(club.alumni && Object.hasOwn(club.alumni, id))
}

export function activeRoster(club: Club): readonly ClubAthlete[] {
  return club.alumni ? club.roster.filter(player => !isAlumnus(club, player.id)) : club.roster
}

export function activeClubAthlete(club: Club, id: string): ClubAthlete {
  const athlete = clubAthlete(club, id)
  if (isAlumnus(club, id)) throw new Error('This athlete has left the active squad.')
  return athlete
}

export function academyRoster(club: Club): ClubAthlete[] {
  return activeRoster(club).filter(player => prospectProfile(player.id))
}

function openWeek(club: Club): number {
  if (club.pending) throw new Error('Finish the current fixture to change your club.')
  const next = nextFixture(club)
  if (!next) throw new Error('This season is complete.')
  return next.week
}

export function availableProspects(club: Club): readonly Profile[] {
  if (club.recruitedSeason === club.season) return []
  if (club.season > 1) return prospectClass(club.season)
  return PROSPECTS.filter(entry => !club.roster.some(player => player.id === entry.id))
}

export function prospectAtIntake(club: Club, id: string): ClubAthlete {
  const entry = availableProspects(club).find(candidate => candidate.id === id)
  if (!entry) throw new Error('Choose one available prospect this season.')
  return makeAthlete(entry)
}

export function planSigning(club: Club, id: string, departure?: string) {
  openWeek(club)
  const prospect = prospectAtIntake(club, id)
  const academy = academyRoster(club)
  if (academy.length >= ACADEMY_PLACES && !departure) throw new Error('Choose an academy athlete to make room for this signing.')
  if (departure && !academy.some(player => player.id === departure)) throw new Error('Choose a current academy athlete to release.')
  const roster = [...club.roster, prospect]
  if (!departure) return { club: { ...club, recruitedSeason: club.season, roster }, changes: [], priorityCleared: false, courseEnded: false, assignmentEnded: false }

  const next: Club = { ...club, recruitedSeason: club.season, roster, alumni: { ...club.alumni, [departure]: club.season },
    lineups: structuredClone(club.lineups) }
  const changes = SPORTS.flatMap(sport => {
    const lineup = next.lineups[sport]
    const slot = lineup.indexOf(departure)
    if (slot < 0) return []
    let fill = slot
    if (slot === keeperSlot(sport) && !replacement(next, sport, slot)) {
      const keeper = activeRoster(next).find(player => athleteCanKeep(player) && lineup.includes(player.id))!
      fill = lineup.indexOf(keeper.id)
      lineup[slot] = keeper.id
    }
    lineup[fill] = replacement(next, sport, fill)!.id
    return lineup.flatMap((incoming, index) => incoming === club.lineups[sport][index] ? [] : [{ sport, slot: index, incoming }])
  })
  const priorityCleared = Boolean(next.priority && (next.priority.athlete === departure
    || priorityLineupError(next, next.priority, seasonSchedule(next, next.season))))
  if (priorityCleared) next.priority = null
  const courseEnded = next.coaching?.active?.athlete === departure
  if (courseEnded && next.coaching) next.coaching = { ...next.coaching, active: null }
  const assignmentEnded = next.coaching?.assignment?.athlete === departure
  if (assignmentEnded && next.coaching) {
    const { assignment, ...coaching } = next.coaching
    next.coaching = coaching
  }
  return { club: next, changes, priorityCleared, courseEnded, assignmentEnded }
}

export function recruit(club: Club, id: string, departure?: string): Club {
  return planSigning(club, id, departure).club
}

export function campSessions(club: Club, week = nextFixture(club)?.week): readonly CampEntry[] {
  return club.camp.week === week ? club.camp.sessions : []
}

function sameActivity(a: CampEntry, b: CampActivity) {
  if (a.kind === 'legacy' || a.athlete !== b.athlete) return false
  if (a.kind === 'training' && b.kind === 'training') return a.focus === b.focus
  if (a.kind === 'drill' && b.kind === 'drill') return a.sport === b.sport && a.skill === b.skill
  return a.kind === 'lesson' && b.kind === 'lesson' && a.sport === b.sport && a.signature === b.signature
}

export function canBookCamp(club: Club, activity: CampActivity): boolean {
  const sessions = campSessions(club)
  return !club.pending && !isAlumnus(club, activity.athlete) && Boolean(nextFixture(club)) && sessions.length < CAMP_SESSIONS
    && !sessions.some(entry => sameActivity(entry, activity))
}

function bookCamp(club: Club, activity: CampActivity): Camp {
  const week = openWeek(club)
  activeClubAthlete(club, activity.athlete)
  const sessions = campSessions(club, week)
  if (sessions.length >= CAMP_SESSIONS) throw new Error('Both camp sessions are used this week.')
  if (sessions.some(entry => sameActivity(entry, activity))) throw new Error('This athlete already used this activity this week.')
  return { week, sessions: [...sessions, activity] }
}

function growMastery(player: ClubAthlete, points: number): Mastery {
  return { ...player.mastery, [player.specialty]: Math.min(masteryCap(player.specialty), player.mastery[player.specialty] + points) }
}

function masteryMilestone(player: ClubAthlete, mastery: Mastery): MasteryMilestone | undefined {
  const specialty = player.specialty
  if (player.mastery[specialty] < COMPLETE_MASTERY && mastery[specialty] >= COMPLETE_MASTERY) return [specialty, 'Expert']
  if (player.mastery[specialty] < ADVANCED_MASTERY && mastery[specialty] >= ADVANCED_MASTERY) return [specialty, 'Advanced']
  if (player.mastery[specialty] < BRANCH_MASTERY && mastery[specialty] >= BRANCH_MASTERY) return [specialty, 'Mastered']
  if (player.mastery[specialty] < SIGNATURE_MASTERY && mastery[specialty] >= SIGNATURE_MASTERY) return [specialty, 'Practiced']
}

function recordCampMilestone(club: Club, milestone: CampMilestone) {
  const log = athleteSeasonLog(club)
  return { ...log, camp: [...(log.camp ?? []), milestone] }
}

export function train(club: Club, id: string, focus: TrainingFocus): Club {
  const camp = bookCamp(club, { athlete: id, kind: 'training', focus })
  const player = clubAthlete(club, id)
  const improved = { ...player }
  let athleteLog = club.athleteLog
  if (focus === 'film') {
    if (improved.film >= MAX_FILM_BONUS) throw new Error('This athlete has reached their film-study limit.')
    improved.film += 1
  } else if (focus === 'recovery') {
    if (!improved.fatigue) throw new Error('This athlete is fully rested.')
    improved.fatigue = Math.max(0, improved.fatigue - RECOVERY_SESSION)
  } else if (isAthleticTrait(focus)) {
    if (improved.athletics[focus] >= MAX_TRAIT) throw new Error('This attribute is fully trained.')
    improved.athletics = { ...improved.athletics, [focus]: improved.athletics[focus] + 1 }
  } else {
    if (!seasonSports(club.mode).includes(focus)) throw new Error('Choose a sport in your season.')
    improved.xp = { ...improved.xp, [focus]: improved.xp[focus] + 3 }
    improved.mastery = growMastery(improved, 1)
    const milestone = masteryMilestone(player, improved.mastery)
    if (milestone) athleteLog = recordCampMilestone(club, [club.results.length, id, focus, 'mastery', milestone])
  }
  return { ...club, camp, ...(athleteLog ? { athleteLog } : {}), roster: club.roster.map(player => player.id === id ? improved : player) }
}

export function canTrainTechnical(player: ClubAthlete, sport: Sport, skill: TechnicalSkill): boolean {
  return SPORTS.includes(sport) && TECHNICAL_SKILLS.includes(skill)
    && player.xp[sport] >= TECHNICAL_PREREQUISITE && player.technical[sport][skill] < technicalCeiling(athleteIdentity(player), sport, skill)
}

export function trainTechnical(club: Club, id: string, sport: Sport, skill: TechnicalSkill): Club {
  const camp = bookCamp(club, { athlete: id, kind: 'drill', sport, skill })
  const player = clubAthlete(club, id)
  if (!seasonSports(club.mode).includes(sport) || !canTrainTechnical(player, sport, skill)) {
    throw new Error('This skill drill is unavailable.')
  }
  const updated = {
    ...player,
    xp: { ...player.xp, [sport]: player.xp[sport] + 1 },
    technical: { ...player.technical, [sport]: { ...player.technical[sport], [skill]: player.technical[sport][skill] + 1 } },
  }
  return { ...club, camp, roster: club.roster.map(entry => entry.id === id ? updated : entry) }
}

export function graduateTransfer(club: Club): Club {
  const course = club.coaching?.active
  if (!course?.transfer || course.weeks.length !== 2 || course.weeks[1] >= openWeek(club)) {
    throw new Error('Complete both practice weeks first.')
  }
  const player = activeClubAthlete(club, course.athlete)
  const transfer = course.transfer
  if (!validTransferSyllabus(transfer, club, player) || player.technical[transfer.destination][transfer.skill] >= TRANSFER_LEVEL) {
    throw new Error('This transfer is no longer available.')
  }
  const camp = bookCamp(club, { athlete: player.id, kind: 'drill', sport: transfer.destination, skill: transfer.skill })
  const updated = { ...player, transfer: { ...transfer, equipped: false, earnedSeason: club.season } }
  return { ...club, camp, roster: club.roster.map(entry => entry.id === player.id ? updated : entry) }
}

export function setTransferEquipped(club: Club, id: string, sport: Sport, equipped: boolean): Club {
  openWeek(club)
  const player = activeClubAthlete(club, id)
  if (player.transfer?.destination !== sport) {
    if (equipped) throw new Error('Complete a transfer for this sport first.')
    return club
  }
  const updated = { ...player, transfer: { ...player.transfer, equipped } }
  return { ...club, roster: club.roster.map(entry => entry.id === id ? updated : entry) }
}

const SPECIALTY_ATTRIBUTES: Partial<Record<Specialty, AthleticTrait>> = { Speedster: 'speed', Enforcer: 'strength' }
const SPECIALTY_ATTRIBUTE_MINIMUM = 2

export function specialtyAttribute(specialty: Specialty): AthleticTrait | undefined {
  return SPECIALTY_ATTRIBUTES[specialty]
}

export function specialtyRequirement(specialty: Specialty): string {
  if (specialty === 'Tactician') return `${MAX_FILM_BONUS} film-study sessions`
  const trait = specialtyAttribute(specialty)
  return trait ? `${SPECIALTY_ATTRIBUTE_MINIMUM} natural or trained ${ATHLETIC_TRAITS[trait].name}` : ''
}

export function canSpecialize(player: ClubAthlete, specialty: Specialty): boolean {
  if (specialty === 'Tactician') return player.film >= MAX_FILM_BONUS
  const trait = specialtyAttribute(specialty)
  return !trait || physicalProfile(player)[trait] >= SPECIALTY_ATTRIBUTE_MINIMUM
}

export function specialize(club: Club, id: string, specialty: Specialty): Club {
  openWeek(club)
  const athlete = activeClubAthlete(club, id)
  if (!Object.hasOwn(SPECIALTIES, specialty)) throw new Error('Choose a valid specialty.')
  if (!canSpecialize(athlete, specialty)) throw new Error(`${specialty} requires ${specialtyRequirement(specialty)}.`)
  const player = { ...athlete, specialty }
  player.equipped = { ...player.equipped }
  for (const sport of SPORTS) {
    if (!unlocked(player, sport, player.equipped[sport])) player.equipped[sport] = null
  }
  return { ...club, roster: club.roster.map(entry => entry.id === id ? player : entry) }
}

export function chooseMasteryBranch(club: Club, id: string, branch: Technique): Club {
  openWeek(club)
  const player = activeClubAthlete(club, id)
  const role = player.specialty
  if (player.mastery[role] < BRANCH_MASTERY || player.branches[role] || !canChooseBranch(role, branch)) {
    throw new Error('This mastery branch is unavailable.')
  }
  const advanced = { ...player, branches: { ...player.branches, [role]: branch } }
  return { ...club, roster: club.roster.map(entry => entry.id === id ? advanced : entry) }
}

export function inPreseason(club: Club): boolean {
  return club.results.length === 0 && !club.pending
}

export function respecializeBranch(club: Club, id: string, branch: Technique): Club {
  if (club.season < 2 || !inPreseason(club)) throw new Error('Change an existing branch before the opening fixture of a new season.')
  const player = activeClubAthlete(club, id)
  const role = player.specialty
  if (!player.branches[role] || !canChooseBranch(role, branch)) throw new Error('Choose an available branch for this specialty.')
  if (player.branches[role] === branch) return club
  const updated = { ...player, branches: { ...player.branches, [role]: branch }, equipped: { ...player.equipped },
    ...(player.expertFocus ? { expertFocus: { ...player.expertFocus } } : {}) }
  for (const sport of SPORTS) {
    if (!unlocked(updated, sport, updated.equipped[sport])) updated.equipped[sport] = null
    const signature = updated.expertFocus?.[sport]
    if (signature && !expertSignatureFocus(updated, sport, signature)?.available) delete updated.expertFocus![sport]
  }
  return { ...club, roster: club.roster.map(entry => entry.id === id ? updated : entry) }
}

function replacement(club: Club, sport: Sport, slot: number): ClubAthlete | undefined {
  const ids = club.lineups[sport]
  return activeRoster(club).filter(player => !ids.includes(player.id) && (slot !== keeperSlot(sport) || athleteCanKeep(player)))
    .sort((a, b) => a.fatigue - b.fatigue || (athleteSportSkill(b, sport) + development(b, sport)) - (athleteSportSkill(a, sport) + development(a, sport)))[0]
}

export function fixtureLineup(club: Club, fixture: Fixture): { starters: string[]; rotation?: { out: string; in: string } } {
  const starters = [...club.lineups[fixture.sport]]
  const priority = club.priority
  if (priority && priority.fixture > club.results.length) {
    const slot = starters.indexOf(priority.athlete)
    const reserve = slot >= 0 ? replacement(club, fixture.sport, slot) : undefined
    if (reserve) {
      starters[slot] = reserve.id
      return { starters, rotation: { out: priority.athlete, in: reserve.id } }
    }
  }
  return { starters }
}

function priorityLineupError(club: Club, priority: FixturePriority, fixtures: readonly Fixture[]) {
  const target = fixtures[priority.fixture]
  if (!club.lineups[target.sport].includes(priority.athlete)) return 'Put this athlete in the target fixture’s lineup first.'
  for (const game of fixtures.slice(club.results.length, priority.fixture)) {
    const slot = club.lineups[game.sport].indexOf(priority.athlete)
    if (slot >= 0 && !replacement(club, game.sport, slot)) return 'A lineup has no eligible reserve to cover this athlete.'
  }
}

export function setFixturePriority(club: Club, athlete: string, fixture: number | null): Club {
  const week = openWeek(club)
  if (fixture === null) return { ...club, priority: null }
  activeClubAthlete(club, athlete)
  const fixtures = seasonSchedule(club, club.season)
  if (!Number.isInteger(fixture) || fixture <= club.results.length || fixtures[fixture]?.week !== week) {
    throw new Error('Choose a later fixture in the current week.')
  }
  if (!fixtures.slice(club.results.length, fixture).some(game => club.lineups[game.sport].includes(athlete))) {
    throw new Error('This athlete is already resting until that fixture.')
  }
  const priority = { athlete, fixture }
  const error = priorityLineupError(club, priority, fixtures)
  if (error) throw new Error(error)
  return { ...club, priority }
}

export function setStarter(club: Club, sport: Sport, slot: number, id: string): Club {
  openWeek(club)
  activeClubAthlete(club, id)
  const ids = [...club.lineups[sport]]
  if (!Number.isInteger(slot) || slot < 0 || slot >= ids.length) throw new Error('Choose a valid lineup position.')
  const existing = ids.indexOf(id)
  if (existing >= 0) ids[existing] = ids[slot]
  ids[slot] = id
  const keeper = keeperSlot(sport)
  if (keeper >= 0 && !athleteCanKeep(clubAthlete(club, ids[keeper]))) throw new Error('The goalkeeper slot needs a trained keeper.')
  const changed = { ...club, lineups: { ...club.lineups, [sport]: ids } }
  if (changed.priority) {
    const error = priorityLineupError(changed, changed.priority, seasonSchedule(changed, changed.season))
    if (error) throw new Error(`${error} Clear the fixture priority to make this change.`)
  }
  return changed
}

export function unlockRequirement(technique: Technique): string {
  const { specialty, trait, branchOnly } = TECHNIQUES[technique]
  if (branchOnly) return `${specialty} mastery branch`
  if (trait) return `${ATHLETIC_TRAITS[trait].name} 1 · 3 XP in this sport`
  return specialty ? `${specialty} · 6 XP in this sport` : '5 total XP across sports'
}

export function unlocked(player: ClubAthlete, sport: Sport, technique: Technique | null): boolean {
  if (technique === null) return true
  const ability = TECHNIQUES[technique]
  if (!ability) return false
  if (Object.values(player.branches).includes(technique)) return true
  if (ability.branchOnly) return false
  if (ability.trait) return physicalProfile(player)[ability.trait] >= 1 && player.xp[sport] >= 3
  return ability.specialty ? player.xp[sport] >= 6
    && (player.specialty === ability.specialty || player.mastery[ability.specialty] >= BRANCH_MASTERY)
    : SPORTS.reduce((total, played) => total + player.xp[played], 0) >= 5
}

export function equip(club: Club, id: string, sport: Sport, technique: Technique | null): Club {
  openWeek(club)
  const player = activeClubAthlete(club, id)
  if (!unlocked(player, sport, technique)) throw new Error('This ability is still locked.')
  const transfer = equippedTransfer(player, sport)
  const updated = { ...player, equipped: { ...player.equipped, [sport]: technique },
    ...(transfer ? { transfer: { ...transfer, equipped: false } } : {}) }
  return { ...club, roster: club.roster.map(entry => entry.id === id ? updated : entry) }
}

export function canLearnSignature(player: ClubAthlete, sport: Sport, signature: Signature): boolean {
  return Object.hasOwn(SIGNATURES, signature) && signatureAvailable(signature, sport)
    && player.specialty === SIGNATURES[signature].specialty && qualifiesForSignature(player, sport, signature)
    && !player.learned[sport].includes(signature)
}

function qualifiesForSignature(player: ClubAthlete, sport: Sport, signature: Signature) {
  const role = SIGNATURES[signature].specialty
  return player.xp[sport] >= SIGNATURE_XP && player.mastery[role] >= signatureMastery(signature)
    && (!ADVANCED_SIGNATURES[signature] || Boolean(player.branches[role]))
}

export function expertSignatureFocus(player: ClubAthlete, sport: Sport, signature: Signature) {
  const path = ADVANCED_SIGNATURES[signature]
  if (!path || !signatureAvailable(signature, sport)) return
  const role = SIGNATURES[signature].specialty
  const branch = player.branches[role]
  if (branch !== path.primary && branch !== path.alternate) return
  const primary = branch === path.primary
  const skill = SIGNATURE_FOCUS_DRILLS[branch as keyof typeof SIGNATURE_FOCUS_DRILLS]
  return { skill, move: path.moves[primary ? 0 : 1], other: path.moves[primary ? 1 : 0],
    available: player.mastery[role] >= COMPLETE_MASTERY && player.learned[sport].includes(signature)
      && player.technical[sport][skill] >= 1 }
}

export function signatureVariant(player: ClubAthlete, sport: Sport, signature: Signature, preview = false,
  focused = player.expertFocus?.[sport] === signature): SignatureVariant | undefined {
  const path = ADVANCED_SIGNATURES[signature]
  if (!path) return
  const role = SIGNATURES[signature].specialty
  const branch = player.branches[role]
  if (player.mastery[role] >= COMPLETE_MASTERY && (preview || branch)) {
    if (focused && expertSignatureFocus(player, sport, signature)?.available) {
      return branch === path.primary ? 'focused-primary' : 'focused-alternate'
    }
    return 'both'
  }
  if (branch === path.primary || preview && !branch) return 'primary'
  if (branch === path.alternate) return 'alternate'
}

export function learnSignature(club: Club, id: string, sport: Sport, signature: Signature, clinic = false): Club {
  if (clinic && !clinicAvailable(club)) throw new Error('The earned clinic is only available once before opening day.')
  const camp = clinic ? club.camp : bookCamp(club, { athlete: id, kind: 'lesson', sport, signature })
  const player = activeClubAthlete(club, id)
  if (!seasonSports(club.mode).includes(sport) || !canLearnSignature(player, sport, signature)) {
    throw new Error('This signature play cannot be learned yet.')
  }
  const updated = {
    ...player,
    learned: { ...player.learned, [sport]: [...player.learned[sport], signature] },
    signature: { ...player.signature, [sport]: player.signature[sport] ?? signature },
  }
  const athleteLog = recordCampMilestone(club, [club.results.length, id, sport, 'lesson', signature])
  return { ...club, camp, ...(clinic ? { clinicUsed: true as const } : {}), athleteLog, roster: club.roster.map(entry => entry.id === id ? updated : entry) }
}

export function equipSignature(club: Club, id: string, sport: Sport, signature: Signature | null): Club {
  openWeek(club)
  const player = activeClubAthlete(club, id)
  if (signature !== null && !player.learned[sport].includes(signature)) {
    throw new Error('Learn this signature play before equipping it.')
  }
  const updated = { ...player, signature: { ...player.signature, [sport]: signature } }
  return { ...club, roster: club.roster.map(entry => entry.id === id ? updated : entry) }
}

export function setExpertFocus(club: Club, id: string, sport: Sport, focused: boolean): Club {
  openWeek(club)
  const player = activeClubAthlete(club, id)
  const signature = player.signature[sport]
  if (focused && (!signature || !expertSignatureFocus(player, sport, signature)?.available)) {
    throw new Error('Learn the advanced signature and train its focus drill before selecting this style.')
  }
  const expertFocus = { ...player.expertFocus }
  if (focused && signature) expertFocus[sport] = signature
  else delete expertFocus[sport]
  const updated = { ...player, expertFocus }
  return { ...club, roster: club.roster.map(entry => entry.id === id ? updated : entry) }
}

export function development(player: ClubAthlete, sport: Sport): number {
  return Math.min(athleteIdentity(player).potential === sport ? 5 : 3, Math.floor(player.xp[sport] / 3))
}

export function athleteIdentity(player: ClubAthlete): AthleteIdentity {
  return player.identity ?? initialIdentity(profile(player.id), 1)
}

export function athleteSportSkill(player: ClubAthlete, sport: Sport): number {
  const identity = athleteIdentity(player)
  return identity.version === 2 ? identity.sports[sport].skill : baseSkill(profile(player.id), sport)
}

export function athleteCanKeep(player: ClubAthlete): boolean {
  return player.identity?.version === 2 ? player.identity.keeper : Boolean(profile(player.id).keeper)
}

export function physicalProfile(player: ClubAthlete): Athletics {
  const { base } = athleteIdentity(player)
  return { speed: base.speed + player.athletics.speed, strength: base.strength + player.athletics.strength,
    endurance: base.endurance + player.athletics.endurance, composure: base.composure + player.athletics.composure }
}

export function awarenessProfile(player: ClubAthlete) {
  return { natural: athleteIdentity(player).base.awareness, film: player.film, job: Number(player.specialty === 'Tactician') }
}

export function ratings(player: ClubAthlete, sport: Sport, slot?: number, athletics = physicalProfile(player), legacyIdentity = false): AthleteBuild {
  const entry = profile(player.id)
  const trained = development(player, sport)
  const identity = athleteIdentity(player)
  const skill = (legacyIdentity ? baseSkill(entry, sport) : athleteSportSkill(player, sport)) + trained
  const natural = intrinsicRatings(identity, sport, legacyIdentity)
  const transfer = legacyIdentity ? undefined : equippedTransfer(player, sport)
  const ownDrills = player.technical[sport]
  const drills = transfer ? { ...ownDrills, [transfer.skill]: Math.max(TRANSFER_LEVEL, ownDrills[transfer.skill]) } : ownDrills
  const pass = player.specialty === 'Playmaker' ? 2
    : player.specialty === 'Finisher' || player.specialty === 'Speedster' || player.specialty === 'Enforcer' ? -1 : 0
  const finish = player.specialty === 'Finisher' ? 2
    : player.specialty === 'Enforcer' ? 0 : player.specialty === 'Tactician' ? -2 : -1
  const awareness = awarenessProfile(player)
  const result: AthleteBuild = {
    name: entry.name, ...(!legacyIdentity || prospectSeason(entry.id) ? { clubId: entry.id } : {}), stamina: 100 - player.fatigue, awareness: awareness.natural + awareness.film + awareness.job,
    passing: clamp(4 + skill + pass + natural.passing, 2, 12) + drills.passing, finishing: clamp(4 + skill + finish + natural.finishing, 2, 12) + drills.finishing,
    defense: (player.specialty === 'Defender' ? 2 : 0) + (sport === 'hockey' || sport === 'football' ? trained : 0) + natural.defense + drills.defense,
    keeping: (legacyIdentity ? entry.keeper : athleteCanKeep(player)) ? 6 + skill + natural.keeping : 0,
  }
  if (player.specialty === 'Speedster') result.speedster = true
  if (player.specialty === 'Enforcer') result.enforcer = true
  if (drills.contact) result.contact = drills.contact
  if (drills.timing) result.timing = drills.timing
  if (drills.footwork) result.footwork = drills.footwork
  if (!transfer && player.equipped[sport]) result.technique = player.equipped[sport]
  const signature = player.signature[sport]
  if (signature) {
    result.signature = signature
    const variant = signatureVariant(player, sport, signature)
    if (variant) result.signatureVariant = variant
  }
  if (Object.values(athletics).some(Boolean)) result.athletics = { ...athletics }
  if (slot !== undefined) {
    const role = roleName(sport, slot)
    const { rating, level } = roleProgress(sport, role, player.roleStarts[sport][role] ?? 0)
    result[rating] += level
  }
  return result
}

export function startFixture(club: Club, rules: number): Club {
  openWeek(club)
  return { ...club, pending: { rules, turns: [] } }
}

export function availableAthleteGoals(club: Club, id: string): GoalFocus[] {
  const player = clubAthlete(club, id)
  const choices = availableDevelopmentGoals(club, club.season, player.specialty)
  const scheduled = availableDevelopmentGoals(club, club.season)
  for (const sport of SPORTS) {
    if (!scheduled.includes(sport)) continue
    choices.push(...positionStatGoals(sport, club.lineups[sport].indexOf(id)))
  }
  return [...new Set(choices)]
}

export function developmentPositionAdvice(club: Club, id: string, focus: GoalFocus) {
  const stat = parseStatGoal(focus)
  if (!stat) return
  const slot = club.lineups[stat.sport].indexOf(id)
  const roles = [...new Set(ROLES[stat.sport].filter((_, i) => goalFitsPosition(stat.sport, stat.stat, i)))]
  if (!roles.length) return
  return { slot, fits: goalFitsPosition(stat.sport, stat.stat, slot), roles }
}

export function setDevelopmentGoal(club: Club, id: string, focus: GoalFocus | null): Club {
  openWeek(club)
  activeClubAthlete(club, id)
  const existing = athleteSeason(club, club.season, id)
  if (existing.goal?.focus === focus || !existing.goal && focus === null) return club
  if (existing.progress && existing.progress.count >= existing.progress.target) {
    throw new Error('This athlete completed their development goal for the season.')
  }
  if (focus !== null && !availableAthleteGoals(club, id).includes(focus)) {
    throw new Error('There are not enough scheduled fixtures left for this goal.')
  }
  const log = athleteSeasonLog(club)
  const goals = { ...log.goals }
  if (focus === null) delete goals[id]
  else goals[id] = { focus, from: club.results.length, ...(developmentPositionAdvice(club, id, focus) ? { positionAware: true as const } : {}) }
  return { ...club, athleteLog: { ...log, goals } }
}

export function settleFixture(club: Club, score: Score, players: readonly { team: number; stamina: number }[],
  appearances?: readonly Appearance[], contributions?: ReadonlyMap<string, ContributionTotals>, stats?: ReadonlyMap<string, MatchStats>): Club {
  const fixture = nextFixture(club)
  const pending = club.pending
  if (!fixture || !pending) throw new Error('There is no current fixture.')
  const sport = fixture.sport
  const focus = pending.focus
  const skill = focus ? MATCH_FOCUSES[focus.id].skill : undefined
  const starters = pending.start?.starters ?? fixtureLineup(club, fixture).starters
  const onField = players.filter(player => player.team === 0)
  const played = appearances ?? onField.map(({ stamina }, slot) => ({
    slot: sport === 'hockey' && slot === 5 ? 10 : slot, stamina, orders: pending.turns.filter(turn => turn.some(order => order.athlete === `0-${slot}`)).length,
  }))
  const participants: AthleteAppearance[] = []
  const roster = club.roster.map(player => {
    if (isAlumnus(club, player.id)) return player
    const appearance = played.find(({ slot }) => starters[slot] === player.id)
    if (!appearance) return { ...player, fatigue: Math.max(0, player.fatigue - RESTED_FIXTURE_RECOVERY) }
    const exertion = Math.max(0, 100 - player.fatigue - appearance.stamina)
    const courtSlot = pending.start?.sport === 'basketball' && pending.start.match.rotation && appearance.slot === 5
      ? pending.start.match.rotation.slot : appearance.slot
    const role = roleName(fixture.sport, courtSlot)
    const starts = player.roleStarts[fixture.sport]
    const contribution = contributions?.get(player.id) ?? {}
    const experience = contributionExperience(contribution)
    const savedName = pending.start && fixtureAthleteName(pending.start, appearance.slot)
    const rewarded = focusMatchesAthlete(focus, savedName ?? profile(player.id).name, player.id)
    const xp = experience + (rewarded ? FOCUS_XP : 0)
    const mastery = growMastery(player, experience)
    const milestone = masteryMilestone(player, mastery)
    const line: AthleteAppearance = [player.id, courtSlot, appearance.orders, xp, milestone ?? null, contribution]
    if (stats) line[6] = stats.get(player.id) ?? {}
    participants.push(line)
    const technical = rewarded && skill ? { ...player.technical,
      [sport]: { ...player.technical[sport], [skill]: Math.min(technicalCeiling(athleteIdentity(player), sport, skill), player.technical[sport][skill] + 1) },
    } : player.technical
    return {
      ...player, fatigue: clamp(player.fatigue + 23 + Math.round(exertion / 3), 0, 65),
      xp: { ...player.xp, [sport]: player.xp[sport] + xp },
      technical, mastery,
      roleStarts: { ...player.roleStarts, [fixture.sport]: { ...starts, [role]: Math.min(MAX_ROLE_STARTS, (starts[role] ?? 0) + 1) } },
    }
  })
  let league = club.league
  if (league && fixture.stage === 'regular') {
    const other = pending.start?.rival?.otherScore ?? simulateRivals(fixture, {
      rulesVersion: pending.rules, opponentPolicy: pending.start?.opponentPolicy ?? 1, alternateDefenses: league.alternateDefenses,
    })
    league = { ...league, otherResults: [...league.otherResults, other] }
  }
  const log = athleteSeasonLog(club)
  const { rotationPlan: _, ...previous } = club
  const next = { ...previous, roster, league, results: [...club.results, score], pending: null,
    athleteLog: { ...log, games: [...log.games, participants] } }
  if (fixtureHonor(fixture, score)) {
    next.honorLineups = { ...club.honorLineups, [club.results.length]: played.map(appearance => starters[appearance.slot]) }
  }
  const newWeek = nextFixture(next)?.week !== fixture.week
  const recovery = newWeek ? (club.mode === 'all' ? BETWEEN_WEEK_RECOVERY : 18) : club.calendar ? SAME_WEEK_RECOVERY : 0
  if (newWeek || next.priority?.fixture === club.results.length) next.priority = null
  if (recovery) next.roster = roster.map(player => ({ ...player, fatigue: Math.max(0, player.fatigue - recovery) }))
  return newWeek ? bookNewWeekCourse(next) : next
}

function record(input: unknown): input is Record<string, unknown> {
  return Boolean(input) && typeof input === 'object' && !Array.isArray(input)
}

function integer(input: unknown, min: number, max: number): boolean {
  return typeof input === 'number' && Number.isSafeInteger(input) && input >= min && input <= max
}

function validMasteryMilestone(input: unknown): input is MasteryMilestone {
  return Array.isArray(input) && input.length === 2 && SPECIALTY_NAMES.includes(input[0])
    && ['Practiced', 'Mastered', 'Advanced', 'Expert'].includes(input[1])
}

function validAthleteSeasonLog(state: SeasonRecord, season: number, rosterIds: ReadonlySet<string>): boolean {
  const log = state.athleteLog
  if (log === undefined) return true
  if (!record(log) || !integer(log.from, 0, state.results.length) || !Array.isArray(log.games)
    || log.games.length !== state.results.length - log.from) return false

  const fixtures = seasonSchedule(state, season)
  const seasonAthlete = (id: unknown): id is string =>
    typeof id === 'string' && rosterIds.has(id) && (prospectSeason(id) ?? 1) <= season
  const validGame = (game: unknown, index: number) => {
    const sport = fixtures[log.from + index].sport
    const slots = ROLES[sport].length
    if (!Array.isArray(game) || game.length > slots + Number(sport === 'basketball')) return false
    const seen = new Set<string>()
    for (const entry of game) {
      if (!Array.isArray(entry) || entry.length < 4 || entry.length > 7) return false
      const [id, slot, orders, xp, mastery, contributions, stats] = entry
      if (!seasonAthlete(id) || seen.has(id) || !integer(slot, 0, slots - 1) || !integer(orders, 0, TURN_LIMITS[sport])) return false
      const tracked = entry.length >= 6
      if (tracked && (!record(contributions) || Object.entries(contributions).some(([kind, count]) =>
        !isContributionKind(kind) || !integer(count, 1, TURN_LIMITS[sport] * 4)))) return false
      if (entry.length === 7 && (!record(stats) || !consistentStatTotals(stats) || Object.entries(stats).some(([stat, count]) =>
        !SPORT_STATS[sport].includes(stat as Stat) || !integer(count, 1, TURN_LIMITS[sport] * 4)))) return false
      const baseXp = tracked ? contributionExperience(contributions) : orders >= 3 ? 2 : 1
      if (xp !== baseXp && xp !== baseXp + FOCUS_XP) return false
      if (entry.length >= 5 && !(tracked && mastery === null) && !validMasteryMilestone(mastery)) return false
      seen.add(id)
    }
    return true
  }
  if (!log.games.every(validGame)) return false

  const sports = seasonSports(state.mode)
  if (log.goals !== undefined && (!record(log.goals) || Object.entries(log.goals).some(([id, goal]) =>
    !seasonAthlete(id) || !record(goal) || !integer(goal.from, log.from, state.results.length)
    || (goal.positionAware !== undefined && (goal.positionAware !== true || !parseStatGoal(goal.focus)))
    || (goal.focus === 'multi-sport' ? sports.length < 2 : !isContributionGoal(goal.focus) && !sports.includes(parseStatGoal(goal.focus)?.sport ?? goal.focus as Sport))))) return false

  if (log.camp === undefined) return true
  if (!Array.isArray(log.camp) || log.camp.length > fixtures.length * CAMP_SESSIONS) return false
  const seen = new Set<string>()
  for (const entry of log.camp) {
    if (!Array.isArray(entry) || entry.length !== 5) return false
    const [fixture, id, sport, kind, value] = entry
    if (!integer(fixture, log.from, Math.min(state.results.length, fixtures.length - 1))
      || !seasonAthlete(id) || !sports.includes(sport)) return false
    if (kind === 'lesson' && (typeof value !== 'string' || !Object.hasOwn(SIGNATURES, value) || !signatureAvailable(value, sport))) return false
    if (kind === 'mastery' && !validMasteryMilestone(value)) return false
    if (kind !== 'lesson' && kind !== 'mastery') return false
    const key = JSON.stringify([id, kind === 'lesson' ? sport : null, kind, value])
    if (seen.has(key)) return false
    seen.add(key)
  }
  return true
}

function isMode(input: unknown): input is SeasonMode {
  return input === 'both' || input === 'all' || (SPORTS as readonly unknown[]).includes(input)
}

function isScore(score: unknown): score is Score {
  return Array.isArray(score) && score.length === 2 && score.every(value => integer(value, 0, 168))
}

function seasonValid(input: unknown, season: number, complete = false): input is SeasonRecord {
  if (!record(input) || !isMode(input.mode) || !Array.isArray(input.results) || !input.results.every(isScore)) return false
  if (input.calendar !== undefined && (!isCupCalendar(input.calendar) || input.mode !== 'all' || input.league === null
    || input.calendar === 'cup-fortnight-v1' && season < 2)) return false
  const fixtures = seasonCalendar({ mode: input.mode, calendar: input.calendar as SeasonRecord['calendar'], results: [], league: null })
  const leagueFixtures = fixtures.filter(fixture => fixture.stage === 'regular')
  const fitsSport = (score: Score, fixture?: Fixture) => Boolean(fixture && (fixture.sport === 'football' || score.every(value => value <= 54)))
  const regular = fixtures.length
  if (input.league === null) return input.honorLineups === undefined && input.results.length === regular && input.results.every((score, index) => fitsSport(score, fixtures[index]))
  const league = input.league
  if (!record(league) || !integer(league.seedOffset, 0, 0xffffffff) || !Array.isArray(league.otherResults)
    || !league.otherResults.every((score, index) => isScore(score) && fitsSport(score, leagueFixtures[index]))
    || league.otherResults.length !== fixtures.slice(0, input.results.length).filter(fixture => fixture.stage === 'regular').length
    || input.results.length > regular + seasonSports(input.mode).length) return false
  const alternates = league.alternateDefenses
  if (league.rivals !== undefined && !validRivalRosters(league.rivals, season)) return false
  if (alternates !== undefined && (!record(alternates) || Object.entries(alternates).some(([sport, teams]) =>
    !SPORTS.includes(sport as Sport) || !Array.isArray(teams) || new Set(teams).size !== teams.length
    || teams.some(team => !RIVALS.some(base => base.rival === team))))) return false
  const fullSchedule = seasonSchedule(input as unknown as SeasonRecord, season)
  if (!input.results.every((score, index) => fitsSport(score, fullSchedule[index]))) return false
  if (input.honorLineups !== undefined) {
    if (!record(input.honorLineups)) return false
    const results = input.results as Score[]
    for (const [key, ids] of Object.entries(input.honorLineups)) {
      const index = Number(key)
      if (String(index) !== key || !integer(index, 0, results.length - 1)) return false
      const fixture = fullSchedule[index]
      const max = fixture.sport === 'basketball' ? 6 : 11
      if (!fixtureHonor(fixture, results[index]) || !Array.isArray(ids) || !ids.length || ids.length > max
        || new Set(ids).size !== ids.length || ids.some(id => typeof id !== 'string' || (prospectSeason(id) ?? 1) > season)) return false
    }
  }
  const total = fullSchedule.length
  return complete ? input.results.length === total : input.results.length <= total
}

function migrateLeague(data: Record<string, unknown>): Record<string, unknown> {
  if (data.version === 3 || !isMode(data.mode) || !Array.isArray(data.results)
    || !data.results.every(isScore) || !Array.isArray(data.roster)) return data
  const regular = schedule(data.mode)
  if (data.results.length > regular.length) return data
  const previous = data.version === 1 ? { ...data, season: 1, history: [],
    recruitedSeason: data.roster.length > profiles.length ? 1 : 0,
    roster: data.roster.map(player => ({ ...player, equipped: { basketball: null, soccer: null } })),
  } : data
  if (!Array.isArray(previous.history)) return data
  const league: LeagueProgress | null = data.results.length === regular.length ? null
    : { seedOffset: 0, otherResults: regular.slice(0, data.results.length).map(fixture =>
      simulateRivals(fixture, { rulesVersion: ORIGINAL_SOCCER_RULES })) }
  return { ...previous, version: 3, league, history: previous.history.map(entry => ({ ...entry, league: null })) }
}

function migrateFourSports(data: Record<string, unknown>): Record<string, unknown> {
  if (data.version === 4) return data
  if (data.mode !== 'both' && data.mode !== 'basketball' && data.mode !== 'soccer') return data
  const previous = migrateLeague(data)
  if (previous.version !== 3 || !Array.isArray(previous.roster) || !record(previous.lineups)) return data
  return {
    ...previous, version: 4, lineups: { ...structuredClone(DEFAULT_LINEUPS), ...previous.lineups },
    roster: previous.roster.map(player => record(player) && record(player.xp) && record(player.equipped) ? {
      ...player, film: 0, xp: { hockey: 0, football: 0, ...player.xp },
      equipped: { hockey: null, football: null, ...player.equipped },
    } : player),
  }
}

function migrateAthletics(data: Record<string, unknown>): Record<string, unknown> {
  if (data.version === 5) return data
  const previous = migrateFourSports(data)
  if (previous.version !== 4 || !Array.isArray(previous.roster)) return previous
  return { ...previous, version: 5, roster: previous.roster.map(player => record(player)
    ? { ...player, athletics: { ...UNTRAINED }, roleStarts: emptyRoleStarts() } : player) }
}

function migrateSignatures(data: Record<string, unknown>): Record<string, unknown> {
  if (data.version === 6) return data
  const previous = migrateAthletics(data)
  if (previous.version !== 5 || !Array.isArray(previous.roster)) return previous
  return { ...previous, version: 6, roster: previous.roster.map(player => record(player)
    ? { ...player, ...emptySignatures() } : player) }
}

function migrateProgression(data: Record<string, unknown>): Record<string, unknown> {
  if (data.version === 7) return data
  const previous = migrateSignatures(data)
  if (previous.version !== 6 || !Array.isArray(previous.roster)) return previous
  return { ...previous, version: 7, roster: previous.roster.map(player => {
    if (!record(player)) return player
    const progress = emptyProgression()
    const learned = player.learned
    if (record(learned)) {
      for (const [key, ability] of Object.entries(SIGNATURES)) {
        if (SPORTS.some(sport => Array.isArray(learned[sport]) && learned[sport].includes(key))) {
          progress.mastery[ability.specialty] = SIGNATURE_MASTERY
        }
      }
    }
    return { ...player, ...progress }
  }) }
}

function migrateCamp(data: Record<string, unknown>): Record<string, unknown> {
  if (data.version === 8) return data
  const previous = migrateProgression(data)
  if (previous.version !== 7 || !Array.isArray(previous.roster)) return previous
  const { trainedWeek, ...saved } = previous
  return { ...saved, version: 8, priority: null,
    camp: { week: trainedWeek, sessions: typeof trainedWeek === 'number' && trainedWeek > 0 ? [{ kind: 'legacy' }] : [] },
    roster: previous.roster.map(player => record(player) ? { ...player, branches: {} } : player),
  }
}

function migrateTempoControl(data: Record<string, unknown>): Record<string, unknown> {
  if (data.version === 9) return data
  const previous = migrateCamp(data)
  if (previous.version !== 8 || !Array.isArray(previous.roster)) return previous
  return { ...previous, version: 9, roster: previous.roster.map(player => {
    if (!record(player) || !record(player.branches) || player.branches.Playmaker !== 'second-wind'
      || !record(player.xp) || !record(player.equipped)) return player
    const branches = { ...player.branches }
    delete branches.Playmaker
    const xp = player.xp
    const totalXp = SPORTS.reduce((sum, sport) => {
      const points = xp[sport]
      return sum + (typeof points === 'number' ? points : 0)
    }, 0)
    const equipped = { ...player.equipped }
    if (totalXp < 5) {
      for (const sport of SPORTS) if (equipped[sport] === 'second-wind') equipped[sport] = null
    }
    return { ...player, branches, equipped }
  }) }
}

function migrateSpeedster(data: Record<string, unknown>): Record<string, unknown> {
  if (data.version === 10) return data
  const previous = migrateTempoControl(data)
  if (previous.version !== 9 || !Array.isArray(previous.roster)) return previous
  return { ...previous, version: 10, roster: previous.roster.map(player => {
    if (!record(player) || !record(player.technical) || !record(player.mastery)) return player
    const technical = Object.fromEntries(Object.entries(player.technical).map(([sport, drills]) =>
      [sport, record(drills) ? { footwork: 0, ...drills } : drills]))
    return { ...player, technical, mastery: { Speedster: 0, ...player.mastery } }
  }) }
}

function migrateEnforcer(data: Record<string, unknown>): Record<string, unknown> {
  if (data.version === 11) return data
  const previous = migrateSpeedster(data)
  if (previous.version !== 10 || !Array.isArray(previous.roster)) return previous
  return { ...previous, version: 11, roster: previous.roster.map(player => {
    if (!record(player) || !record(player.technical) || !record(player.mastery)) return player
    const technical = Object.fromEntries(Object.entries(player.technical).map(([sport, drills]) =>
      [sport, record(drills) ? { contact: 0, ...drills } : drills]))
    return { ...player, technical, mastery: { Enforcer: 0, ...player.mastery } }
  }) }
}

function migrateTactician(data: Record<string, unknown>): Record<string, unknown> {
  if (data.version === 12) return data
  const previous = migrateEnforcer(data)
  if (previous.version !== 11 || !Array.isArray(previous.roster)) return previous
  return { ...previous, version: 12, roster: previous.roster.map(player => {
    if (!record(player) || !record(player.technical) || !record(player.mastery)) return player
    const technical = Object.fromEntries(Object.entries(player.technical).map(([sport, drills]) =>
      [sport, record(drills) ? { timing: 0, ...drills } : drills]))
    return { ...player, technical, mastery: { Tactician: 0, ...player.mastery } }
  }) }
}

function migrateClub(data: Record<string, unknown>): unknown {
  if (data.version === CLUB_VERSION) return data
  if (data.version === 13 || data.version === 14 || data.version === 15 || data.version === 16 || data.version === 17) return { ...data, version: CLUB_VERSION }
  const previous = migrateTactician(data)
  return previous.version === 12 ? { ...previous, version: CLUB_VERSION } : previous
}

function validCampEntry(input: unknown, ids: readonly string[], sports: readonly Sport[]): input is CampEntry {
  if (!record(input)) return false
  if (input.kind === 'legacy') return true
  if (typeof input.athlete !== 'string' || !ids.includes(input.athlete)) return false
  if (input.kind === 'training') return input.focus === 'film' || input.focus === 'recovery'
    || isAthleticTrait(input.focus) || sports.includes(input.focus as Sport)
  const sport = input.sport as Sport
  if (!sports.includes(sport)) return false
  if (input.kind === 'drill') return TECHNICAL_SKILLS.includes(input.skill as TechnicalSkill)
  return input.kind === 'lesson' && typeof input.signature === 'string' && Object.hasOwn(SIGNATURES, input.signature)
    && signatureAvailable(input.signature as Signature, sport)
}

function validPlan(input: unknown): input is PlanCommand[] {
  return Array.isArray(input) && input.length <= 3
    && input.every(order => record(order) && typeof order.athlete === 'string' && typeof order.kind === 'string'
      && (!('target' in order) || typeof order.target === 'string' || typeof order.target === 'number'))
}

export function readClub(raw: string): Club {
  if (raw.length > MAX_CLUB_SAVE_SIZE) throw new Error('This file is too large to be a club save.')
  const data: unknown = JSON.parse(raw)
  if (!record(data) || ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, CLUB_VERSION].includes(data.version as number) || !isMode(data.mode)) {
    throw new Error('This is an unsupported club save.')
  }
  const club = migrateClub(data) as Club
  if (club.version !== CLUB_VERSION || !Array.isArray(club.history) || club.season !== club.history.length + 1
    || !integer(club.recruitedSeason, 0, club.season)
    || !club.history.every((entry, index) => seasonValid(entry, index + 1, true))) {
    throw new Error('The past seasons in this save are invalid.')
  }
  if (!Array.isArray(club.roster) || club.roster.length < profiles.length || club.roster.length > profiles.length + club.season
    || club.roster.some(player => !record(player) || typeof player.id !== 'string'
      || typeof player.specialty !== 'string' || !Object.hasOwn(SPECIALTIES, player.specialty) || !integer(player.fatigue, 0, 65)
      || !integer(player.film, 0, MAX_FILM_BONUS) || !record(player.xp) || !record(player.equipped)
      || (player.identity !== undefined && !validIdentity(player.identity))
      || !record(player.athletics) || !Object.keys(ATHLETIC_TRAITS).every(trait => integer(player.athletics[trait as AthleticTrait], 0, MAX_TRAIT))
      || !record(player.mastery) || SPECIALTY_NAMES.some(role => !integer(player.mastery[role], 0, masteryCap(role)))
      || !record(player.branches) || Object.entries(player.branches).some(([role, branch]) =>
        !SPECIALTY_NAMES.includes(role as Specialty) || player.mastery[role as Specialty] < BRANCH_MASTERY
        || !canChooseBranch(role as Specialty, branch as Technique))
      || (player.expertFocus !== undefined && (!record(player.expertFocus) ||
        Object.keys(player.expertFocus).some(sport => !SPORTS.includes(sport as Sport))))
      || !record(player.technical) || !record(player.roleStarts) || !record(player.learned) || !record(player.signature)
      || SPORTS.some(sport => {
        const roles = player.roleStarts[sport]
        if (!record(roles) || Object.entries(roles).some(([role, starts]) =>
          !ROLES[sport].some((_, slot) => roleName(sport, slot) === role) || !integer(starts, 0, MAX_ROLE_STARTS))) return true
        if (!integer(player.xp[sport], 0, Number.MAX_SAFE_INTEGER)) return true
        const drills = player.technical[sport]
        const potential = player.identity ?? prospectProfile(player.id)
        if (!record(drills) || TECHNICAL_SKILLS.some(skill => !integer(drills[skill], 0, technicalCeiling(potential, sport, skill)))) return true
        const totalDrills = TECHNICAL_SKILLS.reduce((total, skill) => total + drills[skill], 0)
        if (totalDrills > 0 && player.xp[sport] < TECHNICAL_PREREQUISITE + totalDrills) return true
        const learned = player.learned[sport]
        const signature = player.signature[sport]
        if (!Array.isArray(learned) || learned.length > Object.keys(SIGNATURES).length || new Set(learned).size !== learned.length
          || learned.some(key => typeof key !== 'string' || !Object.hasOwn(SIGNATURES, key)
            || !signatureAvailable(key as Signature, sport) || !qualifiesForSignature(player, sport, key as Signature))
          || (signature !== null && !learned.includes(signature))) return true
        const focus = player.expertFocus?.[sport]
        if (focus !== undefined && (!learned.includes(focus) || !expertSignatureFocus(player, sport, focus)?.available)) return true
        const selected = player.equipped[sport]
        return selected !== null && (typeof selected !== 'string' || !Object.hasOwn(TECHNIQUES, selected)
          || !unlocked(player, sport, selected))
      }))) {
    throw new Error('The club roster in this save is invalid.')
  }
  const ids = club.roster.map(player => profile(player.id).id)
  const prospectYears = ids.flatMap(id => {
    const year = prospectSeason(id)
    return year === undefined ? [] : [year]
  })
  if (new Set(prospectYears).size !== prospectYears.length || prospectYears.some(year => year > club.recruitedSeason)) {
    throw new Error('The prospect classes in this save are invalid.')
  }
  if (club.roster.some(player => SPECIALTY_NAMES.some(role =>
    (player.specialty === role || player.mastery[role] > 0) && !canSpecialize(player, role)))) {
    throw new Error('An athlete in this save has not met their specialty requirements.')
  }
  if (club.alumni !== undefined && (!record(club.alumni) || Object.entries(club.alumni).some(([id, season]) =>
    !ids.includes(id) || !prospectProfile(id) || !integer(season, prospectSeason(id) ?? 1, club.season)))) {
    throw new Error('The academy departures in this save are invalid.')
  }
  const activeIds = activeRoster(club).map(player => player.id)
  if (new Set(ids).size !== ids.length || profiles.some(player => !ids.includes(player.id))
    || !record(club.lineups) || SPORTS.some(sport =>
      !Array.isArray(club.lineups[sport]) || club.lineups[sport].length !== ROLES[sport].length
        || new Set(club.lineups[sport]).size !== ROLES[sport].length
        || club.lineups[sport].some(id => !activeIds.includes(id))
        || (keeperSlot(sport) >= 0 && !athleteCanKeep(clubAthlete(club, club.lineups[sport][keeperSlot(sport)]))))) {
    throw new Error('The lineups in this save are invalid.')
  }
  if (!seasonValid(club, club.season)) throw new Error('The season schedule in this save is invalid.')
  if (club.rotationPlan !== undefined && !validRotationPlan(club.rotationPlan, club)) throw new Error('The fixture rotation in this save is invalid.')
  if (club.playbooks !== undefined && !validPlaybooks(club.playbooks)) throw new Error('The club playbook in this save is invalid.')
  if (club.athleteRivalries !== undefined && !validAthleteRivalries(club.athleteRivalries, club)) throw new Error('The athlete rivalry history in this save is invalid.')
  const rosterIds = new Set(ids)
  if (![...club.history, club].every((entry, index) => validAthleteSeasonLog(entry, index + 1, rosterIds))) {
    throw new Error('The athlete season history in this save is invalid.')
  }
  if (club.coaching !== undefined && !validCoaching(club.coaching, club, new Set(activeIds))) throw new Error('The coaching plan in this save is invalid.')
  if (![...club.history, club].every((record, index) => {
    if (!validObjective(record, index + 1)) return false
    const objective = record.objective
    if (objective?.kind !== 'staff' || objective.completedAt === undefined) return true
    const certification = club.coaching?.certifications?.[objective.sport]
    return certification?.season === index + 1 && certification.fixtures[1] === objective.completedAt
  }) || club.clinicUsed !== undefined && (club.clinicUsed !== true || club.history.at(-1)?.objective?.completedAt === undefined)) {
    throw new Error('The season objectives in this save are invalid.')
  }
  if (club.roster.some(player => player.transfer !== undefined && !validAthleteTransfer(player.transfer, club, player))) {
    throw new Error('The cross-sport transfer in this save is invalid.')
  }
  if ([...club.history, club].some(season => Object.values(season.honorLineups ?? {}).some(lineup =>
    lineup.some(id => !rosterIds.has(id))))) throw new Error('A career honor names an unknown athlete.')
  const fixtures = seasonSchedule(club, club.season)
  const current = fixtures[club.results.length]
  const camp = club.camp
  if (!record(camp) || !integer(camp.week, 0, current?.week ?? fixtures.at(-1)!.week)
    || !Array.isArray(camp.sessions) || camp.sessions.length > CAMP_SESSIONS
    || (camp.week === 0) !== (camp.sessions.length === 0)
    || !camp.sessions.every((entry, index) => validCampEntry(entry, ids, seasonSports(club.mode))
      && !camp.sessions.slice(0, index).some(before => entry.kind === 'legacy' ? before.kind === 'legacy' : sameActivity(before, entry)))) {
    throw new Error('The training camp in this save is invalid.')
  }
  const priority = club.priority
  if (priority !== null && (!record(priority) || !activeIds.includes(priority.athlete)
    || !integer(priority.fixture, club.results.length, fixtures.length - 1) || !current
    || fixtures[priority.fixture].week !== current.week || priorityLineupError(club, priority, fixtures))) {
    throw new Error('The fixture priority in this save is invalid.')
  }
  if (club.pending !== null) {
    const upcoming = nextFixture(club)
    const starting = club.pending?.start
    if (!record(club.pending) || !upcoming || !Array.isArray(club.pending.turns)
      || club.pending.turns.length >= (upcoming.sport === 'basketball' ? basketballTurnLimit(club.pending.rules) : TURN_LIMITS[upcoming.sport])
      || (club.pending.formations !== undefined && (upcoming.sport !== 'football' || !Array.isArray(club.pending.formations)
        || club.pending.formations.length !== club.pending.turns.length
        || club.pending.formations.some(formation => formation !== null && !isFormation(formation))))
      || (club.pending.footballSchemes !== undefined && (upcoming.sport !== 'football' || !starting
        || !Array.isArray(club.pending.footballSchemes) || club.pending.footballSchemes.length !== club.pending.turns.length
        || club.pending.footballSchemes.some(scheme => scheme !== null && !isDefensiveScheme(scheme))))
      || (club.pending.basketballTactics !== undefined && (upcoming.sport !== 'basketball' || !starting || club.pending.rules !== BASKETBALL_RULES
        || !Array.isArray(club.pending.basketballTactics) || club.pending.basketballTactics.length !== club.pending.turns.length
        || club.pending.basketballTactics.some(tactics => tactics !== null && !isBasketballTactics(tactics))))
      || (club.pending.soccerTactics !== undefined && (upcoming.sport !== 'soccer' || !starting
        || !Array.isArray(club.pending.soccerTactics) || club.pending.soccerTactics.length !== club.pending.turns.length
        || club.pending.soccerTactics.some(tactics => tactics !== null && !isSoccerTactics(tactics))))
      || (club.pending.hockeyTactics !== undefined && (upcoming.sport !== 'hockey' || !starting
        || !Array.isArray(club.pending.hockeyTactics) || club.pending.hockeyTactics.length !== club.pending.turns.length
        || club.pending.hockeyTactics.some(tactics => tactics !== null && !isHockeyTactics(tactics))))
      || (club.pending.opponentPlans !== undefined && (!Array.isArray(club.pending.opponentPlans)
        || club.pending.opponentPlans.length !== club.pending.turns.length
        || club.pending.opponentPlans.some(plan => plan !== null && !validPlan(plan))))
      || (club.pending.athletics !== undefined && (!Array.isArray(club.pending.athletics)
        || club.pending.athletics.length !== ROLES[upcoming.sport].length
        || club.pending.athletics.some(traits => !record(traits) || Object.keys(ATHLETIC_TRAITS)
          .some(trait => !integer(traits[trait as AthleticTrait], 0, MAX_TRAIT + 1)))))
      || (starting !== undefined && (!validFixtureStart(starting, upcoming, club.pending.rules, activeIds)
        || !club.pending.opponentPlans || club.pending.opponentPlans.some(plan => plan === null)))
      || (club.pending.focus !== undefined && (!record(club.pending.focus)
        || !isFocusForSport(club.pending.focus.id, upcoming.sport)
        || (club.pending.focus.athleteId !== undefined && typeof club.pending.focus.athleteId !== 'string')
        || ((club.pending.focus.athlete !== undefined || club.pending.focus.athleteId !== undefined)
          && !(starting?.starters ?? fixtureLineup(club, upcoming).starters).some((id, slot) =>
            focusMatchesAthlete(club.pending!.focus, (starting ? fixtureAthleteName(starting, slot) : profile(id).name) ?? '', id)))))
      || club.pending.turns.some(plan => !validPlan(plan))) {
      throw new Error('The current fixture in this save is invalid.')
    }
  }
  return club
}
