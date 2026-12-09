import { mountVenueAtmosphere } from './venue-atmosphere.ts'
import { isVenueHost, VENUES } from './venue-profiles.ts'
import type { Team as VenueHost } from './league.ts'
import { drawClubCrest } from './club-crests.ts'
import { clubUniform } from './club-uniforms.ts'
import { placeJerseyTags, setMarkerDepth } from './match-marker-layout.ts'
import type { fixtureRecap } from './athlete-season.ts'
import { paintFixtureRecap, renderFixtureRecap } from './fixture-recap-view.ts'
import { drawAthletePortrait } from './athlete-identity.ts'
import { FOCUS_XP, MATCH_FOCUSES, type MatchFocus } from './match-focus.ts'
import {
  findAthlete, otherTeam, teamNames,
  type AthleteSnapshot, type BaseAssignment, type MatchSnapshot, type PlanCommand, type Plans, type Team, type TurnEvent,
} from './match.ts'
import { distance, type Point } from './math.ts'
import { CALL_PLAY_STAMINA } from './team-play.ts'
import { ACCELERATION_STAMINA, SECOND_EFFORT_STAMINA } from './athletics.ts'
import { SIGNATURES } from './athlete-abilities.ts'
import { situationCall } from './match-situations.ts'
import { eventAthlete, openingCast } from './broadcast-cast.ts'
import { TECHNIQUES } from './club.ts'
import type { LoggedTurn } from './club-fixture.ts'
import { trackMatch } from './playtest.ts'
import { playResolution } from './match-playback.ts'
import { playMatchSound, soundScene, unlockMatchSound } from './match-sound.ts'
import type { DefensiveScheme, Formation } from './football.ts'
import { athleteDirection, drawBasketballAthlete, type AthletePose } from './basketball-art.ts'
import { drawFieldAthlete } from './field-athlete-art.ts'
import { FULL_COURT } from './basketball.ts'
import { boundsOf, closeUp, inCamera, paintCameraMap, projectCamera, replaySubjects, type CameraFrame } from './match-camera.ts'

export interface SportView<S extends MatchSnapshot, C extends PlanCommand> {
  id: 'basketball' | 'soccer' | 'hockey' | 'football'
  turnName?: string
  trialAthlete?: string
  surfaceName: string
  intro: string
  width: number
  height: number
  turnLimit: number
  turns?(match: S): number
  fullCourt?(match: S): boolean
  create(seed: number, budget: 3 | 4): S
  practices?: { name: string; create(budget: 3 | 4): S; intro: string; steps: readonly PracticeStep[] }[]
  category?(command: C): string
  previewRoute?(match: S, command: C, plan: readonly C[]): { intended: readonly Point[]; path: readonly Point[]; blocked: boolean; stamina: number } | undefined
  limit(match: S): number
  legalCommands(match: S, id: string): C[]
  label(match: S, command: C): string
  stamina(match: S, command: C): number
  preview(match: S, command: C, plan: readonly C[]): string
  noOrders(athlete: AthleteSnapshot): string
  attackDirection?(match: S, team: Team): 1 | -1
  previewVia?(match: S, command: C, to: Point): Point | undefined
  previewLine?(match: S, command: C): { x: number; label: string } | undefined
  previewTarget(match: S, command: C, plan: readonly C[]): Point | undefined
  opponent(match: S, team: Team): C[]
  resolveTurn(match: S, plans: Plans<C>): { match: S; events: TurnEvent[] }
  draw(context: CanvasRenderingContext2D, match: S, host: VenueHost): void
  drawLive?(context: CanvasRenderingContext2D, match: S): void
  baseAssignment(match: S, athlete: string): BaseAssignment
  clockDetail(match: S, portrait: boolean, team: Team): string
  opponentDetail(match: S): string
  lineupDetail?(match: S, portrait: boolean, team: Team): string
  teamOrder?(match: S, team: Team): { command: C; label: string; hint: string } | undefined
  bench?(match: S, team: Team): {
    lines: { number: number; active: boolean; skaters: { name: string; role: string; stamina: number; ability?: string }[] }[]
    command?: C
    pending: boolean
    window?: string
  }
  teamTactics?: {
    enabled?(match: S): boolean
    attack: Record<string, { name: string; detail: string }>
    defense: Record<string, { name: string; detail: string }>
    current(match: S): { attack: string; defense: string }
    set(match: S, tactics: unknown): S
  }
  defensiveScheme?: {
    options: Record<DefensiveScheme, { name: string; detail: string }>
    current(match: S): DefensiveScheme | undefined
    set(match: S, scheme: unknown): S
    forecast?(match: S, plan: readonly C[]): readonly { label: string; base: string; planned: string }[]
  }
  formation?: {
    options: Record<Formation, { name: string; detail: string }>
    current(match: S): Formation | undefined
    set(match: S, formation: Formation): S
  }
}

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T
}

const scoreboard = element('scoreboard')
const possession = element('possession')
const markers = element('markers')
const impactLayer = element('match-impact')
const arena = impactLayer.parentElement!
const lineup = element('lineup')
const lineupDetail = element('lineup-detail')
const teamOrder = element<HTMLButtonElement>('team-order')
const budget = element('budget')
const orders = element('orders')
const actions = element('actions')
const commit = element<HTMLButtonElement>('commit')
const skipPlayback = element<HTMLButtonElement>('skip-playback')
const playbackSpeed = element<HTMLSelectElement>('playback-speed')
const note = element('commit-note')
const summary = element('summary')
const turns = element('turns')
const canvas = element<HTMLCanvasElement>('court-lines')
const context = canvas.getContext('2d')!
const matchLayout = arena.closest<HTMLElement>('.match-layout')!
const matchTools = element<HTMLDetailsElement>('match-tools')
const compactView = element<HTMLButtonElement>('compact-view')
const cameraFocus = element<HTMLButtonElement>('camera-focus')
const cameraMap = element<HTMLCanvasElement>('camera-map')
const matchupSelected = element('matchup-selected')
const matchupSupport = element('matchup-support')
const planJumps = element('plan-jumps')
const jumpSelected = element<HTMLButtonElement>('jump-selected')
const jumpBall = element<HTMLButtonElement>('jump-ball')
const athletePicker = element<HTMLSelectElement>('athlete-picker')
const toolsMenu = element('match-tools-menu')
const venueLabel = element('venue-name')
const venuePicker = element<HTMLSelectElement>('venue-picker')
let quickVenue: VenueHost = 'Comets'
let compact = false
const liveBar = document.querySelector<HTMLElement>('.broadcast-live')!
const practiceAnchor = document.createComment('practice')
const budgetAnchor = document.createComment('command limit')
const assignmentAnchor = document.createComment('assignments')
const defensePanel = element('quick-defense')
const defenseAnchor = document.createComment('opponent setup')
element('practice-tools').before(practiceAnchor)
element('budget-preset').before(budgetAnchor)
element('assignment-toggle').before(assignmentAnchor)
defensePanel.before(defenseAnchor)

interface PracticeStep {
  label: string
  athlete: string
  kind: string
  target?: string | number
}

export interface FixtureFeedback {
  milestones: readonly string[]
  focus?: MatchFocus
  reward?: string
  recap?: ReturnType<typeof fixtureRecap>
  fieldworkMet?: boolean
  honor?: 'cup' | 'championship'
}

export interface SeasonMatch<S extends MatchSnapshot, C extends PlanCommand> {
  match: S
  history: LoggedTurn[]
  venueHost: VenueHost
  entrance?: { stage:'regular'|'cup'|'final'; week:number; rival?:string; rivalId?:string }
  focus?: MatchFocus
  rehearsal?: { rewind(): void; canRewind(): boolean }
  fieldwork?: { athlete: string; met: boolean }
  reviewAthlete(id: string): void
  reviewFixture?(): void
  opponent(match: S, team: Team): C[]
  saveTurn(orders: readonly C[], match: S, formation: Formation | undefined, opponent: readonly C[],
    events: readonly TurnEvent[]): FixtureFeedback
}

export interface LocalMatch {
  exit(): void
}

export function mountGame<S extends MatchSnapshot, C extends PlanCommand>(
  sport: SportView<S, C>, signal: AbortSignal, season?: SeasonMatch<S, C>, local?: LocalMatch,
) {
  const hoops = sport.id === 'basketball'
  const handoff = element<HTMLDialogElement>('local-handoff')
  const ready = element<HTMLButtonElement>('local-ready')
  const planTitle = element('plan-title')
  planTitle.textContent = 'Your plan'
  matchLayout.classList.toggle('local-planning', Boolean(local))
  let planningTeam: Team = 0
  let localStage: 'first' | 'second' | 'review' = 'first'
  let firstOrders: readonly C[] = []
  let revealedOrders: string[][] = []
  const waiting = () => Boolean(local && (handoff.open || localStage === 'review'))
  if (local) {
    signal.addEventListener('abort', () => handoff.close(), { once: true })
    handoff.addEventListener('cancel', event => event.preventDefault(), { signal })
    ready.addEventListener('click', () => {
      handoff.close()
      render()
      lineup.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true })
    }, { signal })
    element('local-exit').addEventListener('click', local.exit, { signal })
  }
  const chooseVenue = !season && !sport.trialAthlete
  let venueHost = season?.venueHost ?? (chooseVenue ? quickVenue : 'Comets')
  element('venue-choice').hidden = !chooseVenue
  function labelVenue() {
    venueLabel.textContent = VENUES[venueHost].names[sport.id]
    arena.dataset.venue = venueHost
    arena.style.setProperty('--venue-shell', VENUES[venueHost].shell)
  }
  if (chooseVenue) {
    const entries = Object.entries(VENUES)
    venuePicker.replaceChildren(...entries.map(([host, venue]) =>
      new Option(venue.names[sport.id], host, false, venueHost === host)))
  }
  labelVenue()
  playbackSpeed.hidden = false
  matchTools.open = false
  const budgetPreset = element('budget-preset')

  const practice = element('practice-tools')
  const checklist = element('practice-checklist')
  const teamPlan = element<HTMLDetailsElement>('team-plan')
  const teamPlanCurrent = element('team-plan-current')
  teamPlan.open = false
  const formationPanel = element('formation-panel')
  const formationSelect = element<HTMLSelectElement>('formation-select')
  const formationDetail = element('formation-detail')
  const defensiveSchemePanel = element('football-defense-panel')
  const defensiveSchemeSelect = element<HTMLSelectElement>('football-defense')
  const defensiveSchemeDetail = element('football-defense-detail')
  const defenseForecast = element<HTMLDetailsElement>('football-defense-forecast')
  const defenseReads = element('football-defense-reads')
  defenseForecast.open = false
  defenseForecast.hidden = true
  const defensiveScheme = local ? undefined : sport.defensiveScheme
  const formation = local ? undefined : sport.formation
  defensiveSchemePanel.hidden = true
  const benchPanel = element<HTMLDetailsElement>('bench-panel')
  const benchLines = element('bench-lines')
  const benchCall = element<HTMLButtonElement>('bench-call')
  const benchStatus = element('bench-status')
  benchPanel.open = false
  benchPanel.hidden = !sport.bench
  const tacticsPanel = element('team-tactics')
  const attackShape = element<HTMLSelectElement>('team-attack')
  const defenseShape = element<HTMLSelectElement>('team-defense')
  const tacticsDetail = element('team-tactics-detail')
  const situationPanel = element('situation-call')
  const applySituation = element<HTMLButtonElement>('apply-situation')
  const assignmentToggle = element<HTMLButtonElement>('assignment-toggle')
  let showAssignments = false
  assignmentToggle.setAttribute('aria-pressed', 'false')
  assignmentToggle.addEventListener('click', () => {
    showAssignments = !showAssignments
    assignmentToggle.setAttribute('aria-pressed', String(showAssignments))
    renderBoard()
    renderPlan()
  }, { signal })
  let steps: readonly PracticeStep[] = []
  let coached = false
  let guidedMatch = false
  let feedback: FixtureFeedback = { milestones: [], focus: season?.focus, fieldworkMet: season?.fieldwork?.met }
  const focusPanel = element('match-focus')
  const fieldworkPanel = element('match-fieldwork')
  const rehearsalTools = element('rehearsal-tools')
  const rewindButton = element<HTMLButtonElement>('rehearsal-rewind')
  rehearsalTools.hidden = !season?.rehearsal
  rewindButton.addEventListener('click', () => {
    if (!playback) season?.rehearsal?.rewind()
  }, { signal })
  let guidedStep: PracticeStep | undefined
  const matchesStep = (order: C, step: PracticeStep) =>
    order.athlete === step.athlete && order.kind === step.kind && order.target === step.target
  const stepReady = (step: PracticeStep) => plan.some(order => matchesStep(order, step))
  const budgetInput = element<HTMLSelectElement>('budget-mode')
  const nextBudget = () => budgetInput.value === '4' ? 4 : 3
  const portrait = matchMedia('(max-width: 560px)')
  const isPortrait = () => sport.id !== 'basketball' && portrait.matches
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let playback: AbortController | undefined
  let impactTimer: number | undefined
  const atmosphere = mountVenueAtmosphere(arena,canvas,markers,motion,signal,()=>({sport:sport.id,host:venueHost,
    width:fullCourt()?FULL_COURT.width:sport.width,height:fullCourt()?FULL_COURT.length:sport.height,enabled:broadcastView()}))
  function dismissOverlays(event: Event) {
    if (!(event.target instanceof Element) || !event.target.closest('.venue-sequence-dismiss')) atmosphere.clearCard()
  }
  matchLayout.addEventListener('pointerdown', dismissOverlays, { signal, capture: true })
  matchLayout.addEventListener('keydown', dismissOverlays, { signal, capture: true })
  function clearImpact() {
    window.clearTimeout(impactTimer)
    atmosphere.clearReaction()
    impactLayer.replaceChildren()
    markers.querySelector('.mastery-flash')?.classList.remove('mastery-flash')
    delete arena.dataset.impact
    delete scoreboard.dataset.scored
  }

  function showImpact(event: TurnEvent, score: [number, number], audioSignal: AbortSignal, actor?: AthleteSnapshot) {
    const { kind, ability } = event
    if (kind !== 'score' && kind !== 'save' && kind !== 'turnover') {
      if (!ability) return false
      clearImpact()
      const badge = document.createElement('strong')
      badge.className = 'signature-impact'
      badge.textContent = SIGNATURES[ability.signature].label
      if (actor) {
        const name = document.createElement('small')
        name.textContent = actor.name
        badge.append(name)
      }
      impactLayer.append(badge)
      if (!motion.matches) markers.querySelector(`[data-athlete="${ability.athlete}"]`)?.classList.add('mastery-flash')
      arena.dataset.impact = 'signature'
      impactTimer = window.setTimeout(clearImpact, 800)
      return false
    }
    clearImpact()
    const badge = document.createElement('strong')
    const isHome = kind === 'score' && event.team === 0
    const points = kind === 'score' ? event.points : 0
    const labels = { basketball: points === 3 ? 'Three-pointer' : 'Bucket',
      soccer: 'Goal', hockey: 'Goal', football: points === 7 ? 'Touchdown' : points === 3 ? 'Field goal' : 'Safety' }
    badge.textContent = kind === 'score' ? `+${points} · ${labels[sport.id]}`
      : kind === 'save' ? 'Big save' : event.cue?.type === 'ball' && event.cue.action === 'interception'
        ? 'Intercepted' : 'Turnover'
    if (actor && (kind !== 'score' || actor.team === event.team)) {
      const name = document.createElement('small')
      name.textContent = `${actor.name} · ${actor.role}`
      badge.append(name)
    }
    impactLayer.append(badge)
    arena.dataset.impact = kind === 'score' && !isHome ? 'away' : kind
    if (kind === 'score') {
      renderScore(score)
      scoreboard.dataset.scored = isHome ? 'home' : 'away'
    }
    if (kind === 'score' || kind === 'save' || kind === 'turnover') {
      const team = kind === 'score' ? event.team : actor?.team
      atmosphere.react(kind, team !== undefined && teams[team] === venueHost, audioSignal)
    }
    playMatchSound(kind === 'score' ? 'score' : kind === 'save' ? 'save' : 'stop', sport.id, audioSignal, isHome)
    impactTimer = window.setTimeout(clearImpact, 950)
    return true
  }
  const planningControls = [teamOrder, compactView, cameraFocus, athletePicker, venuePicker, planJumps, markers, lineup,
    budgetPreset, practice, checklist, teamPlan, situationPanel, benchPanel, orders, assignmentToggle, actions, rewindButton]
  function endPlayback() {
    playback?.abort()
    playback = undefined
    skipPlayback.hidden = true
    matchLayout.classList.remove('broadcast-playing')
    liveBar.hidden = true
    commit.hidden = false
    for (const control of planningControls) control.inert = false
  }
  signal.addEventListener('abort', () => {
    endPlayback()
    clearImpact()
  }, { once: true })
  skipPlayback.addEventListener('click', () => playback?.abort(), { signal })
  motion.addEventListener('change', () => {
    if (motion.matches) playback?.abort()
  }, { signal })
  let match = season?.match ?? sport.create(2026, nextBudget())
  soundScene(sport.id)
  const tacticsPicker = local || sport.teamTactics?.enabled?.(match) === false ? undefined : sport.teamTactics
  let opponentPlanningBase: S | undefined
  const matchMode = local ? 'local match' : season ? 'club fixture' : sport.trialAthlete ? 'practice' : 'quick match'
  let track = trackMatch(sport.id, matchMode)
  const endTurn = () => sport.turns?.(match) ?? sport.turnLimit
  const fullCourt = () => sport.fullCourt?.(match) ?? false
  const broadcastView = () => !hoops || fullCourt()
  const object = sport.id === 'hockey' ? 'Puck' : 'Ball'
  function paintAthlete(canvas: HTMLCanvasElement, athlete: AthleteSnapshot,
    facing: number, pose: AthletePose, phase?: number) {
    if (sport.id === 'basketball') drawBasketballAthlete(canvas, athlete, facing, pose, phase, teams[1])
    else drawFieldAthlete(canvas, sport.id, athlete, facing, pose, phase, teams[1])
  }

  function renderPossession(holder: AthleteSnapshot, state: S = match) {
    possession.classList.toggle('away', holder.team === 1)
    const forward = sport.attackDirection?.(state, holder.team)
    const heading = fullCourt() ? holder.team === 0 ? '← ' : '→ '
      : forward === undefined ? '' : isPortrait() ? forward === 1 ? '↑ ' : '↓ ' : forward === 1 ? '→ ' : '← '
    possession.innerHTML = state.turn > endTurn() ? 'Match complete' : `${heading}${object} <strong>${teams[holder.team]} · ${holder.name}</strong>`
    if (broadcastView()) scoreboard.dataset.possession = String(holder.team)
  }
  let selected = selectPlayer()
  let plan: C[] = []
  let category: string | undefined
  let receiver: string | undefined
  let preview: C | undefined
  let focusView = false
  let focusSubject: 'selected' | 'ball' = 'selected'
  let camera: CameraFrame | undefined
  let venueSurface: HTMLCanvasElement | undefined
  let venueSurfaceSize = ''
  const categories = ['Drive', 'Move', 'Pass', 'Shoot', 'Support', 'Defend', 'Run', 'Kick', 'Routes', 'Protection', 'Coverage']
  const teams = teamNames(match)
  const visitorUniform = clubUniform(true, teams[1])
  matchLayout.style.setProperty('--visitor-kit', `rgb(${visitorUniform.cloth.join(' ')})`)
  matchLayout.style.setProperty('--visitor-trim', `rgb(${visitorUniform.trim.join(' ')})`)
  const restartButton = element<HTMLButtonElement>('restart')
  const turnName = sport.turnName ?? 'Turn'
  restartButton.hidden = Boolean(season)
  formationPanel.hidden = !formation
  if (formation) {
    formationSelect.replaceChildren(...Object.entries(formation.options).map(([id, option]) => new Option(option.name, id)))
    formationSelect.addEventListener('change', () => {
      if (!formation.current(match) || match.turn > endTurn() || steps.length) return
      match = formation.set(match, formationSelect.value as Formation)
      plan = plan.filter(order => sport.legalCommands(match, order.athlete).some(command =>
        command.kind === order.kind && command.target === order.target))
      preview = undefined
      render()
    }, { signal })
  }
  if (defensiveScheme) {
    defensiveSchemeSelect.replaceChildren(...Object.entries(defensiveScheme.options).map(([id, option]) => new Option(option.name, id)))
    defensiveSchemeSelect.addEventListener('change', () => {
      if (!defensiveScheme.current(match) || match.turn > endTurn() || steps.length || playback) return
      match = defensiveScheme.set(match, defensiveSchemeSelect.value)
      preview = undefined
      render()
    }, { signal })
  }
  tacticsPanel.hidden = !tacticsPicker
  if (tacticsPicker) {
    const sportName = { basketball: 'Basketball', soccer: 'Soccer', hockey: 'Hockey', football: 'Football' }[sport.id]
    tacticsPanel.setAttribute('aria-label', `${sportName} team shape`)
    attackShape.replaceChildren(...Object.entries(tacticsPicker.attack).map(([id, option]) => new Option(option.name, id)))
    defenseShape.replaceChildren(...Object.entries(tacticsPicker.defense).map(([id, option]) => new Option(option.name, id)))
  }
  function changeTactics() {
    if (!tacticsPicker || match.turn > endTurn() || steps.length || playback) return
    const choices = { attack: attackShape.value, defense: defenseShape.value }
    const original = opponentPlanningBase ?? match
    const starting = tacticsPicker.current(original)
    if (starting.attack === choices.attack && starting.defense === choices.defense) {
      opponentPlanningBase = undefined
      match = original
    } else {
      opponentPlanningBase = original
      match = tacticsPicker.set(original, choices)
    }
    render()
  }
  if (tacticsPicker) {
    attackShape.addEventListener('change', changeTactics, { signal })
    defenseShape.addEventListener('change', changeTactics, { signal })
  }
  function availableSituation() {
    if (local || sport.trialAthlete || playback || steps.length) return
    const call = situationCall(sport.id, match, endTurn())
    if (!call) return
    if (call.kind === 'shape' && tacticsPicker || call.kind === 'formation' && formation?.current(match)
      || call.kind === 'scheme' && defensiveScheme?.current(match)) return call
  }
  applySituation.addEventListener('click', () => {
    const call = availableSituation()
    if (!call) return
    if (call.kind === 'shape') {
      if (call.tactics.attack) attackShape.value = call.tactics.attack
      if (call.tactics.defense) defenseShape.value = call.tactics.defense
      changeTactics()
      attackShape.focus({ preventScroll: true })
    } else {
      const picker = call.kind === 'formation' ? formationSelect : defensiveSchemeSelect
      picker.value = call.kind === 'formation' ? call.formation : call.scheme
      picker.dispatchEvent(new Event('change'))
      picker.focus({ preventScroll: true })
    }
  }, { signal })
  commit.innerHTML = `${fullCourt() ? 'Resolve turn' : `Commit ${turnName.toLowerCase()}`} <span aria-hidden="true">→</span>`

  function selectPlayer(): string {
    if (sport.trialAthlete && match.athletes.some(player => player.id === sport.trialAthlete)) return sport.trialAthlete
    const holder = findAthlete(match.athletes, match.holder)
    return holder.team === planningTeam ? holder.id : match.athletes.find(player => player.team === planningTeam && player.role !== 'GK')!.id
  }

  function fullCourtFrame() {
    const width = Math.max(1, arena.clientWidth)
    const height = Math.max(1, arena.clientHeight)
    const aspect = FULL_COURT.length / FULL_COURT.width
    const roomy = width >= 850 && window.innerHeight >= 640
    const topPadding = roomy ? Math.min(37, height * .105) : Math.min(65, height * .135)
    const bottomPadding = roomy ? Math.min(16, height * .045) : Math.min(23, height * .055)
    const breadth = Math.min(width * .927, (height - topPadding - bottomPadding) * aspect)
    const across = breadth / width
    const down = breadth / aspect / height
    return { left: (1 - across) / 2, top: (1 - down + (topPadding - bottomPadding) / height) / 2, across, down }
  }

  function fieldFrame() {
    const width = Math.max(1, arena.clientWidth)
    const height = Math.max(1, arena.clientHeight)
    const turned = isPortrait()
    const across = turned ? sport.height : sport.width
    const down = turned ? sport.width : sport.height
    const margin = Math.min(turned ? 18 : 44, width * .055)
    const headroom = Math.min(turned ? 29 : 44, height * .105)
    const scale = Math.min((width - 2 * margin) / across, (height - headroom - 14) / down)
    const w = across * scale / width
    const h = down * scale / height
    return { x: (1 - w) / 2, y: (1 - h + (headroom - 14) / height) / 2, w, h, turned }
  }

  function overview(point: Point): Point {
    if (fullCourt()) {
      const frame = fullCourtFrame()
      return { x: frame.left + point.y / FULL_COURT.length * frame.across,
        y: frame.top + point.x / FULL_COURT.width * frame.down }
    }
    if (hoops) return { x: .085 + point.x / sport.width * .83, y: .193 + point.y / sport.height * .757 }
    const frame = fieldFrame()
    return frame.turned
      ? { x: frame.x + point.y / sport.height * frame.w, y: frame.y + (1 - point.x / sport.width) * frame.h }
      : { x: frame.x + point.x / sport.width * frame.w, y: frame.y + point.y / sport.height * frame.h }
  }

  function project(point: Point): Point {
    const position = overview(point)
    return camera ? projectCamera(position, camera) : position
  }

  function cameraBounds() {
    return boundsOf(overview({ x: 0, y: 0 }), overview({
      x: fullCourt() ? FULL_COURT.width : sport.width,
      y: fullCourt() ? FULL_COURT.length : sport.height,
    }))
  }

  function frameCamera(subjects: readonly Point[]) {
    const zoom = { basketball: 1.65, soccer: 1.76, hockey: 1.81, football: 1.87 }[sport.id]
    return closeUp(cameraBounds(), subjects.map(overview), zoom)
  }

  function planningFocus() {
    if (focusSubject === 'ball') return frameCamera([findAthlete(match.athletes, match.holder).position])
    const subject = findAthlete(match.athletes, selected).position
    const chosen = plan.find(order => order.athlete === selected)
    const target = receiver ? findAthlete(match.athletes, receiver).position
      : chosen ? sport.previewTarget(match, chosen, plan) : undefined
    return frameCamera(target ? [subject, target] : [subject])
  }

  function fieldTransform() {
    const frame = fieldFrame()
    if (frame.turned) {
      return new DOMMatrix([0, -canvas.height * frame.h / sport.width, canvas.width * frame.w / sport.height, 0,
        canvas.width * frame.x, canvas.height * (frame.y + frame.h)])
    }
    return new DOMMatrix([canvas.width * frame.w / sport.width, 0, 0, canvas.height * frame.h / sport.height,
      canvas.width * frame.x, canvas.height * frame.y])
  }

  function drawBoard(surface = match) {
    if (hoops && !fullCourt()) {
      context.setTransform(canvas.width * .83 / sport.width, 0, 0, canvas.height * .757 / sport.height,
        canvas.width * .085, canvas.height * .193)
      sport.draw(context, surface, venueHost)
    } else {
      const frame = fullCourt() ? fullCourtFrame() : undefined
      const base = frame
        ? new DOMMatrix([0, canvas.height * frame.down / FULL_COURT.width, canvas.width * frame.across / FULL_COURT.length,
          0, canvas.width * frame.left, canvas.height * frame.top])
        : fieldTransform()
      const transform = camera ? new DOMMatrix([camera.zoom, 0, 0, camera.zoom,
        camera.offset.x * canvas.width, camera.offset.y * canvas.height]).multiply(base) : base
      // The surface follows the same projection as markers. Orientation and resolution changes rebuild it.
      const size = [venueHost, arena.clientWidth, arena.clientHeight, canvas.width, canvas.height,
        transform.a, transform.b, transform.c, transform.d, transform.e, transform.f].join('/')
      if (!venueSurface || size !== venueSurfaceSize) {
        venueSurface = document.createElement('canvas')
        venueSurface.width = canvas.width
        venueSurface.height = canvas.height
        const venue = venueSurface.getContext('2d')!
        venue.setTransform(transform)
        sport.draw(venue, surface, venueHost)
        venueSurfaceSize = size
      }
      context.resetTransform()
      context.clearRect(0, 0, canvas.width, canvas.height)
      context.drawImage(venueSurface, 0, 0)
      context.setTransform(transform)
      sport.drawLive?.(context, surface)
    }
    context.strokeStyle = sport.id === 'soccer' || sport.id === 'football' ? '#e3fc9b'
      : sport.id === 'hockey' ? '#204e6a' : '#194f43'
    context.lineWidth = sport.id === 'basketball' ? 0.28 : 0.5
    if (showAssignments && !playback && match.turn <= endTurn()) {
      context.save()
      context.globalAlpha = 0.55
      context.setLineDash([0.35, 0.75])
      for (const athlete of match.athletes) {
        if (athlete.team !== planningTeam || plan.some(order => order.athlete === athlete.id)) continue
        const target = sport.baseAssignment(match, athlete.id).target
        if (!target) continue
        context.beginPath()
        context.moveTo(athlete.position.x, athlete.position.y)
        context.lineTo(target.x, target.y)
        context.stroke()
      }
      context.restore()
    }
    context.setLineDash([0.8, 0.55])
    const active = preview ?? plan.find(order => order.athlete === selected)
    const drawings = active
      ? plan.filter(order => order.athlete !== active.athlete).concat(active).filter(order =>
        order === active || order.athlete === active.target || order.target === active.athlete)
      : plan
    for (const command of drawings) {
      const from = findAthlete(match.athletes, command.athlete).position
      const route = sport.previewRoute?.(match, command, plan)
      const to = route?.path.at(-1) ?? sport.previewTarget(match, command, plan)
      if (!to) continue
      context.save()
      if (active && command !== active) context.globalAlpha = .64
      const line = sport.previewLine?.(match, command)
      if (line) {
        context.save()
        context.strokeStyle = '#fff4a7'
        context.lineWidth = .31
        context.setLineDash([1.5, .9])
        context.beginPath()
        context.moveTo(line.x, 0)
        context.lineTo(line.x, sport.height)
        context.stroke()
        context.restore()

        const position = project({ x: line.x, y: sport.height - 2 })
        context.save()
        context.resetTransform()
        const x = position.x * canvas.width
        const y = position.y * canvas.height
        context.font = '800 14px system-ui, sans-serif'
        const labelWidth = context.measureText(line.label).width + 12
        const left = Math.max(5, Math.min(canvas.width - labelWidth - 5, x - labelWidth / 2))
        context.fillStyle = '#243023'
        context.fillRect(left, y - 24, labelWidth, 21)
        context.fillStyle = '#fff4a7'
        context.fillText(line.label, left + 6, y - 9)
        context.restore()
      }
      const broadcast = broadcastView()
      const coverage = command.kind === 'track-pop' || command.kind === 'tag-roll' || command.kind === 'mark-runner'
      const color = route?.blocked ? '#842f49' : coverage ? '#682549' : fullCourt() ? '#225d83'
        : sport.id === 'hockey' ? '#365bb3' : sport.id === 'football' ? '#92502e' : '#075559'
      if (route) {
        context.lineWidth = .22
        context.beginPath()
        context.moveTo(from.x, from.y)
        for (const point of route.intended.slice(1)) context.lineTo(point.x, point.y)
        if (broadcast) {
          context.strokeStyle = '#fff5db'
          context.lineWidth = coverage ? .7 : .54
          context.stroke()
          context.strokeStyle = color
          context.lineWidth = coverage ? .36 : .25
        } else {
          context.strokeStyle = '#fff3ce'
        }
        context.stroke()
        context.setLineDash([])
      }
      const paintRoute = () => {
        if (broadcast) {
          context.strokeStyle = '#fff5db'
          context.lineWidth = coverage ? .9 : .68
          context.stroke()
          context.strokeStyle = color
          context.lineWidth = coverage ? .45 : .34
        } else if (route) {
          context.strokeStyle = route.blocked ? '#a13333' : '#004e55'
          context.lineWidth = .39
        }
        context.stroke()
      }
      context.beginPath()
      context.moveTo(from.x, from.y)
      const via = sport.previewVia?.(match, command, to)
      for (const point of route?.path.slice(1) ?? (via ? [via, to] : [to])) context.lineTo(point.x, point.y)
      if (!hoops && typeof command.target !== 'string' && !via && !['shoot', 'field-goal', 'punt'].includes(command.kind)) context.setLineDash([])
      paintRoute()
      context.setLineDash([])
      const turn = via ?? (route ? to : undefined)
      if (turn || command.kind === 'shoot') {
        const spot = turn ?? to
        context.beginPath()
        context.arc(spot.x, spot.y, coverage || via || command.kind === 'shoot' ? 1.15 : .8, 0, Math.PI * 2)
        paintRoute()
      }
      const tail = via ?? from
      if (tail.x !== to.x || tail.y !== to.y) {
        const bearing = Math.atan2(to.y - tail.y, to.x - tail.x)
        const size = broadcast ? 1.65 : sport.id === 'basketball' ? 1 : 1.8
        context.beginPath()
        context.moveTo(to.x - Math.cos(bearing - .48) * size, to.y - Math.sin(bearing - .48) * size)
        context.lineTo(to.x, to.y)
        context.lineTo(to.x - Math.cos(bearing + .48) * size, to.y - Math.sin(bearing + .48) * size)
        paintRoute()
      }
      context.restore()
    }
    context.setLineDash([])
    element('projection-context').hidden = !preview && !plan.length
  }

  function renderScore(score = match.score) {
    const [home, away] = score
    if (broadcastView()) scoreboard.dataset.possession = String(findAthlete(match.athletes, match.holder).team)
    else delete scoreboard.dataset.possession
    const clock = (match.turn > endTurn())
      ? `<strong>Final</strong>${home === away ? 'Draw' : `${teams[home > away ? 0 : 1]} win`}`
      : `<strong>${turnName} ${match.turn} / ${endTurn()}</strong>${sport.clockDetail(match, isPortrait(), planningTeam)}`
    const badge = (team: Team) => broadcastView()
      ? `<span class="team-badge" aria-hidden="true"><canvas width="60" height="60"></canvas></span>` : ''
    scoreboard.innerHTML = `
      <div class="team-score home">
        ${badge(0)}<div class="team-name"><b>${teams[0]}</b><small>${local ? 'Player 1' : 'You'}</small></div><strong class="points">${home}</strong>
      </div>
      <div class="turn-clock">${clock}</div>
      <div class="team-score away">
        <strong class="points">${away}</strong><div class="team-name"><b>${teams[1]}</b><small>${local ? 'Player 2' : sport.opponentDetail(match)}</small></div>${badge(1)}
      </div>`
    scoreboard.querySelectorAll<HTMLCanvasElement>('.team-badge canvas').forEach((canvas, index) => drawClubCrest(canvas, teams[index]))
  }

  const jumpTo = (subject: typeof focusSubject) => {
    if (playback || !broadcastView() || match.turn > endTurn()) return
    focusSubject = subject
    focusView = true
    renderBoard()
    arena.scrollIntoView({ block: 'center', behavior: 'instant' })
    cameraFocus.focus({ preventScroll: true })
  }
  jumpSelected.addEventListener('click', () => jumpTo('selected'), { signal })
  jumpBall.addEventListener('click', () => jumpTo('ball'), { signal })
  jumpBall.textContent = object
  cameraFocus.addEventListener('click', () => {
    focusView = !focusView
    focusSubject = 'selected'
    renderBoard()
  }, { signal })
  compactView.addEventListener('click', () => {
    compact = !compact
    renderBoard()
  }, { signal })
  athletePicker.addEventListener('change', () => {
    if (!athletePicker.value) return
    selectAthleteById(athletePicker.value)
  }, { signal })

  venuePicker.addEventListener('change', () => {
    if (!chooseVenue || playback || !isVenueHost(venuePicker.value)) return
    atmosphere.clear()
    venueHost = quickVenue = venuePicker.value
    labelVenue()
    renderBoard()
  }, { signal })

  toolsMenu.addEventListener('change', () => {
    if (!matchTools.open) return
    matchTools.open = false
    matchTools.querySelector('summary')?.focus({ preventScroll: true })
  }, { signal })

  function renderMatchup(broadcast: boolean) {
    const bounds = cameraBounds()
    const left = Math.floor(bounds.left * arena.clientWidth) - 23
    const right = Math.floor((1 - bounds.right) * arena.clientWidth) - 23
    const show = broadcast && !camera && arena.clientWidth >= 940 && match.turn <= endTurn()
    matchupSelected.hidden = !show || left < 133
    matchupSupport.hidden = !show || right < 133
    if (matchupSelected.hidden && matchupSupport.hidden) return

    const player = findAthlete(match.athletes, selected)
    const chosen = plan.find(order => order.athlete === player.id)
    const target = chosen ? sport.previewTarget(match, chosen, plan) ?? player.position : player.position
    const closest = (candidates: AthleteSnapshot[]) => candidates.sort((a, b) =>
      distance(a.position, target) - distance(b.position, target))[0]
    const defender = closest(match.athletes.filter(other => other.team !== player.team))
    const support = closest(match.athletes.filter(other => other.team === player.team && other.id !== player.id && other.role !== 'GK'))
    const card = (subject: AthleteSnapshot | undefined) => subject
      ? `<div><b>${subject.name}</b><small>${subject.role} · ${subject.stamina} STA</small></div>` : ''
    matchupSelected.style.width = `${Math.min(left, 184)}px`
    matchupSelected.innerHTML = `<h3>Selected matchup</h3>${card(player)}
      <span>${chosen ? 'Closest to the order target' : 'Nearest opponent'}</span>${card(defender)}`
    matchupSupport.style.width = `${Math.min(right, 184)}px`
    const assignment = support && plan.find(order => order.athlete === support.id)
    matchupSupport.innerHTML = `<h3>Nearby teammate</h3>${card(support)}
      ${support ? `<span>${assignment ? sport.label(match, assignment) : sport.baseAssignment(match, support.id).label}</span>` : ''}`
  }

  function renderBoard(replayCamera?: CameraFrame) {
    if (playback) return
    const broadcast = broadcastView()
    camera = broadcast ? replayCamera ?? (focusView ? planningFocus() : undefined) : undefined
    if (camera && camera.zoom > 1) arena.dataset.camera = replayCamera ? 'replay' : 'focus'
    else delete arena.dataset.camera
    cameraFocus.hidden = !broadcast || match.turn > endTurn()
    cameraFocus.setAttribute('aria-pressed', String(focusView))
    cameraMap.hidden = !camera || Boolean(replayCamera)
    planJumps.hidden = !broadcast || match.turn > endTurn()
    renderMatchup(broadcast)
    const inset = { x: 12 / Math.max(1, arena.clientWidth), y: 12 / Math.max(1, arena.clientHeight) }
    const visibleInView = (position: Point) => !camera || Boolean(replayCamera) || camera.zoom === 1 || inCamera(position, inset)
    document.body.classList.toggle('full-court', fullCourt())
    document.body.classList.toggle('tactical-broadcast', broadcast)
    compactView.hidden = !broadcast
    compactView.setAttribute('aria-pressed', String(compact))
    arena.classList.toggle('compact-athletes', compact && broadcast)
    if (broadcast) {
      const width = arena.clientWidth
      const height = arena.clientHeight
      const unit = fullCourt() ? fullCourtFrame().across * width / FULL_COURT.length
        : fieldFrame().w * width / (isPortrait() ? sport.height : sport.width)
      const heightPerUnit = { basketball: 7.4, soccer: 8.1, hockey: 6.5, football: 6.5 }[sport.id]
      const cap = { basketball: 76, soccer: 58, hockey: 59, football: 46 }[sport.id]
      const sprite = Math.max(28, Math.min(cap * 1.3, Math.min(cap, heightPerUnit * unit) * (camera?.zoom ?? 1)))
      arena.style.setProperty('--sprite-height', `${sprite}px`)
      athletePicker.replaceChildren(...([0, 1] as const).map(team => {
        const group = document.createElement('optgroup')
        group.label = teams[team]
        group.append(...match.athletes.filter(athlete => athlete.team === team).map(athlete =>
          new Option(`${athlete.number} · ${athlete.name} · ${athlete.role}`, athlete.id, false, selected === athlete.id)))
        return group
      }))
    }
    if (broadcast && matchTools.hidden) {
      toolsMenu.append(practice, defensePanel, budgetPreset)
      matchTools.hidden = false
    } else if (!broadcast && !matchTools.hidden) {
      practiceAnchor.after(practice)
      budgetAnchor.after(budgetPreset)
      assignmentAnchor.after(assignmentToggle)
      defenseAnchor.after(defensePanel)
      matchTools.open = false
      matchTools.hidden = true
    }
    if (broadcast && assignmentToggle.parentElement !== toolsMenu) toolsMenu.append(assignmentToggle)
    if (hoops) element('court-title').textContent = fullCourt() ? 'Full court' : 'Half court'
    const holder = findAthlete(match.athletes, match.holder)
    renderPossession(holder)
    if (camera && !cameraMap.hidden) {
      paintCameraMap(cameraMap, cameraBounds(), camera, match.athletes.map(athlete => ({
        position: overview(athlete.position), team: athlete.team,
        selected: athlete.id === selected, holder: athlete.id === holder.id,
      })), arena.clientWidth / Math.max(1, arena.clientHeight))
    }
    markers.innerHTML = match.athletes.map(athlete => {
      const ownsBall = athlete.id === holder.id && !(match.turn > endTurn())
      const queued = plan.some(command => command.athlete === athlete.id)
      const base = showAssignments && athlete.team === planningTeam && !queued && match.turn <= endTurn()
        ? `, ${sport.baseAssignment(match, athlete.id).label}` : ''
      const description = `${teams[athlete.team]} ${athlete.name}, number ${athlete.number}${ownsBall ? `, has the ${object.toLowerCase()}` : ''}${queued ? ', command queued' : ''}${base}`
      const position = project(athlete.position)
      const towards = athlete.team !== holder.team ? holder.position : hoops
        ? { x: FULL_COURT.width / 2, y: athlete.team === 0 ? 0 : FULL_COURT.length }
        : { x: sport.attackDirection?.(match, athlete.team) === -1 ? 0 : sport.width, y: sport.height / 2 }
      const direction = broadcast ? athleteDirection(position, project(towards)) : 0
      const facing = project(athlete.position).x > project(holder.position).x ? 'left' : 'right'
      return `<button type="button" class="marker ${athlete.team ? 'away' : 'home'} ${queued ? 'queued' : ''}"
        style="left:${position.x * 100}%;top:${position.y * 100}%"${visibleInView(position) ? '' : ' hidden'}
        aria-label="${description}" title="${description}" aria-pressed="${selected === athlete.id}" data-athlete="${athlete.id}" data-facing="${facing}" data-direction="${direction}"${ownsBall ? ' data-carrier="true"' : ''}>
        <span class="ground-marker" aria-hidden="true"></span><canvas class="${hoops ? 'hooper' : 'field-athlete'}" aria-hidden="true"></canvas>${broadcast ? '' : `<span class="jersey-tag" aria-hidden="true">${athlete.number}</span>`}${ownsBall ? '<i class="ball" aria-hidden="true"></i>' : ''}
      </button>`
    }).join('')
    const passTargets = new Set(broadcast && !hoops && category === 'Pass' && !steps.length ? availableCommands().flatMap(order =>
      sport.category?.(order) === 'Pass' && typeof order.target === 'string' ? [order.target] : []) : [])
    const marks = match.athletes.map(athlete => {
      const marker = markers.querySelector<HTMLButtonElement>(`[data-athlete="${athlete.id}"]`)!
      if (marker.hidden) return undefined
      const pose = broadcast && athlete.id === holder.id ? 'dribble' : broadcast && athlete.team !== holder.team ? 'guard' : 'ready'
      paintAthlete(marker.querySelector('canvas')!, athlete, Number(marker.dataset.direction), pose)
      const position = project(athlete.position)
      if (!broadcast) return undefined
      setMarkerDepth(marker, position)
      const passTarget = passTargets.has(athlete.id)
      const named = athlete.id === selected || athlete.id === holder.id || passTarget && athlete.id === receiver
      const tag = passTarget ? document.createElement('button') : document.createElement('span')
      tag.className = `surface-jersey ${athlete.team ? 'away' : 'home'}${named ? ' named' : ''}${passTarget ? ' receiver-tag' : ''}`
      tag.dataset.tagFor = athlete.id
      if (tag instanceof HTMLButtonElement) {
        tag.type = 'button'
        tag.dataset.passTarget = athlete.id
        tag.setAttribute('aria-pressed', String(receiver === athlete.id))
        tag.setAttribute('aria-label', `View passes to ${athlete.name}`)
        tag.title = `View passes to ${athlete.name}`
      } else {
        tag.setAttribute('aria-hidden', 'true')
        tag.title = marker.title
      }
      tag.textContent = named ? `${athlete.number} ${athlete.name}` : athlete.number
      tag.style.left = `${position.x * 100}%`
      tag.style.top = `${position.y * 100}%`
      markers.append(tag)
      const priority = athlete.id === selected ? 4 : athlete.id === holder.id ? 3
        : passTarget ? 2 : plan.some(order => order.athlete === athlete.id) ? 1 : 0
      return { tag, position, priority }
    }).filter(mark => mark !== undefined)
    if (broadcast) placeJerseyTags(marks, arena.clientWidth, arena.clientHeight)
    if (!steps.length && match.turn <= endTurn() && (hoops || category && category !== 'All')) {
      const options = visibleCommands()
      const used: Point[] = []
      markers.insertAdjacentHTML('beforeend', options.map((order, index) => {
        if (typeof order.target === 'string' && passTargets.has(order.target)) return ''
        const lane = order.kind === 'drive' && order.target
        const pass = order.kind === 'pass' || order.kind === 'lead'
        const shot = order.kind === 'shoot'
        if (hoops && !lane && !pass && !shot) return ''
        const target = sport.previewTarget(match, order, plan)
        if (!target) return ''
        const position = project(target)
        if (!visibleInView(position)) return ''
        const across = arena.clientWidth
        const down = arena.clientHeight
        if (!hoops && used.some(point => Math.hypot((point.x - position.x) * across, (point.y - position.y) * down) < 28)) return ''
        used.push(position)
        const blocked = sport.previewRoute?.(match, order, plan)?.blocked
        const marker = lane ? String(lane).slice(0, 1).toUpperCase() : shot ? '◎' : '↗'
        return `<button type="button" class="court-choice ${blocked ? 'blocked' : ''}" data-command="${index}"
          aria-label="Queue ${sport.label(match, order)} on court" title="${sport.label(match, order)}"
          style="left:${position.x * 100}%;top:${position.y * 100}%">${marker}</button>`
      }).join(''))
    }
    renderLineup(match.athletes, match)
    const onBench = match.turn <= endTurn() && !steps.length && !waiting() ? sport.teamOrder?.(match, planningTeam) : undefined
    teamOrder.hidden = !onBench
    if (onBench) {
      const active = plan.find(order => order.athlete === onBench.command.athlete)
      const queued = active?.kind === onBench.command.kind
      teamOrder.setAttribute('aria-pressed', String(queued))
      teamOrder.disabled = !active && plan.length >= sport.limit(match)
      teamOrder.textContent = queued ? onBench.command.kind === 'cancel-substitute' ? 'Cancellation queued'
        : ['substitute', 'schedule-substitute'].includes(onBench.command.kind) ? 'Substitution queued' : 'Line change queued' : onBench.label
      teamOrder.title = onBench.hint
    }
    if (sport.bench) renderBench()
    drawBoard()
  }

  function renderBench() {
    const bench = sport.bench?.(match, planningTeam)
    benchPanel.hidden = !bench || Boolean(steps.length)
    if (!bench || benchPanel.hidden) return
    const lines = bench.lines.map(line => {
      const section = document.createElement('section')
      const heading = document.createElement('h3')
      const average = Math.round(line.skaters.reduce((total, player) => total + player.stamina, 0) / line.skaters.length)
      heading.textContent = `Line ${line.number} · ${line.active ? 'On ice' : 'Bench'} · ${average} STA`
      const skaters = document.createElement('ul')
      for (const skater of line.skaters) {
        const row = document.createElement('li')
        const name = document.createElement('span')
        const stamina = document.createElement('strong')
        name.textContent = `${skater.role} ${skater.name}`
        if (skater.ability) {
          const ability = document.createElement('small')
          ability.textContent = skater.ability
          name.append(ability)
        }
        stamina.textContent = `${Math.round(skater.stamina)}%`
        stamina.setAttribute('aria-label', `${stamina.textContent} stamina`)
        row.append(name, stamina)
        skaters.append(row)
      }
      section.append(heading, skaters)
      return section
    })
    benchLines.replaceChildren(...lines)
    const active = plan.find(order => order.athlete === bench.command?.athlete)
    const queued = Boolean(active && active.kind === bench.command?.kind)
    benchCall.hidden = !bench.command
    benchCall.disabled = !active && plan.length >= sport.limit(match)
    benchCall.setAttribute('aria-pressed', String(queued))
    benchCall.textContent = queued ? (bench.pending ? 'Cancellation queued' : 'Line change order queued')
      : bench.pending ? 'Cancel scheduled change' : 'Schedule line change'
    const status = match.turn > endTurn() ? 'Match complete.'
      : local ? 'Call the reserve line from the lineup strip. The change needs the opponent to finish with the puck.'
      : bench.pending ? 'Line change scheduled. It will happen after a turn the opponent finishes with the puck, or at intermission.'
      : 'A scheduled change uses one command now and waits for the opponent to finish a turn with the puck, or for intermission.'
    const advice = [bench.window, status].filter(Boolean).join(' ')
    if (benchStatus.textContent !== advice) benchStatus.textContent = advice
  }

  function renderLineup(athletes: readonly AthleteSnapshot[], state: S) {
    lineup.setAttribute('aria-label', `${teams[planningTeam]} lineup`)
    lineup.innerHTML = athletes.filter(athlete => athlete.team === planningTeam).map(athlete =>
      `<button type="button" data-athlete="${athlete.id}" aria-pressed="${selected === athlete.id}"
         aria-label="${athlete.name}, ${athlete.stamina} stamina">
        <span class="player-line"><span>${sport.id !== 'basketball' ? athlete.role : athlete.number}</span><b>${athlete.name}</b></span>
        <span class="stamina-bar" aria-hidden="true"><i class="${athlete.stamina < 40 ? 'low' : ''}" style="width:${athlete.stamina}%"></i></span>
      </button>`).join('')
    lineupDetail.textContent = sport.lineupDetail?.(state, isPortrait(), planningTeam) ?? ''
    element('team-strip').hidden = !lineupDetail.textContent
  }

  function availableCommands(): C[] {
    const athlete = findAthlete(match.athletes, selected)
    if (athlete.team !== planningTeam || waiting() || match.turn > endTurn()) return []
    if (plan.length >= sport.limit(match) && !plan.some(command => command.athlete === selected)) return []
    const commands = sport.legalCommands(match, selected)
    // Both hockey players use the same immediate line-change order in local matches.
    return local && sport.id === 'hockey' ? commands.filter(order => order.kind !== 'schedule-change' && order.kind !== 'cancel-change') : commands
  }

  function visibleCommands() {
    const all = availableCommands()
    if (!sport.category || steps.length || !hoops && (!category || category === 'All')) return all
    const automatic = ['Drive', 'Support', 'Shoot', 'Pass', 'Defend'].find(group =>
      all.some(command => sport.category!(command) === group))
    const activeCategory = all.some(command => sport.category!(command) === category) ? category : automatic
    if (!hoops && !activeCategory) return all
    return all.filter(command => sport.category!(command) === activeCategory
      && (!receiver || activeCategory !== 'Pass' || command.target === receiver))
  }

  function renderLocalReveal() {
    return `<div class="local-reveal" role="region" aria-label="Revealed orders">${revealedOrders.map((orders, team) =>
      `<section><h3>${teams[team]}</h3>${orders.length ? `<ul>${orders.map(order => `<li>${order}</li>`).join('')}</ul>`
        : '<p>Base assignments</p>'}</section>`).join('')}</div>`
  }

  function renderDefenseForecast() {
    if (defenseForecast.hidden || !defenseForecast.open || !defensiveScheme?.forecast) return
    defenseReads.innerHTML = defensiveScheme.forecast(match, plan).map(row =>
      `<tr><th scope="row">${row.label}</th><td>${row.base}</td><td>${row.planned}</td></tr>`).join('')
  }
  defenseForecast.addEventListener('toggle', renderDefenseForecast, { signal })

  function renderPlan() {
    rewindButton.disabled = !season?.rehearsal?.canRewind()
    fieldworkPanel.hidden = !season?.fieldwork
    if (season?.fieldwork) {
      const fieldwork = feedback.fieldworkMet ? 'Play verified. Credit is awarded when the fixture ends.' : 'Complete the selected focus with this athlete.'
      const text = `Coaching assignment · ${season.fieldwork.athlete} · ${fieldwork}`
      if (fieldworkPanel.textContent !== text) fieldworkPanel.textContent = text
    }
    const focus = feedback.focus
    focusPanel.hidden = !focus
    focusPanel.classList.toggle('focus-earned', Boolean(focus?.athlete))
    if (focus) {
      const status = feedback.reward ?? (focus.athlete
        ? `${focus.athlete} earned ${FOCUS_XP} XP when the fixture ends.`
        : match.turn > endTurn() ? 'Focus incomplete.' : MATCH_FOCUSES[focus.id].instruction)
      const text = `${MATCH_FOCUSES[focus.id].label} · ${status}`
      if (focusPanel.textContent !== text) focusPanel.textContent = text
    }
    let teamPlanLabel = ''
    if (formation) {
      const activeFormation = formation.current(match)
      formationPanel.hidden = !activeFormation || match.turn > endTurn() || Boolean(steps.length)
      if (activeFormation) {
        formationSelect.value = activeFormation
        formationDetail.textContent = formation.options[activeFormation].detail
        teamPlanLabel = formation.options[activeFormation].name
      }
    }
    if (defensiveScheme) {
      const scheme = defensiveScheme.current(match)
      defensiveSchemePanel.hidden = !scheme || match.turn > endTurn() || Boolean(steps.length)
      defenseForecast.hidden = defensiveSchemePanel.hidden || !defensiveScheme.forecast
      if (scheme) {
        defensiveSchemeSelect.value = scheme
        defensiveSchemeDetail.textContent = defensiveScheme.options[scheme].detail
        teamPlanLabel = defensiveScheme.options[scheme].name
        renderDefenseForecast()
      }
    }
    if (tacticsPicker) {
      tacticsPanel.hidden = Boolean(steps.length) || match.turn > endTurn()
      const tactics = tacticsPicker.current(match)
      attackShape.value = tactics.attack
      defenseShape.value = tactics.defense
      const detail = `${tacticsPicker.attack[tactics.attack].detail} ${tacticsPicker.defense[tactics.defense].detail}`
      if (tacticsDetail.textContent !== detail) tacticsDetail.textContent = detail
      const attack = tacticsPicker.attack[tactics.attack].name
      const defend = tacticsPicker.defense[tactics.defense].name
      teamPlanLabel = attack === defend ? `${attack} attack and defense` : `${attack} · ${defend}`
    }
    teamPlan.hidden = formationPanel.hidden && defensiveSchemePanel.hidden && tacticsPanel.hidden
    if (teamPlanCurrent.textContent !== teamPlanLabel) teamPlanCurrent.textContent = teamPlanLabel
    const call = availableSituation()
    situationPanel.hidden = !call
    if (call) {
      const current = tacticsPicker?.current(match)
      const applied = call.kind === 'shape' ? (!call.tactics.attack || current?.attack === call.tactics.attack)
        && (!call.tactics.defense || current?.defense === call.tactics.defense)
        : call.kind === 'formation' ? formation?.current(match) === call.formation : defensiveScheme?.current(match) === call.scheme
      element('situation-title').textContent = call.title
      element('situation-tradeoff').textContent = call.tradeoff
      applySituation.disabled = applied
      applySituation.textContent = applied ? 'Plan selected' : 'Use this plan'
    }
    if (local) {
      const review = localStage === 'review'
      planTitle.textContent = match.turn > endTurn() ? 'Match complete' : review ? 'Plans revealed' : `${teams[planningTeam]} plan`
      commit.textContent = review ? `Pass controls for ${turnName.toLowerCase()} ${match.turn}`
        : localStage === 'first' ? 'Lock orders' : 'Lock orders and reveal'
      commit.hidden = handoff.open
    }
    budget.textContent = waiting() ? '' : `${plan.length} / ${sport.limit(match)} commands`
    const selectedAthlete = findAthlete(match.athletes, selected)
    element('mobile-plan-info').textContent = waiting() ? '' : `${selectedAthlete.name} · ${plan.length}/${sport.limit(match)} orders`
    const visibleOrders = broadcastView() && match.turn <= endTurn() && !waiting()
      ? Array.from({ length: sport.limit(match) }, (_, index) => plan[index]) : plan
    orders.innerHTML = visibleOrders.length ? `<ul style="--slot-count:${sport.limit(match)}">${visibleOrders.map((command, index) => {
      if (!command) return `<li class="order-slot empty" aria-label="Order slot ${index + 1}, open">Open</li>`
      const athlete = findAthlete(match.athletes, command.athlete)
      const cost = sport.previewRoute?.(match, command, plan)?.stamina ?? sport.stamina(match, command)
      const detail = `${sport.preview(match, command, plan)}−${cost} STA`
      return `<li${broadcastView() ? ' class="order-slot"' : ''}><span><strong><span class="order-number">${index + 1}</span> ${athlete.name}</strong> · ${sport.label(match, command)}${detail ? `<small>${detail}</small>` : ''}</span>
        <button type="button" class="remove" data-remove="${athlete.id}" aria-label="Remove ${athlete.name}'s command">×</button></li>`
    }).join('')}</ul>` : ''

    if ((match.turn > endTurn())) {
      assignmentToggle.disabled = true
      checklist.hidden = true
      actions.innerHTML = season
        ? `<p class="instructions">${season.rehearsal ? 'Rehearsal complete.' : 'Fixture recorded.'}</p>
          ${season.reviewFixture ? '<div class="fixture-review-action"><button type="button" class="top-action" data-review-fixture>Open fixture report</button></div>' : ''}
          ${feedback.recap?.length ? renderFixtureRecap(sport.id, feedback.recap) : ''}
          ${feedback.milestones.length ? `<details class="technical-options">
          <summary>Mastery milestones · ${feedback.milestones.length}</summary><ul>
          ${feedback.milestones.map(milestone => `<li>${milestone}</li>`).join('')}</ul></details>` : ''}`
        : sport.trialAthlete ? '<p class="instructions">Build trial complete. Return to the athlete sheet to try the same situation with the other build.</p>'
        : guidedMatch ? '<div class="guided-result"><p class="instructions">Match complete. Start a club season to train athletes and play fixtures that count toward the league.</p><button type="button" class="top-action" data-guided-club>Open club season</button></div>'
          : local ? renderLocalReveal() : '<p class="instructions">Review the play-by-play or start a new match.</p>'
      if (feedback.recap?.length) paintFixtureRecap(actions)
      commit.disabled = true
      note.textContent = ''
      return
    }

    if (waiting()) {
      assignmentToggle.disabled = true
      checklist.hidden = true
      actions.innerHTML = handoff.open ? '' : renderLocalReveal()
      commit.disabled = handoff.open
      note.textContent = handoff.open ? '' : 'Pass the controls when both players are ready.'
      return
    }

    const athlete = findAthlete(match.athletes, selected)
    assignmentToggle.disabled = false
    const commands = visibleCommands()
    const groups = sport.category && !steps.length ? categories.filter(group =>
      availableCommands().some(command => sport.category!(command) === group)) : []
    if (!hoops && groups.length > 1) groups.unshift('All')
    const active = plan.find(command => command.athlete === athlete.id)
    const endOfBudget = plan.length >= sport.limit(match) && !active
    const staminaGate = athlete.signature === 'acceleration' ? ACCELERATION_STAMINA
      : athlete.signature === 'second-effort' ? SECOND_EFFORT_STAMINA
        : athlete.signature === 'call-play' ? CALL_PLAY_STAMINA : undefined
    const signatureReadiness = staminaGate ? athlete.stamina >= staminaGate ? ' · Ready' : ` · Needs ${staminaGate} STA` : ''
    const receiverName = receiver && findAthlete(match.athletes, receiver).name
    const instruction = athlete.team !== planningTeam ? `Select a ${teams[planningTeam]} athlete to give an order.`
      : endOfBudget ? 'Remove an order or select a teammate with a queued command.'
      : commands.length === 0 ? sport.noOrders(athlete)
      : active ? fullCourt() ? 'Order queued. Resolve to play it, or choose another.' : 'Order queued. Commit to play it, or choose another.'
      : fullCourt() ? 'Queue an action here or pick a target on court.'
        : hoops ? 'Choose an order or a target on court. Commit plays the turn.'
        : receiverName ? `Choose a pass to ${receiverName}, or select another receiver on the field.`
          : category === 'Pass' && commands.some(command => typeof command.target === 'string')
            ? 'Choose a play here or select a receiver on the field.'
            : 'Choose an order. Uncommanded teammates follow their assignments.'

    actions.innerHTML = `<div class="athlete-header">
      <canvas class="hooper-portrait" aria-hidden="true"></canvas><b>${athlete.name}</b><small>${athlete.role}</small><span class="stamina-value">STA ${athlete.stamina}</span>${broadcastView()
        ? `<span class="broadcast-energy" aria-hidden="true"><i style="width:${athlete.stamina}%"></i></span>` : ''}
      </div><p class="instructions">${instruction}</p>
      ${groups.length > 1 || hoops && groups.length ? `<div class="action-groups" aria-label="Action categories">${groups.map(group =>
        `<button class="top-action" type="button" data-category="${group}" aria-pressed="${group === 'All' ? !category || category === 'All' : commands.every(order => sport.category!(order) === group)}" aria-label="${group === 'All' ? 'All actions' : `${group} plays`}">${group}</button>`).join('')}</div>` : ''}
      ${showAssignments && athlete.team === planningTeam && !active ? `<p class="base-assignment">${sport.baseAssignment(match, athlete.id).label}</p>` : ''}
      ${athlete.technique ? `<p class="practice-ability">${TECHNIQUES[athlete.technique].label} · ${TECHNIQUES[athlete.technique].detail}</p>` : ''}
      ${athlete.signature ? `<p class="practice-ability">${SIGNATURES[athlete.signature].label}${signatureReadiness} · ${SIGNATURES[athlete.signature].detail}</p>` : ''}
      <ul class="options" ${commands.length ? '' : 'hidden'}>${commands.map((command, index) => {
        const label = sport.label(match, command)
        const detail = sport.preview(match, command, plan)
        return `<li><button class="option" type="button" data-command="${index}" data-kind="${command.kind}" data-target="${command.target ?? ''}"
        aria-pressed="${Boolean(active && sport.label(match, active) === label)}">
          <span>${label}</span><small>${detail}−${sport.previewRoute?.(match, command, plan)?.stamina ?? sport.stamina(match, command)} STA</small>
        </button></li>`
      }).join('')}</ul>`
    drawAthletePortrait(actions.querySelector<HTMLCanvasElement>('.hooper-portrait')!, athlete.name, athlete.team === 1, athlete.clubId ?? athlete.rivalId, teams[1])
    checklist.hidden = !steps.length && !coached
    const nextStep = steps.find(step => !stepReady(step))
    checklist.innerHTML = coached
      ? '<p>Practice play resolved. See the play-by-play for the outcome.</p><button type="button" class="top-action" data-guided-match>Play a full match</button>'
      : steps.length ? '<ol>' + steps.map(step => '<li>' + (stepReady(step) ? 'Queued · ' : '') + step.label + '</li>').join('') + '</ol>'
        + (nextStep ? '<button type="button" class="top-action" data-practice-next>Find next order</button>' : '') : ''
    commit.disabled = Boolean(nextStep)
    note.textContent = local ? (localStage === 'first' ? 'Your plan stays hidden until both players lock their orders.'
      : 'The other plan is locked. Lock yours to reveal and play.')
      : commit.disabled ? 'Queue the practice orders to continue.'
      : fullCourt() ? plan.length ? 'Both teams reveal together.' : 'Resolve with no orders to use base assignments.'
        : plan.length ? 'Both teams reveal after you commit.' : 'No orders queued. Commit to use base assignments.'
  }

  function render() {
    renderScore()
    renderBoard()
    renderPlan()
  }

  function selectAthleteById(id: string) {
    if (handoff.open) return
    selected = id
    focusSubject = 'selected'
    if (hoops || receiver) category = undefined
    receiver = undefined
    preview = undefined
    renderBoard()
    renderPlan()
  }

  function selectAthlete(container: HTMLElement, event: MouseEvent) {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-athlete]')
    if (!button?.dataset.athlete) return
    selectAthleteById(button.dataset.athlete)
    container.querySelector<HTMLButtonElement>(`[data-athlete="${selected}"]`)?.focus()
  }

  markers.addEventListener('click', event => {
    const target = (event.target as Element).closest<HTMLButtonElement>('[data-command]')
    const tag = (event.target as Element).closest<HTMLElement>('[data-tag-for]')
    const passTarget = (event.target as Element).closest<HTMLButtonElement>('[data-pass-target]')?.dataset.passTarget
    if (passTarget) {
      category = 'Pass'
      receiver = receiver === passTarget ? undefined : passTarget
      preview = undefined
      renderBoard()
      renderPlan()
      if (receiver) {
        const call = actions.querySelector<HTMLButtonElement>('[data-command]')
        call?.focus({ preventScroll: true })
        call?.scrollIntoView({ block: 'nearest' })
      } else markers.querySelector<HTMLButtonElement>(`[data-pass-target="${passTarget}"]`)?.focus({ preventScroll: true })
    } else if (target) queue(target)
    else if (tag?.dataset.tagFor) {
      selectAthleteById(tag.dataset.tagFor)
      markers.querySelector<HTMLButtonElement>(`[data-athlete="${selected}"]`)?.focus({ preventScroll: true })
    } else selectAthlete(markers, event)
  }, { signal })
  lineup.addEventListener('click', event => selectAthlete(lineup, event), { signal })

  actions.addEventListener('click', event => {
    const target = event.target as Element
    const review = target.closest<HTMLButtonElement>('[data-review-athlete]')
    if (review?.dataset.reviewAthlete && season) {
      season.reviewAthlete(review.dataset.reviewAthlete)
      return
    }
    if (target.closest('[data-review-fixture]') && season?.reviewFixture) {
      season.reviewFixture()
      return
    }
    if (target.closest('[data-guided-club]')) {
      element('club-nav').click()
      return
    }
    const group = target.closest<HTMLButtonElement>('button[data-category]')
    if (group) {
      category = group.dataset.category
      receiver = undefined
      preview = undefined
      renderBoard()
      renderPlan()
      actions.querySelector<HTMLButtonElement>(`[data-category="${category}"]`)?.focus()
      return
    }
    const button = target.closest<HTMLButtonElement>('button[data-command]')
    if (button) queue(button)
  }, { signal })

  function queue(button: HTMLButtonElement) {
    const command = visibleCommands()[Number(button.dataset.command)]
    if (!command) return
    unlockMatchSound()
    playMatchSound('order', sport.id, signal)
    const followedGuide = guidedStep && matchesStep(command, guidedStep)
    guidedStep = undefined
    preview = undefined
    plan = [...plan.filter(previous => previous.athlete !== command.athlete), command]
    renderBoard()
    renderPlan()
    if (followedGuide) (checklist.querySelector<HTMLButtonElement>('[data-practice-next]') ?? commit).focus()
    else actions.querySelector<HTMLButtonElement>(`[data-command="${button.dataset.command}"]`)?.focus({ preventScroll: true })
  }

  function toggleTeamOrder(order: C | undefined, button: HTMLButtonElement) {
    if (!order || button.disabled || button.hidden || playback) return
    unlockMatchSound()
    playMatchSound('order', sport.id, signal)
    const queued = plan.some(command => command.athlete === order.athlete && command.kind === order.kind)
    const rest = plan.filter(command => command.athlete !== order.athlete)
    plan = queued ? rest : [...rest, order]
    preview = undefined
    renderBoard()
    renderPlan()
  }

  teamOrder.addEventListener('click', () => toggleTeamOrder(sport.teamOrder?.(match, planningTeam)?.command, teamOrder), { signal })
  benchCall.addEventListener('click', () => toggleTeamOrder(sport.bench?.(match, planningTeam).command, benchCall), { signal })

  for (const panel of [markers, actions]) {
    const inspect = (event: Event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('[data-command]')
      preview = button ? visibleCommands()[Number(button.dataset.command)] : undefined
      drawBoard()
    }
    panel.addEventListener('pointerover', inspect, { signal })
    panel.addEventListener('focusin', inspect, { signal })
    panel.addEventListener('pointerleave', () => { preview = undefined; drawBoard() }, { signal })
    panel.addEventListener('focusout', () => { preview = undefined; drawBoard() }, { signal })
  }

  checklist.addEventListener('click', event => {
    const target = event.target as Element
    if (target.closest('[data-guided-match]')) {
      freshMatch(true)
      lineup.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
      return
    }
    if (!target.closest('[data-practice-next]')) return
    const step = steps.find(candidate => !stepReady(candidate))
    if (!step) return
    const conflicting = plan.length >= sport.limit(match) && !plan.some(order => order.athlete === step.athlete)
      ? plan.find(order => !steps.some(required => matchesStep(order, required))) : undefined
    if (conflicting) {
      orders.querySelector<HTMLButtonElement>(`[data-remove="${conflicting.athlete}"]`)?.focus()
      note.textContent = 'Remove the focused order to make room for the practice order.'
      return
    }
    selected = step.athlete
    const index = availableCommands().findIndex(order => matchesStep(order, step))
    if (index < 0) return
    guidedStep = step
    renderBoard()
    renderPlan()
    actions.querySelector<HTMLButtonElement>(`[data-command="${index}"]`)?.focus()
  }, { signal })

  orders.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-remove]')
    if (!button?.dataset.remove) return
    selected = button.dataset.remove
    receiver = undefined
    plan = plan.filter(command => command.athlete !== selected)
    renderBoard()
    renderPlan()
    lineup.querySelector<HTMLButtonElement>(`[data-athlete="${selected}"]`)?.focus()
  }, { signal })

  function recordTurn(turn: number, events: TurnEvent[], score = match.score) {
    const important = events.find(event => event.kind === 'score')
      ?? events.find(event => event.kind === 'turnover')
      ?? events.find(event => event.cue?.type === 'screen-coverage' || event.cue?.type === 'box-coverage')
      ?? events.find(event => event.drive)
      ?? events.find(event => event.kind === 'save')
      ?? events.find(event => event.kind === 'rebound')
      ?? events.find(event => event.cue?.type === 'ball' && event.cue.firstTime)
      ?? events.find(event => event.kind === 'ball')
      ?? events.find(event => event.kind === 'possession')
      ?? events.find(event => event.kind === 'restart')
      ?? events.find(event => event.kind === 'finish')
      ?? events.find(event => event.kind === 'movement')
    const drive = events.find(event => event.drive)
    const takeaway = drive && (important?.kind === 'turnover' || important?.kind === 'score') ? ` ${important.text}` : ''
    const message = drive ? drive.text + takeaway : important?.text ?? 'Both teams adjust their positions.'
    summary.textContent = `${turnName} ${turn} · ${message}`
    for (const history of turns.querySelectorAll('details[open]')) history.removeAttribute('open')
    const detail = document.createElement('details')
    detail.className = 'turn'
    detail.open = true
    detail.innerHTML = `<summary>${turnName} ${turn} · ${score.join('–')}<small>${message}</small></summary>
      <ul class="timeline">${events.map(event => `<li class="${event.kind}">${event.text}</li>`).join('')}</ul>`
    turns.prepend(detail)
  }

  function clearDraft() {
    plan = []
    preview = undefined
    category = undefined
    receiver = undefined
    focusView = false
    focusSubject = 'selected'
    selected = selectPlayer()
  }

  const firstTeam = (): Team => match.turn % 2 === 1 ? 0 : 1

  function passControls(team: Team, second: boolean) {
    planningTeam = team
    localStage = second ? 'second' : 'first'
    clearDraft()
    clearImpact()
    matchTools.open = false
    benchPanel.open = false
    element('local-handoff-round').textContent = `${turnName} ${match.turn} of ${endTurn()}`
    element('local-handoff-title').textContent = `Pass to ${teams[team]}`
    element('local-handoff-copy').textContent = second
      ? 'The first plan is locked and hidden. Ready opens only your orders.'
      : 'You plan first this turn. Pass the controls, then choose Ready when you have the screen.'
    handoff.showModal()
    render()
    ready.focus({ preventScroll: true })
  }

  commit.addEventListener('click', async () => {
    if (playback || match.turn > endTurn() || commit.disabled || handoff.open) return
    atmosphere.clear()
    if (local && localStage === 'review') {
      passControls(firstTeam(), false)
      return
    }
    if (local && localStage === 'first') {
      firstOrders = plan
      passControls(otherTeam(planningTeam), true)
      return
    }
    clearImpact()
    unlockMatchSound()
    const turn = match.turn
    const starting = match
    const practicing = steps.length > 0
    // The opponent plans from the last revealed shape while the user previews a new one.
    const otherOrders = local ? firstOrders : (season?.opponent ?? sport.opponent)(opponentPlanningBase ?? match, 1)
    const plans: Plans<C> = planningTeam === 1 ? [otherOrders, plan] : [plan, otherOrders]
    const attemptedDrive = !local ? plan.find(order => order.kind === 'drive') : undefined
    const projectedDrive = attemptedDrive ? sport.previewRoute?.(match, attemptedDrive, plan) : undefined
    const resolution = sport.resolveTurn(match, plans)
    if (local) revealedOrders = plans.map(orders => orders.map(order =>
      `${findAthlete(starting.athletes, order.athlete).name} · ${sport.label(starting, order)}`))
    firstOrders = []
    if (season) feedback = season.saveTurn(plan, resolution.match, sport.formation?.current(match), otherOrders, resolution.events)
    const focusWasInMatch = element('match-screen').contains(document.activeElement)
    matchTools.open = false
    if (!motion.matches && resolution.events.some(event => event.cue && event.cue.type !== 'plan')) {
      if (focusView) {
        focusView = false
        const holder = findAthlete(starting.athletes, starting.holder)
        renderBoard(frameCamera(replaySubjects(resolution.events, holder.position, starting.athletes)))
      }
      playback = new AbortController()
      const playing = playback
      skipPlayback.hidden = false
      if (focusWasInMatch) skipPlayback.focus({ preventScroll: true })
      if (broadcastView()) {
        matchLayout.classList.add('broadcast-playing')
        liveBar.textContent = sport.id === 'football' ? 'Illustrated snap replay'
          : sport.id === 'soccer' ? 'On-pitch replay' : sport.id === 'hockey' ? 'On-ice replay' : 'On-court replay'
        liveBar.hidden = false
      }
      if (!broadcastView() || isPortrait()) scoreboard.scrollIntoView({ block: 'start' })
      commit.hidden = true
      for (const control of planningControls) control.inert = true
      plan = []
      preview = undefined
      drawBoard()
      try {
        const score: [number, number] = [...starting.score]
        let aligned = false
        await playResolution(markers, summary, resolution.events, match.athletes, match.holder, project, {
          impact(event, actor) {
            if (event.kind === 'score') score[event.team] += event.points
            return showImpact(event, score, playing.signal, actor)
          },
          sound: cue => playMatchSound(cue, sport.id, playing.signal),
          drawPose: broadcastView() ? (canvas, athlete, facing, pose, phase) =>
            paintAthlete(canvas, athlete, facing, pose, phase) : undefined,
          readHolder(receiver, endsChanged) {
            renderPossession(receiver, aligned || endsChanged ? resolution.match : starting)
          },
          readLineup(athletes) { renderLineup(athletes, resolution.match) },
          readFormation() {
            aligned = true
            drawBoard(resolution.match)
            renderLineup(resolution.match.athletes, resolution.match)
          },
          ...(hoops ? {
            readStamina(id: string, cost: number) {
              const athlete = findAthlete(starting.athletes, id)
              if (id === selected) {
                actions.querySelector('.stamina-value')!.textContent = `STA ${athlete.stamina - cost}`
                const gauge = actions.querySelector<HTMLElement>('.broadcast-energy i')
                if (gauge) gauge.style.width = `${athlete.stamina - cost}%`
              }
            },
          } : {}),
        }, playing.signal, Number(playbackSpeed.value))
      } catch (error) {
        console.warn('Match playback ended early.', error)
        playing.abort()
      }
      if (playback === playing && playing.signal.aborted) clearImpact()
      if (playback !== playing) return
      const restoreFocus = document.activeElement === skipPlayback
      endPlayback()
      if (restoreFocus) commit.focus({ preventScroll: true })
    }
    focusView = false
    match = resolution.match
    opponentPlanningBase = undefined
    if (motion.matches) {
      const outcome = resolution.events.find(event => event.kind === 'score')
        ?? resolution.events.find(event => event.kind === 'save' || event.kind === 'turnover')
        ?? resolution.events.find(event => event.ability)
      if (outcome) {
        const id = outcome.ability?.athlete
        const present = new Map(starting.athletes.map(player => [player.id, player]))
        for (const event of resolution.events) {
          if (event === outcome) break
          const cue = event.cue
          if (cue?.type === 'line-change' || cue?.type === 'substitution' || cue?.type === 'formation') {
            for (const player of cue.athletes) present.set(player.id, player)
          }
        }
        const holder = outcome.cue?.type === 'ball' ? outcome.cue.holder : undefined
        const actor = eventAthlete(outcome, [...present.values()], holder ? present.get(holder) : id ? present.get(id) : undefined)
        showImpact(outcome, match.score, signal, actor)
      }
      else playMatchSound('commit', sport.id, signal)
    }
    if (feedback.honor) playMatchSound('trophy', sport.id, signal)
    else if (match.turn > endTurn() && !resolution.events.some(event => event.kind === 'score')) {
      playMatchSound('finish', sport.id, signal)
    }
    track(turn, match.score, Boolean(steps.length) || match.turn > endTurn())
    if (practicing) {
      steps = []
      coached = true
      track = trackMatch(sport.id, 'quick match')
    }
    if (local) localStage = 'review'
    clearDraft()
    render()
    if (local && match.turn <= endTurn()) commit.focus({ preventScroll: true })
    recordTurn(turn, resolution.events)
    if (!local && !sport.trialAthlete && !motion.matches && broadcastView()) {
      const final = match.turn > endTurn()
      const interval = resolution.events.find(event => event.cue?.type === 'reset' && (event.cue.reason === 'period' || event.cue.reason === 'halftime')
        || event.cue?.type === 'formation' && event.cue.reason === 'halftime' || event.text === 'End of the first period.')
      if (final || interval) {
        const title = final ? feedback.honor === 'cup' ? `${teams[0]} lift the cup`
          : feedback.honor === 'championship' ? `${teams[0]} are champions`
            : match.score[0]===match.score[1] ? 'Draw' : `${teams[match.score[0]>match.score[1]?0:1]} win`
          : sport.id==='hockey'?'Intermission':'Interval'
        atmosphere.sequence({kind:final?'final':'interval',tag:final?'Final score':'Match interval',title,
          detail: final ? (feedback.milestones.find(note => !note.startsWith('Cup won')) ?? VENUES[venueHost].names[sport.id])
            : VENUES[venueHost].names[sport.id],teams,score:match.score},2100)
        if (!final) playMatchSound('interval', sport.id, signal)
        const winner = feedback.honor ? teams[0] : match.score[0] !== match.score[1] ? teams[match.score[0] > match.score[1] ? 0 : 1] : undefined
        atmosphere.react(final ? 'final' : 'interval', !final || winner === venueHost, signal, 1200)
      }
    }
    if (projectedDrive) {
      const actual = resolution.events.find(event => event.drive?.athlete === attemptedDrive?.athlete)?.drive
      if (actual) {
        const projected = projectedDrive.path.slice(1).reduce((distance, next, index) => {
          const from = projectedDrive.path[index]
          return distance + Math.hypot(next.x - from.x, next.y - from.y)
        }, 0)
        const comparison = `Projected ${Math.round(projected)} ft / ${projectedDrive.stamina} STA · Actual ${Math.round(actual.distance)} ft / ${actual.stamina} STA`
        const result = document.createElement('small')
        result.className = 'drive-comparison'
        result.textContent = comparison
        summary.append(' ', result)
        turns.firstElementChild?.querySelector('summary')?.append(result.cloneNode(true))
      }
    }
    if (practicing) checklist.querySelector<HTMLButtonElement>('[data-guided-match]')?.focus()
    if (match.turn > endTurn()) {
      const next = season || sport.trialAthlete ? element<HTMLButtonElement>('club-nav') : actions.querySelector<HTMLButtonElement>('[data-guided-club]') ?? restartButton
      next.focus()
    }
  }, { signal })

  function restart(next: S, message: string, practiceSteps: readonly PracticeStep[] = []) {
    endPlayback()
    atmosphere.clear()
    clearImpact()
    steps = practiceSteps
    category = undefined
    receiver = undefined
    preview = undefined
    coached = false
    guidedMatch = false
    guidedStep = undefined
    focusView = false
    match = next
    opponentPlanningBase = undefined
    track = trackMatch(sport.id, practiceSteps.length ? 'practice' : matchMode)
    selected = selectPlayer()
    plan = []
    turns.replaceChildren()
    summary.textContent = message
    firstOrders = []
    revealedOrders = []
    if (local) passControls(firstTeam(), false)
    else render()
  }

  function freshMatch(fromGuide = false) {
    restart(sport.create((match.seed + 1) >>> 0, nextBudget()), sport.id === 'hockey'
      ? 'New match. The Comets start with the puck.' : 'New match. The Comets start with the ball.')
    guidedMatch = fromGuide
  }

  if (!season) {
    restartButton.addEventListener('click', () => freshMatch(), { signal })
  }

  practice.replaceChildren()
  if (!season && !local) {
    for (const drill of sport.practices ?? []) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = drill.name
      button.addEventListener('click', () => {
        matchTools.open = false
        restart(drill.create(nextBudget()), drill.intro, drill.steps)
        checklist.querySelector<HTMLButtonElement>('[data-practice-next]')?.focus()
      }, { signal })
      practice.append(button)
    }
  }
  summary.textContent = local ? 'Share the controls. Lock each plan to reveal both at once.' : sport.intro
  turns.replaceChildren()
  for (const entry of season?.history ?? []) recordTurn(entry.turn, entry.events, entry.score)
  document.body.classList.toggle('basketball', hoops)
  document.body.classList.toggle('soccer', sport.id === 'soccer')
  document.body.classList.toggle('hockey', sport.id === 'hockey')
  document.body.classList.toggle('football', sport.id === 'football')
  element('court-title').textContent = sport.surfaceName
  const markerLabels = { soccer: 'Athletes on pitch', hockey: 'Players on ice', football: 'Players on field', basketball: 'Athletes on court' }
  markers.setAttribute('aria-label', markerLabels[sport.id])
  budgetPreset.hidden = Boolean(season) || sport.id !== 'soccer'
  practice.hidden = Boolean(season || local) || !sport.practices?.length
  portrait.addEventListener('change', () => {
    if (playback) playback.abort()
    else render()
  }, { signal })
  const size = () => `${arena.clientWidth}×${arena.clientHeight}`
  const fittedViewport = matchMedia('(min-width: 900px) and (min-height: 640px)')
  function fitArena() {
    if (!broadcastView() || !fittedViewport.matches) {
      arena.style.removeProperty('--arena-fit')
      return
    }
    if (playback) return
    const bottom = arena.closest('.match-layout')!.getBoundingClientRect().bottom + window.scrollY
    const chrome = bottom - arena.clientHeight
    const fitted = Math.round(Math.min(660, Math.max(242, window.innerHeight - chrome - 10)))
    const before = Number.parseInt(arena.style.getPropertyValue('--arena-fit'), 10)
    // Leave the play surface still through a line wrap in the dock. Larger changes can use the shared fit.
    if (!Number.isFinite(before) || Math.abs(fitted - before) >= 12) arena.style.setProperty('--arena-fit', `${fitted}px`)
  }
  if (local) passControls(firstTeam(), false)
  else render()
  const initialSize = size()
  fitArena()
  let previousSize = size()
  if (previousSize !== initialSize) renderBoard()
  if (season?.entrance && match.turn===1 && broadcastView() && !motion.matches) {
    const {stage,week,rival,rivalId}=season.entrance
    const competition=stage==='regular'?`Week ${week} · League fixture`:stage==='cup'?'Cup fixture':'Championship final'
    atmosphere.sequence({kind:'intro',tag:rival?`${competition} · Rival rematch`:competition,
      title:VENUES[venueHost].names[sport.id],detail:rival??(venueHost===teams[0]?'Home fixture':'Road fixture'),
      teams, cast: openingCast(match, rivalId)},2300)
    atmosphere.react('intro',true,signal,1200)
    playMatchSound('intro', sport.id, signal)
  }
  const resize = new ResizeObserver(() => {
    fitArena()
    const changed = size()
    if (changed === previousSize) return
    previousSize = changed
    atmosphere.clearReaction()
    if (playback && camera) playback.abort()
    if (!broadcastView() || playback) return
    const current = document.activeElement as HTMLButtonElement | null
    const board = current && markers.contains(current) ? markers : current && lineup.contains(current) ? lineup : undefined
    const key = current?.hasAttribute('data-pass-target') ? 'data-pass-target'
      : current?.hasAttribute('data-athlete') ? 'data-athlete' : 'data-command'
    const value = current?.getAttribute(key)

    renderBoard()
    if (board && value != null) board.querySelector<HTMLElement>(`[${key}="${value}"]`)?.focus({ preventScroll: true })
  })
  for (const fittingPart of [arena, element('quick-start'), element('scoreboard'), element('team-strip'), benchPanel,
    lineup, arena.closest('.match-layout')!.querySelector('.plan')!]) resize.observe(fittingPart)
  fittedViewport.addEventListener('change', fitArena, { signal })
  signal.addEventListener('abort', () => resize.disconnect(), { once: true })
}
