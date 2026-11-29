import { FOCUS_XP, isFocusForSport, MATCH_FOCUSES, type MatchFocus } from './match-focus.ts'
import { fixtureAthleteName, OPPONENT_POLICY_V3, validFixtureStart, type FixtureStart } from './fixture-start.ts'
import { clamp, seededRandom } from './math.ts'
import { SIGNATURES, SIGNATURE_XP, signatureAvailable, type Signature } from './athlete-abilities.ts'
import type { Appearance, AthleteBuild, PlanCommand, Technique, TurnEvent } from './match.ts'
import { PREVIOUS_RULES_VERSION as ORIGINAL_SOCCER_RULES } from './soccer.ts'
import { isFormation, type Formation } from './football.ts'
import {
  canChooseBranch, emptyProgression, MAX_MASTERY, MAX_TECHNICAL_RANK, PORTABLE_MASTERY, SIGNATURE_MASTERY, SPECIALTY_NAMES, TECHNICAL_PREREQUISITE,
  TECHNICAL_SKILLS, type Mastery, type MasteryBranches, type Specialty, type TechnicalSkill, type TechnicalTraining,
} from './progression.ts'
import { ATHLETIC_TRAITS, isAthleticTrait, MAX_TRAIT, UNTRAINED, type Athletics, type AthleticTrait } from './athletics.ts'
import {
  BETWEEN_WEEK_RECOVERY, SAME_WEEK_RECOVERY, schedule, seasonCalendar, seasonSchedule, seasonSports, simulateRivals, SPORTS, TURN_LIMITS,
  type Fixture, type LeagueProgress, type Score, type SeasonMode, type SeasonRecord, type Sport,
} from './league.ts'

export { schedule } from './league.ts'
export type { SeasonMode, Sport } from './league.ts'
export type { Specialty } from './progression.ts'
export const SPECIALTIES: Record<Specialty, string> = {
  Playmaker: '+2 passing, −1 finishing',
  Defender: '+2 defensive pressure, −1 finishing',
  Finisher: '+2 finishing, −1 passing',
}

export const TECHNIQUES: Record<Technique, { label: string; detail: string; specialty?: Specialty; trait?: AthleticTrait }> = {
  'thread-pass': { label: 'Thread the pass', detail: 'Improves guarded passes.', specialty: 'Playmaker' },
  'read-play': { label: 'Read the play', detail: 'Improves contests, interceptions and saves.', specialty: 'Defender' },
  'clean-look': { label: 'Clean look', detail: 'Improves uncontested shots.', specialty: 'Finisher' },
  'second-wind': { label: 'Second wind', detail: 'Recovers more stamina on turns without an order.' },
  'quick-step': { label: 'Quick step', detail: 'Extends ordered movement and routes at 50 stamina or higher.', trait: 'speed' },
  anchor: { label: 'Anchor', detail: 'Improves contact on rebounds, tackles, forechecks, and runs.', trait: 'strength' },
}

interface Profile {
  id: string
  name: string
  awareness: number
  basketball: number
  soccer: number
  specialty: Specialty
  naturalTrait: AthleticTrait
  potential?: Sport
  keeper?: boolean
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

export const PROSPECTS: readonly Profile[] = [
  { id: 'imani', name: 'Imani', awareness: 8, basketball: 1, soccer: 3, specialty: 'Defender', naturalTrait: 'composure', keeper: true },
  { id: 'cruz', name: 'Cruz', awareness: 6, basketball: 3, soccer: 2, specialty: 'Finisher', naturalTrait: 'strength' },
  { id: 'lin', name: 'Lin', awareness: 9, basketball: 2, soccer: 2, specialty: 'Playmaker', naturalTrait: 'composure' },
  { id: 'foster', name: 'Foster', awareness: 7, basketball: 2, soccer: 3, specialty: 'Defender', naturalTrait: 'endurance', keeper: true },
  { id: 'sato', name: 'Sato', awareness: 8, basketball: 1, soccer: 3, specialty: 'Finisher', naturalTrait: 'speed' },
  { id: 'miles', name: 'Miles', awareness: 8, basketball: 3, soccer: 1, specialty: 'Playmaker', naturalTrait: 'endurance' },
]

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
export const CAMP_SESSIONS = 2
export const RECOVERY_SESSION = 28
export const RESTED_FIXTURE_RECOVERY = 14
type CampActivity =
  | { athlete: string; kind: 'training'; focus: TrainingFocus }
  | { athlete: string; kind: 'drill'; sport: Sport; skill: TechnicalSkill }
  | { athlete: string; kind: 'lesson'; sport: Sport; signature: Signature }
type CampEntry = CampActivity | { kind: 'legacy' }
interface Camp { week: number; sessions: CampEntry[] }
interface FixturePriority { athlete: string; fixture: number; reserves?: Record<number, string> }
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
  specialty: Specialty
  xp: Record<Sport, number>
  fatigue: number
  film: number
  athletics: Athletics
  roleStarts: Record<Sport, Record<string, number>>
  equipped: Record<Sport, Technique | null>
  learned: Record<Sport, Signature[]>
  signature: Record<Sport, Signature | null>
  mastery: Mastery
  branches: MasteryBranches
  branchSeason?: Partial<Record<Specialty, number>>
  replacePlaymakerBranch?: true
  previousPassives?: Partial<Record<Sport, Technique>>
  technical: TechnicalTraining
}

export interface Club extends SeasonRecord {
  version: 9
  season: number
  history: SeasonRecord[]
  recruitedSeason: number
  roster: ClubAthlete[]
  lineups: Record<Sport, string[]>
  camp: Camp
  priority: FixturePriority | null
  pending: {
    rules: number
    turns: PlanCommand[][]
    formations?: (Formation | null)[]
    opponentPlans?: (PlanCommand[] | null)[]
    athletics?: Athletics[]
    start?: FixtureStart
    focus?: MatchFocus
  } | null
}

const MAX_ROSTER = 48
const FIRST_NAMES = ['Ari', 'Jules', 'Noor', 'Sage', 'Ren', 'Sol', 'Kit', 'Teo']
const FAMILY_NAMES = ['Valez', 'Park', 'Mensah', 'Silva', 'Rossi', 'Ng', 'Khan', 'Bauer', 'Reyes', 'Kato', 'Wells', 'Ives']

function generatedProspect(id: string): Profile | undefined {
  const match = /^intake1-(\d{1,4})-(\d{1,10})-([0-3])$/.exec(id)
  if (!match) return
  const [, cohort, seed, position] = match.map(Number)
  if (cohort < 3 || seed > 0xffffffff) return
  const rng = seededRandom((seed + cohort * 821 + position * 193) >>> 0)
  const pick = <T,>(items: readonly T[]) => items[Math.floor(rng.next() * items.length)]
  return {
    id, name: `${pick(FIRST_NAMES)} ${pick(FAMILY_NAMES)}`, awareness: 5 + Math.floor(rng.next() * 4),
    basketball: 1 + Math.floor(rng.next() * 3), soccer: 1 + Math.floor(rng.next() * 3),
    specialty: position === 0 ? 'Defender' : pick(SPECIALTY_NAMES), naturalTrait: pick(Object.keys(ATHLETIC_TRAITS) as AthleticTrait[]),
    potential: pick(SPORTS), ...(position === 0 ? { keeper: true } : {}),
  }
}

export function profile(id: string): Profile {
  const found = [...profiles, ...PROSPECTS].find(candidate => candidate.id === id) ?? generatedProspect(id)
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
  return { id: entry.id, specialty: entry.specialty, xp: { ...INITIAL_XP }, fatigue: 0, film: 0, equipped: { ...INITIAL_TECHNIQUES },
    athletics: { ...UNTRAINED }, roleStarts: emptyRoleStarts(), ...emptySignatures(), ...emptyProgression(), branches: {} }
}

export function createClub(mode: SeasonMode): Club {
  return {
    version: 9, season: 1, history: [], recruitedSeason: 0, mode, league: { seedOffset: 0, otherResults: [] }, roster: profiles.map(makeAthlete),
    lineups: structuredClone(DEFAULT_LINEUPS),
    ...(mode === 'all' ? { calendar: 'cups' as const } : {}),
    camp: { week: 0, sessions: [] }, priority: null, results: [], pending: null,
  }
}

export function nextSeason(club: Club, mode: SeasonMode): Club {
  if (nextFixture(club) || club.pending) throw new Error('Finish the current season first.')
  const { calendar, ...previous } = club
  return {
    ...previous, mode, season: club.season + 1,
    history: [...club.history, { mode: club.mode, results: club.results, league: club.league, ...(calendar ? { calendar } : {}) }],
    results: [], league: { seedOffset: (club.season * 257) >>> 0, otherResults: [] }, pending: null,
    ...(mode === 'all' ? { calendar: 'cups' as const } : {}),
    camp: { week: 0, sessions: [] }, priority: null,
    roster: club.roster.map(player => ({ ...player, fatigue: Math.max(0, player.fatigue - 30) })),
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

function openWeek(club: Club): number {
  if (club.pending) throw new Error('Finish the current fixture to change your club.')
  const next = nextFixture(club)
  if (!next) throw new Error('This season is complete.')
  return next.week
}

export function availableProspects(club: Club): readonly Profile[] {
  if (club.recruitedSeason === club.season || club.roster.length >= MAX_ROSTER) return []
  if (club.season < 3) return PROSPECTS.filter(entry => !club.roster.some(player => player.id === entry.id))
  return Array.from({ length: 4 }, (_, index) => profile(`intake1-${club.season}-${club.league?.seedOffset ?? 0}-${index}`))
    .filter(entry => !club.roster.some(player => player.id === entry.id))
}

export function recruit(club: Club, id: string): Club {
  openWeek(club)
  const prospect = availableProspects(club).find(candidate => candidate.id === id)
  if (!prospect) throw new Error('Choose one available prospect this season.')
  return { ...club, recruitedSeason: club.season, roster: [...club.roster, makeAthlete(prospect)] }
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
  return !club.pending && Boolean(nextFixture(club)) && sessions.length < CAMP_SESSIONS
    && !sessions.some(entry => sameActivity(entry, activity))
}

function bookCamp(club: Club, activity: CampActivity): Camp {
  const week = openWeek(club)
  const sessions = campSessions(club, week)
  if (sessions.length >= CAMP_SESSIONS) throw new Error('Both camp sessions are used this week.')
  if (sessions.some(entry => sameActivity(entry, activity))) throw new Error('This athlete already used this activity this week.')
  return { week, sessions: [...sessions, activity] }
}

function growMastery(player: ClubAthlete, points: number): Mastery {
  return { ...player.mastery, [player.specialty]: Math.min(MAX_MASTERY, player.mastery[player.specialty] + points) }
}

export function train(club: Club, id: string, focus: TrainingFocus): Club {
  const camp = bookCamp(club, { athlete: id, kind: 'training', focus })
  const improved = { ...clubAthlete(club, id) }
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
  }
  return { ...club, camp, roster: club.roster.map(player => player.id === id ? improved : player) }
}

export function canTrainTechnical(player: ClubAthlete, sport: Sport, skill: TechnicalSkill): boolean {
  return SPORTS.includes(sport) && TECHNICAL_SKILLS.includes(skill)
    && player.xp[sport] >= TECHNICAL_PREREQUISITE && player.technical[sport][skill] < MAX_TECHNICAL_RANK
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

export function specialize(club: Club, id: string, specialty: Specialty): Club {
  openWeek(club)
  clubAthlete(club, id)
  if (!Object.hasOwn(SPECIALTIES, specialty)) throw new Error('Choose a valid specialty.')
  const player = { ...clubAthlete(club, id), specialty }
  player.equipped = { ...player.equipped }
  for (const sport of SPORTS) {
    if (!unlocked(player, sport, player.equipped[sport])) player.equipped[sport] = null
  }
  return { ...club, roster: club.roster.map(entry => entry.id === id ? player : entry) }
}

export function masteryBranchAvailable(club: Club, player: ClubAthlete): boolean {
  const role = player.specialty
  if (player.mastery[role] < MAX_MASTERY && !(role === 'Playmaker' && player.replacePlaymakerBranch)) return false
  if (!player.branches[role]) return true
  return club.season > 1 && !club.results.length && player.branchSeason?.[role] !== club.season
}

export function branchRequirement(branch: Technique): string {
  const trait = TECHNIQUES[branch].trait
  return trait ? `Use in every sport at ${ATHLETIC_TRAITS[trait].name} rank 1.`
    : 'Equip with 3 XP in the destination sport, even after changing specialty.'
}

export function chooseMasteryBranch(club: Club, id: string, branch: Technique): Club {
  openWeek(club)
  const player = clubAthlete(club, id)
  const role = player.specialty
  if (!masteryBranchAvailable(club, player) || !canChooseBranch(role, branch) || player.branches[role] === branch) {
    throw new Error('This mastery branch is unavailable.')
  }
  const advanced = {
    ...player, branches: { ...player.branches, [role]: branch },
    branchSeason: { ...player.branchSeason, [role]: club.season }, equipped: { ...player.equipped },
  }
  if (role === 'Playmaker') delete advanced.replacePlaymakerBranch
  for (const sport of SPORTS) if (!unlocked(advanced, sport, advanced.equipped[sport])) advanced.equipped[sport] = null
  return { ...club, roster: club.roster.map(entry => entry.id === id ? advanced : entry) }
}

export function priorityReserves(club: Club, sport: Sport, slot: number): ClubAthlete[] {
  const ids = club.lineups[sport]
  return club.roster.filter(player => !ids.includes(player.id) && (slot !== keeperSlot(sport) || profile(player.id).keeper))
    .sort((a, b) => a.fatigue - b.fatigue
      || (baseSkill(profile(b.id), sport) + development(b, sport)) - (baseSkill(profile(a.id), sport) + development(a, sport)))
}

export function fixtureLineup(club: Club, fixture: Fixture, index = club.results.length): {
  starters: string[]; rotation?: { out: string; in: string; slot: number; candidates: ClubAthlete[] }
} {
  const starters = [...club.lineups[fixture.sport]]
  const priority = club.priority
  const slot = priority && priority.fixture > index ? starters.indexOf(priority.athlete) : -1
  if (priority && slot >= 0) {
    const candidates = priorityReserves(club, fixture.sport, slot)
    const reserve = candidates.find(player => player.id === priority.reserves?.[index]) ?? candidates[0]
    if (reserve) {
      starters[slot] = reserve.id
      return { starters, rotation: { out: priority.athlete, in: reserve.id, slot, candidates } }
    }
  }
  return { starters }
}

export function setPriorityReserve(club: Club, index: number, id?: string): Club {
  openWeek(club)
  const priority = club.priority
  const fixture = seasonSchedule(club, club.season)[index]
  if (!priority || !fixture || index < club.results.length || index >= priority.fixture) throw new Error('Choose an affected fixture.')
  const rotation = fixtureLineup(club, fixture, index).rotation
  if (!rotation || (id && !rotation.candidates.some(player => player.id === id))) throw new Error('Choose an eligible reserve.')
  const reserves = { ...priority.reserves }
  if (id) reserves[index] = id
  else delete reserves[index]
  return { ...club, priority: { ...priority, reserves } }
}

function priorityLineupError(club: Club, priority: FixturePriority, fixtures: readonly Fixture[]) {
  const target = fixtures[priority.fixture]
  if (!club.lineups[target.sport].includes(priority.athlete)) return 'Put this athlete in the target fixture’s lineup first.'
  for (let index = club.results.length; index < priority.fixture; index++) {
    const game = fixtures[index]
    const slot = club.lineups[game.sport].indexOf(priority.athlete)
    const override = priority.reserves?.[index]
    if (slot < 0) {
      if (override) return 'Remove the reserve override before changing this lineup.'
      continue
    }
    const reserves = priorityReserves(club, game.sport, slot)
    if (override && !reserves.some(player => player.id === override)) return 'The selected reserve can no longer cover this place.'
    if (!reserves.length) return 'A lineup has no eligible reserve to cover this athlete.'
  }
}

export function setFixturePriority(club: Club, athlete: string, fixture: number | null): Club {
  const week = openWeek(club)
  if (fixture === null) return { ...club, priority: null }
  clubAthlete(club, athlete)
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
  clubAthlete(club, id)
  const ids = [...club.lineups[sport]]
  if (!Number.isInteger(slot) || slot < 0 || slot >= ids.length) throw new Error('Choose a valid lineup position.')
  const existing = ids.indexOf(id)
  if (existing >= 0) ids[existing] = ids[slot]
  ids[slot] = id
  const keeper = keeperSlot(sport)
  if (keeper >= 0 && !profile(ids[keeper]).keeper) throw new Error('The goalkeeper slot needs a trained keeper.')
  const changed = { ...club, lineups: { ...club.lineups, [sport]: ids } }
  if (changed.priority) {
    const error = priorityLineupError(changed, changed.priority, seasonSchedule(changed, changed.season))
    if (error) throw new Error(`${error} Clear the fixture priority to make this change.`)
  }
  return changed
}

export function unlockRequirement(technique: Technique): string {
  const { specialty, trait } = TECHNIQUES[technique]
  if (trait) return `${ATHLETIC_TRAITS[trait].name} 1 · 3 XP in this sport`
  return specialty ? `${specialty} · 6 XP in this sport` : '5 total XP across sports'
}

export function unlocked(player: ClubAthlete, sport: Sport, technique: Technique | null): boolean {
  if (technique === null) return true
  const ability = TECHNIQUES[technique]
  if (!ability) return false
  if (player.previousPassives?.[sport] === technique) return true
  const branch = Object.values(player.branches).includes(technique)
  if (ability.trait) return physicalProfile(player)[ability.trait] >= 1 && (branch || player.xp[sport] >= 3)
  if (branch && player.xp[sport] >= 3) return true
  return ability.specialty ? player.xp[sport] >= 6
    && (player.specialty === ability.specialty || player.mastery[ability.specialty] >= PORTABLE_MASTERY)
    : SPORTS.reduce((total, played) => total + player.xp[played], 0) >= 5
}

export function equip(club: Club, id: string, sport: Sport, technique: Technique | null): Club {
  openWeek(club)
  const player = clubAthlete(club, id)
  if (!unlocked(player, sport, technique)) throw new Error('This ability is still locked.')
  const updated = { ...player, equipped: { ...player.equipped, [sport]: technique } }
  return { ...club, roster: club.roster.map(entry => entry.id === id ? updated : entry) }
}

export function canLearnSignature(player: ClubAthlete, sport: Sport, signature: Signature): boolean {
  return Object.hasOwn(SIGNATURES, signature) && signatureAvailable(signature, sport)
    && player.specialty === SIGNATURES[signature].specialty && player.xp[sport] >= SIGNATURE_XP
    && player.mastery[player.specialty] >= SIGNATURE_MASTERY
    && !player.learned[sport].includes(signature)
}

export function learnSignature(club: Club, id: string, sport: Sport, signature: Signature): Club {
  const camp = bookCamp(club, { athlete: id, kind: 'lesson', sport, signature })
  const player = clubAthlete(club, id)
  if (!seasonSports(club.mode).includes(sport) || !canLearnSignature(player, sport, signature)) {
    throw new Error('This signature play cannot be learned yet.')
  }
  const updated = {
    ...player,
    learned: { ...player.learned, [sport]: [...player.learned[sport], signature] },
    signature: { ...player.signature, [sport]: player.signature[sport] ?? signature },
  }
  return { ...club, camp, roster: club.roster.map(entry => entry.id === id ? updated : entry) }
}

export function equipSignature(club: Club, id: string, sport: Sport, signature: Signature | null): Club {
  openWeek(club)
  const player = clubAthlete(club, id)
  if (signature !== null && !player.learned[sport].includes(signature)) {
    throw new Error('Learn this signature play before equipping it.')
  }
  const updated = { ...player, signature: { ...player.signature, [sport]: signature } }
  return { ...club, roster: club.roster.map(entry => entry.id === id ? updated : entry) }
}

export function development(player: ClubAthlete, sport: Sport): number {
  return Math.min(3, Math.floor((player.xp[sport] + (profile(player.id).potential === sport ? 1 : 0)) / 3))
}

export function baseSkill(entry: Profile, sport: Sport): number {
  return sport === 'hockey' ? (entry.keeper || entry.soccer === 3 ? 3 : 2)
    : sport === 'football' ? (entry.basketball === 3 || entry.specialty === 'Defender' ? 3 : 2) : entry[sport]
}

const ORIGINAL_PHYSICAL_RATINGS: Record<string, { stride: number; power: number }> = {
  reed: { stride: 9, power: 5 },
  vale: { stride: 8, power: 5 },
  blake: { stride: 7, power: 7 },
  diaz: { stride: 6, power: 8 },
  okafor: { stride: 5, power: 10 },
}

export function physicalRatings(id: string) {
  const { naturalTrait } = profile(id)
  return ORIGINAL_PHYSICAL_RATINGS[id] ?? {
    stride: { speed: 9, strength: 6, endurance: 7, composure: 8 }[naturalTrait],
    power: { speed: 5, strength: 9, endurance: 7, composure: 6 }[naturalTrait],
  }
}

export function physicalProfile(player: ClubAthlete): Athletics {
  const trait = profile(player.id).naturalTrait
  return { ...player.athletics, [trait]: player.athletics[trait] + 1 }
}

export function ratings(player: ClubAthlete, sport: Sport, slot?: number, athletics = physicalProfile(player)): AthleteBuild {
  const entry = profile(player.id)
  const trained = development(player, sport)
  const skill = baseSkill(entry, sport) + trained
  const drills = player.technical[sport]
  const pass = player.specialty === 'Playmaker' ? 2 : player.specialty === 'Finisher' ? -1 : 0
  const finish = player.specialty === 'Finisher' ? 2 : -1
  const result: AthleteBuild = {
    name: entry.name, stamina: 100 - player.fatigue, awareness: entry.awareness + player.film,
    passing: clamp(4 + skill + pass, 2, 12) + drills.passing, finishing: clamp(4 + skill + finish, 2, 12) + drills.finishing,
    defense: (player.specialty === 'Defender' ? 2 : 0) + (sport === 'hockey' || sport === 'football' ? trained : 0) + drills.defense,
    keeping: entry.keeper ? 6 + skill : 0,
  }
  if (player.equipped[sport]) result.technique = player.equipped[sport]
  if (player.signature[sport]) result.signature = player.signature[sport]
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

function creditedAthletes(events: readonly TurnEvent[], sport: Sport) {
  const entries: Record<Specialty, Set<string>> = { Defender: new Set(), Finisher: new Set(), Playmaker: new Set() }
  for (const { outcome } of events) {
    if (!outcome) continue
    const { actor } = outcome
    if (outcome.type === 'delivery') {
      const advance = sport === 'basketball' ? 6 : sport === 'football' ? 8 : 9
      if (actor.clubId && outcome.completed && (outcome.progression >= advance || outcome.action === 'relay')) {
        entries.Playmaker.add(actor.clubId)
      }
      if (outcome.defender?.clubId) entries.Defender.add(outcome.defender.clubId)
      if (outcome.reaction?.decisive && outcome.reaction.actor.clubId) entries.Defender.add(outcome.reaction.actor.clubId)
    } else if (outcome.type === 'shot') {
      if (outcome.scored && actor.clubId) entries.Finisher.add(actor.clubId)
      if (outcome.defender?.clubId) entries.Defender.add(outcome.defender.clubId)
    } else if (outcome.type === 'stop' && actor.clubId) entries.Defender.add(actor.clubId)
  }
  return entries
}

export function settleFixture(club: Club, score: Score, players: readonly { team: number; stamina: number }[],
  appearances?: readonly Appearance[], events: readonly TurnEvent[] = []): Club {
  const fixture = nextFixture(club)
  const pending = club.pending
  if (!fixture || !pending) throw new Error('There is no current fixture.')
  const sport = fixture.sport
  const focus = pending.focus
  const skill = focus ? MATCH_FOCUSES[focus.id].skill : undefined
  const starters = pending.start?.starters ?? fixtureLineup(club, fixture).starters
  const contributions = pending.start?.opponentPolicy === OPPONENT_POLICY_V3 ? creditedAthletes(events, sport) : undefined
  const onField = players.filter(player => player.team === 0)
  const played = appearances ?? onField.map(({ stamina }, slot) => ({
    slot, stamina, orders: pending.turns.filter(turn => turn.some(order => order.athlete === `0-${slot}`)).length,
  }))
  const roster = club.roster.map(player => {
    const appearance = played.find(({ slot }) => starters[slot] === player.id)
    if (!appearance) return { ...player, fatigue: Math.max(0, player.fatigue - RESTED_FIXTURE_RECOVERY) }
    const exertion = Math.max(0, 100 - player.fatigue - appearance.stamina)
    const role = roleName(fixture.sport, appearance.slot)
    const starts = player.roleStarts[fixture.sport]
    const experience = 1 + Number(contributions ? contributions[player.specialty].has(player.id) : appearance.orders >= 3)
    const savedName = pending.start && fixtureAthleteName(pending.start, appearance.slot)
    const rewarded = focus?.athleteId ? focus.athleteId === player.id
      : focus?.athlete === (savedName ?? profile(player.id).name)
    const technical = rewarded && skill ? { ...player.technical,
      [sport]: { ...player.technical[sport], [skill]: Math.min(MAX_TECHNICAL_RANK, player.technical[sport][skill] + 1) },
    } : player.technical
    return {
      ...player, fatigue: clamp(player.fatigue + 23 + Math.round(exertion / 3), 0, 65),
      xp: { ...player.xp, [sport]: player.xp[sport] + experience + (rewarded ? FOCUS_XP : 0) },
      technical,
      mastery: growMastery(player, experience),
      roleStarts: { ...player.roleStarts, [fixture.sport]: { ...starts, [role]: Math.min(MAX_ROLE_STARTS, (starts[role] ?? 0) + 1) } },
    }
  })
  const league = club.league && fixture.stage === 'regular'
    ? { ...club.league, otherResults: [...club.league.otherResults, simulateRivals(fixture, { rulesVersion: pending.rules, previousPolicy: pending.start?.opponentPolicy !== OPPONENT_POLICY_V3 })] } : club.league
  const next = { ...club, roster, league, results: [...club.results, score], pending: null }
  const newWeek = nextFixture(next)?.week !== fixture.week
  const recovery = newWeek ? (club.mode === 'all' ? BETWEEN_WEEK_RECOVERY : 18) : club.calendar === 'cups' ? SAME_WEEK_RECOVERY : 0
  if (newWeek || next.priority?.fixture === club.results.length) next.priority = null
  if (recovery) next.roster = roster.map(player => ({ ...player, fatigue: Math.max(0, player.fatigue - recovery) }))
  return next
}

function record(input: unknown): input is Record<string, unknown> {
  return Boolean(input) && typeof input === 'object' && !Array.isArray(input)
}

function integer(input: unknown, min: number, max: number): boolean {
  return typeof input === 'number' && Number.isSafeInteger(input) && input >= min && input <= max
}

function isMode(input: unknown): input is SeasonMode {
  return input === 'both' || input === 'all' || (SPORTS as readonly unknown[]).includes(input)
}

function isScore(score: unknown): score is Score {
  return Array.isArray(score) && score.length === 2 && score.every(value => integer(value, 0, 168))
}

function seasonValid(input: unknown, season: number, complete = false): input is SeasonRecord {
  if (!record(input) || !isMode(input.mode) || !Array.isArray(input.results) || !input.results.every(isScore)) return false
  if (input.calendar !== undefined && (input.calendar !== 'cups' || input.mode !== 'all' || input.league === null)) return false
  const fixtures = seasonCalendar({ mode: input.mode, calendar: input.calendar as SeasonRecord['calendar'], results: [], league: null })
  const leagueFixtures = fixtures.filter(fixture => fixture.stage === 'regular')
  const fitsSport = (score: Score, fixture?: Fixture) => Boolean(fixture && (fixture.sport === 'football' || score.every(value => value <= 54)))
  const regular = fixtures.length
  if (input.league === null) return input.results.length === regular && input.results.every((score, index) => fitsSport(score, fixtures[index]))
  const league = input.league
  if (!record(league) || !integer(league.seedOffset, 0, 0xffffffff) || !Array.isArray(league.otherResults)
    || !league.otherResults.every((score, index) => isScore(score) && fitsSport(score, leagueFixtures[index]))
    || league.otherResults.length !== fixtures.slice(0, input.results.length).filter(fixture => fixture.stage === 'regular').length
    || input.results.length > regular + seasonSports(input.mode).length) return false
  const fullSchedule = seasonSchedule(input as unknown as SeasonRecord, season)
  if (!input.results.every((score, index) => fitsSport(score, fullSchedule[index]))) return false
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
      simulateRivals(fixture, { rulesVersion: ORIGINAL_SOCCER_RULES, previousPolicy: true })) }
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

function migrateCamp(data: Record<string, unknown>): unknown {
  if (data.version === 8) return data
  const previous = migrateProgression(data)
  if (previous.version !== 7 || !Array.isArray(previous.roster)) return previous
  const { trainedWeek, ...saved } = previous
  return { ...saved, version: 8, priority: null,
    camp: { week: trainedWeek, sessions: typeof trainedWeek === 'number' && trainedWeek > 0 ? [{ kind: 'legacy' }] : [] },
    roster: previous.roster.map(player => record(player) ? { ...player, branches: {} } : player),
  }
}

function migrateClub(data: Record<string, unknown>): unknown {
  if (data.version === 9) return data
  const previous = migrateCamp(data)
  if (!record(previous) || previous.version !== 8 || !Array.isArray(previous.roster)) return previous
  return { ...previous, version: 9, roster: previous.roster.map(player => {
    if (!record(player) || !record(player.branches) || !record(player.equipped)) return player
    const branches = { ...player.branches }
    const replace = branches.Playmaker === 'second-wind'
    if (replace) delete branches.Playmaker
    const updated = { ...player, branches, ...(replace ? { replacePlaymakerBranch: true } : {}) } as unknown as ClubAthlete
    if (!record(updated.xp) || !record(updated.mastery) || !record(updated.athletics) || typeof updated.id !== 'string') return updated
    const legacy = Object.fromEntries(SPORTS.flatMap(sport => {
      const passive = updated.equipped[sport]
      return passive && Object.values(player.branches as MasteryBranches).includes(passive) && !unlocked(updated, sport, passive)
        ? [[sport, passive]] : []
    }))
    return Object.keys(legacy).length ? { ...updated, previousPassives: legacy } : updated
  }) }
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
  if (raw.length > 128_000) throw new Error('This file is too large to be a club save.')
  const data: unknown = JSON.parse(raw)
  if (!record(data) || ![1, 2, 3, 4, 5, 6, 7, 8, 9].includes(data.version as number) || !isMode(data.mode)) {
    throw new Error('This is an unsupported club save.')
  }
  const club = migrateClub(data) as Club
  if (club.version !== 9 || !Array.isArray(club.history) || club.season !== club.history.length + 1
    || !integer(club.recruitedSeason, 0, club.season)
    || !club.history.every((entry, index) => seasonValid(entry, index + 1, true))) {
    throw new Error('The past seasons in this save are invalid.')
  }
  if (!Array.isArray(club.roster) || club.roster.length < profiles.length || club.roster.length > MAX_ROSTER
    || club.roster.some(player => !record(player) || typeof player.id !== 'string'
      || typeof player.specialty !== 'string' || !Object.hasOwn(SPECIALTIES, player.specialty) || !integer(player.fatigue, 0, 65)
      || !integer(player.film, 0, MAX_FILM_BONUS) || !record(player.xp) || !record(player.equipped)
      || !record(player.athletics) || !Object.keys(ATHLETIC_TRAITS).every(trait => integer(player.athletics[trait as AthleticTrait], 0, MAX_TRAIT))
      || !record(player.mastery) || SPECIALTY_NAMES.some(role => !integer(player.mastery[role], 0, MAX_MASTERY))
      || !record(player.branches) || Object.entries(player.branches).some(([role, branch]) =>
        !SPECIALTY_NAMES.includes(role as Specialty) || player.mastery[role as Specialty] < PORTABLE_MASTERY
        || !canChooseBranch(role as Specialty, branch as Technique))
      || (player.replacePlaymakerBranch !== undefined && (player.replacePlaymakerBranch !== true
        || player.mastery.Playmaker < PORTABLE_MASTERY || player.branches.Playmaker !== undefined))
      || (player.branchSeason !== undefined && (!record(player.branchSeason) || Object.entries(player.branchSeason).some(([role, season]) =>
        !SPECIALTY_NAMES.includes(role as Specialty) || !player.branches[role as Specialty] || !integer(season, 1, club.season))))
      || (player.previousPassives !== undefined && (!record(player.previousPassives)
        || Object.entries(player.previousPassives).some(([sport, passive]) =>
          !SPORTS.includes(sport as Sport) || typeof passive !== 'string' || !Object.hasOwn(TECHNIQUES, passive))))
      || !record(player.technical) || !record(player.roleStarts) || !record(player.learned) || !record(player.signature)
      || SPORTS.some(sport => {
        const roles = player.roleStarts[sport]
        if (!record(roles) || Object.entries(roles).some(([role, starts]) =>
          !ROLES[sport].some((_, slot) => roleName(sport, slot) === role) || !integer(starts, 0, MAX_ROLE_STARTS))) return true
        if (!integer(player.xp[sport], 0, Number.MAX_SAFE_INTEGER)) return true
        const drills = player.technical[sport]
        if (!record(drills) || TECHNICAL_SKILLS.some(skill => !integer(drills[skill], 0, MAX_TECHNICAL_RANK))) return true
        const totalDrills = TECHNICAL_SKILLS.reduce((total, skill) => total + drills[skill], 0)
        if (totalDrills > 0 && player.xp[sport] < TECHNICAL_PREREQUISITE + totalDrills) return true
        const learned = player.learned[sport]
        const signature = player.signature[sport]
        if (!Array.isArray(learned) || learned.length > Object.keys(SIGNATURES).length || new Set(learned).size !== learned.length
          || learned.some(key => typeof key !== 'string' || !Object.hasOwn(SIGNATURES, key)
            || !signatureAvailable(key as Signature, sport) || player.xp[sport] < SIGNATURE_XP
            || player.mastery[SIGNATURES[key as Signature].specialty] < SIGNATURE_MASTERY)
          || (signature !== null && !learned.includes(signature))) return true
        const selected = player.equipped[sport]
        return selected !== null && (typeof selected !== 'string' || !Object.hasOwn(TECHNIQUES, selected)
          || !unlocked(player, sport, selected))
      }))) {
    throw new Error('The club roster in this save is invalid.')
  }
  const ids = club.roster.map(player => profile(player.id).id)
  if (ids.some(id => id.startsWith('intake1-') && Number(id.split('-')[1]) > club.season)) {
    throw new Error('The prospect class in this save is invalid.')
  }
  if (new Set(ids).size !== ids.length || profiles.some(player => !ids.includes(player.id))
    || !record(club.lineups) || SPORTS.some(sport =>
      !Array.isArray(club.lineups[sport]) || club.lineups[sport].length !== ROLES[sport].length
        || new Set(club.lineups[sport]).size !== ROLES[sport].length
        || club.lineups[sport].some(id => !ids.includes(id))
        || (keeperSlot(sport) >= 0 && !profile(club.lineups[sport][keeperSlot(sport)]).keeper))) {
    throw new Error('The lineups in this save are invalid.')
  }
  if (!seasonValid(club, club.season)) throw new Error('The season schedule in this save is invalid.')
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
  if (priority !== null && (!record(priority) || !ids.includes(priority.athlete)
    || !integer(priority.fixture, club.results.length, fixtures.length - 1) || !current
    || fixtures[priority.fixture].week !== current.week
    || (priority.reserves !== undefined && (!record(priority.reserves) || Object.entries(priority.reserves).some(([index, id]) =>
      !/^\d+$/.test(index) || !integer(Number(index), 0, priority.fixture - 1) || typeof id !== 'string' || !ids.includes(id))))
    || priorityLineupError(club, priority, fixtures))) {
    throw new Error('The fixture priority in this save is invalid.')
  }
  if (club.pending !== null) {
    const upcoming = nextFixture(club)
    const starting = club.pending?.start
    if (!record(club.pending) || !upcoming || !Array.isArray(club.pending.turns)
      || club.pending.turns.length >= TURN_LIMITS[upcoming.sport]
      || (club.pending.formations !== undefined && (upcoming.sport !== 'football' || !Array.isArray(club.pending.formations)
        || club.pending.formations.length !== club.pending.turns.length
        || club.pending.formations.some(formation => formation !== null && !isFormation(formation))))
      || (club.pending.opponentPlans !== undefined && (!Array.isArray(club.pending.opponentPlans)
        || club.pending.opponentPlans.length !== club.pending.turns.length
        || club.pending.opponentPlans.some(plan => plan !== null && !validPlan(plan))))
      || (club.pending.athletics !== undefined && (!Array.isArray(club.pending.athletics)
        || club.pending.athletics.length !== ROLES[upcoming.sport].length
        || club.pending.athletics.some(traits => !record(traits) || Object.keys(ATHLETIC_TRAITS)
          .some(trait => !integer(traits[trait as AthleticTrait], 0, MAX_TRAIT + 1)))))
      || (starting !== undefined && (!validFixtureStart(starting, upcoming, club.pending.rules, ids)
        || !club.pending.opponentPlans || club.pending.opponentPlans.some(plan => plan === null)))
      || (club.pending.focus !== undefined && (!record(club.pending.focus)
        || !isFocusForSport(club.pending.focus.id, upcoming.sport)
        || (club.pending.focus.athleteId !== undefined && (typeof club.pending.focus.athleteId !== 'string'
          || !starting?.starters.includes(club.pending.focus.athleteId)))
        || (club.pending.focus.athlete !== undefined && !(starting?.starters ?? fixtureLineup(club, upcoming).starters)
          .some((id, slot) => (starting ? fixtureAthleteName(starting, slot) : profile(id).name) === club.pending!.focus!.athlete))))
      || club.pending.turns.some(plan => !validPlan(plan))) {
      throw new Error('The current fixture in this save is invalid.')
    }
  }
  return club
}
