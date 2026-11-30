import type { Sport } from './league.ts'
import type { Technique } from './match.ts'

export const SPECIALTY_NAMES = ['Playmaker', 'Defender', 'Finisher', 'Speedster', 'Enforcer'] as const
export type Specialty = typeof SPECIALTY_NAMES[number]
export type Mastery = Record<Specialty, number>
export const SIGNATURE_MASTERY = 3
export const MAX_MASTERY = 6

export const MASTERY_BRANCHES = {
  Playmaker: ['thread-pass', 'tempo-control'],
  Defender: ['read-play', 'anchor'],
  Finisher: ['clean-look', 'quick-step'],
  Speedster: ['first-step', 'lane-runner'],
  Enforcer: ['hold-ground', 'close-down'],
} as const satisfies Record<Specialty, readonly Technique[]>
export type MasteryBranches = Partial<Record<Specialty, Technique>>

export function canChooseBranch(role: Specialty, branch: Technique): boolean {
  const choices: readonly Technique[] = MASTERY_BRANCHES[role]
  return choices.includes(branch)
}

export const TECHNICAL_SKILLS = ['passing', 'finishing', 'defense', 'footwork', 'contact'] as const
export type TechnicalSkill = typeof TECHNICAL_SKILLS[number]
export type TechnicalTraining = Record<Sport, Record<TechnicalSkill, number>>
export const TECHNICAL_PREREQUISITE = 3
export const MAX_TECHNICAL_RANK = 2

export const DRILLS: Record<Sport, Record<TechnicalSkill, string>> = {
  basketball: { passing: 'Passing', finishing: 'Shooting', defense: 'Shot contests', footwork: 'Cut timing', contact: 'Box-out timing' },
  soccer: { passing: 'Distribution', finishing: 'Finishing', defense: 'Tackling', footwork: 'Channel runs', contact: 'Pressing angles' },
  hockey: { passing: 'Puck distribution', finishing: 'Shot placement', defense: 'Puck pressure', footwork: 'Outside edgework', contact: 'Puck battles' },
  football: { passing: 'Passing', finishing: 'Runs and catches', defense: 'Coverage and gaps', footwork: 'Route release', contact: 'Gap fit' },
}

export const SITUATIONAL_DRILLS = ['footwork', 'contact'] as const
export const DRILL_DETAILS: Record<(typeof SITUATIONAL_DRILLS)[number], Record<Sport, string>> = {
  footwork: {
    basketball: '+5% base movement per rank on cuts and rolls.',
    soccer: '+5% base movement per rank on wide runs and wide cuts.',
    hockey: '+5% base movement per rank when skating to a wing.',
    football: '+1 yard per rank on ordered slants and go routes.',
  },
  contact: {
    basketball: '+1 contact per rank on contested defensive rebounds after Protect paint.',
    soccer: '+3 percentage points per rank when an ordered press reaches the carrier.',
    hockey: '+3 percentage points per rank when a forecheck reaches the puck.',
    football: 'Reduce the opposing gain by 0.6 yards per rank when filling the correct gap.',
  },
}

export function emptyProgression(): { mastery: Mastery; technical: TechnicalTraining } {
  return {
    mastery: { Playmaker: 0, Defender: 0, Finisher: 0, Speedster: 0, Enforcer: 0 },
    technical: {
      basketball: { passing: 0, finishing: 0, defense: 0, footwork: 0, contact: 0 },
      soccer: { passing: 0, finishing: 0, defense: 0, footwork: 0, contact: 0 },
      hockey: { passing: 0, finishing: 0, defense: 0, footwork: 0, contact: 0 },
      football: { passing: 0, finishing: 0, defense: 0, footwork: 0, contact: 0 },
    },
  }
}

export function specialtyRank(points: number): string {
  if (points >= MAX_MASTERY) return 'Mastered'
  if (points >= SIGNATURE_MASTERY) return 'Practiced'
  return 'Learning'
}
