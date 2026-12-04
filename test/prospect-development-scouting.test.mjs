import assert from 'node:assert/strict'
import test from 'node:test'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { canTrainTechnical, clubAthlete, createClub, nextFixture, nextSeason, profile, readClub, recruit, setStarter, settleFixture, train, trainTechnical } from '../src/club.ts'
import * as football from '../src/football.ts'
import { nextRivalDefenses, rivalSportForm, seasonCalendar } from '../src/league.ts'
import { prospectClass, technicalCeiling } from '../src/prospects.ts'
import { scoutFixture } from '../src/rival-scouting.ts'

const reload = club => readClub(JSON.stringify(club))
const finish = club => {
  const active = beginClubFixture(club)
  return settleFixture(active, [2, 0], openClubFixture(active).match.athletes)
}

test('each prospect has stable skill potential while stock athletes keep their standard caps', () => {
  assert.equal(technicalCeiling(profile('reed'), 'basketball', 'passing'), 2)
  assert.equal(technicalCeiling(profile('lin'), 'football', 'passing'), 3)
  assert.equal(technicalCeiling(profile('lin'), 'football', 'finishing'), 2)
  assert.equal(technicalCeiling(profile('lin'), 'soccer', 'passing'), 2)
  for (const season of [2, 3, 4, 5]) {
    const prospects = prospectClass(season)
    assert.equal(new Set(prospects.map(entry => JSON.stringify(entry.technicalPotential))).size, 4)
    for (const prospect of prospects) {
      assert.deepEqual(profile(prospect.id).technicalPotential, prospect.technicalPotential)
      assert.equal(prospect.technicalPotential.length, 2)
      for (const [sport, skill] of prospect.technicalPotential) assert.equal(technicalCeiling(prospect, sport, skill), 3)
    }
  }
})

test('a third drill rank is earned in camp, captured for a reserve, and survives rollover', () => {
  let club = recruit(createClub('basketball'), 'cruz')
  club = train(club, 'cruz', 'basketball')
  club = trainTechnical(club, 'cruz', 'basketball', 'contact')
  club = finish(club)
  club = trainTechnical(club, 'cruz', 'basketball', 'contact')
  assert.equal(canTrainTechnical(clubAthlete(club, 'cruz'), 'basketball', 'contact'), true)
  club = finish(club)
  club = reload(trainTechnical(club, 'cruz', 'basketball', 'contact'))
  assert.equal(canTrainTechnical(clubAthlete(club, 'cruz'), 'basketball', 'contact'), false)
  const active = reload(beginClubFixture(club, undefined, { reserve: 'cruz', slot: 3 }))
  assert.equal(openClubFixture(active).match.rotation.players[1].contact, 3)
  const wrongDrill = structuredClone(active)
  wrongDrill.pending.start.match.rotation.players[1].footwork = 3
  assert.throws(() => reload(wrongDrill), /current fixture/i)
  const wrongAthlete = structuredClone(club)
  const reed = clubAthlete(wrongAthlete, 'reed')
  reed.xp.basketball = 9
  reed.technical.basketball.passing = 3
  assert.throws(() => reload(wrongAthlete), /roster/i)
  while (nextFixture(club)) club = finish(club)
  const later = reload(nextSeason(club, 'all'))
  assert.equal(clubAthlete(later, 'cruz').technical.basketball.contact, 3)
  assert.deepEqual(profile('cruz').technicalPotential, [['basketball', 'finishing'], ['basketball', 'contact']])
})

test('a resolved field lesson can earn the third rank while preserving the saved fixture lineup', () => {
  let club = recruit(createClub('football'), 'lin')
  const lin = clubAthlete(club, 'lin')
  lin.xp.football = 6
  lin.technical.football.passing = 2
  club = beginClubFixture(setStarter(club, 'football', 0, 'lin'), 'fake-conversion')
  const session = openClubFixture(club)
  let match = football.setFormation(session.match, 'power')
  while (club.pending) {
    const plan = match.turn === 1
      ? [{ athlete: '0-o-0', kind: 'play-action', target: '0-o-7' }, { athlete: '0-o-7', kind: 'slant' }, { athlete: '0-o-2', kind: 'protect' }]
      : []
    const reply = session.opponent(match, 1)
    const result = football.resolveTurn(match, [plan, reply])
    club = reload(saveClubTurn(club, plan, result.match, match.formation, reply, result.events))
    if (match.turn === 1) assert.equal(club.pending.focus.athlete, 'Lin')
    match = result.match
  }
  assert.equal(clubAthlete(club, 'lin').technical.football.passing, 3)
  assert.equal(clubAthlete(club, 'reed').technical.football.passing, 0)
  const next = openClubFixture(beginClubFixture(club))
  assert.equal(next.match.holder, '0-o-0')
  assert.equal(next.match.athletes.find(player => player.id === next.match.holder).name, 'Lin')
})

test('scouting shows the same sport-specific league evidence that changes the rival system', () => {
  const prior = createClub('all')
  const regular = seasonCalendar(prior).filter(game => game.stage === 'regular')
  prior.results = seasonCalendar(prior).map(game => game.stage === 'regular' ? [2, 0] : [9, 0])
  prior.league.otherResults = regular.map(game => game.sport === 'hockey' && game.rival !== 'Forge' ? [1, 0] : [0, 0])
  assert.deepEqual(rivalSportForm(prior, 'Forge', 'basketball'), { wins: 0, draws: 2, losses: 1 })
  assert.deepEqual(rivalSportForm(prior, 'Forge', 'hockey'), { wins: 2, draws: 0, losses: 1 })
  assert.deepEqual(rivalSportForm(prior, 'Rovers', 'hockey'), { wins: 0, draws: 1, losses: 2 })

  const current = createClub('all')
  current.league.alternateDefenses = nextRivalDefenses(prior)
  for (const game of seasonCalendar(current).slice(0, 4)) {
    const report = scoutFixture(game, current, 2, prior)
    assert.equal(report.changed, game.sport !== 'hockey')
    assert.equal(report.meeting.season, 1)
    assert.deepEqual(report.form, { wins: 0, draws: 0, losses: 0 })
    assert.ok(report.response.length > 10)
  }
  const hockey = seasonCalendar(current).find(game => game.sport === 'hockey')
  const report = scoutFixture(hockey, current, 2, prior)
  assert.equal(report.focus, 'bank-breakout')
  assert.equal(report.signature, 'walk-point')
  assert.match(report.signatureResponse, /shot lane/)
})

test('a resumed briefing uses the captured opponent system and signature', () => {
  const club = beginClubFixture(createClub('football'))
  const fixture = nextFixture(club)
  club.league.alternateDefenses = { football: ['Forge'] }
  const current = nextFixture(club)
  assert.equal(fixture.football, 'pressure')
  assert.equal(current.football, 'shell')
  const preview = scoutFixture(current, club, 1)
  const resumed = scoutFixture(current, club, 1, undefined, club.pending.start)
  assert.equal(preview.label, 'Deep coverage')
  assert.equal(resumed.label, 'Blitz-heavy')
  assert.equal(resumed.signature, 'hot-read')
  assert.match(resumed.signatureResponse, /short coverage/)
})
