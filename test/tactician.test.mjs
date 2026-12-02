import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { CLUB_VERSION,
  awarenessProfile, canSpecialize, chooseMasteryBranch, clubAthlete, createClub, equip, learnSignature, nextFixture,
  ratings, readClub, settleFixture, specialize, train, trainTechnical,
} from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'

const reload = club => readClub(JSON.stringify(club))
const called = result => result.events.filter(event => event.ability?.signature === 'call-play')
const athlete = (match, id) => match.athletes.find(player => player.id === id)

test('Tactician requires two weeks of film study and offers one permanent portable mastery', () => {
  let club = createClub('basketball')
  const id = 'reed'
  club = train(club, id, 'film')
  assert.equal(canSpecialize(clubAthlete(club, id), 'Tactician'), false)
  assert.throws(() => specialize(club, id, 'Tactician'), /2 film-study sessions/)
  assert.throws(() => train(club, id, 'film'), /already used/)
  const week = nextFixture(club).week
  while (nextFixture(club).week === week) {
    const active = beginClubFixture(club)
    club = settleFixture(active, [2, 0], openClubFixture(active).match.athletes)
  }
  club = train(club, id, 'film')
  const player = clubAthlete(club, id)
  assert.equal(canSpecialize(player, 'Tactician'), true)
  const playmaker = ratings(player, 'basketball')
  club = specialize(club, id, 'Tactician')
  const tactician = clubAthlete(club, id)
  assert.deepEqual(awarenessProfile(tactician), { natural: 9, film: 2, job: 1 })
  assert.equal(ratings(tactician, 'basketball').awareness, playmaker.awareness + 1)
  assert.equal(ratings(tactician, 'basketball').finishing, playmaker.finishing - 1)
  tactician.mastery.Tactician = 6
  club = chooseMasteryBranch(club, id, 'cover-press')
  assert.throws(() => chooseMasteryBranch(club, id, 'combination-play'), /unavailable/)
  club = reload(equip(specialize(club, id, 'Defender'), id, 'soccer', 'cover-press'))
  assert.equal(ratings(clubAthlete(club, id), 'soccer').technique, 'cover-press')
  assert.equal(awarenessProfile(clubAthlete(club, id)).job, 0)
})

test('a saved fixture freezes the Tactician technique, signature, and independent sport drill', () => {
  let club = createClub('hockey')
  const id = 'reed'
  const player = clubAthlete(club, id)
  player.film = 2
  player.mastery.Tactician = 6
  player.xp.hockey = 3
  club = specialize(club, id, 'Tactician')
  club = equip(chooseMasteryBranch(club, id, 'combination-play'), id, 'hockey', 'combination-play')
  club = learnSignature(club, id, 'hockey', 'call-play')
  club = trainTechnical(club, id, 'hockey', 'timing')
  assert.equal(ratings(clubAthlete(club, id), 'soccer').timing, undefined)
  const active = beginClubFixture(club)
  const { match, opponent } = openClubFixture(active)
  const caller = athlete(match, '0-0')
  assert.deepEqual([caller.technique, caller.signature, caller.timing], ['combination-play', 'call-play', 1])
  const defense = opponent(match, 1)
  const result = hockey.resolveTurn(match, [[], defense])
  const saved = reload(saveClubTurn(active, [], result.match, undefined, defense))
  assert.deepEqual(openClubFixture(saved).match, result.match)
  assert.deepEqual(openClubFixture(saved).history[0].events, result.events)
  assert.equal(ratings(clubAthlete(specialize(club, id, 'Playmaker'), id), 'hockey').signature, 'call-play')
})

test('version 11 saves initialize the new progression without altering their active fixture', () => {
  const active = beginClubFixture(createClub('football'))
  const { match, opponent } = openClubFixture(active)
  const defense = opponent(match, 1)
  const result = football.resolveTurn(match, [[], defense])
  const old = saveClubTurn(active, [], result.match, undefined, defense)
  old.version = 11
  for (const player of old.roster) {
    delete player.mastery.Tactician
    for (const drills of Object.values(player.technical)) delete drills.timing
  }
  const migrated = reload(old)
  assert.equal(migrated.version, CLUB_VERSION)
  assert.equal(clubAthlete(migrated, 'reed').mastery.Tactician, 0)
  assert.equal(clubAthlete(migrated, 'reed').technical.football.timing, 0)
  assert.deepEqual(migrated.pending, old.pending)
  assert.deepEqual(openClubFixture(migrated).match, result.match)
})

for (const [sport, engine, setup, target, delivery, reply, lane] of [
  ['basketball', basketball, () => basketball.createMatch(0), '0-1', 'pass', 'cut', 1],
  ['soccer', soccer, soccer.createSwitchPractice, '0-10', 'switch-field', 'show-wide'],
  ['hockey', hockey, hockey.createBreakoutPractice, '0-1', 'wall-outlet', 'show-outlet'],
  ['football', football, football.createThirdDownPractice, '0-o-7', 'quick-pass', 'slant'],
]) {
  test(`${sport} refunds the receiver only on a completed, coordinated pass from a fresh caller`, () => {
    const match = setup()
    const caller = athlete(match, match.holder)
    caller.technique = 'combination-play'
    caller.timing = 2
    const pass = { athlete: caller.id, kind: delivery, target }
    const support = { athlete: target, kind: reply, ...(lane === undefined ? {} : { target: lane }) }
    const run = orders => engine.resolveTurn(match, [orders, []])
    const control = run([pass, support])
    caller.signature = 'call-play'
    caller.stamina = 55
    const withCall = run([pass, support])
    assert.equal(called(withCall).length, 1)
    assert.equal(called(withCall)[0].ability.athlete, caller.id)
    assert.equal(athlete(withCall.match, target).stamina, athlete(control.match, target).stamina + 4)
    assert.equal(called(run([pass])).length, 0)
    caller.stamina = 54
    assert.equal(called(run([pass, support])).length, 0)
  })
}

test('football stacks timing with Combination play and gives an actual counter to a covered blitz', () => {
  const match = football.createMatch(2)
  const caller = athlete(match, match.holder)
  const pass = { athlete: caller.id, kind: 'quick-pass', target: '0-o-7' }
  const slant = { athlete: pass.target, kind: 'slant' }
  const go = { athlete: pass.target, kind: 'go' }
  const blitz = { athlete: '1-d-0', kind: 'blitz' }
  const cover = { athlete: '1-d-7', kind: 'cover-short' }
  const estimate = (receiver, def) => football.playEstimate(match, pass, [pass, receiver], def).chance
  const base = estimate(slant, [blitz, cover])
  const wrongRoute = estimate(go, [blitz, cover])
  caller.technique = 'combination-play'
  caller.timing = 2
  assert.equal(estimate(slant, [blitz, cover]), base + 10)
  assert.equal(estimate(go, [blitz, cover]), wrongRoute)
  const single = estimate(slant, [cover])
  athlete(match, cover.athlete).technique = 'cover-press'
  assert.equal(estimate(slant, [cover]), single)
  assert.equal(estimate(slant, [blitz, cover]), base + 2)
})

test('soccer coordinated delivery previews match live results and preserve offside', () => {
  const match = soccer.createSwitchPractice()
  const caller = athlete(match, match.holder)
  const target = athlete(match, '0-10')
  const pass = { athlete: caller.id, kind: 'switch-field', target: target.id }
  const wide = { athlete: target.id, kind: 'show-wide' }
  const base = soccer.previewPass(match, pass, [wide])
  caller.technique = 'combination-play'
  caller.signature = 'call-play'
  caller.timing = 2
  assert.equal(soccer.previewPass(match, pass, [wide]).chance, base.chance + 10)
  assert.equal(soccer.previewPass(match, pass, []).matched, false)
  target.position = { x: 100, y: 52 }
  assert.equal(soccer.previewPass(match, pass, [wide]).offside, true)
  assert.equal(soccer.previewPass(match, pass, [wide]).matched, false)
})

test('soccer Cover the press needs a goal-side teammate actually ordered to hold', () => {
  const match = soccer.createPressPractice()
  match.randomState = 0
  match.holder = '1-8'
  athlete(match, match.holder).position = { x: 51, y: 7 }
  const challenger = athlete(match, '0-8')
  challenger.position = { x: 51, y: 8 }
  athlete(match, '0-1').position = { x: 46, y: 8 }
  const press = { athlete: challenger.id, kind: 'press' }
  const hold = { athlete: '0-1', kind: 'hold' }
  const message = orders => soccer.resolveTurn(match, [orders, []]).events.find(event => event.kind === 'turnover').text
  assert.match(message([press, hold]), /32% tackle chance/)
  challenger.technique = 'cover-press'
  assert.match(message([press]), /32% tackle chance/)
  assert.match(message([press, hold]), /40% tackle chance · covered press/)
})

test('basketball requires a real passing-lane denial and a second player marking the passer', () => {
  const match = basketball.createHalfCourtMatch(0)
  const caller = athlete(match, match.holder)
  caller.position = { x: 25, y: 24 }
  const receiver = athlete(match, '0-1')
  receiver.position = { x: 41, y: 24 }
  const denier = athlete(match, '1-1')
  denier.position = { x: 34, y: 23 }
  const marker = athlete(match, '1-0')
  marker.position = { x: 26, y: 28 }
  denier.technique = 'cover-press'
  const pass = { athlete: caller.id, kind: 'pass', target: receiver.id }
  const deny = { athlete: denier.id, kind: 'deny', target: receiver.id }
  const mark = { athlete: marker.id, kind: 'mark', target: caller.id }
  const compare = orders => basketball.resolveTurn(match, [[pass], orders])
    .events.find(event => /defenders? in the lane/.test(event.text)).text
  assert.doesNotMatch(compare([deny]), /covered press/)
  assert.match(compare([deny, mark]), /covered press/)
})

test('hockey only gets the covered forecheck with an ordered skater protecting the slot', () => {
  const match = hockey.createMatch(0, 1)
  athlete(match, match.holder).position = { x: 20, y: 24 }
  const challenger = athlete(match, '0-0')
  challenger.position = { x: 21, y: 24 }
  challenger.technique = 'cover-press'
  athlete(match, '0-1').position = { x: 16, y: 24 }
  const forecheck = { athlete: challenger.id, kind: 'forecheck' }
  const guard = { athlete: '0-1', kind: 'guard' }
  const result = orders => hockey.resolveTurn(match, [orders, []]).events.find(event => event.kind === 'turnover').text
  assert.match(result([forecheck]), /on the forecheck/)
  assert.match(result([forecheck, guard]), /on the covered forecheck/)
})
