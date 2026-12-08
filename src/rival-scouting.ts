import { DEFENSE_NAMES } from './opponent.ts'
import { SHAPE_NAMES } from './soccer.ts'
import { HOCKEY_STYLES } from './hockey-opponent.ts'
import { FOOTBALL_STYLES } from './football-opponent.ts'
import { rivalDefenses, rivalSignature, rivalSportForm, seasonSchedule, type Fixture, type SeasonRecord, type Sport } from './league.ts'
import type { FixtureStart } from './fixture-start.ts'
import type { Signature } from './athlete-abilities.ts'
import type { FocusId } from './match-focus.ts'
import { initialRivalRosters, rivalLineup, type RivalPlayer } from './rival-rosters.ts'
import { prepareRivalFixture, withRivalPreparation, rivalPreparationDescription } from './rival-strategy.ts'
import { PERSONNEL_POLICY } from './rival-policy.ts'
import { ENDGAME_POLICY } from './rival-endgames.ts'

type System<T extends Sport = Sport> = Pick<Fixture, T>

interface OpponentRead {
  approach: string
  response: string
  focus?: FocusId
}

const READS: { [T in Sport]: Record<Fixture[T], OpponentRead> } = {
  basketball: {
    balanced: { approach: 'Marks the ball and protects the paint.', response: 'Use a drive to draw paint help, then look for the kick-out.' },
    pressure: { approach: 'Denies the pass to a player near the basket.', response: 'Bring up a shorter outlet or attack the open lane off the dribble.' },
    switch: { approach: 'Can trade assignments near a screen.', response: 'Look for a roll or pop away from the new defender. Check the receiver’s contest preview.' },
    help: { approach: 'Sends a second defender toward drives into the paint.', response: 'Keep a shooter wide and kick the ball out when that defender leaves them.' },
    stay: { approach: 'Keeps extra coverage on perimeter shooters.', response: 'Use a roll screen and feed the screener at the rim.', focus: 'roll-basket' },
  },
  soccer: {
    balanced: { approach: 'Keeps a standard line and presses when a defender can reach the ball.', response: 'Use a wide outlet when the nearest defender steps toward the carrier.' },
    press: { approach: 'Steps the line up and sends more players after the ball.', response: 'Time a through ball to an onside runner behind the high line.' },
    compact: { approach: 'Drops deeper and packs the middle.', response: 'Switch to a player using Show wide, then look for a cross or byline cutback.', focus: 'wide-switch' },
  },
  hockey: {
    balanced: { approach: 'Splits orders between puck pressure and protecting the slot.', response: 'Read the open lane before choosing a direct outlet or a weak-side feed.' },
    pressure: { approach: 'Commits more skaters to the forecheck.', response: 'Pair a bank pass with Show at the boards to get around the first forechecker.', focus: 'bank-breakout' },
    slot: { approach: 'Keeps more skaters around the slot and can close the far post.', response: 'Use a screen and test a one-timer from the outside lane.', focus: 'screened-goal' },
  },
  football: {
    balanced: { approach: 'Changes the front with formation and distance to the sticks.', response: 'Watch for run fits on short yardage. Play-action can punish a defender who fills early.', focus: 'fake-conversion' },
    pressure: { approach: 'Blitzes often and usually keeps a defender underneath.', response: 'Pick up the edge rush and check the quick slant against short coverage.' },
    shell: { approach: 'Keeps extra defenders deep on ordinary passing downs.', response: 'Run under the shell or use a short route to move the chains.' },
  },
}

const LABELS: { [T in Sport]: Record<Fixture[T], string> } = {
  basketball: DEFENSE_NAMES, soccer: SHAPE_NAMES, hockey: HOCKEY_STYLES, football: FOOTBALL_STYLES,
}

const SIGNATURE_RESPONSES: Partial<Record<Signature, Partial<Record<Sport, string>>>> = {
  'cut-and-finish': { basketball: 'Deny the feed or protect the cutting lane.', soccer: 'Track the cutter and stay goal-side before the pass arrives.' },
  'jump-lane': { basketball: 'Use a shorter pass clear of the defender, or move the ball by driving.', soccer: 'Use a lofted switch or cross instead of passing through their lane.' },
  'walk-point': { hockey: 'Guard the shot lane that opens after the skater moves laterally.' },
  'backdoor-tip': { hockey: 'Order a skater to cover the far post before the puck arrives.' },
  'read-the-boards': { hockey: 'Look for a direct pass to bypass the reaction to bank outlets.' },
  'hot-read': { football: 'Pair any blitz with short coverage to close the early throw.' },
  comeback: { football: 'Keep a defender underneath the break back toward the quarterback.' },
  'chip-release': { football: 'Cover the tight end underneath after the chip, especially when sending a rusher.' },
}

function defenseLabel<T extends Sport>(sport: T, system: System<T>): string {
  const labels: Record<Fixture[T], string> = LABELS[sport]
  return labels[system[sport]]
}

function opponentRead<T extends Sport>(sport: T, system: System<T>): OpponentRead {
  const reads: Record<Fixture[T], OpponentRead> = READS[sport]
  return reads[system[sport]]
}

function capturedSystem(fixture: Fixture, start?: FixtureStart): System {
  switch (start?.sport) {
    case 'basketball': return { ...fixture, basketball: start.defense }
    case 'soccer': return { ...fixture, soccer: start.match.shapes[1] }
    case 'hockey': return { ...fixture, hockey: start.style }
    case 'football': return { ...fixture, football: start.style }
    default: return fixture
  }
}

function capturedSignature(fixture: Fixture, start?: FixtureStart): Signature | undefined {
  if (!start) return rivalSignature(fixture)?.signature
  if (start.sport === 'hockey' || start.sport === 'football') return start.match.awaySignature
  return start.match.athletes.find(player => player.team === 1 && player.signature)?.signature
}

function lastMeeting(record: SeasonRecord, season: number, { sport, rival }: Fixture) {
  const index = seasonSchedule(record, season).slice(0, record.results.length)
    .findLastIndex(game => game.sport === sport && game.rival === rival)
  return index < 0 ? undefined : { score: record.results[index], season }
}

export function scoutFixture(fixture: Fixture, record: SeasonRecord, season: number, prior?: SeasonRecord, start?: FixtureStart) {
  const { rival, sport } = fixture
  const preparation = start ? start.preparation : prepareRivalFixture(record,season,fixture,prior)
  const preparedFixture = { ...fixture, ...capturedSystem(withRivalPreparation(fixture,preparation), start) }
  const label = defenseLabel(sport, preparedFixture)
  const baseLabel = defenseLabel(sport,fixture)
  const form = record.league ? rivalSportForm(record, rival, sport) : undefined
  const priorForm = prior?.league ? rivalSportForm(prior, rival, sport) : undefined
  const previousLabel = prior && defenseLabel(sport, rivalDefenses(rival, prior.league?.alternateDefenses))
  const changed = previousLabel !== undefined && previousLabel !== baseLabel
  const lineup = start ? start.rival?.lineup : record.league
    ? rivalLineup(record.league.rivals ?? initialRivalRosters(), rival, sport) : undefined
  const primary = capturedSignature(fixture, start)
  const signature = lineup ? lineup.find(player => primary && player.signature === primary)?.signature ?? lineup.find(player => player.signature)?.signature : primary
  const meeting = lastMeeting(record, season, fixture) ?? (prior && lastMeeting(prior, season - 1, fixture))
  const previous = prior?.league?.rivals ? rivalLineup(prior.league.rivals, rival, sport) : undefined
  const previousById = new Map(previous?.map((player, slot) => [player.rivalId, { player, slot }]))
  const arrivals = lineup?.filter(player => player.joined > 1 && player.joined === season)
  const changes = lineup?.flatMap((player, slot) => {
    const old = previousById.get(player.rivalId)
    return old && (old.player.training < player.training || old.slot !== slot)
      ? [{ player, trained: player.training > old.player.training, previous: old.slot !== slot ? old : undefined }] : []
  })
  const priority = (player: RivalPlayer) => Number(Boolean(player.signature)) * 10 + player.training
    + (player.build ? Math.max(player.build.passing, player.build.finishing, player.build.keeping) / 10 + player.build.defense / 4 : 0)
  const threats = lineup && [...lineup].sort((a, b) => priority(b) - priority(a)).slice(0, 3)

  const personnel = start ? start.opponentPolicy === PERSONNEL_POLICY || start.opponentPolicy === ENDGAME_POLICY : record.league?.rivals?.version === 2
  return { label, baseLabel, preparedFixture, personnel, preparation: preparation && rivalPreparationDescription(preparation),
    ...opponentRead(sport, preparedFixture), form, priorForm, previousLabel, changed, meeting, signature,
    lineup, threats, arrivals, changes, need: start ? undefined : record.league?.rivals?.needs?.[rival]?.[sport],
    signatureResponse: signature ? SIGNATURE_RESPONSES[signature]?.[sport] : undefined }
}
