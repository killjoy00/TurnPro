import { SIGNATURES } from './athlete-abilities.ts'
import { profile, ROLES, TECHNIQUES, type Club } from './club.ts'
import { availableBasketballReserves, fixtureRotation, rotationAthlete } from './rotation-planning.ts'
import type { Fixture } from './league.ts'
import type { teamCombinations } from './team-building.ts'

function rosterEntry(club: Club, id: string, sport: 'basketball' | 'hockey', slot: number) {
  const { role, starts, build, development } = rotationAthlete(club, id, sport, slot)
  const skills = [build.technique && TECHNIQUES[build.technique].label, build.signature && SIGNATURES[build.signature].label].filter(Boolean)
  return `<li><b>${profile(id).name} <small>${role} · ${build.stamina} STA</small></b>
    <small>${starts} ${role} appearances · Passing ${build.passing} · Finishing ${build.finishing} · Defense ${build.defense}</small>
    ${skills.length ? `<small>${skills.join(' · ')}</small>` : ''}
    ${development ? `<small>${development}</small>` : ''}</li>`
}

export function renderRotation(club: Club, fixture: Fixture, starters: string[], open: boolean, draftSlot: number,
  pairs: ReturnType<typeof teamCombinations>) {
  const sport = fixture.sport
  if (sport !== 'basketball' && sport !== 'hockey') return ''
  const plan = fixtureRotation(club, fixture)
  if (sport === 'hockey') {
    const starting = plan?.sport === 'hockey' ? plan.openingLine : 0
    const groups = [0, 1].map(line => {
      const slots = starters.slice(line * 5, line * 5 + 5)
      const combinations = pairs.filter(pair => slots.includes(pair.first.id) && slots.includes(pair.second.id))
      return `<section class="rotation-unit"><h5>Line ${line + 1} · ${line === starting ? 'Opening' : 'Bench'}</h5>
        <ul>${slots.map((id, slot) => rosterEntry(club, id, sport, line * 5 + slot)).join('')}</ul>
        ${combinations.map(pair => `<p><small>${pair.title} · ${profile(pair.first.id).name} and ${profile(pair.second.id).name}</small></p>`).join('')}</section>`
    })
    return `<details class="fixture-rotation" ${open ? 'open' : ''}><summary>Plan hockey lines · Line ${starting + 1} opens</summary>
      <p>The bench line recovers up to 13 stamina each turn. A line change costs one order and keeps the goalie on the ice. Schedule a change to wait for a loss of possession or the intermission.</p>
      <label for="opening-hockey-line">Opening line</label>
      <select id="opening-hockey-line"><option value="0" ${starting === 0 ? 'selected' : ''}>Line 1</option>
        <option value="1" ${starting === 1 ? 'selected' : ''}>Line 2</option></select>
      <div class="rotation-units">${groups.join('')}</div></details>`
  }
  const available = availableBasketballReserves(club, fixture, starters)
  if (!available.length && !club.rotationPlan) return ''
  const reserve = plan?.sport === 'basketball' ? plan.reserve : ''
  const slot = plan?.sport === 'basketball' ? plan.slot : draftSlot
  const split = reserve ? pairs.filter(pair => pair.first.slot === slot || pair.second.slot === slot) : []
  return `<details class="fixture-rotation basketball-rotation" ${open ? 'open' : ''}><summary>Set a bench rotation${reserve ? ` · ${profile(reserve).name}` : ''}</summary>
    <p>The starter opens the match. Spend one order to switch at an inbound or schedule the switch while the ball is live. The reserve recovers up to 6 stamina per turn and earns match credit after taking the court.</p>
    ${club.rotationPlan && !plan ? `<p>The saved reserve is unavailable after a lineup or priority change.</p>
      <button type="button" data-clear-rotation>Clear saved rotation</button>` : ''}
    <label>Sixth player <select id="sixth-player"><option value="">Starting five only</option>
      ${available.map(entry => `<option value="${entry.id}" ${reserve === entry.id ? 'selected' : ''}>${profile(entry.id).name} · ${100 - entry.fatigue} STA</option>`).join('')}</select></label>
    <label>Shares the floor spot with <select id="rotation-slot">${starters.map((id, i) =>
      `<option value="${i}" ${slot === i ? 'selected' : ''}>${ROLES.basketball[i]} · ${profile(id).name}</option>`).join('')}</select></label>
    ${reserve ? `<div class="rotation-units">
      <section class="rotation-unit"><h5>Starter</h5><ul>${rosterEntry(club, starters[slot], sport, slot)}</ul></section>
      <section class="rotation-unit"><h5>Reserve</h5><ul>${rosterEntry(club, reserve, sport, slot)}</ul></section></div>
      ${split.length ? `<p>Switching players breaks up ${profile(starters[slot]).name}’s current ${split.map(pair => pair.title.toLowerCase()).join(' and ')}.</p>` : ''}` : ''}
    </details>`
}
