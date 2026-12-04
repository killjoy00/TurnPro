import {
  compareBuilds, comparisonPassives, comparisonSignatures, equippedLoadout, previewPositions, type Loadout,
} from './build-comparison.ts'
import { SIGNATURES, type Signature } from './athlete-abilities.ts'
import { clubAthlete, profile, ROLES, TECHNIQUES, unlocked, type Club, type Sport } from './club.ts'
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

function buildCard(title: string, loadout: Loadout, state: ReturnType<typeof compareBuilds>, trial: boolean) {
  const passive = loadout.passive === null ? undefined : TECHNIQUES[loadout.passive]
  const signature = loadout.signature === null ? undefined : SIGNATURES[loadout.signature]
  const requirements = state.prerequisites.signature
  return `<article class="build-card">
    <h5>${title}</h5>
    <dl>
      <dt>Passive slot</dt><dd><b>${passive?.label ?? 'Empty'}</b>${passive ? `<p>${passive.detail}</p>` : ''}</dd>
      <dt>Signature slot</dt><dd><b>${signature?.label ?? 'Empty'}</b>${signature ? `<p>${signature.detail}</p>` : ''}</dd>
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
      <option value="">Empty slot</option>${passiveOptions.map(key =>
        option(key, TECHNIQUES[key].label + (unlocked(player, sport, key) ? '' : ' · Locked'), loadout.passive)).join('')}
    </select></label>
    <label>Trial signature <select id="build-signature" aria-label="Trial signature">
      <option value="">Empty slot</option>${signatures.map(key =>
        option(key, SIGNATURES[key].label + (player.learned[sport].includes(key) ? '' : ' · Lesson needed'), loadout.signature)).join('')}
    </select></label>
  </div>
  <div class="build-pair">${buildCard('Equipped', comparison.current, comparison, false)}${buildCard('Trial', comparison.candidate, comparison, true)}</div>
  <div class="build-orders" aria-label="Example match orders">
    <h5>Orders in example match situations</h5>
    ${comparison.examples.map(example => `<section class="build-situation"><h6>${example.label}</h6>
      <p>${example.currentCount} equipped · ${example.candidateCount} trial</p>
      ${example.comparison ? `<p>${example.comparison.label} · ${example.comparison.before} equipped · ${example.comparison.after} trial</p>` : ''}
      ${changeList('Gains', example.added)}${changeList('Gives up', example.removed)}
      ${!example.added.length && !example.removed.length ? '<p>Same direct orders in this situation.</p>' : ''}
    </section>`).join('')}
    <p>Examples use this athlete’s stamina and position. Conditional passives and reactions use the triggers on the build cards.</p>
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
    case 'build-situation': return { ...draft, situation: Number(input.value) }
    case 'build-passive': return { ...draft, loadout: { ...draft.loadout, passive: input.value as Technique || null } }
    case 'build-signature': return { ...draft, loadout: { ...draft.loadout, signature: input.value as Signature || null } }
    default: return draft
  }
}
