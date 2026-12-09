import { parseStatGoal, statName, statRows } from './match-stats.ts'
import { CONTRIBUTIONS, contributionExperience, isContributionGoal, recordedContributions } from './career-contributions.ts'
import { SIGNATURES } from './athlete-abilities.ts'
import { athleteSeason, SPECIALIST_APPEARANCES, type GoalFocus } from './athlete-season.ts'
import { availableAthleteGoals, developmentPositionAdvice, isAlumnus, roleName, type Club, type Sport } from './club.ts'
import { seasonSchedule, type SeasonRecord } from './league.ts'
import { developmentPlan } from './development-planning.ts'
import { profile } from './club.ts'

export function developmentGoalLabel(focus: GoalFocus, sports: Record<Sport, string>, short = false) {
  const skill = parseStatGoal(focus)
  if (skill) return `${sports[skill.sport]} · ${statName(skill.stat)}${short ? '' : ' in three fixtures'}`
  if (isContributionGoal(focus)) return short ? CONTRIBUTIONS[focus].label : CONTRIBUTIONS[focus].goal
  if (focus === 'multi-sport') return short ? 'Two sports' : 'Play in two different sports'
  return short ? sports[focus as Sport] : `Play ${SPECIALIST_APPEARANCES} ${sports[focus as Sport].toLowerCase()} fixtures`
}

export function renderAthleteSeason(club: Club, id: string, sports: Record<Sport, string>, editable: boolean, open: boolean,
  anchor = 'club-athlete-season', archivedSeason?: number) {
  const current = athleteSeason(club, club.season, id)
  const alumnus = isAlumnus(club, id)
  const goalLabel = (focus: GoalFocus) => developmentGoalLabel(focus, sports)

  function renderGoal(season: ReturnType<typeof athleteSeason>, live: boolean) {
    const { goal, progress } = season
    const complete = progress && progress.count >= progress.target
    const available = live && editable ? availableAthleteGoals(club, id) : []
    if (!goal && (!live || !available.length)) return ''
    if (goal && !available.includes(goal.focus)) available.push(goal.focus)
    const canEdit = live && editable && !complete
    const advice = live && !alumnus && goal && developmentPositionAdvice(club, id, goal.focus)
    return `<div class="season-goal">
      ${canEdit ? `<label for="development-goal">Development goal</label>
        <select id="development-goal"><option value="">Choose a goal</option>
          ${available.map(focus => `<option value="${focus}" ${goal?.focus === focus ? 'selected' : ''}>${goalLabel(focus)}</option>`).join('')}
        </select>` : `<b>${goalLabel(goal!.focus)}</b>`}
      ${progress ? `<p>${Math.min(progress.count, progress.target)} of ${progress.target} · ${complete ? 'Goal complete' : alumnus ? 'Ended when the athlete left' : 'In progress'}</p>` : ''}
      ${goal?.positionAware && advice ? `<p class="muted">${advice.fits ? 'Current position supports this goal.' : 'Adjust the lineup to support this goal.'} Target positions: ${advice.roles.join(', ')}.</p>` : ''}
      ${live && !alumnus && goal?.positionAware && !complete ? renderDevelopmentPlan(club,id,sports,editable) : ''}
      ${canEdit ? '<p class="muted">Only fixtures played after choosing the goal count. New position-development goals require a qualifying play in a compatible position.</p>' : ''}
    </div>`
  }

  function renderRecord(record: SeasonRecord, season: ReturnType<typeof athleteSeason>, live: boolean) {
    const { loggedFrom, games, camp, orders, xp, champion, contributions, sportStats } = season
    const totals = recordedContributions(contributions)
    const tracked = games.some(game => game.contributions !== undefined)
    const fixtures = seasonSchedule(record, season.season)
    const timeline = [
      ...games.map(({ fixtureIndex, fixture, score, slot, orders: count, xp: earned, mastery, contributions: plays, stats }) => ({
        index: fixtureIndex, phase: 1,
        html: `<li class="season-game"><b>${sports[fixture.sport]} vs ${fixture.rival}</b>
          <span>${score[0] > score[1] ? 'Won' : score[0] < score[1] ? 'Lost' : 'Drew'} ${score.join('–')} · ${roleName(fixture.sport, slot)}</span>
          <small>Week ${fixture.week} · ${count} ${count === 1 ? 'order' : 'orders'} · +${earned} XP${mastery ? ` · ${mastery.join(' ')}` : ''}</small>
          ${plays ? `<ul class="season-plays" aria-label="On-field contributions">
            ${recordedContributions(plays).map(({ label, count }) => `<li>${label} <b>${count}</b></li>`).join('')}
            <li>${contributionExperience(plays) > 1 ? '+1 contribution XP' : 'Appearance XP'}</li>
          </ul>` : ''}
          ${stats ? `<ul class="season-plays fixture-stats" aria-label="Fixture stats">${statRows(fixture.sport, stats)
            .map(({ label, value }) => `<li>${label} <b>${value}</b></li>`).join('')}</ul>`
            : '<small>Detailed stats unavailable for this fixture.</small>'}</li>`,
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
      ${totals.length ? `<ul class="season-plays season-play-totals" aria-label="Season contributions">
        ${totals.map(({ label, count }) => `<li><b>${count}</b> ${label.toLowerCase()}</li>`).join('')}</ul>` : ''}
      ${live || tracked ? '<p class="season-xp-note">Earn 1 sport XP and 1 mastery for playing. A credited scoring, creation, defensive, or support play adds 1 of each. Match focuses can add their own rewards.</p>' : ''}
      ${sportStats.length ? `<div class="season-stat-cards">${sportStats.map(({ sport, totals, games }) =>
        `<section><h4>${sports[sport]}</h4><p>${games} recorded ${games === 1 ? 'fixture' : 'fixtures'}</p>
          <dl>${statRows(sport, totals).map(({ label, value }) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl></section>`).join('')}</div>` : ''}
      ${renderGoal(season, live)}
      ${loggedFrom ? `<p class="muted">Tracking started after ${loggedFrom} ${loggedFrom === 1 ? 'fixture' : 'fixtures'}.</p>`
        : loggedFrom === undefined && record.results.length ? '<p class="muted">Appearance details were unavailable for these fixtures.</p>' : ''}
      ${timeline.length ? `<ol class="season-timeline" aria-label="Season timeline">${timeline.map(item => item.html).join('')}</ol>`
        : '<p class="muted">No recorded appearances or milestones this season.</p>'}`
  }

  const past = club.history.map((record, index) => ({ record, season: athleteSeason(record, index + 1, id) })).reverse()
  return `<details class="athlete-season" id="${anchor}" ${open ? 'open' : ''}>
    <summary>Season history and goals <small>Season ${club.season} · ${current.games.length} played</small></summary>
    <div class="athlete-season-body">
      ${renderRecord(club, current, true)}
      ${past.map(({ record, season }) => `<details class="athlete-season-archive" ${archivedSeason === season.season ? 'open' : ''}>
        <summary>Season ${season.season} <small>${season.champion ? 'Club champion' : `${season.games.length} recorded`}</small></summary>
        ${renderRecord(record, season, false)}</details>`).join('')}
    </div>
  </details>`
}


export function renderDevelopmentPlan(club:Club,id:string,sports:Record<Sport,string>,editable:boolean){
  const plan=developmentPlan(club,id)
  if(!plan)return ''
  const labels={starter:'Planned starter',rotation:'Rotation opportunity',rest:'Planned rest','wrong-role':'Position does not fit',bench:'Not in lineup'}
  const possible=plan.starts+plan.rotation
  return `<div class="development-opportunities">
    <header><b>Playing opportunities · ${sports[plan.sport]}</b><small>${plan.remaining} qualifying ${plan.remaining===1?'fixture':'fixtures'} still needed</small></header>
    <div class="development-opportunity-count"><span><b>${plan.starts}</b> planned starts</span><span><b>${plan.rotation}</b> rotation opportunities</span><span><b>${plan.fixtures.length}</b> scheduled</span></div>
    <p class="muted">${possible<plan.remaining?'Current assignments do not provide enough scheduled opportunities.':plan.starts<plan.remaining?'A line change or substitution is needed to reach the goal.':'Current assignments provide enough scheduled opportunities.'} Each appearance still requires the qualifying play. Unscheduled finals are not included.</p>
    <ul class="development-fixtures">${plan.fixtures.map(row=>`<li><span>${row.active?'Active · ':''}Week ${row.fixture.week}${row.fixture.day?' '+row.fixture.day:''} · ${row.fixture.rival}</span><b data-opportunity="${row.opportunity}">${row.position} · ${labels[row.opportunity]}</b></li>`).join('')}</ul>
    ${editable&&plan.proposal?`<div class="development-role-proposal"><b>Suggested role change</b><p>${plan.proposal.starts} planned starts · ${plan.proposal.rotation} rotation opportunities</p>
      <ul>${plan.proposal.changes.map(change=>`<li>${change.position}: ${profile(change.outgoing).name} → ${profile(change.incoming).name}</li>`).join('')}</ul>
      ${plan.proposal.conflicts.length?`<p class="development-tradeoff">Development trade-off: ${plan.proposal.conflicts.map(id=>profile(id).name).join(', ')} would lose a compatible starting or rotation assignment.</p>`:''}
      <button type="button" class="top-action" data-development-role="${plan.proposal.key}">Apply development lineup</button></div>`:''}
  </div>`
}
