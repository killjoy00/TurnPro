import { fixtureRecap } from './athlete-season.ts'
import { installAuthoredAthletes } from './authored-athletes.ts'
import readyArt from './art/ready.webp'
import basketballArt from './art/basketball.webp'
import soccerArt from './art/soccer.webp'
import hockeyArt from './art/hockey.webp'
import footballArt from './art/football.webp'
import athletePortraits from './art/portraits.webp'
import rosterPortraits from './art/roster-portraits.webp'
import careerPortraits from './art/career-portraits.webp'
import backArt from './art/backs.webp'
import keeperArt from './art/keepers.webp'
import keeperStance from './art/keeper-stance.webp'
import actionSequences from './art/action-sequences.webp'
import receptionSequences from './art/reception-sequences.webp'
import contactSequences from './art/contact-sequences.webp'
import defenseSequences from './art/defense-sequences.webp'
import movementSequences from './art/movement-sequences.webp'
import footballContactArt from './art/football-contact.webp'
import basketballMotion from './art/basketball-motion.webp'
import soccerMotion from './art/soccer-motion.webp'
import hockeyMotion from './art/hockey-motion.webp'
import footballMotion from './art/football-motion.webp'
import keeperMotion from './art/keepers-motion.webp'
import { CALL_PLAY_REFUND, canCallPlay, combinationBonus } from './team-play.ts'
import { SIGNATURES, signatureOrderCost } from './athlete-abilities.ts'
import { fixtureAthleteName, type VersionedMatch } from './fixture-start.ts'
import { creditFocus, focusMatchesAthlete, FOCUS_XP, MATCH_FOCUSES, type FocusId } from './match-focus.ts'
import * as basketball from './basketball.ts'
import * as soccer from './soccer.ts'
import * as hockey from './hockey.ts'
import { planTurn as hockeyAI, type HockeyStyle } from './hockey-opponent.ts'
import * as football from './football.ts'
import { planTurn as footballAI, type FootballStyle } from './football-opponent.ts'
import { mountGame, type LocalMatch, type SeasonMatch, type SportView } from './game-view.ts'
import { DEFENSE_NAMES, planTurn as basketballAI, type DefenseStyle } from './opponent.ts'
import { planTurn as soccerAI } from './soccer-opponent.ts'
import { drawBasketball, drawFootball, drawHockey, drawSoccer } from './surfaces.ts'
import { chooseMasteryBranch, clubAthlete, development, equip, equipSignature, learnSignature, MAX_CLUB_SAVE_SIZE, nextFixture, profile, readClub, recruit, setFixturePriority, setStarter, specialize, train, trainTechnical, type Club, type Sport } from './club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn, upgradeClubFixture, type BasketballBenchChoice } from './club-fixture.ts'
import { BRANCH_MASTERY, DRILLS, specialtyRank } from './progression.ts'
import { mountClub } from './club-view.ts'
import { fieldworkAchievement, fieldworkProgress } from './club-coaching.ts'
import { rivalTitle } from './athlete-rivalries.ts'
import { createBuildTrial, equippedLoadout, type BuildTrial } from './build-comparison.ts'
import type { BuildDraft } from './build-comparison-view.ts'
import { teamNames, type AthleteSnapshot, type MatchSnapshot, type PlanCommand, type TurnEvent } from './match.ts'
import { installGamepad } from './gamepad.ts'
import { installDisplaySettings } from './display-settings.ts'
import { installMatchSound, soundScene } from './match-sound.ts'
import { installPlaytest } from './playtest.ts'
import { distance, distanceToSegment } from './math.ts'
import { drawFootballMarks } from './surfaces.ts'
import { broadcastHonor } from './broadcast-cast.ts'

function combinationDetail(passer: AthleteSnapshot, matched: boolean): string {
  if (canCallPlay(passer, matched)) return ` · matched play · +${CALL_PLAY_REFUND} STA to receiver on completion`
  return combinationBonus(passer, matched) ? ' · matched play' : ''
}

const basketballView: SportView<basketball.Match, basketball.Command> = {
  id: 'basketball',
  surfaceName: 'Full court',
  intro: 'Choose a drive lane, pass or shot. Queue up to three orders, then resolve the turn.',
  width: basketball.COURT.width,
  height: basketball.COURT.length,
  turnLimit: basketball.FULL_TURN_LIMIT,
  turns: match => basketball.matchTurnLimit(match.rulesVersion),
  fullCourt: basketball.fullCourt,
  create: seed => basketball.createMatch(seed),
  practices: [{
    name: 'Practice a kick-out',
    create: () => basketball.createKickOutPractice(2026),
    intro: 'Use a screen, drive and kick out to the shooter in one turn.',
    steps: [
      { label: 'Reed · Drive and kick out to Vale', athlete: '0-0', kind: 'kickout', target: '0-1' },
      { label: 'Okafor · Set screen', athlete: '0-4', kind: 'screen' },
      { label: 'Vale · Catch and shoot', athlete: '0-1', kind: 'catch-shoot' },
    ],
  }, {
    name: 'Practice the pick-and-roll',
    create: () => basketball.createPickAndRollPractice(),
    intro: 'Have Okafor screen and roll, then pass to him as he moves toward the rim.',
    steps: [
      { label: 'Okafor · Screen and roll', athlete: '0-4', kind: 'roll-screen' },
      { label: 'Reed · Pass to Okafor', athlete: '0-0', kind: 'pass', target: '0-4' },
    ],
  }, {
    name: 'Practice the pick-and-pop',
    create: () => basketball.createPickAndPopPractice(),
    intro: 'Vale screens for Reed and steps out to the wing. Pass to Vale for a three before the defense recovers.',
    steps: [
      { label: 'Vale · Screen and pop', athlete: '0-1', kind: 'pop-screen' },
      { label: 'Reed · Pass to Vale', athlete: '0-0', kind: 'pass', target: '0-1' },
    ],
  }, {
    name: 'Practice guarding the pop',
    create: () => basketball.createScreenDefensePractice('track-pop'),
    intro: 'Park can step to the wing for a three after screening Reed. Keep Reed on the ball and send Vale out to meet Park.',
    steps: [
      { label: 'Reed · Mark Quinn', athlete: '0-0', kind: 'mark', target: '1-0' },
      { label: 'Vale · Track Park’s pop', athlete: '0-1', kind: 'track-pop', target: '1-1' },
    ],
  }, {
    name: 'Practice tagging the roll',
    create: () => basketball.createScreenDefensePractice('tag-roll'),
    intro: 'Grant can roll to the rim after screening Reed. Keep Reed on the ball and send Okafor into the paint to meet Grant.',
    steps: [
      { label: 'Reed · Mark Quinn', athlete: '0-0', kind: 'mark', target: '1-0' },
      { label: 'Okafor · Tag Grant’s roll', athlete: '0-4', kind: 'tag-roll', target: '1-4' },
    ],
  }],
  limit: () => basketball.COMMAND_LIMIT,
  legalCommands: basketball.legalCommands,
  label: basketball.commandLabel,
  stamina: (match, command) => signatureOrderCost(basketball.athleteById(match, command.athlete), command, basketball.ACTIONS[command.kind].stamina),
  category(command) {
    if (command.kind === 'drive' || command.kind === 'finish') return 'Drive'
    if (command.kind === 'pass' || command.kind === 'lead' || command.kind === 'kickout' || command.kind === 'relay') return 'Pass'
    if (command.kind === 'shoot' || command.kind === 'catch-shoot' || command.kind === 'cut-and-finish') return 'Shoot'
    return ['mark', 'deny', 'help', 'protect', 'switch', 'stay', 'track-pop', 'tag-roll', 'wall-rim'].includes(command.kind) ? 'Defend' : 'Support'
  },
  preview(match, command, plan) {
    if (command.kind === 'drive') {
      const route = basketball.previewDrive(match, command, plan)
      if (!route) return ''
      const traffic = route.cause !== 'clear' ? ' · traffic' : ''
      return route.distance < 1.5 ? 'Blocked on the current read · '
        : `~${Math.round(route.distance)} ft${traffic} · ${route.risk ? `~${route.risk}% strip risk` : 'low strip risk'} · `
    }
    if (command.kind === 'pass' || command.kind === 'lead') {
      const passer = basketball.athleteById(match, command.athlete)
      const receiver = basketball.athleteById(match, command.target)
      const support = plan.find(queued => queued.athlete === receiver.id)
      const destination = basketball.projectAssignment(match, receiver, support)
      const lane = match.athletes.filter(player => player.team !== passer.team
        && distanceToSegment(player.position, passer.position, destination) <= 3)
      const matched = basketball.matchesCut(support, distance(receiver.position, destination))
      const chance = basketball.passCompletion(passer, distance(passer.position, destination), lane, matched)
      return `~${Math.round(chance)}% now${command.kind === 'lead' ? ' · lead a runner' : ''}${combinationDetail(passer, matched)} · `
    }
    if (command.kind === 'pop-screen') return 'Screen, pop to the wing, then shoot a three on a completed pass · '
    if (command.kind === 'substitute') return 'Switch at the inbound · one order · '
    if (command.kind === 'schedule-substitute') return 'Spend one order now to change players when play stops · '
    if (command.kind === 'cancel-substitute') return 'Spend one order to keep the current player on court · '
    if (command.kind === 'roll-screen') return 'Roll after contact · pass for a close shot · '
    if (command.kind === 'seal-post') return 'Receive in the post for a quick shot · a defender can front with Deny pass · '
    if (command.kind === 'wall-rim') return 'Meet a roller at the rim · leaves the wing open · '
    if (command.kind === 'track-pop' || command.kind === 'tag-roll') {
      const defender = basketball.athleteById(match, command.athlete)
      const reach = basketball.projectAssignment(match, defender, command)
      const target = basketball.screenCoverageTarget(match, command)
      const gap = distance(reach, target)
      const assignment = command.kind === 'track-pop' ? 'Meet the screener at the wing' : 'Meet the screener in the paint'
      return `${assignment}${gap > 3 ? ` · ~${Math.round(gap)} ft short of coverage` : ''} · `
    }
    if (command.kind === 'cut-and-finish') return 'Pass from a teammate to trigger the shot · '
    if (command.kind === 'relay') return 'Pass to this athlete to trigger the relay · '
    if (command.kind !== 'shoot') return ''
    const shot = basketball.shotEstimate(match, basketball.athleteById(match, command.athlete))
    return `${shot.points} pt · ${Math.round(shot.range)} ft · ${shot.pressure ? 'contested' : 'open'} · ~${shot.chance}% · `
  },
  noOrders: () => 'Recover stamina on base assignments this turn.',
  previewRoute(match, command, plan) {
    if (command.kind === 'track-pop' || command.kind === 'tag-roll') {
      const defender = basketball.athleteById(match, command.athlete)
      const goal = basketball.screenCoverageTarget(match, command)
      const reach = basketball.projectAssignment(match, defender, command)
      return { intended: [defender.position, goal], path: [defender.position, reach], blocked: distance(reach, goal) > 3,
        stamina: signatureOrderCost(defender, command, basketball.ACTIONS[command.kind].stamina) }
    }
    const route = basketball.previewDrive(match, command, plan)
    return route && { intended: route.intended, path: route.path, blocked: route.cause !== 'clear', stamina: route.stamina }
  },
  previewTarget(match, command, plan) {
    if (command.kind === 'drive') return basketball.previewDrive(match, command, plan)?.intended.at(-1)
    if (command.kind === 'shoot' || command.kind === 'catch-shoot') {
      return basketball.attackingBasket(match, basketball.athleteById(match, command.athlete).team)
    }
    if (command.kind === 'screen') {
      const holder = basketball.athleteById(match, match.holder)
      return match.athletes.filter(player => player.team !== holder.team && distance(player.position, holder.position) <= 8)
        .sort((a, b) => distance(a.position, holder.position) - distance(b.position, holder.position))[0]?.position
    }
    if (command.kind === 'pop-screen') return basketball.popTarget(match, basketball.athleteById(match, command.athlete))
    if (command.kind === 'roll-screen') return basketball.rollTarget(basketball.athleteById(match, command.athlete), match)
    if (command.kind === 'seal-post' || command.kind === 'wall-rim') return basketball.projectAssignment(match, basketball.athleteById(match, command.athlete), command)
    if (command.kind === 'track-pop' || command.kind === 'tag-roll') return basketball.screenCoverageTarget(match, command)
    if (command.kind === 'cut' || command.kind === 'cut-and-finish') return basketball.cutTargets(match, basketball.possessionTeam(match))[command.target]
    if ('target' in command && typeof command.target === 'string') {
      const receiver = basketball.athleteById(match, command.target)
      return basketball.projectAssignment(match, receiver, plan.find(queued => queued.athlete === receiver.id))
    }
  },
  teamOrder(match) {
    const rotation = match.rotation
    const command = basketball.rotationOrder(match)
    if (!rotation || !command) return
    const incoming = rotation.players[basketball.otherTeam(rotation.active)]
    if (command.kind === 'schedule-substitute') return { command,
      label: `Schedule ${incoming.name} · ${incoming.stamina} STA`, hint: 'Use one order now. The reserve enters at the next inbound.' }
    if (command.kind === 'cancel-substitute') return { command, label: 'Cancel scheduled substitution',
      hint: 'Use one order to keep the current player on court.' }
    return { command, label: `Sub in ${incoming.name} · ${incoming.stamina} STA`, hint: 'Use one order to switch players at this inbound.' }
  },
  lineupDetail: match => {
    const rotation = match.rotation
    if (!rotation) return ''
    const bench = rotation.players[basketball.otherTeam(rotation.active)]
    const active = rotation.players[rotation.active]
    const change = rotation.requested ? `${bench.name} scheduled for the next inbound`
      : match.phase === 'inbound' ? 'Substitution available' : 'Next opportunity at an inbound'
    return `On court · ${active.name} · ${active.stamina} STA · ${rotation.turns[rotation.active]} ${rotation.turns[rotation.active] === 1 ? 'turn' : 'turns'} played · Bench · ${bench.name} · ${bench.stamina} STA${bench.signature ? ` · ${SIGNATURES[bench.signature].label}` : ''} · ${change}`
  },
  opponent: basketballAI,
  resolveTurn: basketball.resolveTurn,
  draw: drawBasketball,
  baseAssignment: basketball.baseAssignment,
  teamTactics: { enabled: basketball.tacticsEnabled, attack: basketball.ATTACK_SHAPES, defense: basketball.DEFENSE_SHAPES,
    current: basketball.currentTactics, set: basketball.setTactics },
  clockDetail: match => {
    if (!basketball.fullCourt(match)) return 'Planning'
    const phase = match.phase === 'inbound' ? 'Inbound' : match.phase === 'transition' ? 'Fast break' : 'Half-court attack'
    return `P${match.turn <= basketball.PERIOD_TURNS ? '1' : '2'} · ${phase} · ${match.possessionClock} on clock`
  },
  opponentDetail: () => 'Balanced',
}

const soccerView: SportView<soccer.Match, soccer.Command> = {
  id: 'soccer',
  surfaceName: 'Full pitch',
  intro: 'Start with a carry or pass at midfield. Queue a teammate’s run to open a lane.',
  width: soccer.PITCH.width,
  height: soccer.PITCH.length,
  turnLimit: soccer.TURN_LIMIT,
  create: (seed, limit) => soccer.createMatch(seed, 0, limit, defense.value as soccer.DefenseShape),
  practices: [
    {
      name: 'Beat the press',
      create: soccer.createPressPractice,
      intro: 'Send Adeyemi through the middle and play Reed’s through ball before the press closes.',
      steps: [
        { label: 'Reed · Through ball to Adeyemi', athlete: '0-6', kind: 'through', target: '0-9' },
        { label: 'Adeyemi · Run into the middle', athlete: '0-9', kind: 'run', target: 1 },
      ],
    },
    {
      name: 'Practice a cross',
      create: soccer.createBoxCrossPractice,
      intro: 'The defenders are crowded at the far post. Send Adeyemi to the near post to meet Vale’s cross.',
      steps: [
        { label: 'Vale · Cross to Adeyemi', athlete: '0-8', kind: 'cross', target: '0-9' },
        { label: 'Adeyemi · Attack near post', athlete: '0-9', kind: 'box-run', target: 0 },
      ],
    },
    {
      name: 'Practice switching play',
      create: soccer.createSwitchPractice,
      intro: 'Pull the press toward Vale. Ask Ito to hold the far touchline, then switch the ball across.',
      steps: [
        { label: 'Ito · Show wide', athlete: '0-10', kind: 'show-wide' },
        { label: 'Vale · Switch play to Ito', athlete: '0-8', kind: 'switch-field', target: '0-10' },
      ],
    },
    {
      name: 'Practice an overlap and cutback',
      create: soccer.createOverlapPractice,
      intro: 'Send Mora around Vale. Play Vale’s pass into the run and have Mora cut the ball back to Reed.',
      steps: [
        { label: 'Mora · Overlap and cut back to Reed', athlete: '0-1', kind: 'overlap', target: '0-6' },
        { label: 'Vale · Pass to Mora', athlete: '0-8', kind: 'pass', target: '0-1' },
      ],
    },
    {
      name: 'Practice a byline cutback',
      create: soccer.createBylinePractice,
      intro: 'Vale has reached the byline. Bring Adeyemi back toward the penalty spot and pull the pass behind the defense.',
      steps: [
        { label: 'Adeyemi · Arrive for cutback', athlete: '0-9', kind: 'box-run', target: 2 },
        { label: 'Vale · Cutback to Adeyemi', athlete: '0-8', kind: 'cutback', target: '0-9' },
      ],
    },
    {
      name: 'Practice marking a box runner',
      create: soccer.createBoxMarkPractice,
      intro: 'Park has room to cross. Keep Diaz on the ball and send Okafor goal-side of Duarte in the box.',
      steps: [
        { label: 'Diaz · Press Park', athlete: '0-4', kind: 'press' },
        { label: 'Okafor · Mark Duarte', athlete: '0-3', kind: 'mark-runner', target: '1-9' },
      ],
    },
  ],
  limit: match => match.commandLimit,
  legalCommands: soccer.legalCommands,
  label: soccer.commandLabel,
  stamina: (match, command) => signatureOrderCost(soccer.athleteById(match, command.athlete), command, soccer.ACTIONS[command.kind].stamina),
  category(command) {
    if (soccer.isPass(command) || command.kind === 'relay') return 'Pass'
    if (command.kind === 'shoot') return 'Shoot'
    if (['overlap', 'run', 'carry', 'show-wide', 'burst-behind', 'check-feet'].includes(command.kind)) return 'Move'
    return command.kind === 'cut-and-finish' ? 'Support' : 'Defend'
  },
  preview(match, command, plan) {
    const player = soccer.athleteById(match, command.athlete)
    if (command.kind === 'shoot') {
      const shot = soccer.forecastShot(match, command, plan)
      return `${shot.pressure ? `${shot.pressure} closing` : 'Open'} · ~${shot.goal}% goal · `
    }
    if (command.kind === 'cut-and-finish') return 'Pass from a teammate to trigger the shot · '
    if (command.kind === 'box-run') return command.target === 2 ? 'Pull back for a first-time shot on a cutback · '
      : 'Meet a cross and shoot first time if free · '
    if (command.kind === 'mark-runner') return `Stay goal-side within ${soccer.BOX_MARK_RANGE} m of the catch to deny the shot · `
    if (command.kind === 'burst-behind') return 'Break into space for a through ball · start onside · '
    if (command.kind === 'check-feet') return 'Come toward the passer for a short ground outlet · '
    if (command.kind === 'press') {
      const end = soccer.previewPress(match, command)!
      const carrier = soccer.athleteById(match, match.holder)
      return distance(end, carrier.position) <= 3.4 ? 'Can challenge the carrier in place · ' : 'Needs a closer starting position · '
    }
    if (command.kind === 'rotate-box') return `Cover the zone · get goal-side within ${soccer.BOX_ROTATION_RANGE} m to deny the shot · `
    if (command.kind === 'relay') return 'Pass to this athlete to trigger the relay · '
    if (command.kind === 'overlap') {
      if (!command.target) return 'Run outside the winger to offer a pass · '
      const second = soccer.previewCutback(match, command, plan)
      return second ? `Pass to the runner first · cutback ~${Math.round(second.chance)}% on current assignments · `
        : 'Pass to the runner first · target may be outside the cutback lane · '
    }
    if (command.kind === 'track-overlap') return `Follow the fullback · get within ${soccer.TRACK_OVERLAP_RANGE} m to close off a cutback · `
    if (soccer.isPass(command)) {
      const pass = soccer.previewPass(match, command, plan)
      if (pass.offside) return 'Offside · '
      if (!pass.available) return 'Receiver is outside the delivery lane on these orders · '
      const lane = pass.defenders.length === 0 ? 'Clear' : pass.defenders.length === 1 ? 'Guarded' : 'Crowded'
      return `${lane}${command.kind === 'switch-field' ? ' landing' : ''} · ~${Math.round(pass.chance)}%${combinationDetail(player, pass.matched)} · `
    }
    return ''
  },
  noOrders: athlete => athlete.role === 'GK'
    ? 'Your keeper tracks the ball and attempts saves automatically.'
    : 'Recover stamina while your team keeps its shape.',
  previewRoute(match, command) {
    if (!['box-run', 'mark-runner', 'burst-behind', 'check-feet', 'rotate-box'].includes(command.kind)) return
    const player = soccer.athleteById(match, command.athlete)
    const start = player.position
    const target = soccer.commandTarget(match, command)!
    const to = soccer.previewMovement(match, command)!
    return { intended: [start, target], path: [start, to], blocked: distance(to, target) > 3,
      stamina: signatureOrderCost(player, command, soccer.ACTIONS[command.kind].stamina) }
  },
  previewTarget(match, command, plan) {
    return soccer.isPass(command)
      ? soccer.previewPass(match, command, plan).destination : soccer.previewMovement(match, command) ?? soccer.commandTarget(match, command)
  },
  previewLine(match, command) {
    if (!soccer.isPass(command)) return
    const player = soccer.athleteById(match, command.athlete)
    return { x: soccer.offsideBoundary(match, player), label: 'OFFSIDE LINE' }
  },
  teamTactics: { attack: soccer.ATTACK_SHAPES, defense: soccer.DEFENSE_SHAPES, current: soccer.currentTactics, set: soccer.setTactics },
  attackDirection: soccer.direction,
  opponent: soccerAI,
  resolveTurn: soccer.resolveTurn,
  draw: drawSoccer,
  baseAssignment: soccer.baseAssignment,
  opponentDetail: match => soccer.SHAPE_NAMES[match.shapes[1]],
  clockDetail(match, portrait, team) {
    const forwards = soccer.direction(match, team) === 1
    const attack = portrait ? (forwards ? 'up' : 'down') : (forwards ? 'right' : 'left')
    return `${match.turn <= soccer.HALF_TURNS ? '1st' : '2nd'} half · Attack ${attack}`
  },
}

function mountHockey(signal: AbortSignal, season?: SeasonMatch<hockey.Match, hockey.Command> & { style: HockeyStyle },
  trial?: Extract<BuildTrial, { sport: 'hockey' }>, local?: LocalMatch) {
  const hockeyView: SportView<hockey.Match, hockey.Command> = {
    id: 'hockey',
    surfaceName: 'Ice rink',
    intro: 'Advance the puck, set up a one-timer, or call in fresh skaters from your goalie’s order list.',
    width: hockey.RINK.width,
    height: hockey.RINK.height,
    turnLimit: hockey.TURN_LIMIT,
    create: seed => hockey.createMatch(seed),
    limit: () => 3,
    practices: [{
      name: 'Practice a screened one-timer',
      intro: 'Pass to Vale while Okafor screens the goalie. Ready Vale’s shot on the same turn.',
      create: hockey.createRushPractice,
      steps: [
        { label: 'Reed · Pass to Vale', athlete: '0-0', kind: 'pass', target: '0-1' },
        { label: 'Vale · Ready one-timer', athlete: '0-1', kind: 'one-timer' },
        { label: 'Okafor · Screen the goalie', athlete: '0-2', kind: 'screen' },
      ],
    }, {
      name: 'Practice a bank breakout',
      create: hockey.createBreakoutPractice,
      intro: 'Send Vale to the boards. Bank Blake’s pass around the forecheck to reach the outlet.',
      steps: [
        { label: 'Vale · Show at the boards', athlete: '0-1', kind: 'show-outlet' },
        { label: 'Blake · Bank outlet to Vale', athlete: '0-3', kind: 'wall-outlet', target: '0-1' },
      ],
    }, {
      name: 'Practice a back-post one-timer',
      create: hockey.createBackPostPractice,
      intro: 'Send Okafor to the far post. Use Reed’s pass to meet the run before a defender covers it.',
      steps: [
        { label: 'Okafor · Attack the back post', athlete: '0-2', kind: 'back-post-run' },
        { label: 'Reed · Pass to Okafor', athlete: '0-0', kind: 'pass', target: '0-2' },
      ],
    }],
    legalCommands: hockey.legalCommands,
    label: hockey.commandLabel,
    stamina: (match, order) => signatureOrderCost(hockey.athleteById(match, order.athlete), order, hockey.ACTIONS[order.kind].stamina),
    category(order) {
      if (order.kind === 'pass' || order.kind === 'wall-outlet') return 'Pass'
      if (order.kind === 'shoot' || order.kind === 'one-timer' || hockey.postRun(order.kind) || order.kind === 'walk-point' || order.kind === 'backdoor-tip') return 'Shoot'
      if (order.kind === 'skate' || order.kind === 'carry') return 'Move'
      return order.kind === 'guard' || order.kind === 'cover-back-post' || order.kind === 'forecheck' ? 'Defend' : 'Support'
    },
    preview(match, order, plan) {
      const athlete = hockey.athleteById(match, order.athlete)
      if (order.kind === 'schedule-change') return 'Next change window · '
      if (order.kind === 'change') return `${hockey.reserveStamina(match, athlete.team)}% line stamina · `
      if (order.kind === 'wall-flash') return 'Extra stride to meet a bank outlet · '
      if (order.kind === 'wall-outlet' || order.kind === 'pass') {
        const delivery = hockey.forecastDelivery(match, order, plan)
        const pressure = delivery.reader ? `${delivery.reader} reads the boards` : delivery.defenders
          ? `${delivery.defenders} in the lane` : 'Clear lane'
        return `${order.kind === 'wall-outlet' ? 'Board route · ' : ''}${pressure} · ~${Math.round(delivery.chance)}%${combinationDetail(athlete, delivery.matched)} · `
      }
      if (order.kind === 'shoot' || order.kind === 'one-timer' || hockey.postRun(order.kind) || order.kind === 'walk-point' || order.kind === 'backdoor-tip') {
        const shot = hockey.forecastShot(match, order, plan)
        const reception = order.kind === 'one-timer' || order.kind === 'backdoor-tip' || hockey.postRun(order.kind)
        if (reception && !shot.receivingPass) return 'Needs a pass · '
        if (!shot.atPost) return 'Falls short of the back post · '
        const screen = shot.screen ? shot.partial ? `${shot.screen} gives a partial screen · ` : `Screen set by ${shot.screen} · ` : ''
        return `${screen}${shot.pressure ? `${shot.pressure} closing · ` : ''}~${shot.goal}% goal${reception ? ' if received' : ''} · `
      }
      return ''
    },
    noOrders: athlete => athlete.role === 'GK' ? 'The goalie tracks the puck and handles saves automatically.'
      : 'Recover stamina on base assignments this turn.',
    previewTarget: (match, order, plan) => order.kind === 'wall-outlet' || order.kind === 'pass'
      ? hockey.forecastDelivery(match, order, plan).destination : hockey.previewSkating(match, order) ?? hockey.commandTarget(match, order),
    previewVia: (match, order, to) => order.kind === 'wall-outlet'
      ? hockey.bankPoint(hockey.athleteById(match, order.athlete).position, to) : undefined,
    attackDirection: hockey.direction,
    opponent: (match, team) => hockeyAI(match, team, season?.style),
    resolveTurn: hockey.resolveTurn,
    draw: drawHockey,
    baseAssignment: hockey.baseAssignment,
    teamTactics: { attack: hockey.ATTACK_SHAPES, defense: hockey.DEFENSE_SHAPES, current: hockey.currentTactics, set: hockey.setTactics },
    bench(match, team) {
      const lines = hockey.lineupLines(match, team).map(line => ({ ...line, skaters: line.skaters.map(skater => ({
        ...skater, ability: skater.signature ? SIGNATURES[skater.signature].label : undefined,
      })) }))
      if (local) return { lines, pending: false }
      const intermission = match.turn % hockey.PERIOD_TURNS === 0 && match.turn < hockey.TURN_LIMIT
      const window = match.turn > hockey.TURN_LIMIT ? undefined : intermission ? 'Intermission follows this turn.'
        : hockey.athleteById(match, match.holder).team === team
          ? 'You have the puck. A change needs a loss of possession or the intermission.'
          : 'The opponent has the puck. A change can go through if they keep possession.'
      return { lines, pending: Boolean(match.lineChangePending), window,
        command: hockey.legalCommands(match, '0-5').find(order => order.kind === 'schedule-change' || order.kind === 'cancel-change') }
    },
    opponentDetail: match => `Line ${match.lines[1] + 1}`,
    lineupDetail: (match, _portrait, team) => `On ice · Line ${match.lines[team] + 1} · Reserve ${hockey.reserveStamina(match, team)}% stamina`,
    teamOrder(match, team) {
      const command = hockey.legalCommands(match, `${team}-5`).find(order => order.kind === 'change')
      if (command) return { command, label: `Call line ${2 - match.lines[team]}`,
        hint: 'Uses one order. The line changes if the opponent has the puck when the turn ends.' }
    },
    clockDetail(match, portrait, team) {
      const forwards = hockey.direction(match, team) === 1
      const attack = portrait ? (forwards ? 'up' : 'down') : (forwards ? 'right' : 'left')
      return `Period ${hockey.period(match)} · Attack ${attack}`
    },
  }
  mountGame(trial ? buildTrialView(hockeyView, trial.match, trial.athleteId) : hockeyView, signal, season, local)
}

function mountFootball(signal: AbortSignal, season?: SeasonMatch<football.Match, football.Command> & { style: FootballStyle },
  trial?: Extract<BuildTrial, { sport: 'football' }>, local?: LocalMatch) {
  const footballView: SportView<football.Match, football.Command> = {
    id: 'football',
    turnName: 'Snap',
    surfaceName: 'Gridiron',
    intro: 'Pick a play with your quarterback and adjust two assignments. Blue marks the snap, gold marks the first down.',
    width: football.FIELD.width,
    height: football.FIELD.height,
    turnLimit: football.TURN_LIMIT,
    create: seed => football.createMatch(seed),
    practices: [{
      name: 'Practice third and five',
      intro: 'Go to Vale on a slant. Give Blake pass protection and commit all three orders on this snap.',
      create: football.createThirdDownPractice,
      steps: [
        { label: 'Reed · Quick pass to Vale', athlete: '0-o-0', kind: 'quick-pass', target: '0-o-7' },
        { label: 'Vale · Cut on a slant', athlete: '0-o-7', kind: 'slant' },
        { label: 'Blake · Pass protect', athlete: '0-o-2', kind: 'protect' },
      ],
    }, {
      name: 'Practice play-action',
      create: football.createPlayActionPractice,
      intro: 'The defense is expecting a run from Power. Fake the handoff, send Vale on a slant and protect the quarterback.',
      steps: [
        { label: 'Reed · Play-action to Vale', athlete: '0-o-0', kind: 'play-action', target: '0-o-7' },
        { label: 'Vale · Cut on a slant', athlete: '0-o-7', kind: 'slant' },
        { label: 'Blake · Pass protect', athlete: '0-o-2', kind: 'protect' },
      ],
    }, {
      name: 'Practice an edge pickup',
      create: football.createEdgePractice,
      intro: 'The left edge threatens the quarterback on third and long. Keep Imani in to pick up that rusher while Vale runs the deep route.',
      steps: [
        { label: 'Imani · Pick up left edge', athlete: '0-o-1', kind: 'pick-up-left' },
        { label: 'Vale · Run a go route', athlete: '0-o-7', kind: 'go' },
        { label: 'Reed · Deep pass to Vale', athlete: '0-o-0', kind: 'deep-pass', target: '0-o-7' },
      ],
    }, {
      name: 'Practice a flat outlet',
      create: football.createFlatPractice,
      intro: 'Send Imani out of the backfield and give Reed a short throw. A defender covering short on that side can close the window.',
      steps: [
        { label: 'Imani · Release to the flat', athlete: '0-o-1', kind: 'release-flat' },
        { label: 'Reed · Flat pass to Imani', athlete: '0-o-0', kind: 'flat-pass', target: '0-o-1' },
      ],
    }],
    limit: () => 3,
    legalCommands: football.legalCommands,
    label: football.commandLabel,
    stamina: (match, order) => signatureOrderCost(match.athletes.find(player => player.id === order.athlete)!, order, football.ACTIONS[order.kind].stamina),
    category(order) {
      if (['slant', 'shallow-cross', 'go', 'comeback', 'release-flat'].includes(order.kind)) return 'Routes'
      if (['protect', 'run-block', 'chip-release', 'pick-up-left', 'pick-up-right'].includes(order.kind)) return 'Protection'
      if (['blitz', 'fill', 'plug-middle', 'set-edge', 'cover-short', 'cover-deep', 'rush-kick'].includes(order.kind)) return 'Coverage'
      if ('target' in order) return 'Pass'
      return order.kind === 'punt' || order.kind === 'field-goal' ? 'Kick' : 'Run'
    },
    preview(match, order, plan) {
      if (order.kind === 'comeback') return 'Cuts back underneath a deep shell · '
      if (order.kind === 'chip-release') return 'Partial protection and a short outlet · '
      if (order.kind === 'pick-up-left' || order.kind === 'pick-up-right') return 'Picks up one rusher on this edge · '
      if (order.kind === 'plug-middle') return 'Stops an inside handoff · Leaves the edge open · '
      if (order.kind === 'set-edge') return 'Stops a sweep to this side · Leaves the middle open · '
      if (order.kind === 'release-flat') return 'Available for a flat pass · '
      if ('target' in order || order.kind === 'field-goal') {
        const reading = football.playEstimate(match, order, plan)
        if (reading.outletUnavailable) return 'Queue the back to release to the flat · '
        return order.kind === 'field-goal' ? `~${reading.chance}% make · `
          : `${order.kind === 'play-action' ? 'Targets run fits · ' : order.kind === 'hot-read' ? 'Beats the blitz · ' : order.kind === 'cross-pass' ? 'Short route under coverage · ' : ''}~${reading.chance}% catch · ${Math.round(reading.sack)}% sack · ${reading.yards} yd${combinationDetail(match.athletes.find(player => player.id === order.athlete)!, reading.matched === true)} · `
      }
      if (order.kind === 'inside' || order.kind === 'sweep-left' || order.kind === 'sweep-right') {
        return `~${football.playEstimate(match, order, plan).yards} yd base · `
      }
      if (order.kind === 'shallow-cross') return 'Supports a shallow pass · '
      if (order.kind === 'slant') return 'Supports a quick pass · '
      if (order.kind === 'go') return 'Supports a deep pass · '
      return ''
    },
    noOrders: () => 'This athlete follows their base assignment and recovers stamina on this snap.',
    previewTarget: football.commandTarget,
    attackDirection: football.direction,
    opponent: (match, team) => footballAI(match, team, season?.style),
    resolveTurn: football.resolveTurn,
    draw: drawFootball,
    drawLive: drawFootballMarks,
    baseAssignment: football.baseAssignment,
    defensiveScheme: { options: football.DEFENSIVE_SCHEMES, current: football.currentDefensiveScheme, set: football.setDefensiveScheme, forecast: football.forecastDefense },
    formation: { options: football.FORMATIONS, current: match => match.offense === 0 ? (match.formation ?? 'balanced') : undefined,
      set: football.setFormation },
    clockDetail: match => `Q${football.quarter(match)} · ${football.downLabel(match)}`,
    opponentDetail: match => match.offense === 1 ? 'Offense' : 'Defense',
    lineupDetail(match, portrait) {
      const forward = football.direction(match, match.offense) === 1
      const attack = portrait ? (forward ? 'up' : 'down') : (forward ? 'right' : 'left')
      return `${teamNames(match)[match.offense]} offense · ${football.spotLabel(match.yard)} · Attack ${attack}`
    },
  }
  mountGame(trial ? buildTrialView(footballView, trial.match, trial.athleteId) : footballView, signal, season, local)
}

const selector = document.getElementById('sport') as HTMLSelectElement
const defense = document.getElementById('defense') as HTMLSelectElement
const clubNav = document.getElementById('club-nav') as HTMLButtonElement
const quickMode = document.getElementById('quick-mode') as HTMLSelectElement
const clubScreen = document.getElementById('club-screen')!
const matchScreen = document.getElementById('match-screen')!
const warning = document.getElementById('save-warning')!
const key = 'turn-pro-club-v1'
const previousKey = 'turn-pro-steam-preview-club-v1'
const guideKey = `${key}-guide-v1`
const quickStart = document.getElementById('quick-start')!
const quickStartTitle = document.getElementById('quick-start-title')!
const quickStartCopy = document.getElementById('quick-start-copy')!
const startGuide = document.getElementById('start-guide') as HTMLButtonElement
const skipGuide = document.getElementById('skip-guide') as HTMLButtonElement
const resumeQuick = document.getElementById('resume-quick') as HTMLButtonElement
let guideSeen = false
let screen: 'quick' | 'club' | 'fixture' | 'trial' | 'rehearsal' = 'quick'
let returningBuild: BuildDraft | undefined
let route = new AbortController()
let club: Club | null = null
let lastSaved: string | null = null
const desktopSave = (window as Window & {
  turnProCareerSave?: { read(): string | null | undefined; write(json: string): boolean }
}).turnProCareerSave

function warn(message: string) {
  warning.hidden = !message
  warning.textContent = message
}

function verifyClub(state: Club) {
  const upgraded = upgradeClubFixture(state)
  if (upgraded === state && state.pending) openClubFixture(state)
  return upgraded
}

try {
  const nativeSave = desktopSave ? desktopSave.read() : null
  if (nativeSave === undefined) throw new Error('Desktop save unavailable')
  if (nativeSave === null) lastSaved = localStorage.getItem(key)
  const saved = nativeSave ?? lastSaved ?? localStorage.getItem(previousKey)
  if (saved !== null) {
    const state = readClub(saved)
    const verified = verifyClub(state)
    if (verified !== state || desktopSave && nativeSave === null) updateClub(verified)
    else club = verified
  }
} catch {
  warn('Could not open the local club save. You can import an earlier export from the club screen.')
}

function updateClub(next: Club) {
  club = next
  try {
    if (!desktopSave && localStorage.getItem(key) !== lastSaved) {
      warn('The local save changed in another tab. Export this club to keep your current progress.')
      return
    }
    const json = JSON.stringify(next)
    if (desktopSave) {
      if (!desktopSave.write(json)) throw new Error('Desktop save unavailable')
    } else localStorage.setItem(key, json)
    lastSaved = json
    warn('')
  } catch {
    warn('Turn Pro could not save the club. Export the save from the club screen to keep your progress.')
  }
}

try {
  guideSeen = localStorage.getItem(guideKey) === 'seen'
} catch {
  // The welcome card can still be dismissed for the current session.
}

function renderQuickStart() {
  const resume = Boolean(club?.pending)
  quickStart.hidden = screen !== 'quick' || quickMode.value === 'local' || (!resume && (guideSeen || Boolean(club)))
  startGuide.hidden = resume
  skipGuide.hidden = resume
  resumeQuick.hidden = !resume
  quickStartTitle.textContent = resume ? 'A club fixture is in progress' : 'Learn your first play'
  quickStartCopy.textContent = resume ? 'Pick up from your last committed turn.' : 'Follow one guided turn, then try a full match.'
}

function dismissGuide() {
  guideSeen = true
  try { localStorage.setItem(guideKey, 'seen') } catch {
    // The in-memory setting still applies.
  }
  renderQuickStart()
}

function changeScreen(next: typeof screen) {
  route.abort()
  route = new AbortController()
  screen = next
  clubScreen.hidden = next !== 'club'
  matchScreen.hidden = next === 'club'
  selector.hidden = next !== 'quick'
  quickMode.hidden = next !== 'quick'
  document.getElementById('restart')!.hidden = next !== 'quick'
  document.getElementById('quick-defense')!.hidden = next !== 'quick'
  clubNav.textContent = next === 'club' ? 'Quick match' : next === 'fixture' || next === 'rehearsal' ? 'Back to club' : next === 'trial' ? 'Back to builds' : 'Club season'
  renderQuickStart()
}

function basketballDefense(style: DefenseStyle): typeof basketballView {
  return { ...basketballView, opponent: (match, team) => basketballAI(match, team, style),
    opponentDetail: () => DEFENSE_NAMES[style] }
}

function showQuick(resetDefense: boolean) {
  changeScreen('quick')
  const local = quickMode.value === 'local' ? { exit() {
    quickMode.value = 'solo'
    showQuick(true)
    quickMode.focus()
  } } : undefined
  if (local) document.getElementById('quick-defense')!.hidden = true
  if (selector.value === 'hockey' || selector.value === 'football') {
    document.getElementById('quick-defense')!.hidden = true
    if (selector.value === 'hockey') mountHockey(route.signal, undefined, undefined, local)
    else mountFootball(route.signal, undefined, undefined, local)
    return
  }
  if (resetDefense) {
    const options = selector.value === 'soccer' ? soccer.SHAPE_NAMES : DEFENSE_NAMES
    defense.replaceChildren(...Object.entries(options).map(([value, label]) => new Option(label, value)))
  }
  if (selector.value === 'soccer') {
    const view = local ? { ...soccerView, create: (seed: number, limit: 3 | 4) => soccer.createMatch(seed, 0, limit) } : soccerView
    mountGame(view, route.signal, undefined, local)
  } else {
    mountGame(basketballDefense(defense.value as DefenseStyle), route.signal, undefined, local)
  }
}

function enterFixture(focus?: FocusId, bench?: BasketballBenchChoice) {
  if (!club) return
  const opening = !club.pending ? nextFixture(club) : undefined
  const active = club.pending ? upgradeClubFixture(club) : beginClubFixture(club, focus, bench)
  const rivalry = active.pending?.start?.rivalry?.featured
  const featured = active.pending?.start?.rival?.lineup.find(player => player.rivalId === rivalry?.id)
  const entrance = opening ? { stage: opening.stage, week: opening.week,
    rival: featured && rivalry ? `${featured.name} · ${rivalTitle[rivalry.reason]}` : undefined, rivalId: featured?.rivalId } : undefined
  const session = openClubFixture(active)
  if (active !== club) updateClub(active)
  changeScreen('fixture')
  const assignment = fieldworkProgress(active)
  const fieldwork = assignment?.available && active.pending?.focus?.id === assignment.focus
    ? { athlete: profile(assignment.athlete).name, met: session.history.some(turn => fieldworkAchievement(assignment, turn.events)) }
    : undefined
  const saveTurn = (orders: readonly PlanCommand[], match: VersionedMatch, formation: football.Formation | undefined,
    opponent: readonly PlanCommand[], events: readonly TurnEvent[]) => {
    const previous = club!
    const pendingFocus = previous.pending?.focus
    const starting = previous.pending?.start
    const earned = pendingFocus && creditFocus(pendingFocus, events)
    const next = saveClubTurn(previous, orders, match, formation, opponent, events)
    if (assignment && fieldwork && fieldworkAchievement(assignment, events)) fieldwork.met = true
    updateClub(next)
    if (next.pending) return { milestones: [], focus: next.pending.focus, fieldworkMet: fieldwork?.met }
    let reward: string | undefined
    const milestones = next.roster.flatMap((athlete, index) => {
      const before = previous.roster[index]
      const startingSlot = starting?.starters.indexOf(athlete.id) ?? -1
      if (starting && startingSlot !== -1 && earned && focusMatchesAthlete(earned, fixtureAthleteName(starting, startingSlot) ?? '', athlete.id)) {
        const { skill } = MATCH_FOCUSES[earned.id]
        const trained = athlete.technical[session.sport][skill] > before.technical[session.sport][skill]
        reward = `${earned.athlete} gained ${FOCUS_XP} XP${trained ? ` and +1 ${DRILLS[session.sport][skill].toLowerCase()}` : ''}.`
      }
      const info = profile(athlete.id)
      const role = athlete.specialty
      const rank = specialtyRank(athlete.mastery[role])
      const progress = development(athlete, session.sport)
      const milestones = []
      if (rank !== specialtyRank(before.mastery[role])) {
        milestones.push(`${info.name} · ${role} · ${rank}${athlete.mastery[role] >= BRANCH_MASTERY && !athlete.branches[role] ? ' · Branch ready' : ''}`)
      }
      if (info.potential === session.sport && progress > 3 && progress > development(before, session.sport)) {
        milestones.push(`${info.name} reached +${progress} skill in ${session.sport}.`)
      }
      return milestones
    })
    const honor = broadcastHonor(nextFixture(previous), next, next.season)
    if (honor === 'cup') milestones.unshift('Cup won · Trophy added to this season')
    if (next.objective?.completedAt !== undefined && previous.objective?.completedAt === undefined) {
      milestones.unshift('Season objective completed · Next preseason clinic earned')
    }
    for (const rival of next.athleteRivalries?.athletes ?? []) {
      const prior = previous.athleteRivalries?.athletes.find(entry => entry.id === rival.id)
      if (rival.last.season !== next.season || rival.last.fixture !== next.results.length - 1) continue
      if (!prior) milestones.unshift(`New athlete rival · ${rival.name}, ${rivalTitle[rival.reason]}`)
      else if (rival.phase === 'settled' && prior.phase !== 'settled') milestones.unshift(`Rivalry settled · ${rival.name}`)
      else if (rival.wins > prior.wins) milestones.unshift(`Rematch won · ${rival.name}`)
    }
    const progress = fieldworkProgress(previous)
    if (progress && !previous.coaching?.certifications?.[session.sport] && next.coaching?.certifications?.[session.sport]) {
      milestones.unshift('Coaching certification earned · Match rehearsals unlocked')
    } else if (progress && (next.coaching?.assignment?.fixtures.length ?? 0) > progress.fixtures.length) {
      milestones.unshift('Coaching assignment · First fixture credited')
    }
    return { milestones, honor, focus: earned, reward, fieldworkMet: fieldwork?.met, recap: fixtureRecap(previous, next, next.season, session.sport) }
  }
  const savedFocus = active.pending?.focus
  const reviewAthlete = (id: string) => showClub({ id, sport: session.sport })
  const options = { saveTurn, focus: savedFocus, fieldwork, reviewAthlete, entrance, reviewFixture: () => showClub(undefined, true) }
  if (session.sport === 'basketball') mountGame(basketballDefense(session.defense), route.signal, { ...session, ...options })
  else if (session.sport === 'soccer') mountGame(soccerView, route.signal, { ...session, ...options })
  else if (session.sport === 'hockey') mountHockey(route.signal, { ...session, ...options })
  else mountFootball(route.signal, { ...session, ...options })
  document.querySelector<HTMLButtonElement>('#lineup button[aria-pressed="true"]')?.focus({ preventScroll: Boolean(entrance) })
  if (entrance) window.scrollTo(0, 0)
}

function rehearseFixture(focus?: FocusId, bench?: BasketballBenchChoice) {
  if (!club || club.pending) return
  const fixture = nextFixture(club)
  if (!fixture || !club.coaching?.certifications?.[fixture.sport]) return
  let sample = beginClubFixture(club, focus, bench)
  const snapshots: Club[] = []
  function mountRehearsal() {
    const session = openClubFixture(sample)
    changeScreen('rehearsal')
    const rehearsal = {
      canRewind: () => snapshots.length > 0,
      rewind() {
        const previous = snapshots.pop()
        if (!previous) return
        sample = previous
        mountRehearsal()
      },
    }
    const saveTurn = (orders: readonly PlanCommand[], match: VersionedMatch, formation: football.Formation | undefined,
      opponent: readonly PlanCommand[], events: readonly TurnEvent[]) => {
      const result = saveClubTurn(sample, orders, match, formation, opponent, events)
      snapshots.push(sample)
      sample = result
      return { milestones: [], focus: result.pending?.focus }
    }
    const options = { saveTurn, rehearsal, focus: sample.pending?.focus, reviewAthlete: () => showClub() }
    if (session.sport === 'basketball') mountGame(basketballDefense(session.defense), route.signal, { ...session, ...options })
    else if (session.sport === 'soccer') mountGame(soccerView, route.signal, { ...session, ...options })
    else if (session.sport === 'hockey') mountHockey(route.signal, { ...session, ...options })
    else mountFootball(route.signal, { ...session, ...options })
    document.querySelector<HTMLButtonElement>('#lineup button[aria-pressed="true"]')?.focus()
  }
  mountRehearsal()
}

function buildTrialView<S extends VersionedMatch, C extends PlanCommand>(sport: SportView<S, C>, sample: S, id: string): SportView<S, C> {
  return {
    ...sport, create: () => structuredClone(sample),
    turnLimit: 1, turns: undefined, practices: [], trialAthlete: id,
    intro: 'Build trial · Resolve one turn, then return to compare the other loadout. Career progress is unaffected.',
  }
}

function practiceBuild(draft: BuildDraft, equipped: boolean) {
  if (!club) return
  const { id, sport, slot, loadout, situation } = draft
  const trial = createBuildTrial(club, id, sport, slot, equipped ? equippedLoadout(clubAthlete(club, id), sport) : loadout, situation)
  returningBuild = draft
  changeScreen('trial')
  if (trial.sport === 'basketball') mountGame(buildTrialView(basketballView, trial.match, trial.athleteId), route.signal)
  else if (trial.sport === 'soccer') mountGame(buildTrialView(soccerView, trial.match, trial.athleteId), route.signal)
  else if (trial.sport === 'hockey') mountHockey(route.signal, undefined, trial)
  else mountFootball(route.signal, undefined, trial)
  document.querySelector<HTMLButtonElement>('#lineup button[aria-pressed="true"]')?.focus()
}

function showClub(history?: { id: string; sport: Sport }, fixtureReport = false) {
  const initialDraft = screen === 'trial' ? returningBuild : undefined
  returningBuild = undefined
  changeScreen('club')
  soundScene('club')
  const signal = route.signal
  mountClub(clubScreen, {
    getClub: () => club,
    update: updateClub,
    start: enterFixture,
    rehearse: rehearseFixture,
    practiceBuild,
    recruit: id => updateClub(recruit(club!, id)),
    chooseBranch: (id, branch) => updateClub(chooseMasteryBranch(club!, id, branch)),
    prioritize: (id, number) => updateClub(setFixturePriority(club!, id, number)),
    train: (id, focus) => updateClub(train(club!, id, focus)),
    trainTechnical: (id, sport, skill) => updateClub(trainTechnical(club!, id, sport, skill)),
    equip: (id, sport, technique) => updateClub(equip(club!, id, sport, technique)),
    learnSignature: (id, sport, signature) => updateClub(learnSignature(club!, id, sport, signature)),
    equipSignature: (id, sport, signature) => updateClub(equipSignature(club!, id, sport, signature)),
    specialize: (id, choice) => updateClub(specialize(club!, id, choice)),
    changeStarter: (sport, slot, id) => updateClub(setStarter(club!, sport, slot, id)),
    exportSave() {
      const file = new Blob([JSON.stringify(club, null, 2)], { type: 'application/json' })
      const href = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = href
      link.download = 'turn-pro-club.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(href), 1000)
    },
    async importSave(file) {
      if (file.size > MAX_CLUB_SAVE_SIZE) throw new Error('Invalid club save.')
      const raw = await file.text()
      if (!signal.aborted) updateClub(verifyClub(readClub(raw)))
    },
  }, signal, initialDraft, history, fixtureReport)
  if (history) clubScreen.querySelector<HTMLElement>('#club-athlete-season > summary')?.focus()
  else if (initialDraft) clubScreen.querySelector<HTMLElement>('#club-builds summary')?.focus()
  else if (fixtureReport) clubScreen.querySelector<HTMLElement>('#fixture-report-heading')?.focus()
  else clubScreen.querySelector<HTMLButtonElement>('[data-action="play"], [data-season]')?.focus()
}

selector.addEventListener('change', () => showQuick(true))
defense.addEventListener('change', () => showQuick(false))
quickMode.addEventListener('change', () => showQuick(true))
clubNav.addEventListener('click', () => screen === 'club' ? showQuick(true) : showClub())
installAuthoredAthletes({
  'action-sequences': actionSequences,
  'reception-sequences': receptionSequences,
  'contact-sequences': contactSequences,
  'defense-sequences': defenseSequences,
  'movement-sequences': movementSequences,
  'basketball-motion': basketballMotion, 'soccer-motion': soccerMotion, 'hockey-motion': hockeyMotion,
  'football-motion': footballMotion, 'keepers-motion': keeperMotion,
  ready: readyArt, portraits: athletePortraits, 'roster-portraits': rosterPortraits, 'career-portraits': careerPortraits,
  backs: backArt, keepers: keeperArt, 'keeper-stance': keeperStance, 'football-contact': footballContactArt,
  basketball: basketballArt, soccer: soccerArt, hockey: hockeyArt, football: footballArt,
})
showQuick(true)

const learn = document.getElementById('learn-dialog') as HTMLDialogElement
installPlaytest(learn)
document.getElementById('learn-nav')!.addEventListener('click', () => learn.showModal())
startGuide.addEventListener('click', () => learn.showModal())
skipGuide.addEventListener('click', () => {
  dismissGuide()
  selector.focus()
})
resumeQuick.addEventListener('click', () => enterFixture())
document.getElementById('practice-tools')!.addEventListener('click', event => {
  if ((event.target as Element).closest('button')) dismissGuide()
})
learn.addEventListener('click', event => {
  const button = (event.target as Element).closest<HTMLButtonElement>('button[data-learn]')
  if (!button) return
  learn.close()
  if (button.dataset.learn === 'club') {
    showClub()
  } else {
    quickMode.value = 'solo'
    selector.value = button.dataset.learn!
    showQuick(true)
    document.querySelector<HTMLButtonElement>('#practice-tools button')?.click()
  }
})

installDisplaySettings()
installMatchSound()
installGamepad()
