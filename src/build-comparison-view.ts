import { BRANCH_MASTERY, DRILLS, MASTERY_BRANCHES, SPECIALTY_NAMES, TECHNICAL_SKILLS, type Specialty, type TechnicalSkill } from './progression.ts'
import {
  compareBuilds, comparisonPassives, comparisonSignatures, equippedLoadout, previewPositions, type Loadout,
} from './build-comparison.ts'
import { ADVANCED_SIGNATURES, SIGNATURES, SIGNATURE_FOCUS_SAVING, type Signature } from './athlete-abilities.ts'
import { clubAthlete, expertSignatureFocus, profile, ROLES, TECHNIQUES, unlocked, type Club, type Sport } from './club.ts'
import { SPORTS } from './league.ts'
import type { Technique } from './match.ts'

export interface BuildDraft {
  id: string
  sport: Sport
  slot: number
  situation: number
  loadout: Loadout
}

export function startBuildDraft(club: Club, id: string, sport: Sport): BuildDraft {
  const player = clubAthlete(club, id)
  const slot = club.lineups[sport].indexOf(id)
  return { id, sport, slot: slot >= 0 ? slot : previewPositions(player, sport)[0], situation: 0, loadout: equippedLoadout(player, sport) }
}

export function branchBuildDraft(club: Club, id: string, sport: Sport, branch: Technique, signature: Signature): BuildDraft {
  const draft = startBuildDraft(club, id, sport)
  const path = ADVANCED_SIGNATURES[signature]!
  const move = path.moves[branch === path.primary ? 0 : 1]
  draft.loadout = { passive: branch, branch, signature }
  const slots = [draft.slot, ...previewPositions(clubAthlete(club, id), sport).filter(slot => slot !== draft.slot)]
  for (const slot of slots) {
    const comparison = compareBuilds(club, id, sport, slot, draft.loadout)
    const exact = comparison.examples.findIndex(example => example.added.some(order => order.label.startsWith(move)))
    if (exact >= 0) return { ...draft, slot, situation: exact }
  }
  const comparison = compareBuilds(club, id, sport, draft.slot, draft.loadout)
  const situation = comparison.examples.findIndex(example => example.added.length || example.removed.length)
  return { ...draft, situation: Math.max(0, situation) }
}

function buildCard(title: string, loadout: Loadout, state: ReturnType<typeof compareBuilds>, trial: boolean) {
  const passive = loadout.passive === null ? undefined : TECHNIQUES[loadout.passive]
  const signature = loadout.signature === null ? undefined : SIGNATURES[loadout.signature]
  const requirements = state.prerequisites.signature
  return `<article class="build-card">
    <h5>${title}</h5>
    <dl>
      <dt>Passive slot</dt><dd><b>${loadout.transfer ? `Cross-sport application · Rank ${state.transferLevel}` : passive?.label ?? 'Empty'}</b>
        ${loadout.transfer ? '<p>Uses the passive slot and replaces lower local ranks in the same skill.</p>' : passive ? `<p>${passive.detail}</p>` : ''}</dd>
      <dt>Signature slot</dt><dd><b>${signature?.label ?? 'Empty'}${loadout.focus ? ' · Focused' : ''}</b>${signature ? `<p>${signature.detail}</p>` : ''}</dd>
    </dl>
    ${trial ? `<div class="build-requirements">
      <b>Prerequisites</b>
      <p>Passive · ${state.prerequisites.passive}</p>
      ${requirements && typeof requirements !== 'string' ? `<ul>
        <li>${requirements.specialty} specialty · ${requirements.specialtyMet ? 'Met' : 'Required'}</li>
        <li>Mastery · ${requirements.mastery}/${requirements.masteryNeeded} needed</li>
        ${requirements.branchNeeded ? '<li>Choose a mastery branch</li>' : ''}
        <li>Sport XP · ${requirements.xp}/${requirements.xpNeeded} needed</li>
        <li>Camp lesson · One shared session · ${requirements.remaining} left this week
          ${requirements.canBook ? ' · Can book now' : ''}</li>
      </ul>` : `<p>Signature · ${requirements ?? 'Unavailable in this sport'}</p>`}
    </div>` : ''}
  </article>`
}

export function renderBuildComparison(club: Club, draft: BuildDraft, sportLabel: Record<Sport, string>, canEdit: boolean) {
  const { id, sport, slot, loadout } = draft
  const player = clubAthlete(club, id)
  const comparison = compareBuilds(club, id, sport, slot, loadout)
  const passiveOptions = comparisonPassives(player, sport)
  const signatures = comparisonSignatures(sport)
  const trialJob = loadout.specialty ?? player.specialty
  const branchChoices = MASTERY_BRANCHES[trialJob]
  const focus = loadout.signature && expertSignatureFocus(player, sport, loadout.signature)
  const coreRatings = [['Passing', 'passing'], ['Finishing', 'finishing'], ['Defense', 'defense']] as const
  const option = (key: string, label: string, selected: string | null) =>
    `<option value="${key}" ${key === selected ? 'selected' : ''}>${label}</option>`
  const changeList = (heading: string, changes: readonly { label: string; stamina: number }[]) =>
    changes.length ? `<div><b>${heading}</b><ul>${changes.map(order =>
      `<li>${order.label} · ${order.stamina} STA</li>`).join('')}</ul></div>` : ''
  return `<div class="build-context">
    <label>Sport <select id="build-sport" aria-label="Build sport">
      ${SPORTS.map(key => option(key, sportLabel[key], sport)).join('')}</select></label>
    <label>Position <select id="build-position" aria-label="Build position">
      ${previewPositions(player, sport).map(index => option(String(index), ROLES[sport][index], String(slot))).join('')}</select></label>
    <p>${profile(id).name} · ${comparison.role} · ${comparison.stamina} stamina · ${player.xp[sport]} sport XP in both builds</p>
  </div>
  <div class="build-controls">
    <label>Trial passive <select id="build-passive" aria-label="Trial passive">
      <option value="">Empty slot</option>${comparison.transferLevel ? option('transfer', `Cross-sport application · ${DRILLS[sport][player.transfer!.skill]}`, loadout.transfer ? 'transfer' : null) : ''}
      ${passiveOptions.map(key =>
        option(key, TECHNIQUES[key].label + (unlocked(player, sport, key) ? '' : ' · Locked'), loadout.passive)).join('')}
    </select></label>
    <label>Trial signature <select id="build-signature" aria-label="Trial signature">
      <option value="">Empty slot</option>${signatures.map(key =>
        option(key, SIGNATURES[key].label + (player.learned[sport].includes(key) ? '' : ' · Lesson needed'), loadout.signature)).join('')}
    </select></label>
    ${focus?.available ? `<label>Expert style <select id="build-expert-style">
      ${option('flexible', 'Flexible · Both moves', loadout.focus ? 'focused' : 'flexible')}
      ${option('focused', `Focused · ${focus.move} costs ${SIGNATURE_FOCUS_SAVING} less stamina`, loadout.focus ? 'focused' : 'flexible')}
      </select></label>` : ''}
  </div>
  <div class="build-controls projected-controls">
    <label>Trial job <select id="build-job"><option value="">Keep ${player.specialty}</option>
      ${SPECIALTY_NAMES.filter(job => job !== player.specialty).map(job => option(job, job, loadout.specialty ?? '')).join('')}</select></label>
    <label>Trial branch <select id="build-branch"><option value="">Keep current branch</option>
      ${branchChoices.map(branch => option(branch, TECHNIQUES[branch].label, loadout.branch ?? '')).join('')}</select></label>
    <label>Trial drill <select id="build-drill"><option value="">No training</option>
      ${TECHNICAL_SKILLS.map(skill => option(skill, DRILLS[sport][skill], loadout.drill ?? '')).join('')}</select></label>
  </div>
  ${loadout.specialty || loadout.branch || loadout.drill ? `<p class="build-forecast">${loadout.specialty ? `${trialJob} · ${comparison.jobEligible ? 'Eligible' : 'Requirements unmet'} · ` : ''}
    ${loadout.branch ? `${TECHNIQUES[loadout.branch].label} · ${player.mastery[trialJob]}/${BRANCH_MASTERY} mastery for branch · ` : ''}
    ${loadout.drill ? `${DRILLS[sport][loadout.drill]} ${player.technical[sport][loadout.drill]} → ${comparison.trialRank} · 1 camp session · ${comparison.drillEligible ? 'Available now' : 'Unavailable now'}` : ''}</p>` : ''}
  <div class="build-rating-cards" aria-label="Projected ratings">${coreRatings.map(([label, rating]) =>
    `<div><b>${label}</b><span>${comparison.currentRatings[rating]} <i aria-hidden="true">→</i> ${comparison.trialRatings[rating]}</span></div>`).join('')}</div>
  ${comparison.transferLevel ? `<p>${DRILLS[sport][player.transfer!.skill]} · Rank ${comparison.currentRatings[player.transfer!.skill] ?? 0} equipped · Rank ${comparison.trialRatings[player.transfer!.skill] ?? 0} trial</p>` : ''}
  <div class="build-pair">${buildCard('Equipped', comparison.current, comparison, false)}${buildCard('Trial', comparison.candidate, comparison, true)}</div>
  <div class="build-orders" aria-label="Example match orders">
    <h5>Orders in example match situations</h5>
    ${comparison.examples.map(example => `<section class="build-situation"><h6>${example.label}</h6>
      <p>${example.currentCount} equipped · ${example.candidateCount} trial</p>
      ${example.comparison ? `<p>${example.comparison.label} · ${example.comparison.before} equipped · ${example.comparison.after} trial</p>` : ''}
      ${changeList('Gains', example.added)}${changeList('Gives up', example.removed)}
      ${example.costs.length ? `<div><b>Stamina cost</b><ul>${example.costs.map(order =>
        `<li>${order.label} · ${order.before} → ${order.after} STA</li>`).join('')}</ul></div>` : ''}
      ${!example.added.length && !example.removed.length && !example.costs.length ? '<p>Same direct orders in this situation.</p>' : ''}
    </section>`).join('')}
    <p>Each listed action costs one direct order. Examples use this athlete’s stamina and position. Conditional passives and reactions use the triggers on the build cards.</p>
  </div>
  <div class="build-practice">
    <label>Match situation <select id="build-situation" aria-label="Match situation">
      ${comparison.examples.map((example, index) => option(String(index), example.label, String(draft.situation))).join('')}
    </select></label>
    <div class="club-actions">
      <button type="button" data-action="play-equipped-build">Play equipped</button>
      <button type="button" data-action="play-trial-build">Play trial</button>
    </div>
    <p>Play one turn from the same position. Practice never spends camp time or records XP.</p>
  </div>
  <div class="club-actions">
    <button type="button" data-action="apply-build" ${canEdit && comparison.changed && comparison.prerequisites.ready ? '' : 'disabled'}>Equip trial build</button>
    ${canEdit && comparison.prerequisites.canLearnAndEquip ? '<button type="button" data-action="learn-trial-build">Learn and equip · 1 camp session</button>' : ''}
    <button type="button" data-action="reset-build" ${comparison.changed ? '' : 'disabled'}>Reset trial</button>
  </div>
  <p class="muted">The trial uses no camp sessions. Equipping applies the two slots only.${canEdit ? '' : ' Finish the active fixture or start a new season to change gear.'}</p>`
}

export function updateBuildDraft(club: Club, draft: BuildDraft, input: HTMLSelectElement): BuildDraft {
  switch (input.id) {
    case 'build-sport': return startBuildDraft(club, draft.id, input.value as Sport)
    case 'build-position': return { ...draft, slot: Number(input.value) }
    case 'build-job': return { ...draft, loadout: { ...draft.loadout, specialty: input.value as Specialty || undefined, branch: undefined } }
    case 'build-branch': return { ...draft, loadout: { ...draft.loadout, branch: input.value as Technique || undefined } }
    case 'build-drill': return { ...draft, loadout: { ...draft.loadout, drill: input.value as TechnicalSkill || undefined } }
    case 'build-situation': return { ...draft, situation: Number(input.value) }
    case 'build-passive': return { ...draft, loadout: { ...draft.loadout, transfer: input.value === 'transfer',
      passive: input.value === 'transfer' ? null : input.value as Technique || null } }
    case 'build-signature': return { ...draft, loadout: { ...draft.loadout, signature: input.value as Signature || null, focus: undefined } }
    case 'build-expert-style': return { ...draft, loadout: { ...draft.loadout, focus: input.value === 'focused' } }
    default: return draft
  }
}
