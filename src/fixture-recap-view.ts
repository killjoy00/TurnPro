import { drawAthletePortrait } from './athlete-identity.ts'
import { developmentGoalLabel } from './athlete-season-view.ts'
import type { fixtureRecap, recordedFixtureRecap } from './athlete-season.ts'
import { contributionExperience, recordedContributions } from './career-contributions.ts'
import { profile, ROLES } from './club.ts'
import { SPORT_NAMES, type Sport } from './league.ts'

type RecapAppearance = ReturnType<typeof recordedFixtureRecap>[number] & Partial<Pick<ReturnType<typeof fixtureRecap>[number], 'goal'>>

export function renderFixtureRecap(sport: Sport, recap: readonly RecapAppearance[], expanded = true, featuredCount = recap.length) {
  const grid = (appearances: readonly RecapAppearance[]) => `<div class="fixture-recap-grid">${appearances.map(({ id, slot, xp, counts, stats, goal }) => {
      const { name } = profile(id)
      const plays = recordedContributions(counts ?? {})
      const bonus = contributionExperience(counts ?? {}) > 1
      const complete = goal && goal.count >= goal.target
      return `<article class="fixture-recap-athlete" data-recap-id="${id}">
        <header><canvas data-recap-portrait="${id}" aria-hidden="true"></canvas>
          <div><h3>${name}</h3><small>${ROLES[sport][slot] ?? 'Sixth player'}</small></div>
          <strong class="fixture-xp">+${xp} XP</strong></header>
        ${stats?.length ? `<dl>${stats.map(({ label, value }) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`
          : `<p class="muted">${stats ? 'No stat credits' : 'Detailed stats unavailable'}</p>`}
        ${plays.length ? `<p class="fixture-recap-plays">${plays.map(play => `${play.label} ${play.count}`).join(' · ')}${bonus ? ' · +1 contribution XP' : ''}</p>` : ''}
        ${goal ? `<p class="fixture-recap-goal"><b>${developmentGoalLabel(goal.focus, SPORT_NAMES, true)}</b>
          <span>${complete ? 'Development goal complete' : `${goal.count} of ${goal.target} fixtures · +1 this match`}</span></p>` : ''}
        <button type="button" class="top-action" data-review-athlete="${id}" aria-label="Open ${name}’s season history">Season history</button>
      </article>`
    }).join('')}</div>`
  const other = recap.slice(featuredCount)
  return `<details class="match-contributions fixture-recap" ${expanded ? 'open' : ''}>
    <summary>On-field development <small>${recap.length} played</small></summary>
    ${grid(recap.slice(0, featuredCount))}
    ${other.length ? `<details class="fixture-report-roster"><summary>More athletes <small>${other.length}</small></summary>${grid(other)}</details>` : ''}
    </details>`
}

export function paintFixtureRecap(container: HTMLElement) {
  for (const canvas of container.querySelectorAll<HTMLCanvasElement>('[data-recap-portrait]')) {
    const id = canvas.dataset.recapPortrait!
    drawAthletePortrait(canvas, profile(id).name, false, id)
  }
}
