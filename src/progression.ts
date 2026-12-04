import type { Sport } from './league.ts'
import type { Technique } from './match.ts'

export const SPECIALTY_NAMES = ['Playmaker', 'Defender', 'Finisher', 'Speedster', 'Enforcer', 'Tactician'] as const
export type Specialty = typeof SPECIALTY_NAMES[number]
export type Mastery = Record<Specialty, number>
export const SIGNATURE_MASTERY = 3
export const BRANCH_MASTERY = 6
export const ADVANCED_MASTERY = 10
export const COMPLETE_MASTERY = 15
export const ADVANCED_JOBS = ['Speedster', 'Enforcer', 'Tactician'] as const

export function masteryCap(role: Specialty): number {
  return ADVANCED_JOBS.some(job => job === role) ? COMPLETE_MASTERY : BRANCH_MASTERY
}

export const MASTERY_BRANCHES = {
  Playmaker: ['thread-pass', 'tempo-control'],
  Defender: ['read-play', 'anchor'],
  Finisher: ['clean-look', 'quick-step'],
  Speedster: ['first-step', 'lane-runner'],
  Enforcer: ['hold-ground', 'close-down'],
  Tactician: ['combination-play', 'cover-press'],
} as const satisfies Record<Specialty, readonly Technique[]>
export type MasteryBranches = Partial<Record<Specialty, Technique>>

export function canChooseBranch(role: Specialty, branch: Technique): boolean {
  const choices: readonly Technique[] = MASTERY_BRANCHES[role]
  return choices.includes(branch)
}

export const TECHNICAL_SKILLS = ['passing', 'finishing', 'defense', 'footwork', 'contact', 'timing'] as const
export type TechnicalSkill = typeof TECHNICAL_SKILLS[number]
export type TechnicalTraining = Record<Sport, Record<TechnicalSkill, number>>
export const TECHNICAL_PREREQUISITE = 3
export const STANDARD_TECHNICAL_RANK = 2
export const PROSPECT_TECHNICAL_RANK = 3

export const DRILLS: Record<Sport, Record<TechnicalSkill, string>> = {
  basketball: { passing: 'Passing', finishing: 'Shooting', defense: 'Shot contests', footwork: 'Cut timing', contact: 'Box-out timing', timing: 'Passing to cutters' },
  soccer: { passing: 'Distribution', finishing: 'Finishing', defense: 'Tackling', footwork: 'Channel runs', contact: 'Pressing angles', timing: 'Timed buildup' },
  hockey: { passing: 'Puck distribution', finishing: 'Shot placement', defense: 'Puck pressure', footwork: 'Outside edgework', contact: 'Puck battles', timing: 'Outlet timing' },
  football: { passing: 'Passing', finishing: 'Runs and catches', defense: 'Coverage and gaps', footwork: 'Route release', contact: 'Gap fit', timing: 'Quarterback and receiver timing' },
}

export const SITUATIONAL_DRILLS = ['footwork', 'contact', 'timing'] as const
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
  timing: {
    basketball: '+2 percentage points per rank for passing to a moving cutter with a queued cut.',
    soccer: '+2 percentage points per rank on a through ball to a runner or a switch to a wide outlet.',
    hockey: '+2 percentage points per rank on a bank pass to a teammate moving into a board outlet.',
    football: '+2 percentage points per rank on a quick pass paired with a slant or a deep pass paired with a go route.',
  },
}

export function emptyProgression(): { mastery: Mastery; technical: TechnicalTraining } {
  return {
    mastery: { Playmaker: 0, Defender: 0, Finisher: 0, Speedster: 0, Enforcer: 0, Tactician: 0 },
    technical: {
      basketball: { passing: 0, finishing: 0, defense: 0, footwork: 0, contact: 0, timing: 0 },
      soccer: { passing: 0, finishing: 0, defense: 0, footwork: 0, contact: 0, timing: 0 },
      hockey: { passing: 0, finishing: 0, defense: 0, footwork: 0, contact: 0, timing: 0 },
      football: { passing: 0, finishing: 0, defense: 0, footwork: 0, contact: 0, timing: 0 },
    },
  }
}

export function specialtyRank(points: number): string {
  if (points >= COMPLETE_MASTERY) return 'Expert'
  if (points >= ADVANCED_MASTERY) return 'Advanced'
  if (points >= BRANCH_MASTERY) return 'Mastered'
  if (points >= SIGNATURE_MASTERY) return 'Practiced'
  return 'Learning'
}
