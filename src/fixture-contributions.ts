import type { MatchStats } from './match-stats.ts'
import { addContribution, type ContributionTotals } from './career-contributions.ts'
import * as basketball from './basketball.ts'
import * as football from './football.ts'
import * as hockey from './hockey.ts'
import type { FixtureStart, VersionedMatch } from './fixture-start.ts'
import type { TurnEvent } from './match.ts'

// Resolve field slots against the lineup at the instant the play happened.
function slotToRoster(start: FixtureStart, match: VersionedMatch) {
  if (start.sport === 'football') {
    const gridiron = match as football.Match
    return new Map(gridiron.athletes.filter(athlete => athlete.team === 0)
      .map(athlete => [athlete.id, start.starters[football.clubPosition(gridiron, athlete)]]))
  }
  if (start.sport === 'hockey') {
    const ice = match as hockey.Match
    return new Map(ice.athletes.filter(athlete => athlete.team === 0).map(({ id, slot }) =>
      [id, start.starters[slot === 5 ? 10 : ice.lines[0] * 5 + slot]]))
  }
  const rotation = start.sport === 'basketball' ? (match as basketball.Match).rotation : undefined
  return new Map(match.athletes.filter(athlete => athlete.team === 0).map(({ id }, slot) =>
    [id, start.starters[rotation?.active && slot === rotation.slot ? 5 : slot]]))
}

export function tallyFixtureTurn(totals: Map<string, ContributionTotals>, start: FixtureStart,
  before: VersionedMatch, events: readonly TurnEvent[], stats?: Map<string, MatchStats>) {
  const lineup = slotToRoster(start, before)
  const rotation = start.sport === 'basketball' ? (before as basketball.Match).rotation : undefined
  let benchActive = Boolean(rotation?.active)
  function tally(slot: string, kind: keyof ContributionTotals) {
    const player = lineup.get(slot)
    if (!player) return
    const counts = totals.get(player) ?? {}
    addContribution(counts, kind)
    totals.set(player, counts)
  }
  for (const event of events) {
    const cue = event.cue
    if (cue?.type === 'substitution' && rotation) {
      benchActive = !benchActive
      lineup.set(`0-${rotation.slot}`, start.starters[benchActive ? 5 : rotation.slot])
    } else if (cue?.type === 'line-change' && cue.team === 0) {
      cue.athletes.forEach(({ id }, slot) => lineup.set(id, start.starters[(cue.line - 1) * 5 + slot]))
    }
    for (const credit of event.contributions ?? []) tally(credit.athlete, credit.kind)
    if (event.ability) tally(event.ability.athlete, 'signatures')
    if (stats) for (const credit of event.stats ?? []) {
      const player = lineup.get(credit.athlete)
      if (!player) continue
      const counts = stats.get(player) ?? {}
      counts[credit.stat] = (counts[credit.stat] ?? 0) + 1
      stats.set(player, counts)
    }
  }
}
