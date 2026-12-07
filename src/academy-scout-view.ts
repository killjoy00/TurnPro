import { academyScouting } from './academy-scout.ts'
import { developmentGoalLabel } from './athlete-season-view.ts'
import { profile } from './club.ts'
import { SPORT_NAMES } from './league.ts'
import { DRILLS, PROSPECT_TECHNICAL_RANK } from './progression.ts'

type Scout = ReturnType<typeof academyScouting>

export function renderAcademyScouting(scout: Scout) {
  const career = scout.history
  const recorded = career?.records.reduce((sum, row) => sum + row.appearances, 0)
  return `<article class="academy-scout-profile">
    <header class="career-record-banner"><canvas data-club-portrait="${scout.id}" width="64" height="64" aria-hidden="true"></canvas>
      <div><h4>${scout.name}</h4><p>${scout.specialty} · ${100 - scout.fatigue} starting stamina</p></div></header>
    ${scout.member ? `<ul class="career-source-list">
      <li>${recorded ? recorded + ' recorded career appearances' : 'No recorded career appearances'}</li>
      ${career?.honors.length ? `<li>${career.honors.length} recorded title fixtures</li>` : ''}
      ${career?.milestones.at(-1) ? `<li>Latest job milestone · ${career.milestones.at(-1)!.mastery.join(' · ')}</li>` : ''}
      ${scout.goal ? `<li>Current goal · ${developmentGoalLabel(scout.goal.focus, SPORT_NAMES)}</li>` : ''}
      ${scout.priority ? '<li>Holds a fixture rest priority</li>' : ''}
      ${scout.coached ? '<li>Active coaching course</li>' : ''}
      ${scout.assignment ? '<li>Active field assignment</li>' : ''}
    </ul>` : ''}
    <ul class="career-source-list">${scout.potential.map(([sport, skill]) =>
      `<li>${SPORT_NAMES[sport]} · ${DRILLS[sport][skill]} to rank ${PROSPECT_TECHNICAL_RANK}</li>`).join('')}</ul>
    ${scout.sports.map(row => {
      const { sport, ratings, row: position, aptitude, complement } = row
      const modifiers = Object.entries(aptitude).filter(([key, amount]) => key !== 'label' && amount !== 0)
        .map(([key, amount]) => (Number(amount) > 0 ? '+' : '−') + Math.abs(Number(amount)) + ' ' + key)
      return `<section class="scout-sport-profile"><h5>${SPORT_NAMES[sport]} · ${position.role}</h5>
        <p>${aptitude.label}${modifiers.length ? ' · ' + modifiers.join(' · ') : ''}</p>
        <p>PAS ${ratings.passing} · FIN ${ratings.finishing} · DEF ${ratings.defense}${ratings.keeping ? ' · GK ' + ratings.keeping : ''}</p>
        <p>${row.line} · ${row.eligible} eligible positions · ${row.remaining} scheduled fixtures left</p>
        ${!scout.member ? `<p>Compared with ${profile(position.id).name} · ${position.improvement >= 0 ? '+' : ''}${position.improvement} lineup fit</p>` : ''}
        ${row.potential ? `<p>Development ${row.development}/5 in this sport</p>` : ''}
        ${complement ? `<p>${complement.title} with ${complement.partner.name} · ${complement.order} + ${complement.partnerOrder}</p>` : ''}
      </section>`
    }).join('')}
  </article>`
}
