import { openingPlaybook, PLAYBOOK_OPTIONS, scoutPlaybook, setClubPlaybook } from './club-playbooks.ts'
import { cancelCourse, cancelFieldwork, courseProgress, eligibleCourseWeeks, enrollCourse, fieldworkOptions, fieldworkProgress, previewCourse, runCourseSession, setCourseAutoBooking, startFieldwork } from './club-coaching.ts'
import { rivalCounter, rivalPhase, rivalTitle, scheduledRivalries } from './athlete-rivalries.ts'
import { academyMember, academyScouting } from './academy-scout.ts'
import { renderAcademyScouting } from './academy-scout-view.ts'
import { renderAthleteCareer, renderSeasonReview } from './career-records-view.ts'
import { equippedTransfer, TRANSFER_LEVEL, TRANSFER_STATS, transferSkill } from './cross-sport-development.ts'
import { intrinsicRatings } from './athlete-profile.ts'
import { parseStatGoal, roleStatGoal, statName } from './match-stats.ts'
import { isContributionGoal } from './career-contributions.ts'
import { VENUES } from './venue-profiles.ts'
import { applyDevelopmentRole, displacedDevelopmentGoals } from './development-planning.ts'
import { developmentGoalLabel, renderAthleteSeason, renderDevelopmentPlan } from './athlete-season-view.ts'
import { athleteSeason, recordedFixtureRecap, type GoalFocus } from './athlete-season.ts'
import { paintFixtureRecap, renderFixtureRecap } from './fixture-recap-view.ts'
import { branchBuildDraft, renderBuildComparison, startBuildDraft, updateBuildDraft, type BuildDraft } from './build-comparison-view.ts'
import { compareBuilds, equippedLoadout } from './build-comparison.ts'
import type { BasketballBenchChoice } from './club-fixture.ts'
import { fixtureRotation, planRotation } from './rotation-planning.ts'
import { renderRotation } from './rotation-view.ts'
import { chooseObjective, clinicAvailable, objectiveGoal, objectiveKey, objectiveOptions, objectiveProgress } from './season-objectives.ts'
import { prospectSeason, technicalCeiling } from './prospects.ts'
import { aptitudeDetail, CLUB_SECTIONS, clubNavigation, paintClubHub, scoutCards, type ClubSection } from './club-hub.ts'
import { FOCUS_XP, isFocusForSport, MATCH_FOCUSES, type FocusId } from './match-focus.ts'
import {
  ACADEMY_PLACES, academyRoster, activeRoster, athleteCanKeep, athleteIdentity, athleteSportSkill, availableAthleteGoals, developmentPositionAdvice, availableProspects, awarenessProfile, baseSkill, CAMP_SESSIONS, campSessions, canBookCamp, canLearnSignature, canPlanCupFortnight, canSpecialize, canTrainTechnical, clubAthlete, createClub, development, equip, equipSignature, fixtureLineup, keeperSlot, learnSignature, MAX_FILM_BONUS, nextFixture, nextSeason, planSigning, profile, ratings, RECOVERY_SESSION, RESTED_FIXTURE_RECOVERY, ROLES,
  roleName, roleProgress, setDevelopmentGoal, setTransferEquipped, inPreseason, respecializeBranch, SPECIALTIES, specialtyAttribute, specialtyRequirement, TECHNIQUES, unlocked, unlockRequirement,
  expertSignatureFocus, setExpertFocus,
  type Club, type SeasonMode, type Specialty, type Sport, type TrainingFocus,
} from './club.ts'
import { ADVANCED_SIGNATURES, SIGNATURES, SIGNATURE_FOCUS_SAVING, SIGNATURE_XP, signatureAvailable, signatureMastery, type Signature } from './athlete-abilities.ts'
import { ATHLETIC_TRAITS, isAthleticTrait, MAX_TRAIT, type AthleticTrait } from './athletics.ts'
import {
  ADVANCED_MASTERY, BRANCH_MASTERY, COMPLETE_MASTERY, DRILLS, DRILL_DETAILS, SITUATIONAL_DRILLS, MASTERY_BRANCHES, masteryCap, PROSPECT_TECHNICAL_RANK, SIGNATURE_MASTERY, SPECIALTY_NAMES, specialtyRank, TECHNICAL_PREREQUISITE,
  TECHNICAL_SKILLS, type TechnicalSkill,
} from './progression.ts'
import { DEFENSE_NAMES } from './opponent.ts'
import { SHAPE_NAMES } from './soccer.ts'
import { HOCKEY_STYLES } from './hockey-opponent.ts'
import { FOOTBALL_STYLES } from './football-opponent.ts'
import { scoutFixture } from './rival-scouting.ts'
import { applyScoutRecommendation, recommendLineup, scoutingTarget } from './scout-preparation.ts'
import { applyPartnership, teamCombinations } from './team-building.ts'
import { rivalTrainingTrait, type RivalPlayer } from './rival-rosters.ts'
import type { Technique } from './match.ts'
import { athleteHonors, BETWEEN_WEEK_RECOVERY, cupTrophies, finalSeries, leagueTable, rivalDefenses, rivalPair, rivalryRecords, SAME_WEEK_RECOVERY, seasonOutcome, seasonSchedule, seasonSports, SPORT_NAMES as SPORT, SPORTS, type Fixture, type SeasonRecord } from './league.ts'

export interface ClubView {
  getClub(): Club | null
  update(club: Club): void
  start(focus?: FocusId, bench?: BasketballBenchChoice): void
  rehearse(focus?: FocusId, bench?: BasketballBenchChoice): void
  practiceBuild(draft: BuildDraft, equipped: boolean): void
  recruit(id: string): void
  train(id: string, focus: TrainingFocus): void
  chooseBranch(id: string, branch: Technique): void
  prioritize(id: string, fixture: number | null): void
  trainTechnical(id: string, sport: Sport, skill: TechnicalSkill): void
  specialize(id: string, choice: Specialty): void
  equip(id: string, sport: Sport, technique: Technique | null): void
  learnSignature(id: string, sport: Sport, signature: Signature): void
  equipSignature(id: string, sport: Sport, signature: Signature | null): void
  changeStarter(sport: Sport, slot: number, id: string): void
  exportSave(): void
  importSave(file: File): Promise<void>
}

const TRAITS = Object.keys(ATHLETIC_TRAITS) as AthleticTrait[]
const TRAINING_AREAS = { camp: 'Camp and lessons', coaching: 'Coaching' }
type TrainingArea = keyof typeof TRAINING_AREAS
const competition = (game: Fixture) => game.stage === 'cup' ? 'Cup' : game.stage === 'final' ? 'Club final'
  : game.rival === 'Forge' ? 'League rivalry' : 'League'
const location = (game: Fixture) => `${game.venueHost === 'Comets' ? 'Home' : 'Away'} · ${VENUES[game.venueHost].names[game.sport]}`
const matchup = (game: Fixture) => `${game.day ? game.day + ' · ' : ''}${SPORT[game.sport]} ${competition(game).toLowerCase()} vs ${game.rival}`
const seasonOutcomeByIndex = (record: SeasonRecord, index: number) => seasonOutcome(record, index + 1)

function seriesReport(series: NonNullable<ReturnType<typeof finalSeries>>) {
  const { rival, points, remaining, legs, tiebreak, clinched, needed } = series
  const stakes = clinched ? `${clinched} clinched the title.`
    : needed === 'draw' ? 'A win or draw gives Comets the title.'
    : needed === 'win' ? 'Comets must win this leg to take the title.'
    : 'A win earns three series points. A draw earns one each.'
  return `<p class="final-series"><b>Final series · Comets ${points[0]}–${points[1]} ${rival}</b>
    <br>${remaining} of ${legs} ${legs === 1 ? 'leg' : 'legs'} left · A tied series goes to ${tiebreak}. ${stakes}</p>`
}

export function mountClub(container: HTMLElement, controller: ClubView, signal: AbortSignal, initialDraft?: BuildDraft,
  initialHistory?: { id: string; sport: Sport }, initialFixtureReport = false,
) {
  const startingTab = (club: Club | null) => club ? (nextFixture(club)?.sport ?? seasonSports(club.mode)[0]) : 'basketball'
  let lineupSport: Sport = startingTab(controller.getClub())
  let athleteSport: Sport = initialDraft?.sport ?? initialHistory?.sport ?? lineupSport
  let section: ClubSection = initialDraft || initialHistory ? 'athlete' : initialFixtureReport ? 'schedule' : 'overview'
  let athlete = initialDraft?.id ?? initialHistory?.id ?? 'reed'
  let message = ''
  let choosingSeason = false
  let rotationOpen = false
  let rotationSlot = 0
  let playbookOpen = false
  let opponentReportOpen = false
  let academyCompareOpen = false
  let academyCompare: [string, string] | undefined
  let reviewSeasonOpen = false
  let fixtureReportOpen = initialFixtureReport
  let reportHistory: { athlete: string; season: number } | undefined
  const backToReport = '<a href="#fixture-report-heading" data-club-section="schedule" data-open-fixture-report>Back to fixture report</a>'
  let reviewingSeason: number | undefined
  let careerBookOpen = false
  let signingDraft: { incoming: string; departure?: string } | undefined
  let openAlumnus: string | undefined
  let chosenFocus: FocusId | '' | undefined
  let lastDrillSport: Sport | undefined
  let trainingArea: TrainingArea = 'camp'
  let branchDraft: { id: string; specialty: Specialty; key: Technique } | undefined
  let buildDraft = initialDraft
  let compareOpen = Boolean(initialDraft)
  let seasonLogOpen = Boolean(initialHistory)

  function showSection(next: ClubSection) {
    section = next
    for (const view of container.querySelectorAll<HTMLElement>('[data-club-view]')) {
      view.hidden = view.dataset.clubView !== next
    }
    for (const link of container.querySelectorAll<HTMLButtonElement>('.career-nav button')) {
      if (link.dataset.clubSection === next) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    }
    paintClubHub(container)
    if (section === 'schedule') paintFixtureRecap(container)
    container.scrollIntoView({ block: 'start' })
  }

  function showTrainingArea(area: TrainingArea) {
    trainingArea = area
    for (const panel of container.querySelectorAll<HTMLElement>('[data-training-panel]')) {
      panel.hidden = panel.dataset.trainingPanel !== area
    }
    for (const tab of container.querySelectorAll<HTMLButtonElement>('.training-navigation button')) {
      tab.setAttribute('aria-pressed', String(tab.dataset.trainingArea === area))
    }
  }

  function courseStepName(step: NonNullable<ReturnType<typeof courseProgress>>['next'], transfer: boolean) {
    return step.kind === 'training' ? `${SPORT[step.focus]} practice`
      : `${SPORT[step.sport]} · ${DRILLS[step.sport][step.skill]} ${transfer ? 'application' : 'drill'}`
  }

  function refreshCoursePreview(form: HTMLFormElement) {
    const club = controller.getClub()!
    const data = new FormData(form)
    const source = data.get('sport') as Sport
    const destination = (data.get('secondary') || undefined) as Sport | undefined
    const skill = data.get('skill') as TechnicalSkill
    const transfer = data.get('courseOutcome') === 'transfer'
    const result = previewCourse(club, athlete, source, skill, destination, transfer)
    const status = form.querySelector<HTMLElement>('#course-transfer-info')!
    const calendar = form.querySelector<HTMLOListElement>('.course-calendar')!
    const player = clubAthlete(club, athlete)
    const rank = player.technical[destination ?? source][skill]
    const requirement = destination && source !== destination && transferSkill(skill) && transfer
      ? ` Evidence requires ${statName(TRANSFER_STATS[skill][source])} in ${SPORT[source]} and ${statName(TRANSFER_STATS[skill][destination])} in ${SPORT[destination]}.` : ''
    status.textContent = result.course
      ? result.course.transfer
        ? `Ready to enroll. The application grants rank ${TRANSFER_LEVEL} in ${SPORT[result.course.transfer.destination]} while equipped in the passive slot.`
        : `Ready to enroll. Completing the course raises ${SPORT[destination ?? source]} ${DRILLS[destination ?? source][skill]} from rank ${rank} to ${rank + (destination ? 1 : 2)}.`
      : result.reason + requirement
    calendar.innerHTML = result.schedule?.map(({ step, week }) => `<li><small>Week ${week}</small><b>${courseStepName(step, transfer)}</b></li>`).join('') ?? ''
    calendar.hidden = !result.schedule
    form.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled = !result.course
  }

  function render() {
    const report = container.querySelector<HTMLDetailsElement>('.opponent-report')
    if (report) opponentReportOpen = report.open
    const currentRotation = container.querySelector<HTMLDetailsElement>('.fixture-rotation')
    if (currentRotation) rotationOpen = currentRotation.open
    const club = controller.getClub()
    const fixture = club && nextFixture(club)
    if (!club || choosingSeason) {
      container.innerHTML = `<section class="club-hero">
        <h2>Comets club</h2>
        <p>${club ? 'Choose a schedule for the next season with your existing club.' : 'Choose a schedule for your solo season.'}</p>
        <div class="club-actions" data-controller-row>
          <button class="primary" data-season="all">All four sports · 12 league + 4 cups</button>
          <button data-season="both">Basketball &amp; soccer · 6 fixtures</button>
          <button data-season="basketball">Basketball · 4 fixtures</button>
          <button data-season="soccer">Soccer · 4 fixtures</button>
          <button data-season="hockey">Ice hockey · 4 fixtures</button><button data-season="football">American football · 4 fixtures</button>
          ${club ? '<button data-action="cancel">Back to completed season</button>' : ''}
        </div>
        ${club ? `<section class="cup-fortnight-choice" aria-labelledby="cup-fortnight-title"><h3 id="cup-fortnight-title">Cup fortnight</h3>
          ${canPlanCupFortnight(club) ? `<p>Play six league weeks, then two weeks with two cups each. Use the extra weeks for camp, and plan recovery between the paired cups.</p>
            <button type="button" data-season="all" data-cup-fortnight>Choose cup fortnight</button>`
            : '<p>Complete a specialist coaching course to unlock the four-sport cup fortnight in a later season.</p>'}
        </section>` : ''}
      </section>${saveControls(Boolean(club))}
      <p class="club-status" role="status"></p>`
      container.querySelector('.club-status')!.textContent = message
      return
    }

    const active = activeRoster(club)
    const player = clubAthlete(club, athlete)
    const availableClinic = clinicAvailable(club)
    const info = profile(athlete)
    const identity = athleteIdentity(player)
    if (buildDraft?.id !== athlete) buildDraft = compareOpen ? startBuildDraft(club, athlete, athleteSport) : undefined
    const games = seasonSchedule(club, club.season)
    const regular = games.filter(game => game.stage === 'regular')
    const scheduleRows = games.map((game, index) => {
      const score = club.results[index]
      const active = index === club.results.length
      const result = score ? `${score[0]}–${score[1]} · ${score[0] === score[1] ? 'Draw' : score[0] > score[1]
        ? game.stage === 'cup' ? 'Cup won' : 'Win' : 'Loss'}` : active ? (club.pending ? 'In progress' : 'Up next') : 'Scheduled'
      return `<tr class="${active ? 'up-next ' : ''}${game.stage === 'cup' ? 'cup-fixture' : ''}">
        <td>${game.day ? `W${game.week} · ${game.day}` : game.week}</td><td>${SPORT[game.sport]}<small>${competition(game)}</small></td>
        <td>${game.rival}<small>${location(game)}</small></td><td>${result}${club.priority?.fixture === index ? `<small>${profile(club.priority.athlete).name} prioritized</small>` : ''}</td></tr>`
    }).join('')
    const weekGames = fixture ? games.flatMap((game, index) => {
      if (game.week !== fixture.week) return []
      const score = club.results[index]
      return [`<li class="${index === club.results.length ? 'current-fixture' : ''}">
        <div><b>${matchup(game)}</b><small class="itinerary-venue">${location(game)}</small></div><small>${score ? score.join('–') : index === club.results.length ? 'Up next' : 'Scheduled'}</small></li>`]
    }).join('') : ''
    const regularResults = club.results.filter((_, index) => games[index]?.stage === 'regular')
    const wins = regularResults.filter(([a, b]) => a > b).length
    const draws = regularResults.filter(([a, b]) => a === b).length
    const losses = regularResults.length - wins - draws
    const outcome = seasonOutcome(club, club.season)
    const standings = club.league && leagueTable(club, club.season)
    const rank = (standings ? standings.findIndex(row => row.team === 'Comets') : -1) + 1
    const completed = [...club.history.map(seasonOutcomeByIndex), outcome]
    const titles = completed.filter(result => result === 'Champion').length
    const editable = fixture && !club.pending
    const booked = campSessions(club)
    const campLeft = CAMP_SESSIONS - booked.length
    const canTrain = editable && campLeft > 0
    const campTraining = (focus: TrainingFocus) => canTrain && canBookCamp(club, { kind: 'training', athlete, focus })
    const rotation = fixture && fixtureLineup(club, fixture)
    const plan = fixture && fixtureRotation(club, fixture)
    const priority = club.priority
    const later = games.flatMap((game, index) => fixture && game.week === fixture.week && index > club.results.length
      ? [{ game, index }] : [])
    const cupTitles = [...club.history, club].flatMap(cupTrophies).length
    const thisSeasonCups = cupTrophies(club)
    const campLabels = booked.map(entry => {
      if (entry.kind === 'legacy') return 'Earlier training session'
      const name = profile(entry.athlete).name
      if (entry.kind === 'lesson') return `${name} · ${SIGNATURES[entry.signature].label}`
      if (entry.kind === 'drill') return `${name} · ${DRILLS[entry.sport][entry.skill]} drill`
      const focus = entry.focus
      return `${name} · ${focus === 'film' ? 'Film study' : focus === 'recovery' ? 'Recovery' : isAthleticTrait(focus)
        ? ATHLETIC_TRAITS[focus].name : SPORT[focus as Sport] + ' practice'}`
    })
    const allowedSports = seasonSports(club.mode)
    const roster = active.map(entry => {
      const data = profile(entry.id)
      return `<button class="roster-entry" data-athlete="${entry.id}">
        <canvas data-club-portrait="${entry.id}" aria-hidden="true"></canvas>
        <b>${data.name}</b><span>${entry.specialty}${athleteCanKeep(entry) ? ' · GK' : ''}</span>
        <small>${entry.fatigue}% fatigue${prospectSeason(entry.id) ? ` · Class ${prospectSeason(entry.id)}` : ''}</small></button>`
    }).join('')
    const current = club.lineups[lineupSport]
    const keeper = keeperSlot(lineupSport)
    const lineup = current.map((id, slot) => {
      const label = ROLES[lineupSport][slot]
      const choices = active.filter(member => {
        if (keeper < 0) return true
        if (slot === keeper) return athleteCanKeep(member)
        return member.id !== current[keeper] || athleteCanKeep(clubAthlete(club, id))
      }).map(entry => {
        const data = profile(entry.id)
        const skill = athleteSportSkill(entry, lineupSport) + development(entry, lineupSport)
        const role = roleName(lineupSport, slot)
        const fit = roleProgress(lineupSport, role, entry.roleStarts[lineupSport][role] ?? 0)
        return `<option value="${entry.id}" ${entry.id === id ? 'selected' : ''}>${data.name}${prospectSeason(entry.id) ? ` · Class ${prospectSeason(entry.id)}` : ''} · Skill ${skill}${fit.level ? ` · +${fit.level} ${fit.rating}` : ''} · ${intrinsicRatings(athleteIdentity(entry), lineupSport).label} · ${entry.fatigue}% fatigue</option>`
      }).join('')
      return `<label class="lineup-choice"><span>${label}</span><select data-slot="${slot}" aria-label="${label} starter, slot ${slot + 1}" ${editable ? '' : 'disabled'}>${choices}</select></label>`
    }).join('')
    function loadoutCard(slot: 'passive' | 'signature', mark: Specialty, name: string, description: string, equipped: boolean, controls: string) {
      return `<article class="loadout-card" data-slot-kind="${slot}" data-equipped="${equipped}">
        <header><canvas width="58" height="58" data-job-mark="${mark}" aria-hidden="true"></canvas>
          <div><small>${slot === 'passive' ? 'Passive' : 'Signature'} · ${equipped ? 'Equipped' : 'Open slot'}</small><h5>${name}</h5></div></header>
        ${description ? `<p>${description}</p>` : ''}
        <div class="loadout-controls">${controls}</div></article>`
    }

    function signatureChoices(sport: Sport) {
      const equipped = player.signature[sport]
      const known = player.learned[sport]
      const options = known.map(key => `<option value="${key}" ${equipped === key ? 'selected' : ''}>
        ${SIGNATURES[key].label} · ${SIGNATURES[key].slot}</option>`).join('')
      const suggested = equipped ?? (Object.keys(SIGNATURES) as Signature[])
        .find(key => signatureAvailable(key, sport) && SIGNATURES[key].specialty === player.specialty && ADVANCED_SIGNATURES[key])
        ?? known[0] ?? (Object.keys(SIGNATURES) as Signature[])
        .find(key => signatureAvailable(key, sport) && SIGNATURES[key].specialty === player.specialty)
      const ability = suggested ? SIGNATURES[suggested] : undefined
      const lesson = suggested && !known.includes(suggested)
        ? `<small class="loadout-cost">${signatureMastery(suggested)} mastery · ${SIGNATURE_XP} sport XP · 1 camp session</small>` : ''
      const move = equipped && ADVANCED_SIGNATURES[equipped]
      const selectedBranch = move && player.branches[ability!.specialty]
      const next = move && selectedBranch ? player.mastery[ability!.specialty] >= COMPLETE_MASTERY
        && player.expertFocus?.[sport] !== equipped ? move.moves.join(' · ') : move.moves[selectedBranch === move.primary ? 0 : 1] : ''
      return loadoutCard('signature', ability?.specialty ?? player.specialty, ability?.label ?? 'Choose a signature',
        next ? `${next}. ${ability!.detail}` : ability?.detail ?? '', Boolean(equipped),
        `<label class="lineup-choice">Signature <select data-signature="${sport}" aria-label="${SPORT[sport]} signature for ${info.name}" ${editable && known.length ? '' : 'disabled'}>
          <option value="">No signature equipped</option>${options}
        </select></label>${lesson}
        <div class="club-actions">${suggested ? `<button type="button" data-try-signature="${suggested}" data-sport="${sport}">Compare ${ability!.label}</button>` : ''}
        ${!known.length ? '<button type="button" data-club-section="training" data-training-area="camp">Open signature lessons</button>' : ''}</div>`)
    }
    function signatureLessons(sport: Sport) {
      const courses = (Object.keys(SIGNATURES) as Signature[]).filter(key => signatureAvailable(key, sport) && !player.learned[sport].includes(key))
      const available = courses.filter(key => canTrain && allowedSports.includes(sport) && canLearnSignature(player, sport, key)
        && canBookCamp(club, { kind: 'lesson', athlete, sport, signature: key }))
      const clinic = availableClinic && allowedSports.includes(sport) ? courses.filter(key => canLearnSignature(player, sport, key)) : []
      const lessons = courses.map(key => {
        const ability = SIGNATURES[key]
        return `<div class="signature-lesson"><small><b>${ability.label}</b> · ${ability.slot} · ${ability.specialty} · ${signatureMastery(key)} mastery · ${SIGNATURE_XP} sport XP${ADVANCED_SIGNATURES[key] ? ' · Choose a mastery branch' : ''}
          <span>${ability.detail}</span></small>
          ${available.includes(key) ? `<button type="button" class="top-action" data-learn-signature="${key}" data-sport="${sport}">Learn ${ability.label.toLowerCase()} for ${SPORT[sport]}</button>` : ''}
          ${clinic.includes(key) ? `<button type="button" data-clinic="${key}" data-sport="${sport}">Use clinic for ${ability.label.toLowerCase()}</button>` : ''}</div>`
      }).join('')
      return `<details class="signature-lessons" ${available.length || clinic.length ? 'open' : ''}><summary>Signature lessons</summary>
        ${lessons || '<p class="muted">All signatures for this sport have been learned.</p>'}</details>`
    }
    function drillsFor(sport: Sport) {
      const lesson = TECHNICAL_SKILLS.map(skill => {
        const rank = player.technical[sport][skill]
        const ceiling = technicalCeiling(identity, sport, skill)
        const canDrill = canTrain && allowedSports.includes(sport) && canTrainTechnical(player, sport, skill)
          && canBookCamp(club, { kind: 'drill', athlete, sport, skill })
        return `<div class="technical-drill"><span>${DRILLS[sport][skill]} <small>${rank}/${ceiling}</small>${ceiling === PROSPECT_TECHNICAL_RANK ? '<small class="drill-aptitude">Rank 3 potential</small>' : ''}
          ${skill === 'footwork' || skill === 'contact' || skill === 'timing' ? `<small class="drill-detail">${DRILL_DETAILS[skill][sport]}</small>` : ''}</span>
          ${canDrill ? `<button type="button" class="top-action" data-drill="${skill}" data-sport="${sport}"
            aria-label="Train ${DRILLS[sport][skill].toLowerCase()} in ${SPORT[sport]}">Train</button>` : ''}</div>`
      }).join('')
      return `<details class="technical-options" ${lastDrillSport === sport ? 'open' : ''}>
        <summary data-drills="${sport}">Skill drills</summary>
        <small>Unlock at ${TECHNICAL_PREREQUISITE} sport XP. A session adds +1 to the chosen skill and +1 sport XP.</small>
        ${lesson}
      </details>`
    }
    const stats = SPORTS.map(sport => {
      const stat = ratings(player, sport)
      const transfer = equippedTransfer(player, sport)
      const applicationLabel = transfer && DRILLS[sport][transfer.skill]
      const options = (Object.keys(TECHNIQUES) as Technique[]).map(key => {
        const role = TECHNIQUES[key].specialty
        if (role && role !== player.specialty && player.mastery[role] < BRANCH_MASTERY) return ''
        const available = unlocked(player, sport, key)
        return `<option value="${key}" ${!transfer && player.equipped[sport] === key ? 'selected' : ''} ${available ? '' : 'disabled'}>
          ${TECHNIQUES[key].label}${available ? '' : ` · ${unlockRequirement(key)}`}</option>`
      }).join('')
      const roles = Object.entries(player.roleStarts[sport]).map(([role, starts]) => {
        const progress = roleProgress(sport, role, starts)
        const boost = progress.level ? ` · +${progress.level} ${progress.rating}` : ''
        const next = progress.nextAt ? ` · Next +1 ${progress.rating} at ${progress.nextAt}` : ''
        return `<small>${role} · ${starts}/${progress.maxStarts} appearances${boost}${next}</small>`
      }).join('')
      return `<li data-athlete-sport-panel="${sport}" ${sport === athleteSport ? '' : 'hidden'}><h4>${SPORT[sport]} · ${player.xp[sport]} XP <small>+${development(player, sport)} skill</small></h4>
        <small>Passing ${stat.passing} · Finishing ${stat.finishing} · Defensive bonus ${stat.defense}${keeperSlot(sport) >= 0 && stat.keeping ? ` · Keeping ${stat.keeping}` : ''}</small>
        ${identity.version === 2 ? `<div class="intrinsic-sport" data-intrinsic-sport="${sport}">
          <b>${intrinsicRatings(identity, sport).label}</b><span>Starting skill ${identity.sports[sport].skill} · ${aptitudeDetail(identity, sport)}</span></div>` : ''}
        ${SITUATIONAL_DRILLS.map(skill => stat[skill]
          ? `<small>${DRILLS[sport][skill]} rank ${stat[skill]} · ${DRILL_DETAILS[skill][sport]}</small>` : '').join('')}
        ${roles}
        ${identity.potential === sport ? '<small>High potential · +4 skill at 12 XP · +5 at 15 XP</small>' : ''}
        ${identity.technicalPotential.filter(([game]) => game === sport).map(([, skill]) =>
          `<small class="drill-aptitude">${DRILLS[sport][skill]} · Rank ${player.technical[sport][skill]} of ${PROSPECT_TECHNICAL_RANK}</small>`).join('') ?? ''}
        <div class="loadout-slots">${loadoutCard('passive', stat.technique ? TECHNIQUES[stat.technique].specialty ?? player.specialty : player.specialty,
          applicationLabel ? `${applicationLabel} application` : stat.technique ? TECHNIQUES[stat.technique].label : 'Choose a passive',
          transfer ? `Rank ${TRANSFER_LEVEL} from ${SPORT[transfer.source]} cross-training. Choose a passive to switch.`
            : stat.technique ? TECHNIQUES[stat.technique].detail : '', Boolean(transfer || stat.technique),
          `<label class="lineup-choice">Passive <select data-ability="${sport}" aria-label="${SPORT[sport]} ability for ${info.name}" ${editable ? '' : 'disabled'}>
          ${applicationLabel ? `<option value="application" selected disabled>${applicationLabel} application</option>` : ''}
          <option value="">No ability equipped</option>${options}
          </select></label>`)}
        ${signatureChoices(sport)}</div></li>`
    }).join('')
    const prospects = availableProspects(club)
    const academy = academyRoster(club)
    const fullAcademy = academy.length >= ACADEMY_PLACES
    const outgoing = signingDraft?.departure
    const incoming = prospects.find(prospect => prospect.id === signingDraft?.incoming)
    const review = editable && incoming && outgoing ? planSigning(club, incoming.id, outgoing) : undefined
    const signingReview = incoming && editable ? `<section class="signing-review" aria-labelledby="signing-heading">
      <h4 id="signing-heading">Sign ${incoming.name}</h4>
      <label for="academy-departure">Academy place to open</label>
      <select id="academy-departure"><option value="">Choose an athlete</option>${academy.map(entry => {
        const roles = allowedSports.flatMap(sport => {
          const slot = club.lineups[sport].indexOf(entry.id)
          return slot >= 0 ? [`${SPORT[sport]} ${ROLES[sport][slot]}`] : []
        })
        return `<option value="${entry.id}" ${outgoing === entry.id ? 'selected' : ''}>${profile(entry.id).name}${roles.length ? ' · ' + roles.join(', ') : ' · Reserve'}</option>`
      }).join('')}</select>
      ${review && outgoing ? `<p>${profile(outgoing).name} will leave the active squad. Their appearances and training stay in Alumni.</p>
        ${review.changes.length ? `<ul>${review.changes.map(change => `<li>${SPORT[change.sport]} · ${ROLES[change.sport][change.slot]} · ${profile(change.incoming).name}</li>`).join('')}</ul>` : '<p>Your starting lineups have room for this change.</p>'}
        ${review.priorityCleared ? '<p>The current fixture priority will be cleared.</p>' : ''}
        ${review.courseEnded ? '<p>The active coaching course will end. Its completed sessions still count.</p>' : ''}
        ${review.assignmentEnded ? '<p>The field assignment will end.</p>' : ''}` : ''}
      <div class="club-actions"><button type="button" class="primary" data-confirm-signing ${review ? '' : 'disabled'}>Confirm signing</button>
      <button type="button" data-cancel-signing>Cancel</button></div>
      ${review && outgoing ? `<details class="academy-retention-comparison"><summary>Compare incoming and outgoing athletes</summary>
        <div class="academy-comparison-grid">${renderAcademyScouting(academyScouting(club, incoming))}
          ${renderAcademyScouting(academyMember(club, outgoing))}</div></details>` : ''}
    </section>` : ''
    const alumni = Object.keys(club.alumni ?? {})
    const alumniPanel = alumni.length ? `<details class="club-alumni" ${openAlumnus ? 'open' : ''}>
      <summary>Alumni · ${alumni.length}</summary><label for="alumni-picker">Former athlete</label>
      <select id="alumni-picker"><option value="">Choose an athlete</option>${alumni.map(id =>
        `<option value="${id}" ${openAlumnus === id ? 'selected' : ''}>${profile(id).name} · Left in season ${club.alumni![id]}</option>`).join('')}</select>
      ${openAlumnus && alumni.includes(openAlumnus) ? (reportHistory?.athlete === openAlumnus ? backToReport : '')
        + renderAthleteSeason(club, openAlumnus, SPORT, false, true, 'alumni-season-history',
          reportHistory?.athlete === openAlumnus ? reportHistory.season : undefined)
        + renderAthleteCareer(club, openAlumnus, false) : ''}
    </details>` : ''
    const comparisonPair = prospects.length > 1 ? [
      prospects.find(entry => entry.id === academyCompare?.[0]) ?? prospects[0],
      prospects.find(entry => entry.id === academyCompare?.[1]) ?? prospects[1],
    ] : []
    const academyComparison = comparisonPair.length ? `<details class="academy-compare" ${academyCompareOpen ? 'open' : ''}>
      <summary>Compare prospects</summary>
      <p>Position fit compares each candidate with your current lineup. Your next fixtures are opportunities to earn playing time.</p>
      <div class="academy-comparison-grid">${comparisonPair.map((candidate, side) => `<div>
        <label class="lineup-choice">Prospect ${side + 1}<select data-academy-side="${side}">${prospects.map(entry =>
          `<option value="${entry.id}" ${candidate.id === entry.id ? 'selected' : ''} ${comparisonPair[1 - side].id === entry.id ? 'disabled' : ''}>${entry.name}</option>`).join('')}</select></label>
        ${renderAcademyScouting(academyScouting(club, candidate))}</div>`).join('')}</div></details>` : ''
    const recruitment = `<section class="club-panel"><h3>${club.season > 1 ? `Season ${club.season} prospect class` : 'Recruit one athlete this season'}</h3>
      <p>${academy.length} of ${ACADEMY_PLACES} academy places in use.${fullAcademy ? ' Review a signing to compare who stays and what changes in your lineups.' : ''}</p>
      ${prospects.length ? `<p class="muted">${club.pending ? 'Finish the active fixture to sign a prospect.' : fixture
        ? 'One signing is available this season.' : 'Recruitment reopens next season.'}</p>
        ${signingReview}${academyComparison}<div class="recruits">${scoutCards(prospects, SPORT, allowedSports, Boolean(editable), fullAcademy)}</div>`
        : '<p class="muted">You have used this season’s signing.</p>'}</section>`
    const program = courseProgress(club)
    const coached = club.coaching?.completed
    const selectedCourseSport = allowedSports.includes(athleteSport) ? athleteSport : allowedSports[0]
    const coachHeading = coached?.specialist ? 'Performance and cross-training' : 'Performance coaching'
    const coachPanel = `<section class="coach-program" aria-labelledby="coach-heading">
      <h4 id="coach-heading" tabindex="-1">${coachHeading}</h4>
      ${coached?.specialist ? `<p>${coached.specialist} specialist ${coached.specialist === 1 ? 'course' : 'courses'} · ${coached.crossSport} cross-training ${coached.crossSport === 1 ? 'course' : 'courses'} completed</p>` : ''}
      ${program ? `<div class="coach-active"><b>${profile(program.course.athlete).name} · ${program.course.secondary
        ? `${SPORT[program.course.sport]} to ${SPORT[program.course.secondary]} cross-training` : `${SPORT[program.course.sport]} specialist`}</b>
        <ol class="course-calendar">${program.schedule.map(({ step, week }, index) => `<li ${index === program.course.weeks.length ? 'aria-current="step"' : ''}>
          <b>${courseStepName(step, Boolean(program.course.transfer))}</b>
          <small>${index < program.course.weeks.length ? `Completed in week ${week}` : week ? `Earliest week ${week}` : 'No training week available'}</small></li>`).join('')}</ol>
        ${program.blocked ? `<p>${program.blocked}</p>` : ''}
        <p class="coach-booking">Use one camp booking for each course session.
          ${program.course.autoBook ? 'Future weeks book the eligible session when the week begins.' : 'You can reserve one booking in each future week.'}</p>
        <div class="club-actions"><button type="button" data-course-action="train" ${program.blocked ? 'disabled' : ''}>Book next course session</button>
        <button type="button" data-course-action="auto" aria-pressed="${Boolean(program.course.autoBook)}"
          ${editable ? '' : 'disabled'}>Auto-book future weeks</button>
        <button type="button" data-course-action="cancel" ${club.pending ? 'disabled' : ''}>End course</button></div></div>`
        : editable && eligibleCourseWeeks(club).length >= 3 ? `<p>Plan three weekly sessions for ${info.name}. Each session uses one camp booking.${coached?.specialist ? '' : ' Complete a specialist course to unlock cross-training.'}</p>
        <form data-coach-enrollment><div class="coach-fields">
          <label class="lineup-choice">Primary sport <select name="sport">${allowedSports.map(sport =>
            `<option value="${sport}" ${sport === selectedCourseSport ? 'selected' : ''}>${SPORT[sport]}</option>`).join('')}</select></label>
          ${coached?.specialist && allowedSports.length > 1 ? `<label class="lineup-choice">Secondary sport <select name="secondary"><option value="">Single-sport course</option>${allowedSports.map(sport =>
            `<option value="${sport}">${SPORT[sport]}</option>`).join('')}</select></label>` : ''}
          <label class="lineup-choice">Target skill <select name="skill">${TECHNICAL_SKILLS.map(skill =>
            `<option value="${skill}">${skill[0].toUpperCase() + skill.slice(1)}</option>`).join('')}</select></label>
          ${coached?.specialist && allowedSports.length > 1 ? `<label class="lineup-choice">Course outcome <select name="courseOutcome">
            <option value="">Sport drill</option><option value="transfer">Cross-sport application</option></select></label>` : ''}
        </div><ol class="course-calendar" aria-label="Earliest course weeks"></ol><p id="course-transfer-info" role="status"></p>
        <button type="submit">Enroll ${info.name}</button></form>` : '<p>Enrollment opens when three training weeks are available.</p>'}
      </section>`
    const application = player.transfer
    const applicationCard = application?.destination === athleteSport ? `<section class="coach-program" aria-labelledby="athlete-application-heading">
      <h5 id="athlete-application-heading">${DRILLS[application.destination][application.skill]} application</h5>
      <p>${SPORT[application.source]} to ${SPORT[application.destination]} · Earned in season ${application.earnedSeason}</p>
      <p>Equip in the passive slot for rank ${TRANSFER_LEVEL}. This athlete’s local drill is rank ${player.technical[application.destination][application.skill]}.</p>
      <small>Match evidence · ${SPORT[application.source]} season ${application.sourceProof[0]}, fixture ${application.sourceProof[1] + 1} · ${SPORT[application.destination]} season ${application.destinationProof[0]}, fixture ${application.destinationProof[1] + 1}</small>
      <div class="club-actions"><button type="button" data-transfer-equip aria-pressed="${application.equipped}"
        ${!editable || (!application.equipped && player.technical[application.destination][application.skill] >= TRANSFER_LEVEL) ? 'disabled' : ''}>${application.equipped ? 'Unequip' : 'Equip'} cross-sport application</button></div>
    </section>` : ''
    const fieldwork = fieldworkProgress(club)
    const fieldChoices = fieldworkOptions(club, athlete)
    const certified = SPORTS.filter(sport => club.coaching?.certifications?.[sport])
    const coachFieldPanel = coached?.specialist ? `<section class="coach-program" aria-labelledby="fieldwork-heading">
      <h4 id="fieldwork-heading">Coaching certifications</h4>
      ${certified.length ? `<ul class="coach-certifications">${certified.map(sport => {
        const badge = club.coaching!.certifications![sport]!
        return `<li><b>${SPORT[sport]}</b><small>Season ${badge.season} · ${profile(badge.athlete).name} · Rehearsals available</small></li>`
      }).join('')}</ul>` : ''}
      ${fieldwork ? `<div class="coach-active"><b>${profile(fieldwork.athlete).name} · ${SPORT[fieldwork.sport]} · ${fieldwork.fixtures.length}/${fieldwork.required} weeks credited</b>
        <p>${MATCH_FOCUSES[fieldwork.focus].instruction}</p>
        <p>${fieldwork.weeks.length ? `Upcoming eligible weeks · ${fieldwork.weeks.join(', ')}` : 'This season has no eligible fixture weeks left.'}</p>
        <small>Choose this match focus and have ${profile(fieldwork.athlete).name} perform the play. Only completed club fixtures award credit.</small>
        ${!club.pending ? '<div class="club-actions"><button type="button" data-cancel-fieldwork>End field assignment</button></div>' : ''}</div>`
        : fieldChoices.length ? `<p>Assign ${info.name} a coached play in two different fixture weeks to unlock rehearsals in that sport.</p>
        <form data-fieldwork><label class="lineup-choice">Field assignment <select name="focus">${fieldChoices.map(id => `<option value="${id}">${SPORT[MATCH_FOCUSES[id].sport]} · ${MATCH_FOCUSES[id].label}</option>`).join('')}</select></label>
        <button type="submit" class="top-action">Assign ${info.name}</button></form>`
        : club.pending ? '<p>Finish the current fixture to assign a coached play.</p>'
        : '<p>Choose a suitable starter in an uncertified sport with two fixture weeks left.</p>'}
      </section>` : ''
    const headline = fixture
      ? `${fixture.stage === 'regular' ? `Week ${fixture.week}` : competition(fixture)} · ${SPORT[fixture.sport]} vs ${fixture.rival}`
      : 'Season complete'
    const scout = fixture && scoutFixture(fixture, club, club.season, club.history.at(-1), club.pending?.start)
    const scoutTarget = fixture && scoutingTarget(fixture, club)
    const scoutChange = fixture && editable && recommendLineup(fixture, club)
    const series = finalSeries(club, club.season)
    const honors = athleteHonors([...club.history, club], athlete)
    const openingOffset = plan?.sport === 'hockey' ? plan.openingLine * 5 : 0
    const startingStamina = fixture && rotation && !club.pending ? rotation.starters
      .filter((_, slot) => fixture.sport !== 'hockey' || slot >= openingOffset && slot < openingOffset + 5 || slot === keeperSlot('hockey'))
      .map(id => ratings(clubAthlete(club, id), fixture.sport).stamina) : []
    const averageStamina = startingStamina.length
      ? Math.round(startingStamina.reduce((sum, stamina) => sum + stamina, 0) / startingStamina.length) : 0
    const tired = startingStamina.filter(stamina => stamina < 65).length

    const leaguePanel = standings ? `<section class="club-panel" id="club-league"><h3>League standings</h3>
      <p class="muted league-rule">Top two reach the final. Ties in the final favor the higher seed.</p>
      <div class="schedule-scroll"><table class="schedule league-table">
        <thead><tr><th scope="col">Rank</th><th scope="col">Club</th><th scope="col" title="Played">P</th>
        <th scope="col" title="Wins">W</th><th scope="col" title="Draws">D</th><th scope="col" title="Losses">L</th><th scope="col">Pts</th></tr></thead>
        <tbody>${standings.map((row, index) => `<tr class="${row.team === 'Comets' ? 'own-club' : ''}">
          <td>${index + 1}</td><th scope="row">${row.team}</th><td>${row.played}</td><td>${row.wins}</td>
          <td>${row.draws}</td><td>${row.losses}</td><td>${row.points}</td></tr>`).join('')}</tbody>
      </table></div>
      <p class="muted league-rule">Ranked by points, wins, head-to-head points, then preseason order.</p>
      ${club.league?.otherResults.length ? `<details class="other-fixtures"><summary>Around the league</summary><ul>${club.league.otherResults.map((score, index) => {
        const [home, away] = rivalPair(regular[index])
        return `<li>Week ${regular[index].week} · ${SPORT[regular[index].sport]} · ${home} ${score.join('–')} ${away}</li>`
      }).join('')}</ul></details>` : ''}
      </section>` : ''
    const rivalRows = rivalryRecords([...club.history, club]).map(row => {
      const rival = rivalDefenses(row.rival, club.league?.alternateDefenses)
      return `<tr><th scope="row">${row.rival}</th><td>${DEFENSE_NAMES[rival.basketball]}</td><td>${SHAPE_NAMES[rival.soccer]}</td>
        <td>${HOCKEY_STYLES[rival.hockey]}</td><td>${FOOTBALL_STYLES[rival.football]}</td>
        <td>${row.wins}–${row.draws}–${row.losses}</td></tr>`
    }).join('')
    const past = club.history.map((record, index) => {
      const { mode, results } = record
      const letters = results.map(([a, b]) => a > b ? 'W' : a === b ? 'D' : 'L').join('–')
      const trophies = cupTrophies(record).map(sport => SPORT[sport] + ' Cup')
      return `<li>Season ${index + 1} · ${mode === 'all' ? 'All four sports' : mode === 'both' ? 'Basketball &amp; soccer' : SPORT[mode]} · ${letters} · ${completed[index]}${trophies.length ? ' · ' + trophies.join(', ') : ''}</li>`
    }).join('')
    const protectedFixture = priority && games[priority.fixture]
    const protectedStamina = priority && Math.min(100, 100 - clubAthlete(club, priority.athlete).fatigue
      + (priority.fixture - club.results.length) * (RESTED_FIXTURE_RECOVERY + (club.calendar ? SAME_WEEK_RECOVERY : 0)))
    const priorityForm = fixture && (priority || later.length) ? `<div class="fixture-priority">
      ${priority && protectedFixture ? `<p><b>${profile(priority.athlete).name}</b> is protected for ${matchup(protectedFixture)} · Projected starting stamina ${protectedStamina}.</p>` : ''}
      ${rotation && rotation.rotation ? `<p>${profile(rotation.rotation.in).name} replaces ${profile(rotation.rotation.out).name} in the next lineup.</p>` : ''}
      ${editable && later.length ? `<form data-priority>
        <p class="muted">Protect one athlete for a later fixture this week. An eligible reserve covers earlier appearances.</p>
        <label class="lineup-choice">Athlete <select name="athlete">${active.map(entry =>
          `<option value="${entry.id}" ${entry.id === (priority?.athlete ?? athlete) ? 'selected' : ''}>${profile(entry.id).name}</option>`).join('')}</select></label>
        <label class="lineup-choice">Save for <select name="fixture">${later.map(({ game, index }) =>
          `<option value="${index}" ${priority?.fixture === index ? 'selected' : ''}>${matchup(game)}</option>`).join('')}</select></label>
        <button type="submit">Set fixture priority</button><p class="priority-error" role="status"></p>
      </form>` : ''}
      ${priority && editable ? '<button type="button" data-action="clear-priority">Clear priority</button>' : ''}
    </div>` : ''
    const awareness = awarenessProfile(player)
    const boostedAttribute = specialtyAttribute(player.specialty)
    const branch = player.branches[player.specialty]
    const sportSignature = (Object.keys(ADVANCED_SIGNATURES) as Signature[]).find(key =>
      SIGNATURES[key].specialty === player.specialty && signatureAvailable(key, athleteSport))!
    const sportPath = ADVANCED_SIGNATURES[sportSignature]!
    const advancedAbility = SIGNATURES[sportSignature]
    const mastery = player.mastery[player.specialty]
    const masteryReady = mastery >= BRANCH_MASTERY
    const preseason = inPreseason(club)
    const canSwitch = Boolean(branch && club.season > 1 && preseason)
    const canChoose = Boolean(editable && !branch && masteryReady)
    const pendingBranch = branchDraft?.id === athlete && branchDraft.specialty === player.specialty ? branchDraft.key : undefined
    const learnedAdvanced = player.learned[athleteSport].includes(sportSignature)
    const advancedEquipped = player.signature[athleteSport] === sportSignature
    const expert = expertSignatureFocus(player, athleteSport, sportSignature)
    const focused = player.expertFocus?.[athleteSport] === sportSignature
    const inSchedule = allowedSports.includes(athleteSport)
    const canStudyAdvanced = inSchedule && canLearnSignature(player, athleteSport, sportSignature)
    const canBookAdvanced = canStudyAdvanced && canTrain && canBookCamp(club, { kind: 'lesson', athlete, sport: athleteSport, signature: sportSignature })
    const campLesson = learnedAdvanced ? advancedEquipped ? 'Equipped in the signature slot' : 'Learned · Equip in Sport loadout'
      : !inSchedule ? 'Sport outside this season’s schedule'
      : canBookAdvanced ? 'Ready for a camp lesson'
      : canStudyAdvanced && availableClinic ? 'Available at the preseason clinic'
      : canStudyAdvanced ? editable ? 'Wait for an available camp session' : 'Camp reopens after the fixture'
      : `Requires ${ADVANCED_MASTERY} mastery, one branch and ${SIGNATURE_XP} sport XP (${player.xp[athleteSport]} earned)`
    const masteryBranch = `<section class="mastery-branch" aria-labelledby="specialization-branches">
        <h5 id="specialization-branches" tabindex="-1">Specialization branches</h5>
        <div class="branch-options">${MASTERY_BRANCHES[player.specialty].map(key => {
          const option = TECHNIQUES[key]
          const chosen = key === branch
          const status = chosen ? 'Current branch' : canSwitch ? 'Alternative · Preseason switch available' : branch ? 'Alternative · Change next preseason'
            : canChoose ? 'Available to choose' : masteryReady ? 'Available between fixtures' : `Unlocks at ${BRANCH_MASTERY} mastery`
          const move = sportPath.moves[key === sportPath.primary ? 0 : 1]
          return `<article class="branch-card" data-chosen="${chosen}">
            <header><small>${status}</small><h6>${option.label}</h6></header>
            <p>${option.detail}</p><p><b>${move}</b> · ${SPORT[athleteSport]} advanced move</p>
            <button type="button" data-try-branch="${key}" data-sport="${athleteSport}" data-branch-signature="${sportSignature}">Compare ${option.label}</button>
            ${canChoose || canSwitch && !chosen ? pendingBranch === key
              ? `<p>${canSwitch ? 'Keep mastered ranks and learned signatures. Passives from the old branch are cleared where they are no longer legal.' : 'Unlock this passive. The other branch opens for a later preseason switch.'}</p>
                <button type="button" data-confirm-branch="${key}">Confirm ${option.label}</button>
                <button type="button" data-cancel-branch>Cancel</button>`
              : `<button type="button" data-choose-branch="${key}">${canSwitch ? 'Switch to' : 'Choose'} ${option.label}</button>` : ''}
          </article>`
        }).join('')}</div>
      </section>`
    const focusChoices = fixture ? (Object.keys(MATCH_FOCUSES) as FocusId[]).filter(id => isFocusForSport(id, fixture.sport)) : []
    const selectedFocus = chosenFocus === '' || (chosenFocus && focusChoices.includes(chosenFocus)) ? chosenFocus
      : fieldwork?.available ? fieldwork.focus : focusChoices[0]
    const focusInfo = selectedFocus ? MATCH_FOCUSES[selectedFocus] : undefined
    const savedFocus = club.pending?.focus
    const focusPicker = editable ? `<div class="fixture-focus">
      <label for="fixture-focus">Match focus</label>
      <select id="fixture-focus"><option value="">No focus</option>
        ${focusChoices.map(id => `<option value="${id}" ${id === selectedFocus ? 'selected' : ''}>${MATCH_FOCUSES[id].label}</option>`).join('')}
      </select>
      ${focusInfo ? `<p>${focusInfo.instruction} The athlete earns ${FOCUS_XP} XP and one point in
        ${DRILLS[focusInfo.sport][focusInfo.skill].toLowerCase()} up to the skill cap when the fixture ends.</p>` : ''}
      ${fieldwork?.sport === fixture?.sport && fieldwork ? `<p>${fieldwork.available
        ? `Coaching assignment · ${profile(fieldwork.athlete).name} · ${selectedFocus === fieldwork.focus ? 'Eligible for credit' : 'Select the assigned focus to earn credit'}`
        : `Coaching assignment resumes when ${profile(fieldwork.athlete).name} can play in an eligible fixture week.`}</p>` : ''}
    </div>` : savedFocus ? `<p class="muted">${MATCH_FOCUSES[savedFocus.id].label}
      ${savedFocus.athlete ? ` · Completed by ${savedFocus.athlete}` : ''}</p>` : ''
    const athletePicker = `<label class="athlete-picker-label">Athlete
      <select data-athlete-picker>${active.map(entry => `<option value="${entry.id}" ${entry.id === athlete ? 'selected' : ''}>
        ${profile(entry.id).name}${prospectSeason(entry.id) ? ` · Class ${prospectSeason(entry.id)}` : ''}</option>`).join('')}</select></label>`
    const sportTabs = `<div class="career-sports" aria-label="Athlete sport" data-controller-row>${SPORTS.map(sport =>
      `<button type="button" data-athlete-sport="${sport}" aria-pressed="${sport === athleteSport}">${SPORT[sport]}</button>`).join('')}</div>`
    const record = athleteSeason(club, club.season, athlete)
    const advancedReward = branch ? sportPath.moves[branch === sportPath.primary ? 0 : 1] : advancedAbility.label
    const steps = [
      { level: 0, label: 'Specialty', reward: player.specialty },
      { level: SIGNATURE_MASTERY, label: 'Practiced', reward: 'Signature training' },
      { level: BRANCH_MASTERY, label: 'Mastered', reward: 'Choose one passive and its advanced move', detail: masteryBranch },
      { level: ADVANCED_MASTERY, label: 'Advanced', reward: advancedReward, detail: `<div class="mastery-lesson">
        <p><b>${advancedAbility.label}</b> · ${advancedAbility.slot} signature · ${campLesson}</p>
        <p>${advancedAbility.detail}</p>
        ${canBookAdvanced ? `<button type="button" class="top-action" data-learn-signature="${sportSignature}" data-sport="${athleteSport}">Learn ${advancedAbility.label.toLowerCase()} for ${SPORT[athleteSport]}</button>
          <small>1 camp session. Uses the same slot as any other signature.</small>` : ''}
        ${canStudyAdvanced && availableClinic ? `<button type="button" data-clinic="${sportSignature}" data-sport="${athleteSport}">Use clinic for ${advancedAbility.label.toLowerCase()}</button>` : ''}
        </div>` },
      { level: COMPLETE_MASTERY, label: 'Expert', reward: 'Flexible or focused signature', detail: `<div class="mastery-lesson">
        <p><b>Flexible</b> · Both advanced moves at their standard cost.</p>
        ${expert ? `<p><b>Focused</b> · ${expert.move} costs ${SIGNATURE_FOCUS_SAVING} less stamina. Gives up ${expert.other}.
          Requires rank 1 ${DRILLS[athleteSport][expert.skill].toLowerCase()} and the learned signature.</p>
          ${expert.available ? `<p><b>${focused ? 'Focused' : 'Flexible'}</b> ${advancedEquipped ? 'equipped' : 'when this signature is equipped'}.</p>
            <button type="button" data-compare-expert="${sportSignature}">Compare ${focused ? 'flexible' : 'focused'} signature</button>` : ''}
          ` : '<p>Choose a branch to see its focus drill and tradeoff.</p>'}
        </div>` },
    ]
    const upcoming = steps.find(step => (!branch && step.level === BRANCH_MASTERY) || mastery < step.level)
    const nextUnlock = upcoming && (mastery >= upcoming.level ? upcoming.reward : `Next at ${upcoming.level} · ${upcoming.reward}`)
    const stages = `<p class="mastery-next"><b>${mastery} / ${masteryCap(player.specialty)} mastery</b>
      <span>${nextUnlock ?? 'Full mastery'} </span></p>
      <ol class="job-path" aria-label="${player.specialty} mastery path">${steps.map(step =>
      `<li data-reached="${mastery >= step.level}" ${step === upcoming ? 'aria-current="step"' : ''}>
        <div class="mastery-step"><span class="mastery-node" aria-hidden="true">${mastery >= step.level ? '✓' : step.level}</span>
          <div><b>${step.label}</b><span>${step.reward}</span>
          <small>${step.level} mastery${mastery >= step.level ? ' · Reached' : ''}</small></div></div>
        ${step.detail ?? ''}</li>`).join('')}</ol>`
    const readiness = startingStamina.length
      ? `<p class="club-readiness"><b>Avg stamina ${averageStamina}</b> · ${tired} of ${startingStamina.length} starters below 65</p>` : ''
    const campBalance = fixture ? `<p class="camp-balance">Week ${fixture.week} camp · ${campLeft} of ${CAMP_SESSIONS} sessions left</p>` : ''
    const formText = ({ wins, draws, losses }: NonNullable<NonNullable<typeof scout>['form']>) => `${wins}W · ${draws}D · ${losses}L`
    const scoutRole = (player: RivalPlayer, slot = scout?.lineup?.findIndex(entry => player.rivalId === entry.rivalId) ?? -1) => {
      if (fixture?.sport === 'hockey' && slot >= 0 && slot < 10) return `Line ${slot < 5 ? 1 : 2} · ${player.role}`
      if (fixture?.sport === 'football') return `${slot < 11 ? 'Offense' : 'Defense'} · ${player.role}`
      return player.role
    }
    const rivalsForFixture = fixture && scout?.lineup ? scheduledRivalries(club, fixture, scout.lineup) : []
    const featuredId = club.pending?.start?.rivalry?.featured?.id ?? (!club.pending ? rivalsForFixture[0]?.id : undefined)
    const featured = rivalsForFixture.find(entry => entry.id === featuredId)
    const featuredPlayer = scout?.lineup?.find(entry => entry.rivalId === featuredId)
    const response = featured?.response && featured.response.to === featuredPlayer?.build?.technique ? featured.response : undefined
    const rivalBrief = featured && featuredPlayer ? `<article class="career-rival-card" aria-label="Returning athlete rival">
      <canvas data-rival-portrait="${featured.id}" data-name="${featured.name}" data-rival="${featured.club}" aria-hidden="true"></canvas>
      <div><small>${rivalPhase[featured.phase]} · ${rivalTitle[featured.reason]}</small>
        <h4>${featured.name} · #${featuredPlayer.number}</h4>
        <p>${scoutRole(featuredPlayer)} · ${featuredPlayer.specialty}
          ${featuredPlayer.build?.technique ? ` · ${TECHNIQUES[featuredPlayer.build.technique].label}` : ''}
          ${featuredPlayer.signature ? ` · ${SIGNATURES[featuredPlayer.signature].label}` : ''}</p>
        <p>Training rank ${featuredPlayer.training}${featured.camps ? ` · ${featured.camps} rivalry ${featured.camps === 1 ? 'session' : 'sessions'} earned` : ''}</p>
        ${response ? `<p class="rival-response"><b>Learned ${TECHNIQUES[response.to].label}</b> after ${profile(response.matchup.athlete).name}
          won the ${statName(response.matchup.stat).toLowerCase()} matchup in season ${response.season}, fixture ${response.fixture + 1}.</p>` : ''}
        <p>${rivalCounter(featured.sport, featured.reason, response?.to)}</p>
      </div></article>` : ''
    const personalRecords = club.athleteRivalries?.athletes.length ? `<details class="club-panel career-rival-history">
      <summary>Athlete rivalries</summary>
      <ul>${club.athleteRivalries.athletes.map(entry => `<li>
        <canvas data-rival-portrait="${entry.id}" data-name="${entry.name}" data-rival="${entry.club}" aria-hidden="true"></canvas>
        <div><b>${entry.name} · ${rivalTitle[entry.reason]}</b>
          <p>${entry.club} · ${SPORT[entry.sport]} · ${rivalPhase[entry.phase]}</p>
          <p>Rivalry began in season ${entry.first.season}, fixture ${entry.first.fixture + 1} · Comets ${entry.first.score.join('–')} ${entry.club}</p>
          <p>Comets record · ${entry.wins}W ${entry.draws}D ${entry.losses}L · Latest ${entry.last.score.join('–')} in season ${entry.last.season}, fixture ${entry.last.fixture + 1}</p>
          ${entry.response ? `<p><b>${TECHNIQUES[entry.response.from].label} → ${TECHNIQUES[entry.response.to].label}</b>
            after season ${entry.response.season}, fixture ${entry.response.fixture + 1}</p>` : ''}
          ${entry.meetings ? `<ol class="rival-meetings">${entry.meetings.slice(-3).reverse().map(meeting => `<li>
            <b>Season ${meeting.season} · Fixture ${meeting.fixture + 1} · ${meeting.score.join('–')}</b>
            ${meeting.matchups?.map(line => `<small>${profile(line.athlete).name} vs ${entry.name} · ${statName(line.stat)} · ${line.home}–${line.away}</small>`).join('') ?? ''}</li>`).join('')}</ol>`
            : entry.last.duel ? `<p>${statName(entry.last.duel.stat)} · ${profile(entry.last.duel.athlete).name} vs ${entry.name} · Won by ${entry.last.duel.winner === 0 ? profile(entry.last.duel.athlete).name : entry.name}</p>` : ''}</div>
      </li>`).join('')}</ul></details>` : ''
    const opposition = (players: RivalPlayer[]) => players.map(player => `<li><b>#${player.number} ${player.name}</b>
      <span>${scoutRole(player)} · ${player.specialty}${player.signature ? ` · ${SIGNATURES[player.signature].label}` : ''}</span></li>`).join('')
    const rivalPlayers = fixture && scout?.lineup && scout.threats ? `<div class="scout-lineup">
      <h5>Players to watch</h5>
      <div class="scout-threats">${scout.threats.map(player => `<article data-rival-id="${player.rivalId}">
        <canvas data-rival-portrait="${player.rivalId}" data-name="${player.name}" data-rival="${fixture.rival}" aria-hidden="true"></canvas>
        <div><b>${player.name}</b><small>${scoutRole(player)} · ${player.specialty}</small>
        ${player.signature ? `<span>${SIGNATURES[player.signature].label}</span>` : ''}
        ${player.training ? `<small>+${player.training} ${ATHLETIC_TRAITS[rivalTrainingTrait(player)].name}</small>` : ''}
        ${player.build ? `<small>PAS ${player.build.passing} · FIN ${player.build.finishing} · DEF ${player.build.defense} · AWR ${player.build.awareness}${player.build.keeping ? ` · GK ${player.build.keeping}` : ''}</small>${player.build.technique ? `<small>${TECHNIQUES[player.build.technique].label}</small>` : ''}` : ''}</div>
      </article>`).join('')}</div>
      ${scout.arrivals?.length || scout.changes?.length ? `<details class="scout-changes"><summary>Offseason roster changes</summary><ul>
        ${scout.arrivals?.map(player => `<li>${player.name} joined from the academy · ${scoutRole(player)} · ${player.specialty}</li>`).join('') ?? ''}
        ${scout.changes?.map(({ player, trained, previous }) => `<li>${player.name}${trained ? ` developed ${ATHLETIC_TRAITS[rivalTrainingTrait(player)].name.toLowerCase()} to rank ${player.training}` : ''}
          ${previous ? ` · From ${scoutRole(previous.player, previous.slot)} to ${scoutRole(player)}` : ''}</li>`).join('') ?? ''}
      </ul></details>` : ''}
      <details class="scout-roster"><summary>Opponent lineup · ${scout.lineup.length} athletes</summary><ul>${opposition(scout.lineup)}</ul></details>
    </div>` : ''
    const scoutSelection = fixture && scoutTarget && !club.pending ? `<div class="scout-response scout-selection">
      <b>Lineup preparation</b><p>${scoutTarget.reason}</p>
      ${scoutChange ? `<p><b>${profile(scoutChange.athlete).name}</b> for ${profile(scoutChange.current).name} · ${ROLES[fixture.sport][scoutChange.slot]}
        ${scoutChange.fromSlot >= 0 ? ` · Swap from ${ROLES[fixture.sport][scoutChange.fromSlot]}` : ' · Bring in from the bench'}</p>
        <button type="button" class="top-action" data-scout-athlete="${scoutChange.athlete}" data-scout-slot="${scoutChange.slot}">Apply lineup change${scoutChange.focus && scoutChange.focus !== selectedFocus ? ' and match focus' : ''}</button>`
        : `<p class="muted">${club.priority ? 'Your fixture rest priority is protected.' : 'No clear improvement over the current lineup for this matchup.'}</p>`}
      ${editable && scoutTarget.focus && scoutTarget.focus !== selectedFocus && scoutTarget.focus !== scout?.focus
        ? `<button type="button" class="top-action" data-scout-focus="${scoutTarget.focus}">Set focus · ${MATCH_FOCUSES[scoutTarget.focus].label}</button>` : ''}
    </div>` : ''
    const combinations = fixture && !club.pending ? teamCombinations(club, fixture) : []
    const benchSetup = editable && fixture && rotation
      ? renderRotation(club, fixture, rotation.starters, rotationOpen, rotationSlot, combinations) : ''
    const scouting = fixture && scout ? `<section class="rival-scouting-report" aria-labelledby="rival-scout-heading">
      <h4 id="rival-scout-heading">${fixture.rival} scouting report</h4>
      <p><b>${scout.label}</b> · ${scout.approach}</p>
      ${scout.personnel ? '<p class="muted">Personnel-aware tactics · Rivals choose their specialists for reachable defensive assignments and compare real shot or play estimates.</p>' : ''}
      ${scout.preparation ? `<div class="scout-response rematch-preparation"><b>Rematch preparation</b><p>${scout.preparation.evidence}</p><p>${scout.preparation.response}</p><small>Based on completed match statistics, not your current orders.</small></div>` : ''}
      ${scout.need ? `<p class="offseason-priority">Offseason priority · ${scout.need === 'attack' ? 'Chance creation and finishing' : scout.need === 'defense' ? 'Defensive cover' : 'Squad depth'}</p>` : ''}
      ${scout.changed ? `<p class="offseason-scout">${scout.priorForm && scout.priorForm.losses > scout.priorForm.wins ? 'After a losing league record last season, ' : ''}${fixture.rival} switched from “${scout.previousLabel}” to “${scout.baseLabel}”.</p>` : ''}
      <dl class="scouting-form">
        ${scout.form ? `<div><dt>This season’s league form</dt><dd>${formText(scout.form)}</dd></div>` : ''}
        ${scout.priorForm ? `<div><dt>Last season’s league form</dt><dd>${formText(scout.priorForm)}</dd></div>` : ''}
        ${scout.meeting ? `<div><dt>Last meeting · Season ${scout.meeting.season}</dt><dd>Comets ${scout.meeting.score.join('–')} ${fixture.rival}</dd></div>` : ''}
      </dl>
      <div class="scout-response"><b>Suggested response</b><p>${scout.response}</p>
        ${editable && scout.focus && scout.focus !== selectedFocus ? `<button type="button" class="top-action" data-scout-focus="${scout.focus}">Set focus · ${MATCH_FOCUSES[scout.focus].label}</button>` : ''}</div>
      ${scout.signature ? `<details class="scout-signature"><summary>Rival signature · ${SIGNATURES[scout.signature].label}</summary>
        <p>${SIGNATURES[scout.signature].detail}</p>
        ${scout.signatureResponse ? `<p>${scout.signatureResponse}</p>` : ''}</details>` : ''}
      ${scoutSelection}
      ${combinations.length ? `<details class="scout-combinations"><summary>Complementary team combinations</summary><p class="muted">Compare your current partnerships with legal lineup alternatives. Planning fit is a relative estimate of role suitability, not a match bonus or win probability.</p>${combinations.map(pair => `<div class="scout-response partnership-card"><b>${pair.title}</b><p class="muted">${pair.explanation}</p>
        <div class="partnership-pair"><div><small>Current · ${pair.score} fit</small><b>${pair.first.name} · ${pair.first.position}</b><span>${pair.first.specialty} · ${pair.first.build.stamina} STA · ${pair.orders[0]}</span><b>${pair.second.name} · ${pair.second.position}</b><span>${pair.second.specialty} · ${pair.second.build.stamina} STA · ${pair.orders[1]}</span></div>
        ${pair.plan ? `<div class="partnership-alternative"><small>Alternative · +${pair.plan.improvement} net fit</small><b>${pair.plan.first.name} · ${pair.plan.first.position}</b><span>${pair.plan.first.specialty} · ${pair.plan.first.build.stamina} STA</span><b>${pair.plan.second.name} · ${pair.plan.second.position}</b><span>${pair.plan.second.specialty} · ${pair.plan.second.build.stamina} STA</span><small>Other-position cost: ${pair.plan.displacedCost}</small></div>` : ''}</div>
        ${pair.plan && editable ? `<ul class="partnership-changes">${pair.plan.changes.map(change=>`<li>${change.position}: ${profile(change.outgoing).name} → ${profile(change.incoming).name}</li>`).join('')}</ul>${displacedDevelopmentGoals(club,fixture!.sport,pair.plan.lineup).length ? `<p class="development-tradeoff">Development trade-off: ${displacedDevelopmentGoals(club,fixture!.sport,pair.plan.lineup).map(id=>profile(id).name).join(', ')} would lose a compatible assignment.</p>` : ''}<button type="button" class="top-action" data-pair-plan="${pair.id}" data-pair-key="${pair.plan.key}">Apply partnership lineup</button>` : ''}
        ${editable && pair.focus && pair.focus !== selectedFocus ? `<button type="button" class="top-action" data-scout-focus="${pair.focus}">Set focus · ${MATCH_FOCUSES[pair.focus].label}</button>` : ''}</div>`).join('')}</details>` : ''}
      ${rivalPlayers}
    </section>` : ''
    const playbook = fixture && openingPlaybook(club, fixture.sport, club.pending?.start)
    const suggestion = editable && scout && scoutPlaybook(scout.preparedFixture)
    const playbookPanel = fixture && playbook ? `<details class="fixture-playbook" ${playbookOpen ? 'open' : ''}>
      <summary>Opening team system</summary>
      ${editable ? `<div class="playbook-choices">${(['attack', 'defense'] as const).map(side => {
        const options = Object.entries(PLAYBOOK_OPTIONS[fixture.sport][side])
        const label = fixture.sport === 'football' ? (side === 'attack' ? 'Opening formation' : 'Opening defensive scheme')
          : side === 'attack' ? 'Opening attack' : 'Opening defense'
        return `<label>${label} <select data-playbook="${side}">${options.map(([key, option]) =>
          `<option value="${key}" ${playbook[side] === key ? 'selected' : ''}>${option.name}</option>`).join('')}</select></label>
          <small>${options.find(([key]) => key === playbook[side])?.[1].detail ?? ''}</small>`
      }).join('')}</div>${suggestion && suggestion.attack !== playbook.attack ? `<p>${suggestion.detail}</p>
        <button type="button" data-scout-playbook="${suggestion.attack}">Apply scouting suggestion</button>` : ''}`
        : `<p>${(['attack', 'defense'] as const).map(side => Object.entries(PLAYBOOK_OPTIONS[fixture.sport][side])
          .find(([key]) => key === playbook[side])?.[1].name).join(' · ')}</p>`}
    </details>` : ''
    const prep = `<section class="club-panel fixture-spotlight">
      <h3>${club.pending ? 'Fixture in progress' : fixture ? 'Match preparation' : 'Season results'}</h3>
      ${fixture ? `<div class="fixture-crests">
        <div><canvas data-club-crest="Comets" width="60" height="60" aria-hidden="true"></canvas><b>Comets</b></div>
        <span>vs</span>
        <div><canvas data-club-crest="${fixture.rival}" width="60" height="60" aria-hidden="true"></canvas><b>${fixture.rival}</b></div>
      </div><p class="fixture-venue">${location(fixture)}</p>` : ''}
      ${rivalBrief}
      ${series ? seriesReport(series) : ''}
      ${outcome && outcome !== 'Finished' ? `<p class="league-outcome"><b>${outcome}</b>${rank ? ` · League rank ${rank}` : ''}</p>` : ''}
      ${thisSeasonCups.length ? `<p class="cup-titles">This season · ${thisSeasonCups.map(sport => SPORT[sport] + ' Cup').join(' · ')}</p>` : ''}
      ${fixture?.stage === 'cup' ? '<p class="muted">Win to lift the cup. A draw leaves it with the rival. League standings are separate.</p>' : ''}
      ${playbookPanel}${benchSetup}${focusPicker}
      ${fixture && editable && certified.includes(fixture.sport) ? '<div class="club-actions"><button type="button" data-action="rehearse">Rehearse upcoming fixture</button></div>' : ''}
      ${scouting ? `<details class="opponent-report" ${opponentReportOpen ? 'open' : ''}><summary>Scouting and lineup advice</summary>${scouting}</details>` : ''}
      </section>`
    const reportSeason = club.results.length ? club.season : club.season - 1
    const reportRecord = club.results.length ? club : club.history.at(-1)
    const reportIndex = (reportRecord?.results.length ?? 0) - 1
    const lastFixture = reportRecord && reportIndex >= 0 ? seasonSchedule(reportRecord, reportSeason)[reportIndex] : undefined
    const lastScore = reportRecord?.results[reportIndex]
    const recap = lastFixture && reportRecord ? recordedFixtureRecap(reportRecord, lastFixture.sport, reportIndex)
      .sort((a, b) => b.xp - a.xp || (b.stats?.length ?? 0) - (a.stats?.length ?? 0)) : []
    const fixtureReport = lastFixture && lastScore ? `<section class="club-panel latest-fixture" aria-labelledby="fixture-report-heading" data-sport="${lastFixture.sport}" data-report-season="${reportSeason}">
      <header><div><h3 id="fixture-report-heading" tabindex="-1">Latest fixture</h3>
        <p>Season ${reportSeason} · ${SPORT[lastFixture.sport]} · ${lastFixture.stage === 'regular' ? `Week ${lastFixture.week}` : lastFixture.stage === 'cup' ? 'Cup fixture' : 'Championship final'}</p></div>
        <strong>${lastScore[0] > lastScore[1] ? 'Won' : lastScore[0] === lastScore[1] ? 'Drew' : 'Lost'}</strong></header>
      <div class="fixture-report-score"><span><canvas data-club-crest="Comets" width="60" height="60" aria-hidden="true"></canvas>Comets</span>
        <b aria-label="${lastScore[0]} to ${lastScore[1]}">${lastScore.join('–')}</b>
        <span><canvas data-club-crest="${lastFixture.rival}" width="60" height="60" aria-hidden="true"></canvas>${lastFixture.rival}</span></div>
      ${recap.length ? renderFixtureRecap(lastFixture.sport, recap, fixtureReportOpen, 3) : '<p class="muted">Athlete detail is unavailable for this fixture.</p>'}
      </section>` : ''
    const seasonStats = `<section class="club-panel career-summary"><h3>Season form</h3>
      <dl class="season-scorecard"><div><dt>League rank</dt><dd>${rank || '—'}</dd></div><div><dt>League points</dt><dd>${wins * 3 + draws}</dd></div>
      <div><dt>Played</dt><dd>${club.results.length}</dd></div></dl>
      <p class="season-record">${wins} wins · ${draws} draws · ${losses} losses${titles ? ` · ${titles} league ${titles === 1 ? 'title' : 'titles'}` : ''}${cupTitles ? ` · ${cupTitles} ${cupTitles === 1 ? 'cup' : 'cups'}` : ''}</p>
      ${readiness}${campBalance}
      <div class="club-actions"><button type="button" data-club-section="schedule">View schedule</button>
        ${fixtureReport ? '<a href="#fixture-report-heading" data-club-section="schedule" data-open-fixture-report>Review latest fixture</a>' : ''}
        ${fixture && (program || fieldwork) ? '<button type="button" data-club-section="training" data-training-area="coaching">Review coaching plan</button>' : ''}
        ${inPreseason(club) ? '<button type="button" data-club-section="preseason">Plan preseason</button>' : ''}</div>
      </section>`
    const objectiveChoices = objectiveOptions(club)
    const objective = club.objective
    const progress = objectiveProgress(club)
    const objectivePanel = objectiveChoices.length || objective || availableClinic ? `<section class="club-panel season-objective">
      <h3>Season objective</h3>
      ${objectiveChoices.length ? `<label class="lineup-choice">Choose before opening day
        <select id="season-objective"><option value="">No objective selected</option>
          ${objectiveChoices.map(choice => `<option value="${choice.key}" ${objective && choice.key === objectiveKey(objective) ? 'selected' : ''}>${choice.title}</option>`).join('')}
        </select></label>` : ''}
      ${objective ? `<p>${objectiveGoal(objective)}</p><p><b>${objective.completedAt !== undefined
        ? `Completed in fixture ${objective.completedAt + 1}` : progress
          ? `${progress.done} / ${progress.total} ${progress.metric}` : fixture ? 'Awaiting a rematch win' : 'Objective unfinished'}</b></p>` : ''}
      ${objectiveChoices.length || objective ? '<small>Complete the objective to unlock one preseason signature clinic next season.</small>' : ''}
      ${availableClinic ? '<div class="club-actions"><button type="button" data-club-section="training" data-training-area="camp">Use earned preseason clinic</button></div>' : ''}</section>` : ''
    const starterSports = allowedSports.filter(sport => {
      const slot = club.lineups[sport].indexOf(athlete)
      return slot >= 0 && (sport !== 'hockey' || slot < 5 || slot === keeperSlot('hockey'))
    })
    const availableGoals = availableAthleteGoals(club, athlete)
    if (record.goal && !availableGoals.includes(record.goal.focus)) availableGoals.push(record.goal.focus)
    const goalOptions = availableGoals.map(focus =>
      `<option value="${focus}" ${focus === record.goal?.focus ? 'selected' : ''}>${isContributionGoal(focus) || parseStatGoal(focus) ? developmentGoalLabel(focus, SPORT) : focus === 'multi-sport' ? 'Multi-sport starter' : SPORT[focus as Sport] + ' specialist'}</option>`).join('')
    const performanceGoal = record.goal && parseStatGoal(record.goal.focus)
    const preseasonPanel = `<section class="club-panel preseason-panel" aria-labelledby="preseason-heading">
      <header class="preseason-heading"><canvas class="preseason-player-portrait" data-club-portrait="${athlete}" aria-hidden="true"></canvas>
        <div><h3 id="preseason-heading" tabindex="-1">Preseason roster planning</h3>
          <p>${info.name} · ${starterSports.length} starting assignments in this schedule</p></div>${athletePicker}</header>
      <div class="preseason-grid">${allowedSports.map(sport => {
        const slot = club.lineups[sport].indexOf(athlete)
        const reserve = sport === 'hockey' && slot >= 5 && slot < 10
        const jobGoal = roleStatGoal(player.specialty, sport)
        const goalMatch = performanceGoal && performanceGoal.sport === sport
        const canPlanGoal = availableGoals.includes(jobGoal)
        const advice = developmentPositionAdvice(club, athlete, goalMatch && record.goal ? record.goal.focus : jobGoal)
        return `<article ${goalMatch ? 'class="preseason-goal-sport"' : ''}><h4>${SPORT[sport]}</h4><b>${slot < 0 ? 'Available from the bench' : ROLES[sport][slot]}</b>
          <p>${slot < 0 ? 'Out of the lineup' : reserve ? 'Reserve line' : 'Starter'} · Skill ${athleteSportSkill(player, sport) + development(player, sport)}</p>
          <small>${games.filter(game => game.sport === sport).length} scheduled fixtures</small>
          ${goalMatch && record.goal ? `<p class="preseason-role-target">Goal · ${developmentGoalLabel(record.goal.focus, SPORT, true)}${advice && !advice.fits ? ` · Target positions: ${advice.roles.join(', ')}` : ' · Position aligned'}</p>`
            : canPlanGoal ? `<p class="preseason-role-target">${player.specialty} target · ${developmentGoalLabel(jobGoal, SPORT, true)}${advice && !advice.fits ? ` · Consider ${advice.roles.join(', ')}` : ''}</p>` : ''}</article>`
      }).join('')}</div>
      <div class="preseason-planning">
        <div><h4>Season development goal</h4><label class="lineup-choice">Development plan
          <select id="preseason-goal" ${preseason ? '' : 'disabled'}><option value="">No development goal</option>${goalOptions}</select>
        </label><p>Choose an appearance goal or a performance goal. New position-development goals count one qualifying fixture played in a compatible position.</p>
        ${renderDevelopmentPlan(club,athlete,SPORT,Boolean(editable))}
        ${record.goal?.focus === 'multi-sport' && starterSports.length < 2 ? '<p class="muted">Add a second starting assignment in Squad to support this goal.</p>' : ''}
        ${record.goal && record.goal.focus !== 'multi-sport' && !isContributionGoal(record.goal.focus) && !parseStatGoal(record.goal.focus) && !starterSports.includes(record.goal.focus as Sport)
          ? `<p class="muted">Plan appearances in ${SPORT[record.goal.focus as Sport]} to support this goal.</p>` : ''}</div>
        ${club.season > 1 && branch ? `<div><h4>Offseason branch</h4><p>Current branch · <b>${TECHNIQUES[branch].label}</b></p>
          <a href="#specialization-branches" data-club-section="athlete">Review specialization branches</a></div>` : ''}
      </div>
      <div class="club-actions"><button type="button" data-club-section="squad">Set starting lineup</button>
        <button type="button" data-club-section="recruitment">Scout prospects</button>
        <button type="button" data-club-section="overview">Back to overview</button></div>
      ${prospects.length ? `<h4 class="preseason-prospects">Prospect fit</h4><div class="preseason-grid">${prospects.map(prospect => {
        const best = [...allowedSports].sort((a, b) => baseSkill(prospect, b) - baseSkill(prospect, a))[0]
        const keeping = prospect.keeper && allowedSports.some(sport => keeperSlot(sport) >= 0)
        return `<article><canvas width="128" height="128" data-club-portrait="${prospect.id}" aria-hidden="true"></canvas>
          <h5>${prospect.name}</h5><p>${keeping ? 'Goalkeeper depth' : `${SPORT[best]} fit · Skill ${baseSkill(prospect, best)}`}</p>
          ${prospect.potential ? `<small>${SPORT[prospect.potential]} development potential</small>` : ''}
          ${prospect.technicalPotential?.filter(([sport]) => allowedSports.includes(sport)).map(([sport, skill]) =>
            `<small class="drill-aptitude">${SPORT[sport]} · ${DRILLS[sport][skill]} to rank ${PROSPECT_TECHNICAL_RANK}</small>`).join('') ?? ''}</article>`
      }).join('')}</div>` : ''}
    </section>`
    const content = (name: ClubSection, markup: string) => `<div class="career-view" id="club-view-${name}" role="region" data-club-view="${name}"
      aria-label="${CLUB_SECTIONS[name]}" ${name === section ? '' : 'hidden'}>${markup}</div>`
    container.innerHTML = `<div class="club-hub">
      <header class="club-hero career-banner" data-sport="${fixture?.sport ?? ''}">
        <canvas width="60" height="60" data-club-crest="Comets" aria-hidden="true"></canvas>
        <div><h2>Comets club</h2>
          <p class="club-match-title">Season ${club.season} · ${headline}${scout ? ` · ${scout.label}` : ''}</p>
        </div>
        <div class="club-actions">${fixture ? `<button class="primary" data-action="play">${club.pending ? 'Resume fixture' : 'Play fixture'}</button>`
          : '<button data-action="new">Start another season</button>'}</div>
      </header>
      ${clubNavigation(section)}
      <p class="club-status" role="status"></p>
      ${content('overview', `<div class="career-duo overview-deck">${prep}
        <div>${seasonStats}${objectivePanel}<div class="continue-athlete"><canvas data-club-portrait="${athlete}" aria-hidden="true"></canvas>
          <div><b>${info.name}</b><small>${player.specialty} · ${player.fatigue}% fatigue</small>
            <a href="#club-builds" data-club-section="athlete" data-open-builds>Compare builds</a></div>
          <button type="button" data-club-section="athlete">View athlete</button></div></div></div>`)}
      ${content('preseason', preseasonPanel)}
      ${content('squad', `<div class="career-duo">
        <section class="club-panel" id="club-lineup"><h3>Starting lineup</h3>
          <div class="career-sports" data-controller-row>${allowedSports.map(sport =>
            `<button type="button" data-lineup="${sport}" aria-pressed="${lineupSport === sport}">${SPORT[sport]}</button>`).join('')}</div>
          ${lineupSport === 'football' ? '<p class="muted league-rule">Each athlete plays both listed positions and shares one stamina pool.</p>'
            : lineupSport === 'hockey' ? '<p class="muted league-rule">The reserve line rests until you call a line change.</p>' : ''}
          <div class="lineup-options">${lineup}</div></section>
        <section class="club-panel" id="club-roster"><h3>Roster · ${active.length}</h3><div class="roster-list">${roster}</div>${alumniPanel}</section>
      </div>`)}
      ${content('athlete', `<section class="club-panel club-athlete-sheet" id="club-athlete">
        <header class="club-athlete-header">
          <canvas class="club-athlete-portrait" data-club-portrait="${athlete}" aria-hidden="true"></canvas>
          <div class="character-heading"><h3>${info.name}</h3>
            <p class="athlete-job"><canvas width="58" height="58" data-job-mark="${player.specialty}" aria-hidden="true"></canvas>${player.specialty}</p>
            ${prospectSeason(info.id) ? `<p class="muted">Season ${prospectSeason(info.id)} prospect class</p>` : ''}
            <p><b>Awareness ${awareness.natural + awareness.film + awareness.job}</b>${awareness.film ? ` (+${awareness.film} from film)` : ''}${awareness.job ? ' (+1 Tactician)' : ''} · ${player.fatigue}% fatigue</p>
            ${record.goal && record.progress ? `<p class="character-goal">Development goal · ${developmentGoalLabel(record.goal.focus, SPORT, true)}
              · ${Math.min(record.progress.count, record.progress.target)}/${record.progress.target} ${record.progress.count >= record.progress.target ? '· Complete' : ''}</p>` : ''}
          </div>${athletePicker}
        </header>
        ${sportTabs}
        <div class="career-duo athlete-content">
          <div class="job-column"><h4>Specialty mastery</h4>
            <label class="lineup-choice">Specialty <select data-specialty aria-label="Specialty for ${info.name}" ${editable ? '' : 'disabled'}>
              ${SPECIALTY_NAMES.map(key => {
                const available = canSpecialize(player, key)
                return `<option value="${key}" ${key === player.specialty ? 'selected' : ''} ${available ? '' : 'disabled'}>
                  ${key}${available ? '' : ` · requires ${specialtyRequirement(key)}`}</option>`
              }).join('')}</select></label>
            <p class="muted">${SPECIALTIES[player.specialty]}</p>
            ${stages}
            <ul class="mastery-list" aria-label="Specialty mastery">${SPECIALTY_NAMES.map(role => `<li>
              <b>${role}</b> <span>${specialtyRank(player.mastery[role])}</span>
              <progress aria-label="${role} mastery" value="${player.mastery[role]}" max="${masteryCap(role)}"></progress>
              <small>${player.mastery[role]}/${masteryCap(role)}${role === player.specialty ? ' · Active' : ''}
                ${player.branches[role] ? ` · ${TECHNIQUES[player.branches[role]!].label}` : !canSpecialize(player, role) ? ` · Requires ${specialtyRequirement(role)}` : ''}</small>
            </li>`).join('')}</ul>
            <h4>Athletic attributes</h4>
            <ul class="athlete-traits profile-traits" aria-label="Shared athletic attributes">${TRAITS.map(trait => {
              const job = Number(trait === boostedAttribute)
              const effective = identity.base[trait] + player.athletics[trait] + job
              return `<li><header><b>${ATHLETIC_TRAITS[trait].name}</b><strong>${effective}</strong></header>
                <div class="profile-track" aria-hidden="true"><i style="width:${identity.base[trait] * 20}%"></i>
                  <i style="width:${player.athletics[trait] * 20}%"></i><i style="width:${job * 20}%"></i></div>
                <small>${identity.base[trait]} base · ${player.athletics[trait]}/${MAX_TRAIT} trained${job ? ` · +1 ${player.specialty}` : ''}</small>
                <small>${ATHLETIC_TRAITS[trait].detail}</small></li>`
            }).join('')}<li><header><b>Awareness</b><strong>${awareness.natural + awareness.film + awareness.job}</strong></header>
              <small>${identity.base.awareness} base · +${awareness.film} film study${awareness.job ? ' · +1 Tactician' : ''}</small>
              <small>Reads play and helps break ties on close contests.</small></li></ul>
          </div>
          <div class="loadout-column"><h4>Sport loadout</h4>
            <ul class="sport-stats">${stats}</ul>
            ${applicationCard}
            <details class="build-study" id="club-builds" ${compareOpen ? 'open' : ''}>
              <summary>Compare athlete builds</summary>
              <div class="build-comparison-body">${compareOpen && buildDraft ? renderBuildComparison(club, buildDraft, SPORT, Boolean(editable)) : ''}</div>
            </details>
            ${reportHistory?.athlete === athlete ? backToReport : ''}
            ${renderAthleteSeason(club, athlete, SPORT, Boolean(editable), seasonLogOpen, 'club-athlete-season',
              reportHistory?.athlete === athlete ? reportHistory.season : undefined)}
            ${renderAthleteCareer(club, athlete, careerBookOpen)}
            ${honors.length ? `<details class="athlete-honors"><summary>Career honors (${honors.length})</summary>
              <ul>${honors.map(entry => `<li>Season ${entry.season} · ${SPORT[entry.sport]} · ${entry.honor} vs ${entry.rival}</li>`).join('')}</ul></details>` : ''}
          </div>
        </div>
      </section>`)}
      ${content('training', `<section class="club-panel training-page">
        <header><canvas width="128" height="128" data-club-portrait="${athlete}" aria-hidden="true"></canvas>
          <div><h3>Training camp</h3>${fixture ? `<p>${campLeft} of ${CAMP_SESSIONS} sessions left this week · Shared by the club</p>`
            : '<p>Training resumes next season.</p>'}</div>${athletePicker}</header>
        <div class="career-sports training-navigation" data-controller-row role="group" aria-label="Training activities">
          ${Object.entries(TRAINING_AREAS).map(([area, label]) => `<button type="button" data-training-area="${area}"
            aria-controls="training-${area}" aria-pressed="${area === trainingArea}">${label}</button>`).join('')}
        </div>
        <div data-training-panel="camp" id="training-camp" ${trainingArea === 'camp' ? '' : 'hidden'}>
        ${availableClinic ? '<p>Preseason clinic available. Choose an eligible signature lesson for one athlete before the opening fixture. The clinic uses no camp booking.</p>' : ''}
        <div class="career-duo"><div class="camp">
          <h4 id="camp-heading" tabindex="-1">Practice and recovery</h4>
          ${campLabels.length ? `<ul>${campLabels.map(label => `<li>${label}</li>`).join('')}</ul>` : ''}
          ${editable ? `<p class="muted">Sport practice adds 3 XP and 1 mastery in ${info.name}’s active specialty, up to its cap.</p>
          <div class="club-actions">${allowedSports.map(sport => `<button data-train="${sport}" ${campTraining(sport) ? '' : 'disabled'}>Train ${SPORT[sport]}</button>`).join('')}
          <button data-train="film" ${campTraining('film') && player.film < MAX_FILM_BONUS ? '' : 'disabled'}>Study film (+1 awareness)</button>
          <button data-train="recovery" ${campTraining('recovery') && player.fatigue > 0 ? '' : 'disabled'}>Recover (−${Math.min(RECOVERY_SESSION, player.fatigue)} fatigue)</button>
          ${TRAITS.map(trait => `<button data-train="${trait}" ${campTraining(trait) && player.athletics[trait] < MAX_TRAIT ? '' : 'disabled'}>Train ${ATHLETIC_TRAITS[trait].name}</button>`).join('')}</div>`
          : club.pending ? '<p>Finish the active fixture to resume training.</p>' : ''}
        </div><div class="training-skills"><h4>Sport skills and signatures</h4>${sportTabs}
          ${SPORTS.map(sport => `<div data-athlete-sport-panel="${sport}" ${sport === athleteSport ? '' : 'hidden'}>
            <p>${info.name} · ${player.xp[sport]} ${SPORT[sport]} XP</p>
            ${!allowedSports.includes(sport) ? '<p class="muted">This sport is outside the current season schedule.</p>' : ''}
            ${drillsFor(sport)}${signatureLessons(sport)}</div>`).join('')}
        </div></div></div>
        <div class="career-duo training-coaches" data-training-panel="coaching" id="training-coaching" ${trainingArea === 'coaching' ? '' : 'hidden'}>
          ${coachPanel}${coachFieldPanel}
        </div>
      </section>`)}
      ${content('recruitment', recruitment)}
      ${content('schedule', `<div class="career-duo">
        <section class="club-panel" id="club-calendar"><h3>Season calendar</h3>
          ${club.calendar === 'cup-fortnight-v1' ? '<p class="calendar-track">Cup fortnight · Two cup weeks after league play</p>' : ''}
          ${weekGames ? `<ol class="week-itinerary" aria-label="This week’s fixtures">${weekGames}</ol>` : ''}
          ${priorityForm}
          ${club.calendar ? `<p class="muted league-rule">Recover ${SAME_WEEK_RECOVERY} fatigue between fixtures and ${BETWEEN_WEEK_RECOVERY} between weeks. Athletes who sit out recover another ${RESTED_FIXTURE_RECOVERY}.</p>` : ''}
          <details class="full-calendar" ${!fixture ? 'open' : ''}><summary>Full season schedule</summary><div class="schedule-scroll">
          <table class="schedule fixture-schedule"><thead><tr><th scope="col">When</th><th scope="col">Sport</th><th scope="col">Rival</th><th scope="col">Result</th></tr></thead><tbody>${scheduleRows}</tbody></table>
          </div></details>
        </section>
        <div>${fixtureReport}${renderSeasonReview(club, reviewingSeason ?? club.season, reviewSeasonOpen)}${personalRecords}${leaguePanel}<details class="club-panel rival-records"><summary>Club rival records</summary>
          <div class="schedule-scroll"><table class="schedule"><thead><tr><th scope="col">Club</th>
            <th scope="col">Basketball defense</th><th scope="col">Soccer defense</th><th scope="col">Hockey defense</th><th scope="col">Football defense</th><th scope="col">W–D–L</th>
          </tr></thead><tbody>${rivalRows}</tbody></table></div></details>
          ${past ? `<details class="club-panel past-seasons"><summary>Past seasons</summary><ol>${past}</ol></details>` : ''}</div>
      </div>`)}
      ${saveControls(true)}
    </div>`
    paintClubHub(container)
    if (section === 'schedule') paintFixtureRecap(container)
    container.querySelector('.club-status')!.textContent = message
    const form = container.querySelector<HTMLFormElement>('[data-coach-enrollment]')
    if (form) refreshCoursePreview(form)
    for (const [selector, update] of [
      ['.academy-compare', (open: boolean) => academyCompareOpen = open],
      ['.latest-fixture .fixture-recap', (open: boolean) => fixtureReportOpen = open],
      ['#club-season-review', (open: boolean) => reviewSeasonOpen = open],
      ['#club-view-athlete .career-record-book', (open: boolean) => careerBookOpen = open],
    ] as const) {
      const details = container.querySelector<HTMLDetailsElement>(selector)
      details?.addEventListener('toggle', () => {
        if (details.isConnected) update(details.open)
      })
    }
    const seasonLog = container.querySelector<HTMLDetailsElement>('#club-athlete-season')!
    seasonLog.addEventListener('toggle', () => {
      if (seasonLog.isConnected) seasonLogOpen = seasonLog.open
    })
    const study = container.querySelector<HTMLDetailsElement>('#club-builds')!
    study.addEventListener('toggle', () => {
      if (!study.isConnected) return
      compareOpen = study.open
      if (compareOpen && !study.querySelector('.build-context')) refreshComparison()
    })
  }

  function refreshComparison(focus?: string) {
    const club = controller.getClub()
    const study = container.querySelector<HTMLDetailsElement>('#club-builds')
    if (!club || !study?.open) return
    buildDraft ??= startBuildDraft(club, athlete, athleteSport)
    study.querySelector('.build-comparison-body')!.innerHTML = renderBuildComparison(club, buildDraft, SPORT,
      Boolean(nextFixture(club) && !club.pending))
    if (focus) study.querySelector<HTMLElement>(`#${focus}`)?.focus()
  }

  function saveControls(hasSave: boolean) {
    return `<div class="club-actions save-controls">
      ${hasSave ? '<button data-action="export">Export save</button>' : ''}
      <label class="import-save">${hasSave ? 'Import and replace save' : 'Import save'}<input type="file" id="club-import" accept=".json,application/json"></label>
    </div>`
  }

  container.addEventListener('click', event => {
    const target = event.target as Element
    const destination = target.closest<HTMLElement>('[data-club-section]')
    if (destination && Object.hasOwn(CLUB_SECTIONS, destination.dataset.clubSection!)) {
      event.preventDefault()
      if (destination.dataset.trainingArea) showTrainingArea(destination.dataset.trainingArea as TrainingArea)
      showSection(destination.dataset.clubSection as ClubSection)
      if (destination.hasAttribute('data-open-builds')) {
        const study = container.querySelector<HTMLDetailsElement>('#club-builds')!
        study.open = true
        study.querySelector('summary')?.focus()
      } else if (destination.hasAttribute('data-open-fixture-report')) {
        const report = container.querySelector<HTMLDetailsElement>('.latest-fixture .fixture-recap')
        if (report) report.open = true
        container.querySelector<HTMLElement>('#fixture-report-heading')?.focus()
      } else if (destination.getAttribute('href') === '#specialization-branches') {
        container.querySelector<HTMLElement>('#specialization-branches')?.focus()
      } else if (destination.dataset.trainingArea) {
        container.querySelector<HTMLButtonElement>('.training-navigation button[aria-pressed="true"]')?.focus()
      } else if (section === 'preseason') {
        container.querySelector<HTMLElement>('#preseason-heading')?.focus()
      } else if (!destination.closest('.career-nav')) {
        container.querySelector<HTMLElement>('.career-nav [aria-current]')?.focus()
      }
      return
    }
    const selectedSport = target.closest<HTMLButtonElement>('[data-athlete-sport]')
    if (selectedSport) {
      athleteSport = selectedSport.dataset.athleteSport as Sport
      render()
      container.querySelector<HTMLButtonElement>(`[data-club-view="${section}"] [data-athlete-sport="${athleteSport}"]`)?.focus({ preventScroll: true })
      return
    }
    const button = target.closest<HTMLButtonElement>('button')
    if (!button || button.type === 'submit' && button.form?.matches('[data-priority], [data-coach-enrollment], [data-fieldwork]')) return
    const data = button.dataset
    if (data.reviewAthlete) {
      const club = controller.getClub()!
      const source = button.closest<HTMLElement>('.latest-fixture')
      if (!source) return
      reportHistory = { athlete: data.reviewAthlete, season: Number(source.dataset.reportSeason) }
      if (Object.hasOwn(club.alumni ?? {}, data.reviewAthlete)) {
        openAlumnus = data.reviewAthlete
        section = 'squad'
        render()
        container.querySelector<HTMLElement>('#alumni-season-history > summary')?.focus()
        return
      }
      athlete = data.reviewAthlete
      athleteSport = source.dataset.sport as Sport
      seasonLogOpen = true
      section = 'athlete'
      render()
      container.querySelector<HTMLElement>('#club-athlete-season > summary')?.focus()
      return
    }
    if (data.trainingArea && Object.hasOwn(TRAINING_AREAS, data.trainingArea)) {
      showTrainingArea(data.trainingArea as TrainingArea)
      return
    }
    if (data.chooseBranch || data.confirmBranch || 'cancelBranch' in data) {
      const club = controller.getClub()!
      const player = clubAthlete(club, athlete)
      const previousChoice = branchDraft?.key
      if (data.chooseBranch) branchDraft = { id: athlete, specialty: player.specialty, key: data.chooseBranch as Technique }
      else {
        if (data.confirmBranch && branchDraft?.id === athlete && branchDraft.specialty === player.specialty && data.confirmBranch === branchDraft.key) {
          try {
            const passive = TECHNIQUES[branchDraft.key].label
            if (player.branches[player.specialty]) {
              controller.update(respecializeBranch(club, athlete, branchDraft.key))
              message = `${profile(athlete).name} now uses the ${passive} branch.`
            } else {
              controller.chooseBranch(athlete, branchDraft.key)
              message = `${profile(athlete).name} can equip ${passive} in every sport.`
            }
            buildDraft = undefined
            compareOpen = false
          } catch (error) {
            message = error instanceof Error ? error.message : 'Could not choose this branch.'
          }
        }
        branchDraft = undefined
      }
      render()
      const selector = data.chooseBranch ? '[data-confirm-branch]' : 'cancelBranch' in data ? `[data-choose-branch="${previousChoice}"]` : '#specialization-branches'
      container.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true })
      return
    }
    if (data.compareExpert) {
      const club = controller.getClub()!
      const signature = data.compareExpert as Signature
      buildDraft = startBuildDraft(club, athlete, athleteSport)
      const focus = clubAthlete(club, athlete).expertFocus?.[athleteSport] !== signature
      buildDraft.loadout = { ...buildDraft.loadout, signature, focus }
      const examples = compareBuilds(club, athlete, athleteSport, buildDraft.slot, buildDraft.loadout).examples
      buildDraft.situation = Math.max(0, examples.findIndex(example => example.costs.length || example.added.length || example.removed.length))
      compareOpen = true
      render()
      container.querySelector<HTMLElement>('#club-builds summary')?.focus()
      return
    }
    if (data.tryBranch && data.branchSignature && data.sport) {
      buildDraft = branchBuildDraft(controller.getClub()!, athlete, data.sport as Sport, data.tryBranch as Technique, data.branchSignature as Signature)
      branchDraft = undefined
      compareOpen = true
      render()
      const summary = container.querySelector<HTMLElement>('#club-builds summary')
      summary?.focus({ preventScroll: true })
      summary?.scrollIntoView({ block: 'start' })
      return
    }
    if ('clearRotation' in data) {
      controller.update(planRotation(controller.getClub()!, undefined))
      render()
      container.querySelector<HTMLElement>('#sixth-player, #fixture-focus')?.focus({ preventScroll: true })
      return
    }
    if(data.developmentRole){
      try{
        const club=controller.getClub()!
        controller.update(applyDevelopmentRole(club,athlete,data.developmentRole))
        seasonLogOpen=true
        message=`${profile(athlete).name}'s development lineup updated.`
      }catch(error){
        message=error instanceof Error?error.message:'Could not apply the development lineup.'
      }
      render()
      const panel=container.querySelector<HTMLElement>(`[data-club-view="${section}"] .development-opportunities`)
      panel?.scrollIntoView({block:'nearest'})
      return
    }
    if (data.reviewSigning || 'cancelSigning' in data) {
      signingDraft = data.reviewSigning ? { incoming: data.reviewSigning } : undefined
      render()
      if (signingDraft) container.querySelector<HTMLElement>('#academy-departure')?.focus()
      else container.querySelector<HTMLElement>('[data-review-signing]')?.focus()
      return
    }
    if ('confirmSigning' in data && signingDraft?.departure) {
      const club = controller.getClub()!
      try {
        const { incoming, departure } = signingDraft
        controller.update(planSigning(club, incoming, departure).club)
        athlete = incoming
        section = 'athlete'
        compareOpen = false
        seasonLogOpen = false
        message = `${profile(incoming).name} joined. ${profile(departure).name} is in Alumni.`
        signingDraft = undefined
      } catch (error) {
        message = error instanceof Error ? error.message : 'Could not complete this signing.'
      }
      render()
      container.querySelector<HTMLElement>('#club-view-athlete [data-athlete-picker]')?.focus()
      return
    }
    if (data.scoutPlaybook) {
      const club = controller.getClub()!
      const fixture = nextFixture(club)
      if (!fixture || club.pending) return
      controller.update(setClubPlaybook(club, fixture.sport, { ...openingPlaybook(club, fixture.sport), attack: data.scoutPlaybook }))
      playbookOpen = true
      message = 'Opening system updated from the scouting report.'
      render()
      container.querySelector<HTMLElement>('.fixture-playbook summary')?.focus()
      return
    }
    if (data.courseAction) {
      try {
        const club = controller.getClub()!
        const trained = data.courseAction === 'train'
        const auto = data.courseAction === 'auto'
        const enabled = !club.coaching?.active?.autoBook
        const updated = trained ? runCourseSession(club) : auto ? setCourseAutoBooking(club, enabled) : cancelCourse(club)
        controller.update(updated)
        message = trained
          ? club.coaching?.active?.transfer && !updated.coaching?.active
            ? 'Cross-sport application earned. Equip it in the athlete’s destination sport loadout.'
            : 'Coached session completed.'
          : auto ? enabled ? 'Future course weeks will book automatically.' : 'Future course weeks now require manual booking.'
            : 'Course ended. Completed sessions still count.'
      } catch (error) {
        message = error instanceof Error ? error.message : 'Could not update course.'
      }
      render()
      container.querySelector<HTMLElement>(data.courseAction === 'auto' ? '[data-course-action="auto"]' : '#coach-heading')?.focus()
      return
    }
    if ('cancelFieldwork' in data) {
      controller.update(cancelFieldwork(controller.getClub()!))
      message = 'Field assignment ended.'
      render()
      container.querySelector<HTMLElement>('[data-fieldwork] select, #club-view-training [data-athlete-picker]')?.focus()
      return
    }
    if (data.pairPlan && data.pairKey) {
      try {
        const club = controller.getClub()!
        const fixture = nextFixture(club)
        if (!fixture) throw new Error('No upcoming fixture.')
        const pair = teamCombinations(club,fixture).find(candidate=>candidate.id===data.pairPlan)
        controller.update(applyPartnership(club,fixture,data.pairPlan,data.pairKey))
        message = `${pair?.title ?? 'Partnership'} lineup applied. Review the match focus before kickoff.`
      } catch (error) {
        message = error instanceof Error ? error.message : 'Could not apply the partnership lineup.'
      }
      render()
      const panel = container.querySelector<HTMLDetailsElement>('.scout-combinations')
      if (panel) { panel.open = true; panel.querySelector('summary')?.focus({preventScroll:true}) }
      panel?.scrollIntoView({block:'nearest'})
      return
    }
    if (data.scoutAthlete && data.scoutSlot !== undefined) {
      try {
        const club = controller.getClub()!
        const fixture = nextFixture(club)
        if (!fixture) throw new Error('No upcoming fixture.')
        const recommendation = recommendLineup(fixture, club)
        const next = applyScoutRecommendation(club, fixture, Number(data.scoutSlot), data.scoutAthlete)
        controller.update(next)
        if (recommendation?.focus) chosenFocus = recommendation.focus
        message = `${profile(data.scoutAthlete).name} selected for ${ROLES[fixture.sport][Number(data.scoutSlot)]}.`
      } catch (error) {
        message = error instanceof Error ? error.message : 'Could not apply the lineup recommendation.'
      }
      render()
      container.querySelector<HTMLElement>('#rival-scout-heading')?.scrollIntoView({ block: 'nearest' })
      return
    }
    if (data.scoutFocus) {
      const field = container.querySelector<HTMLSelectElement>('#fixture-focus')
      if (field && Array.from(field.options).some(option => option.value === data.scoutFocus)) {
        field.value = data.scoutFocus
        field.dispatchEvent(new Event('change', { bubbles: true }))
      }
      return
    }
    if (data.action === 'play' || data.action === 'rehearse') {
      const focus = container.querySelector<HTMLSelectElement>('#fixture-focus')?.value
      const launch = data.action === 'play' ? controller.start : controller.rehearse
      launch(focus ? focus as FocusId : undefined)
      return
    }
    message = ''
    if (data.trySignature && data.sport) {
      const club = controller.getClub()!
      buildDraft = startBuildDraft(club, athlete, data.sport as Sport)
      const signature = data.trySignature as Signature
      const current = buildDraft.loadout.signature
      buildDraft.loadout = { ...buildDraft.loadout, signature: current === signature ? null : signature, focus: undefined }
      if (signature === 'edge-work') buildDraft.slot = 2
      if (signature === 'front-control') buildDraft.slot = 2
      if (ADVANCED_SIGNATURES[signature]) {
        const comparison = compareBuilds(club, athlete, buildDraft.sport, buildDraft.slot, buildDraft.loadout)
        const example = comparison.examples.findIndex(entry => entry.added.length || entry.removed.length)
        if (example >= 0) buildDraft.situation = example
      }
      compareOpen = true
      render()
      const comparison = container.querySelector<HTMLElement>('#club-builds summary')
      comparison?.focus({ preventScroll: true })
      comparison?.scrollIntoView({ block: 'start' })
      return
    }
    if (buildDraft && (data.action === 'play-equipped-build' || data.action === 'play-trial-build')) {
      controller.practiceBuild(buildDraft, data.action === 'play-equipped-build')
      return
    }
    if ('transferEquip' in data) {
      try {
        const club = controller.getClub()!
        const player = clubAthlete(club, athlete)
        const equipping = !player.transfer?.equipped
        controller.update(setTransferEquipped(club, athlete, athleteSport, equipping))
        message = equipping ? 'Cross-sport application equipped.' : 'Cross-sport application unequipped.'
        buildDraft = undefined
        compareOpen = false
        render()
        container.querySelector<HTMLElement>('[data-transfer-equip]')?.focus({ preventScroll: true })
      } catch (error) {
        container.querySelector('.club-status')!.textContent = error instanceof Error ? error.message : 'Could not change application.'
      }
      return
    }
    if ((data.action === 'reset-build' || data.action === 'apply-build' || data.action === 'learn-trial-build') && buildDraft) {
      const club = controller.getClub()!
      const { id, sport, loadout } = buildDraft
      if (data.action !== 'reset-build') {
        try {
          if (!nextFixture(club) || club.pending) throw new Error('Complete this fixture or start a new season to equip a build.')
          const learning = data.action === 'learn-trial-build' && loadout.signature
          const prepared = learning ? learnSignature(club, id, sport, learning) : club
          const passive = loadout.transfer ? clubAthlete(prepared, id).equipped[sport] : loadout.passive
          const configured = equip(prepared, id, sport, passive)
          const applied = setTransferEquipped(configured, id, sport, Boolean(loadout.transfer))
          const equipped = equipSignature(applied, id, sport, loadout.signature)
          const previousFocus = clubAthlete(club, id).expertFocus?.[sport]
          controller.update(loadout.focus || previousFocus && previousFocus === loadout.signature
            ? setExpertFocus(equipped, id, sport, Boolean(loadout.focus)) : equipped)
          message = learning ? `${profile(id).name} learned and equipped ${SIGNATURES[learning].label} for ${SPORT[sport]}.`
            : `${profile(id).name} equipped the trial build for ${SPORT[sport]}.`
          render()
        } catch (error) {
          container.querySelector('.club-status')!.textContent = error instanceof Error ? error.message : 'Could not equip this build.'
        }
      } else {
        buildDraft = { ...buildDraft, loadout: equippedLoadout(clubAthlete(club, id), sport) }
      }
      refreshComparison('build-passive')
      return
    }
    if (data.season) {
      const mode = data.season as SeasonMode
      const current = controller.getClub()
      controller.update(current ? nextSeason(current, mode, 'cupFortnight' in data ? 'cup-fortnight-v1' : 'cups') : createClub(mode))
      reviewingSeason = undefined
      academyCompare = undefined
      athlete = 'reed'
      buildDraft = undefined
      compareOpen = false
      lineupSport = seasonSports(mode)[0]
      athleteSport = lineupSport
      section = 'overview'
      seasonLogOpen = false
      chosenFocus = undefined
      rotationSlot = 0
      choosingSeason = false
      signingDraft = undefined
      openAlumnus = undefined
    } else if (data.action === 'new' || data.action === 'cancel') {
      choosingSeason = data.action === 'new'
    } else if (data.action === 'export') {
      controller.exportSave()
      return
    } else if (data.athlete) {
      athlete = data.athlete
      section = 'athlete'
      compareOpen = false
      seasonLogOpen = false
      lastDrillSport = undefined
    } else if (data.lineup) {
      lineupSport = data.lineup as Sport
    } else if (data.recruit) {
      controller.recruit(data.recruit)
      athlete = data.recruit
      section = 'athlete'
      compareOpen = false
      seasonLogOpen = false
      message = `${profile(athlete).name} joined the club.`
    } else if ((data.learnSignature || data.clinic) && data.sport) {
      const key = (data.learnSignature || data.clinic) as Signature
      try {
        if (data.clinic) controller.update(learnSignature(controller.getClub()!, athlete, data.sport as Sport, key, true))
        else controller.learnSignature(athlete, data.sport as Sport, key)
      } catch (error) {
        container.querySelector('.club-status')!.textContent = error instanceof Error ? error.message : 'Could not book the lesson.'
        return
      }
      section = 'athlete'
      athleteSport = data.sport as Sport
      message = `${profile(athlete).name} learned ${SIGNATURES[key].label} for ${SPORT[data.sport as Sport]}.`
    } else if (data.drill && data.sport) {
      const sport = data.sport as Sport
      const skill = data.drill as TechnicalSkill
      controller.trainTechnical(athlete, sport, skill)
      lastDrillSport = sport
      message = `${profile(athlete).name} gained 1 ${DRILLS[sport][skill].toLowerCase()} and 1 ${SPORT[sport]} XP.`
    } else if (data.action === 'clear-priority') {
      controller.prioritize(athlete, null)
      message = 'Fixture priority cleared.'
    } else if (data.train) {
      const focus = data.train as TrainingFocus
      controller.train(athlete, focus)
      const name = profile(athlete).name
      message = focus === 'film' ? `${name} gained 1 awareness across sports.`
        : focus === 'recovery' ? `${name} finished recovery at ${clubAthlete(controller.getClub()!, athlete).fatigue}% fatigue.`
          : isAthleticTrait(focus) ? `${name} gained 1 ${ATHLETIC_TRAITS[focus].name.toLowerCase()} across sports.`
            : `${name} earned 3 ${SPORT[focus]} XP.`
    }
    render()
    if (data.train) container.querySelector<HTMLElement>('#camp-heading')?.focus()
    if (data.drill) container.querySelector<HTMLElement>(`[data-drills="${data.sport}"]`)?.focus()
    if (data.learnSignature || data.clinic) container.querySelector<HTMLSelectElement>(`[data-signature="${data.sport}"]`)?.focus()
    if (data.season) container.querySelector<HTMLButtonElement>('[data-action="play"]')?.focus()
    if (data.athlete || data.recruit) container.querySelector<HTMLSelectElement>('#club-athlete [data-athlete-picker]')?.focus()
    if (data.lineup) container.querySelector<HTMLButtonElement>(`[data-lineup="${lineupSport}"]`)?.focus()
  }, { signal })

  container.addEventListener('submit', event => {
    if (!(event.target instanceof HTMLFormElement)) return
    if (event.target.matches('[data-fieldwork]')) {
      event.preventDefault()
      const focus = new FormData(event.target).get('focus') as FocusId
      try {
        controller.update(startFieldwork(controller.getClub()!, athlete, focus))
        chosenFocus = undefined
        message = `${profile(athlete).name} accepted the field assignment.`
        render()
        container.querySelector<HTMLElement>('[data-cancel-fieldwork]')?.focus()
      } catch (error) {
        container.querySelector('.club-status')!.textContent = error instanceof Error ? error.message : 'Could not start field assignment.'
      }
      return
    }
    if (event.target.matches('[data-coach-enrollment]')) {
      event.preventDefault()
      const data = new FormData(event.target)
      try {
        const sport = data.get('sport') as Sport
        const skill = data.get('skill') as TechnicalSkill
        const secondary = (data.get('secondary') || undefined) as Sport | undefined
        controller.update(enrollCourse(controller.getClub()!, athlete, sport, skill, secondary, data.get('courseOutcome') === 'transfer'))
        message = `${profile(athlete).name} enrolled. Book each course session in Training.`
        render()
        container.querySelector<HTMLElement>('#coach-heading')?.focus()
      } catch (error) {
        container.querySelector('.club-status')!.textContent = error instanceof Error ? error.message : 'Could not enroll athlete.'
      }
      return
    }
    if (!event.target.matches('[data-priority]')) return
    event.preventDefault()
    const data = new FormData(event.target)
    try {
      controller.prioritize(String(data.get('athlete')), Number(data.get('fixture')))
      message = 'Fixture priority saved.'
    } catch (error) {
      event.target.querySelector('.priority-error')!.textContent = error instanceof Error ? error.message : 'Choose an athlete and fixture.'
      return
    }
    render()
    container.querySelector<HTMLButtonElement>('[data-priority] button')?.focus()
  }, { signal })

  container.addEventListener('change', async event => {
    const input = event.target as HTMLInputElement | HTMLSelectElement
    if (input.id === 'season-objective') {
      controller.update(chooseObjective(controller.getClub()!, input.value))
      render()
      container.querySelector<HTMLElement>('#season-objective')?.focus({ preventScroll: true })
      return
    }
    const courseForm = input.closest<HTMLFormElement>('[data-coach-enrollment]')
    if (courseForm) {
      refreshCoursePreview(courseForm)
      return
    }
    if (input.id === 'review-season') {
      reviewingSeason = Number(input.value)
      reviewSeasonOpen = true
      render()
      container.querySelector<HTMLElement>('#review-season')?.focus({ preventScroll: true })
      return
    }
    if (input.dataset.academySide === '0' || input.dataset.academySide === '1') {
      const indexed = [...container.querySelectorAll<HTMLSelectElement>('[data-academy-side]')]
      academyCompare = [indexed[0].value, indexed[1].value]
      academyCompareOpen = true
      render()
      container.querySelector<HTMLElement>(`[data-academy-side="${input.dataset.academySide}"]`)?.focus({ preventScroll: true })
      return
    }
    if (input.id === 'academy-departure' && signingDraft) {
      signingDraft = { ...signingDraft, departure: input.value || undefined }
      render()
      container.querySelector<HTMLElement>('#academy-departure')?.focus({ preventScroll: true })
      return
    }
    if (input.id === 'alumni-picker') {
      openAlumnus = input.value || undefined
      render()
      container.querySelector<HTMLElement>('#alumni-picker')?.focus({ preventScroll: true })
      return
    }
    if (input instanceof HTMLSelectElement && (input.dataset.playbook === 'attack' || input.dataset.playbook === 'defense')) {
      const club = controller.getClub()!
      const fixture = nextFixture(club)
      if (!fixture || club.pending) return
      const side = input.dataset.playbook
      controller.update(setClubPlaybook(club, fixture.sport, { ...openingPlaybook(club, fixture.sport), [side]: input.value }))
      playbookOpen = true
      render()
      container.querySelector<HTMLElement>(`[data-playbook="${side}"]`)?.focus({ preventScroll: true })
      return
    }
    if (input.closest('[data-priority]')) return
    if (input instanceof HTMLSelectElement && input.closest('.build-comparison-body') && buildDraft) {
      buildDraft = updateBuildDraft(controller.getClub()!, buildDraft, input)
      refreshComparison(input.id)
      return
    }
    if (input.closest('.fixture-rotation')) {
      const reserve = container.querySelector<HTMLSelectElement>('#sixth-player')?.value
      rotationSlot = Number(container.querySelector<HTMLSelectElement>('#rotation-slot')?.value ?? 0)
      const line = container.querySelector<HTMLSelectElement>('#opening-hockey-line')?.value
      controller.update(planRotation(controller.getClub()!, line === '1' ? 1 : reserve ? { reserve, slot: rotationSlot } : undefined))
      render()
      container.querySelector<HTMLElement>(`#${input.id}`)?.focus({ preventScroll: true })
      return
    }
    message = ''
    try {
      if (input instanceof HTMLInputElement && input.files?.[0]) {
        input.disabled = true
        await controller.importSave(input.files[0])
        if (signal.aborted) return
        athlete = 'reed'
        lineupSport = startingTab(controller.getClub())
        athleteSport = lineupSport
        section = 'overview'
        chosenFocus = undefined
        choosingSeason = false
        buildDraft = undefined
        compareOpen = false
        seasonLogOpen = false
        rotationSlot = 0
        signingDraft = undefined
        openAlumnus = undefined
        academyCompare = undefined
        reviewingSeason = undefined
        message = 'Club save loaded.'
      } else if (input.hasAttribute('data-athlete-picker')) {
        athlete = input.value
        compareOpen = false
        seasonLogOpen = false
        lastDrillSport = undefined
      } else if (input.id === 'preseason-goal') {
        const club = controller.getClub()!
        if (!inPreseason(club)) throw new Error('The opening fixture has begun.')
        controller.update(setDevelopmentGoal(club, athlete, input.value ? input.value as GoalFocus : null))
      } else if (input.id === 'development-goal') {
        seasonLogOpen = true
        controller.update(setDevelopmentGoal(controller.getClub()!, athlete, input.value ? input.value as GoalFocus : null))
      } else if (input.id === 'fixture-focus') {
        chosenFocus = input.value as FocusId | ''
      } else if (input.dataset.slot !== undefined) {
        controller.changeStarter(lineupSport, Number(input.dataset.slot), input.value)
      } else if (input.dataset.signature) {
        controller.equipSignature(athlete, input.dataset.signature as Sport, input.value ? input.value as Signature : null)
      } else if (input.dataset.ability) {
        controller.equip(athlete, input.dataset.ability as Sport, input.value ? input.value as Technique : null)
      } else if (input.dataset.specialty !== undefined) {
        controller.specialize(athlete, input.value as Specialty)
      }
    } catch (error) {
      message = input.id !== 'club-import' && error instanceof Error ? error.message
        : 'That change could not be applied. Check the save file or lineup.'
    }
    render()
    if (input.id === 'fixture-focus' || input.id === 'development-goal' || input.id === 'preseason-goal') container.querySelector<HTMLElement>(`#${input.id}`)?.focus()
    if (input.dataset.signature) container.querySelector<HTMLSelectElement>(`[data-signature="${input.dataset.signature}"]`)?.focus()
    if (input.dataset.ability) container.querySelector<HTMLSelectElement>(`[data-ability="${input.dataset.ability}"]`)?.focus()
    if (input.dataset.specialty !== undefined) container.querySelector<HTMLSelectElement>('[data-specialty]')?.focus()
    if (input.dataset.slot !== undefined) container.querySelector<HTMLSelectElement>(`[data-slot="${input.dataset.slot}"]`)?.focus()
    if (input.hasAttribute('data-athlete-picker')) {
      container.querySelector<HTMLSelectElement>(`[data-club-view="${section}"] [data-athlete-picker]`)?.focus()
    }
  }, { signal })
  render()
}
