import assert from 'node:assert/strict'
import test from 'node:test'
import { appearanceFor } from '../src/athlete-identity.ts'
import { academyRoster, ACADEMY_PLACES, availableProspects, baseSkill, clubAthlete, createClub, development, isAlumnus, nextFixture, nextSeason, planSigning,
  profile, ratings, readClub, recruit, setStarter, settleFixture, train } from '../src/club.ts'
import { athleteSeason } from '../src/athlete-season.ts'
import { enrollCourse } from '../src/club-coaching.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { creditFocus, focusAchievement, FOCUS_XP } from '../src/match-focus.ts'
import * as football from '../src/football.ts'
import * as hockey from '../src/hockey.ts'
import * as basketball from '../src/basketball.ts'

const reload = club => readClub(JSON.stringify(club))

function finishWithResults(club) {
  // Use valid prior-season standings without simulating games unrelated to recruitment.
  while (nextFixture(club)) {
    const fixture = nextFixture(club)
    club = { ...club, results: [...club.results, [0, 1]],
      league: { ...club.league, otherResults: fixture.stage === 'regular' ? [...club.league.otherResults, [0, 0]] : club.league.otherResults } }
  }
  return club
}

function advance(club, mode = club.mode) {
  return nextSeason(finishWithResults(club), mode)
}

test('recruitment outlasts the opening pool and preserves class identities after export', () => {
  let club = recruit(createClub('basketball'), 'imani')
  const ids = new Set([club.roster.at(-1).id])
  for (let year = 2; year <= 11; year++) {
    club = reload(advance(club))
    assert.equal(club.season, year)
    const prospects = availableProspects(club)
    assert.equal(prospects.length, 4)
    assert.equal(prospects.filter(player => player.keeper).length, 1)
    assert.equal(prospects.filter(player => player.potential).length, 2)
    assert.deepEqual(availableProspects(reload(club)), prospects)
    for (const candidate of prospects) {
      assert.ok(!ids.has(candidate.id))
      ids.add(candidate.id)
    }
    const choice = prospects[year % prospects.length]
    const academy = academyRoster(club)
    const departure = academy.length === ACADEMY_PLACES ? academy[0].id : undefined
    club = reload(recruit(club, choice.id, departure))
    assert.equal(academyRoster(club).length, Math.min(year, ACADEMY_PLACES))
    assert.equal(availableProspects(club).length, 0)
    assert.deepEqual(profile(club.roster.at(-1).id), choice)
    assert.throws(() => recruit(club, prospects[0].id), /one available/)
  }
  assert.equal(club.roster.length, 23)
  const future = { ...club.roster.at(-1), id: 'prospect-12-0' }
  assert.throws(() => reload({ ...club, roster: [...club.roster.slice(0, -1), future] }), /prospect classes/)
})

test('a signing at capacity previews keeper reassignment and keeps the released athlete’s career', () => {
  let club = recruit(createClub('all'), 'imani')
  club = setStarter(club, 'soccer', 0, 'imani')
  club = setStarter(club, 'soccer', 9, 'shaw')
  club = setStarter(club, 'hockey', 10, 'imani')
  club = setStarter(club, 'hockey', 9, 'shaw')
  const basketball = beginClubFixture(club)
  club = settleFixture(basketball, [2, 0], openClubFixture(basketball).match.athletes)
  const soccer = beginClubFixture(club)
  club = settleFixture(soccer, [1, 0], openClubFixture(soccer).match.athletes)
  assert.equal(athleteSeason(club, 1, 'imani').games.length, 1)
  while (nextFixture(club)) {
    const fixture = beginClubFixture(club)
    club = settleFixture(fixture, [0, 1], openClubFixture(fixture).match.athletes)
  }
  const kept = athleteSeason(club, 1, 'imani').games
  club = nextSeason(club, 'all')
  club = recruit(club, 'prospect-2-2')
  club = advance(club)
  club = recruit(club, 'prospect-3-2')
  club = enrollCourse(advance(club), 'imani', 'soccer', 'passing')
  const incoming = 'prospect-4-2'
  assert.throws(() => recruit(club, incoming), /make room/)
  assert.throws(() => recruit(club, incoming, 'shaw'), /academy athlete/)
  const plan = planSigning(club, incoming, 'imani')
  assert.equal(plan.courseEnded, true)
  assert.equal(club.lineups.soccer[0], 'imani')
  assert.ok(plan.changes.some(change => change.sport === 'soccer' && change.slot === 0 && change.incoming === 'shaw'))
  assert.ok(plan.changes.some(change => change.sport === 'hockey' && change.slot === 10 && change.incoming === 'shaw'))
  const signed = reload(recruit(club, incoming, 'imani'))
  assert.deepEqual(signed, plan.club)
  assert.equal(academyRoster(signed).length, ACADEMY_PLACES)
  assert.equal(signed.alumni.imani, 4)
  assert.ok(isAlumnus(signed, 'imani'))
  assert.deepEqual(athleteSeason(signed.history[0], 1, 'imani').games, kept)
  assert.deepEqual(clubAthlete(signed, 'imani'), clubAthlete(club, 'imani'))
  assert.throws(() => train(signed, 'imani', 'soccer'), /left the active squad/)
  assert.throws(() => setStarter(signed, 'soccer', 0, 'imani'), /left the active squad/)
  assert.throws(() => beginClubFixture(signed, undefined, { reserve: 'imani', slot: 1 }), /left the active squad/)
  const corrupt = structuredClone(signed)
  corrupt.lineups.soccer[0] = 'imani'
  assert.throws(() => reload(corrupt), /lineups/)
})

test('sport potential trades starting skill for long-term growth through normal training', () => {
  const club = advance(createClub('basketball'))
  const [,, project] = availableProspects(club)
  const ready = availableProspects(club)[1]
  assert.equal(project.potential, 'basketball')
  assert.ok(baseSkill(project, 'basketball') < baseSkill(ready, 'basketball'))
  let built = recruit(club, project.id)
  for (let week = 1; week <= 4; week++) {
    built = train(built, project.id, 'basketball')
    if (week < 4) {
      built = { ...built, results: [...built.results, [0, 1]], league: { ...built.league, otherResults: [...built.league.otherResults, [0, 0]] } }
    }
  }
  let player = clubAthlete(built, project.id)
  assert.equal(player.xp.basketball, 12)
  assert.equal(development(player, 'basketball'), 4)
  built = advance(built)
  player = clubAthlete(train(built, project.id, 'basketball'), project.id)
  assert.equal(development(player, 'basketball'), 5)
  assert.equal(development({ ...player, xp: { ...player.xp, soccer: 99 } }, 'soccer'), 3)
  assert.equal(ratings(player, 'basketball').clubId, project.id)
})

test('same-name prospects have distinct portraits and fixture rewards use the earned athlete ID', () => {
  const first = 'prospect-4-0'
  const second = 'prospect-10-0'
  let club = createClub('soccer')
  while (club.season < 10) {
    club = advance(club)
    if (club.season === 4) club = recruit(club, first)
  }
  club = recruit(club, second)
  club = setStarter(setStarter(club, 'soccer', 0, first), 'soccer', 6, second)
  const active = reload(beginClubFixture(club, 'wide-switch'))
  const { match } = openClubFixture(active)
  const [keeper, midfielder] = [match.athletes[0], match.athletes[6]]
  assert.equal(keeper.name, midfielder.name)
  assert.deepEqual([keeper.clubId, midfielder.clubId], [first, second])
  assert.notDeepEqual(appearanceFor(keeper.name, first), appearanceFor(midfielder.name, second))
  assert.deepEqual(appearanceFor('New name', first), appearanceFor(keeper.name, first))

  const focus = creditFocus(active.pending.focus, [{ kind: 'ball', text: 'Switch complete',
    achievement: focusAchievement('wide-switch', midfielder) }])
  assert.deepEqual(focus, { id: 'wide-switch', athlete: midfielder.name, athleteId: second })
  const settled = settleFixture({ ...active, pending: { ...active.pending, focus } }, [1, 0], match.athletes)
  assert.equal(clubAthlete(settled, first).xp.soccer, 1)
  assert.equal(clubAthlete(settled, second).xp.soccer, 1 + FOCUS_XP)
  assert.equal(clubAthlete(settled, first).technical.soccer.passing, 0)
  assert.equal(clubAthlete(settled, second).technical.soccer.passing, 1)
  const bad = JSON.parse(JSON.stringify(active))
  bad.pending.start.match.athletes[6].clubId = first
  assert.throws(() => reload(bad), /current fixture/)
})

test('generated athlete identity follows basketball, hockey substitution, and football unit assignment', () => {
  const generated = advance(createClub('basketball'))
  const id = availableProspects(generated)[1].id
  let club = recruit(generated, id)
  club = setStarter(setStarter(setStarter(club, 'basketball', 0, id), 'hockey', 5, id), 'football', 0, id)
  for (const sport of ['basketball', 'hockey', 'football']) {
    const active = reload(beginClubFixture({ ...club, mode: sport }))
    const session = openClubFixture(active)
    if (sport === 'basketball') {
      const result = basketball.resolveTurn(session.match, [[], []])
      assert.equal(result.match.athletes[0].clubId, id)
      const saved = saveClubTurn(active, [], result.match, undefined, [], result.events)
      assert.deepEqual(openClubFixture(reload(saved)).match, result.match)
    } else if (sport === 'hockey') {
      assert.equal(session.match.club.lineup[5].clubId, id)
      const match = { ...session.match, holder: '1-0' }
      const changed = hockey.resolveTurn(match, [[{ athlete: '0-5', kind: 'change' }], []])
      assert.equal(changed.match.athletes.find(player => player.id === '0-0').clubId, id)
      assert.equal(changed.events.find(event => event.cue?.type === 'line-change').cue.athletes[0].clubId, id)
    } else {
      assert.equal(session.match.athletes[0].clubId, id)
      const turned = football.resolveTurn({ ...session.match, down: 4 }, [[{ athlete: '0-o-0', kind: 'punt' }], []])
      assert.equal(turned.match.athletes.find(player => player.id === '0-d-9').clubId, id)
    }
  }
})
