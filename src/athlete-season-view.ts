import { SIGNATURES } from './athlete-abilities.ts'
import { athleteSeason, availableDevelopmentGoals, SPECIALIST_APPEARANCES, type GoalFocus } from './athlete-season.ts'
import { roleName, type Club, type Sport } from './club.ts'
import { seasonSchedule, type SeasonRecord } from './league.ts'

export function renderAthleteSeason(club: Club, id: string, sports: Record<Sport, string>, editable: boolean, open: boolean) {
  const current = athleteSeason(club, club.season, id)
  const goalLabel = (focus: GoalFocus) => focus === 'multi-sport'
    ? 'Play in two different sports' : `Play ${SPECIALIST_APPEARANCES} ${sports[focus].toLowerCase()} fixtures`

  function renderGoal(season: ReturnType<typeof athleteSeason>, live: boolean) {
    const { goal, progress } = season
    const complete = progress && progress.count >= progress.target
    const available = live && editable ? availableDevelopmentGoals(club, club.season) : []
    if (!goal && (!live || !available.length)) return ''
    if (goal && !available.includes(goal.focus)) available.push(goal.focus)
    const canEdit = live && editable && !complete
    return `<div class="season-goal">
      ${canEdit ? `<label for="development-goal">Development goal</label>
        <select id="development-goal"><option value="">Choose a goal</option>
          ${available.map(focus => `<option value="${focus}" ${goal?.focus === focus ? 'selected' : ''}>${goalLabel(focus)}</option>`).join('')}
        </select>` : `<b>${goalLabel(goal!.focus)}</b>`}
      ${progress ? `<p>${Math.min(progress.count, progress.target)} of ${progress.target} · ${complete ? 'Goal complete' : 'In progress'}</p>` : ''}
      ${canEdit ? '<p class="muted">Appearances count after you choose a goal. Changing it starts a new count.</p>' : ''}
    </div>`
  }

  function renderRecord(record: SeasonRecord, season: ReturnType<typeof athleteSeason>, live: boolean) {
    const { loggedFrom, games, camp, orders, xp, champion } = season
    const fixtures = seasonSchedule(record, season.season)
    const timeline = [
      ...games.map(({ fixtureIndex, fixture, score, slot, orders: count, xp: earned, mastery }) => ({
        index: fixtureIndex, phase: 1,
        html: `<li class="season-game"><b>${sports[fixture.sport]} vs ${fixture.rival}</b>
          <span>${score[0] > score[1] ? 'Won' : score[0] < score[1] ? 'Lost' : 'Drew'} ${score.join('–')} · ${roleName(fixture.sport, slot)}</span>
          <small>Week ${fixture.week} · ${count} ${count === 1 ? 'order' : 'orders'} · +${earned} XP${mastery ? ` · ${mastery.join(' ')}` : ''}</small></li>`,
      })),
      ...camp.map(([fixture, , sport, kind, value]) => ({
        index: fixture, phase: 0,
        html: `<li class="season-training"><b>${kind === 'lesson' ? `Learned ${SIGNATURES[value].label}` : value.join(' ')}</b>
          <small>Week ${fixtures[fixture].week} · ${sports[sport]} camp</small></li>`,
      })),
    ].sort((a, b) => b.index - a.index || b.phase - a.phase)
    return `<ul class="season-totals" aria-label="Recorded season totals">
        <li><b>${games.length}</b> ${games.length === 1 ? 'appearance' : 'appearances'}</li><li><b>${orders}</b> ${orders === 1 ? 'order' : 'orders'}</li><li><b>${xp}</b> match XP</li>
        ${champion ? '<li class="season-champion"><b>Club champion</b></li>' : ''}
      </ul>
      ${renderGoal(season, live)}
      ${loggedFrom ? `<p class="muted">Tracking started after ${loggedFrom} ${loggedFrom === 1 ? 'fixture' : 'fixtures'}.</p>`
        : loggedFrom === undefined && record.results.length ? '<p class="muted">Appearance details were unavailable for these fixtures.</p>' : ''}
      ${timeline.length ? `<ol class="season-timeline" aria-label="Season timeline">${timeline.map(item => item.html).join('')}</ol>`
        : '<p class="muted">No recorded appearances or milestones this season.</p>'}`
  }

  const past = club.history.map((record, index) => ({ record, season: athleteSeason(record, index + 1, id) })).reverse()
  return `<details class="athlete-season" id="club-athlete-season" ${open ? 'open' : ''}>
    <summary>Season history and goals <small>Season ${club.season} · ${current.games.length} played</small></summary>
    <div class="athlete-season-body">
      ${renderRecord(club, current, true)}
      ${past.map(({ record, season }) => `<details class="athlete-season-archive"><summary>Season ${season.season} <small>${season.champion ? 'Club champion' : `${season.games.length} recorded`}</small></summary>
        ${renderRecord(record, season, false)}</details>`).join('')}
    </div>
  </details>`
}
