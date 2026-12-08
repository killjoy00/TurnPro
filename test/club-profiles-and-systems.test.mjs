import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as football from '../src/football.ts'
import { initialIdentity } from '../src/athlete-profile.ts'
import { courseProgress, enrollCourse, previewCourse, runCourseSession, setCourseAutoBooking } from '../src/club-coaching.ts'
import { athleteIdentity, campSessions, clubAthlete, createClub, nextFixture, nextSeason, profile, ratings, readClub, recruit, setStarter, settleFixture } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { distance } from '../src/math.ts'

const reload = club => readClub(JSON.stringify(club))

test('equally trained Defenders translate their own football aptitudes into different starter builds', () => {
  const club = createClub('football')
  const diaz = clubAthlete(club, 'diaz')
  const okafor = clubAthlete(club, 'okafor')
  assert.equal(diaz.specialty, okafor.specialty)
  assert.deepEqual(diaz.xp, okafor.xp)
  assert.deepEqual(diaz.technical, okafor.technical)
  assert.equal(diaz.identity.sports.football.skill, okafor.identity.sports.football.skill)
  const buildDiaz = ratings(diaz, 'football', 1)
  const buildOkafor = ratings(okafor, 'football', 1)
  assert.ok(buildDiaz.defense > buildOkafor.defense)
  assert.ok(buildOkafor.finishing > buildDiaz.finishing)
  const withRunner = player => openClubFixture(reload(beginClubFixture(setStarter(club, 'football', 1, player.id)))).match
  const diazGame = withRunner(diaz)
  const okaforGame = withRunner(okafor)
  const order = { athlete: diazGame.holder, kind: 'inside' }
  const run = match => football.resolveTurn(match, [[order], []]).events
    .find(event => event.cue?.type === 'ball' && event.cue.action === 'carry')
  assert.equal(run(diazGame).cue.holder, '0-o-1')
  assert.equal(run(okaforGame).cue.holder, '0-o-1')
  assert.notDeepEqual(run(diazGame).cue.to, run(okaforGame).cue.to)
})

test('recruit aptitude and starting skill are frozen across different sports and historical identities retain their ratings', () => {
  const club = reload(recruit(createClub('all'), 'cruz'))
  const cruz = clubAthlete(club, 'cruz')
  const identity = structuredClone(athleteIdentity(cruz))
  assert.equal(identity.sports.basketball.aptitude, 'finishing')
  assert.equal(identity.sports.soccer.aptitude, 'coverage')
  const prior = { ...cruz, identity: initialIdentity(profile('cruz'), 1) }
  assert.equal(ratings(cruz, 'basketball').finishing, ratings(prior, 'basketball').finishing + 2)
  assert.equal(ratings(cruz, 'soccer').defense, ratings(prior, 'soccer').defense + 2)
  const before = profile('cruz').basketball
  try {
    profile('cruz').basketball = 1
    assert.equal(ratings(clubAthlete(reload(club), 'cruz'), 'basketball').finishing, ratings(cruz, 'basketball').finishing)
    assert.deepEqual(athleteIdentity(clubAthlete(reload(club), 'cruz')), identity)
  } finally {
    profile('cruz').basketball = before
  }
  const bad = structuredClone(club)
  clubAthlete(bad, 'cruz').identity.sports.hockey.aptitude = 'keeping'
  assert.throws(() => reload(bad), /club roster/)
})

test('basketball systems change forecast and resolution while explicit orders override team shape', () => {
  const original = basketball.createPickAndRollPractice()
  const spread = basketball.setTactics(original, { attack: 'spread', defense: 'perimeter' })
  const post = basketball.setTactics(original, { attack: 'post', defense: 'paint' })
  const postPlayer = original.athletes.find(player => player.team === 0 && basketball.baseAssignment(post, player.id).label === 'Show at the low post')
  assert.ok(postPlayer)
  const projected = basketball.baseAssignment(spread, postPlayer.id)
  assert.equal(projected.label, 'Space beyond the arc')
  assert.notDeepEqual(projected.target, basketball.baseAssignment(post, postPlayer.id).target)
  const settled = basketball.resolveTurn(spread, [[], []])
  const settledSpot = basketball.athleteById(settled.match, postPlayer.id).position
  assert.ok(distance(settledSpot, projected.target) < 2)
  assert.notDeepEqual(settledSpot, basketball.athleteById(basketball.resolveTurn(post, [[], []]).match, postPlayer.id).position)
  const cut = basketball.legalCommands(spread, postPlayer.id).find(order => order.kind === 'cut')
  assert.deepEqual(basketball.projectAssignment(spread, postPlayer, cut), basketball.projectAssignment(post, postPlayer, cut))
  const defending = basketball.createScreenDefensePractice('tag-roll')
  basketball.athleteById(defending, '1-3').position = { x: 7, y: 65 }
  basketball.athleteById(defending, '1-4').position = { x: 43, y: 66 }
  const paint = basketball.setTactics(defending, { attack: 'balanced', defense: 'paint' })
  const pressure = basketball.setTactics(defending, { attack: 'balanced', defense: 'perimeter' })
  const anchors = paint.athletes.filter(player => player.team === 0 && basketball.baseAssignment(paint, player.id).label === 'Protect the paint')
  assert.equal(anchors.length, 2)
  for (const player of anchors) {
    const rim = basketball.attackingBasket(defending, 1)
    const near = basketball.baseAssignment(paint, player.id).target
    const wide = basketball.baseAssignment(pressure, player.id).target
    assert.notDeepEqual(near, wide)
    assert.ok(distance(near, rim) < distance(wide, rim))
  }
})

test('club basketball restores arrays of committed team systems and returning to balanced', () => {
  let club = beginClubFixture(createClub('basketball'))
  const changes = [{ attack: 'post', defense: 'perimeter' }, { attack: 'spread', defense: 'paint' }, { attack: 'balanced', defense: 'balanced' }]
  for (const tactics of changes) {
    const { match, opponent } = openClubFixture(club)
    const reply = opponent(match, 1)
    const result = basketball.resolveTurn(basketball.setTactics(match, tactics), [[], reply])
    club = reload(saveClubTurn(club, [], result.match, undefined, reply, result.events))
    const resumed = openClubFixture(club)
    assert.deepEqual(resumed.match, result.match)
    assert.deepEqual(resumed.history.at(-1).events, result.events)
  }
  assert.deepEqual(club.pending.basketballTactics, changes)
  club.pending.basketballTactics[2].defense = 'invalid'
  assert.throws(() => reload(club), /current fixture/)
})

test('coaching uses separate weeks, keeps earned training on reload and unlocks a cross-sport course', () => {
  const unchecked = createClub('all')
  assert.throws(() => enrollCourse(unchecked, 'reed', 'basketball', 'passing', 'football'), /complete a specialist course/i)
  let club = enrollCourse(unchecked, 'reed', 'basketball', 'passing')
  const finishFixture = state => {
    const started = beginClubFixture(state)
    return settleFixture(started, [0, 0], openClubFixture(started).match.athletes)
  }
  const advanceWeek = state => {
    const week = nextFixture(state).week
    while (nextFixture(state)?.week === week) state = finishFixture(state)
    return state
  }
  for (const count of [1, 2, 3]) {
    assert.ok(!courseProgress(club).blocked)
    club = reload(runCourseSession(club))
    assert.equal(campSessions(club).length, 1)
    if (count === 3) break
    assert.equal(club.coaching.active.weeks.length, count)
    assert.throws(() => runCourseSession(club), /next week/i)
    const invalid = structuredClone(club)
    invalid.coaching.active.weeks[0] = 999
    assert.throws(() => reload(invalid), /coaching plan/i)
    club = advanceWeek(club)
  }
  assert.equal(clubAthlete(club, 'reed').technical.basketball.passing, 2)
  assert.deepEqual(club.coaching, { completed: { specialist: 1, crossSport: 0 }, active: null })
  while (nextFixture(club)) club = finishFixture(club)
  club = reload(nextSeason(club, 'all'))
  club = reload(enrollCourse(club, 'reed', 'basketball', 'timing', 'football'))
  for (const count of [1, 2, 3]) {
    club = reload(runCourseSession(club))
    if (count < 3) club = advanceWeek(club)
  }
  assert.equal(clubAthlete(club, 'reed').technical.football.timing, 1)
  assert.equal(club.coaching.completed.crossSport, 1)
})

test('an opted-in coaching plan uses one booking at the start of each future week', () => {
  const opening = createClub('all')
  const initial = previewCourse(opening, 'reed', 'basketball', 'passing')
  assert.deepEqual(initial.schedule.map(entry => entry.week), [1, 2, 3])
  let club = runCourseSession(enrollCourse(opening, 'reed', 'basketball', 'passing'))
  club = reload(setCourseAutoBooking(club, true))
  const invalid = structuredClone(club)
  invalid.coaching.active.autoBook = 'yes'
  assert.throws(() => reload(invalid), /coaching plan/i)
  const finishFixture = state => {
    const active = beginClubFixture(state)
    return reload(settleFixture(active, [0, 0], openClubFixture(active).match.athletes))
  }
  const advanceWeek = state => {
    const week = nextFixture(state).week
    while (nextFixture(state)?.week === week) state = finishFixture(state)
    return state
  }

  const anotherFixture = finishFixture(club)
  assert.equal(nextFixture(anotherFixture).week, 1)
  assert.deepEqual(anotherFixture.coaching.active.weeks, [1])
  assert.equal(campSessions(anotherFixture).length, 1)
  club = advanceWeek(anotherFixture)
  assert.deepEqual(club.coaching.active.weeks, [1, 2])
  assert.deepEqual(campSessions(club), [{ kind: 'drill', athlete: 'reed', sport: 'basketball', skill: 'passing' }])
  const manual = advanceWeek(setCourseAutoBooking(club, false))
  assert.equal(campSessions(manual).length, 0)
  assert.deepEqual(manual.coaching.active.weeks, [1, 2])
  club = advanceWeek(club)
  assert.equal(club.coaching.active, null)
  assert.equal(club.coaching.completed.specialist, 1)
  assert.equal(campSessions(club).length, 1)
  assert.equal(clubAthlete(club, 'reed').technical.basketball.passing, 2)
  assert.deepEqual(runCourseSession(manual).roster, club.roster)
})
