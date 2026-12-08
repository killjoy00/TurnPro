import { athleteCareerRecords, seasonReview } from './career-records.ts'
import { profile, roleName, type Club } from './club.ts'
import { SPORT_NAMES } from './league.ts'
import { statName } from './match-stats.ts'
import { objectiveGoal } from './season-objectives.ts'

type Source = { season: number; index: number; fixture: { rival: string } }
const sourceLabel = ({ season, index, fixture }: Source) => 'Season ' + season + ' · Fixture ' + (index + 1) + ' vs ' + fixture.rival

export function renderSeasonReview(club: Club, season: number, open: boolean) {
  const record = season === club.season ? club : club.history[season - 1]
  const review = seasonReview(record, season)
  return `<details class="club-panel season-review" id="club-season-review" ${open ? 'open' : ''}>
    <summary>Season review</summary>
    <label class="lineup-choice">Review season <select id="review-season">${[...club.history, club].map((_, index) =>
      `<option value="${index + 1}" ${index + 1 === season ? 'selected' : ''}>Season ${index + 1}</option>`).reverse().join('')}</select></label>
    <div class="career-record-banner"><canvas data-club-crest="Comets" width="64" height="64" aria-hidden="true"></canvas>
      <div><h4>Comets · Season ${season}</h4><p>${review.result ?? 'In progress'} · ${review.games} fixtures played</p>
        ${record.calendar === 'cup-fortnight-v1' ? '<small>Cup fortnight</small>' : ''}
        ${review.trophies.length ? `<p>${review.trophies.map(sport => SPORT_NAMES[sport] + ' Cup').join(' · ')}</p>` : ''}</div></div>
    ${!review.games ? '<p>Play a fixture to start this season’s review.</p>' : ''}
    ${record.objective ? `<p><b>Season objective</b> · ${objectiveGoal(record.objective)}
      · ${record.objective.completedAt !== undefined ? `Completed in fixture ${record.objective.completedAt + 1}`
        : review.result ? 'Unfinished' : 'In progress'}</p>` : ''}
    <div class="career-record-grid">${review.sports.map(row => `<section><h4>${SPORT_NAMES[row.sport]}</h4>
      <p>${row.recorded} of ${row.games} fixtures have detailed statistics</p>
      <dl>${row.cards.map(card => `<div><dt>${card.label} · ${statName(card.stat)}</dt><dd>
        ${card.count === undefined ? 'Statistics unavailable' : card.count === 0 ? '0 recorded' : card.leaders.map(leader =>
          `<b>${profile(leader.id).name} · ${leader.value}</b><small>Best fixture · ${leader.best} · Fixture ${leader.source + 1}</small>`).join('')}
      </dd></div>`).join('')}</dl>
      ${row.bestWin ? `<p>Largest win · ${row.bestWin.score.join('–')} vs ${row.bestWin.fixture.rival} · Fixture ${row.bestWin.index + 1}</p>` : ''}
    </section>`).join('')}</div>
    ${review.honors.length ? `<h4>Title contributors</h4><ul class="career-source-list">${review.honors.map(game =>
      `<li><b>${SPORT_NAMES[game.fixture.sport]} · ${game.fixture.stage === 'cup' ? 'Cup winner' : 'Championship series'} · ${game.score.join('–')}</b>
      <small>${sourceLabel(game)}</small><span>${game.ids.map(id => profile(id).name).join(', ')}</span></li>`).join('')}</ul>` : ''}
  </details>`
}

export function renderAthleteCareer(club: Club, id: string, open: boolean) {
  const history = athleteCareerRecords(club, id)
  if (!history.first && !history.milestones.length && !history.honors.length) return ''
  return `<details class="athlete-season career-record-book" ${open ? 'open' : ''}>
    <summary>Career accomplishments</summary><div class="career-book-body">
    ${history.first ? `<p>Recorded debut · ${SPORT_NAMES[history.first.fixture.sport]} ${roleName(history.first.fixture.sport, history.first.appearance[1])}
      · ${sourceLabel(history.first)}</p>` : ''}
    <div class="career-record-grid">${history.records.map(row => `<section><h4>${SPORT_NAMES[row.sport]}</h4>
      <p>${row.recorded} of ${row.appearances} appearances have detailed statistics</p>
      <dl>${row.entries.map(entry => `<div><dt>${statName(entry.stat)}</dt><dd>
        ${entry.value === undefined ? 'Statistics unavailable' : entry.value === 0 ? '0 recorded' : `<b>Best · ${entry.value}</b>
          <small>${sourceLabel(entry.best!)}</small><small>First recorded · ${sourceLabel(entry.first!)}</small>`}
      </dd></div>`).join('')}</dl>
      ${row.seasons.length > 1 ? `<ul class="career-source-list">${row.seasons.map(year =>
        `<li><b>Season ${year.season} · ${year.games} recorded fixtures</b><span>${year.totals.map(total => total.count + ' ' + statName(total.stat).toLowerCase()).join(' · ')}</span></li>`).join('')}</ul>` : ''}
    </section>`).join('')}</div>
    ${history.honors.length ? `<h4>Title contributions</h4><ul class="career-source-list">${history.honors.map(game =>
      `<li><b>${SPORT_NAMES[game.fixture.sport]} · ${game.fixture.stage === 'cup' ? 'Cup win' : 'Championship series'} · ${game.score.join('–')}</b><small>${sourceLabel(game)}</small></li>`).join('')}</ul>` : ''}
    ${history.milestones.length ? `<h4>Job milestones</h4><ul class="career-source-list">${history.milestones.map(({ mastery, sport, season, index }) =>
      `<li><b>${mastery.join(' · ')}</b><small>${SPORT_NAMES[sport]} · Season ${season} · Fixture week or assessment ${index + 1}</small></li>`).join('')}</ul>` : ''}
    ${history.roleMilestones.length ? `<h4>Recorded position milestones</h4><ul class="career-source-list">${history.roleMilestones.map(({ game, role, rank, rating }) =>
      `<li><b>${SPORT_NAMES[game.fixture.sport]} ${role} · Rank ${rank} ${rating}</b><small>${sourceLabel(game)}</small></li>`).join('')}</ul>` : ''}
    </div></details>`
}
