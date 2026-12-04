import type { AthleteSnapshot, TurnEvent } from './match.ts'

export const CONTRIBUTIONS = {
  scoring: { label: 'Scores', goal: 'Score in three fixtures' },
  creation: { label: 'Chances created', goal: 'Create a chance in three fixtures' },
  defense: { label: 'Defensive plays', goal: 'Make a defensive play in three fixtures' },
  support: { label: 'Support plays', goal: 'Make a support play in three fixtures' },
  signatures: { label: 'Signature uses', goal: null },
} as const

export type ContributionKind = keyof typeof CONTRIBUTIONS
export type ContributionGoal = Exclude<ContributionKind, 'signatures'>
export type ContributionTotals = Partial<Record<ContributionKind, number>>
export type PlayContribution = { athlete: string; kind: ContributionGoal }

export function isContributionKind(value: unknown): value is ContributionKind {
  return typeof value === 'string' && Object.hasOwn(CONTRIBUTIONS, value)
}

export function isContributionGoal(value: unknown): value is ContributionGoal {
  return isContributionKind(value) && value !== 'signatures'
}

export function creditPlay(events: TurnEvent[], kind: ContributionGoal, athlete: Pick<AthleteSnapshot, 'id' | 'team'>) {
  if (athlete.team !== 0) return
  const event = events.at(-1)!
  const current = event.contributions ?? (event.contributions = [])
  if (!current.some(credit => credit.athlete === athlete.id && credit.kind === kind)) {
    current.push({ athlete: athlete.id, kind })
  }
}

export function addContribution(totals: ContributionTotals, kind: ContributionKind, count = 1) {
  totals[kind] = (totals[kind] ?? 0) + count
}

export function contributionExperience(totals: ContributionTotals) {
  return 1 + Number(Object.entries(totals).some(([kind, count]) => kind !== 'signatures' && count > 0))
}

export function recordedContributions(totals: ContributionTotals) {
  return (Object.keys(CONTRIBUTIONS) as ContributionKind[]).flatMap(kind => {
    const count = totals[kind]
    return count ? [{ kind, label: CONTRIBUTIONS[kind].label, count }] : []
  })
}
