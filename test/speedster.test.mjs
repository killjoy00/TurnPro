import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { distance } from '../src/math.ts'
import { CLUB_VERSION,
  canLearnSignature, canSpecialize, chooseMasteryBranch, clubAthlete, createClub, equip, equipSignature,
  learnSignature, ratings, readClub, settleFixture, specialize, train, trainTechnical,
} from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'

const reload = club => readClub(JSON.stringify(club))

test('Speedster requires conditioning and earns permanent, portable choices through play', () => {
  let club = createClub('all')
  const id = 'vale'
  assert.equal(canSpecialize(clubAthlete(club, id), 'Speedster'), false)
  assert.throws(() => specialize(club, id, 'Speedster'), /requires 2/)
  club = train(club, id, 'speed')
  const finisher = ratings(clubAthlete(club, id), 'basketball')
  club = specialize(club, id, 'Speedster')
  const speedster = ratings(clubAthlete(club, id), 'basketball')
  assert.equal(speedster.speedster, true)
  assert.ok(speedster.finishing < finisher.finishing)
  assert.equal(speedster.athletics.speed, finisher.athletics.speed)
  assert.throws(() => chooseMasteryBranch(club, id, 'first-step'), /unavailable/)
  for (let i = 0; i < 3; i++) {
    const active = beginClubFixture(club)
    const slot = active.pending.start.starters.indexOf(id)
    assert.ok(slot >= 0)
    const contributions = new Map([[id, { scoring: 1 }]])
    club = settleFixture(active, [1, 0], openClubFixture(active).match.athletes, [{ slot, stamina: 80, orders: 3 }], contributions)
  }
  assert.equal(clubAthlete(club, id).mastery.Speedster, 6)
  const firstStep = chooseMasteryBranch(club, id, 'first-step')
  const laneRunner = chooseMasteryBranch(club, id, 'lane-runner')
  assert.throws(() => chooseMasteryBranch(firstStep, id, 'lane-runner'), /unavailable/)
  assert.throws(() => equip(laneRunner, id, 'football', 'first-step'), /locked/)
  club = reload(equip(specialize(firstStep, id, 'Finisher'), id, 'football', 'first-step'))
  assert.equal(clubAthlete(club, id).xp.football, 0)
  assert.equal(ratings(clubAthlete(club, id), 'football').speedster, undefined)
  assert.equal(ratings(clubAthlete(club, id), 'football').technique, 'first-step')
})

test('Acceleration and Footwork must be learned for each sport and survive a fixture reload', () => {
  const original = createClub('basketball')
  const player = clubAthlete(original, 'vale')
  player.athletics.speed = 1
  player.mastery.Speedster = 3
  player.xp.basketball = 3
  let club = specialize(original, 'vale', 'Speedster')
  assert.ok(canLearnSignature(clubAthlete(club, 'vale'), 'basketball', 'acceleration'))
  assert.equal(canLearnSignature(clubAthlete(club, 'vale'), 'soccer', 'acceleration'), false)
  club = equipSignature(learnSignature(club, 'vale', 'basketball', 'acceleration'), 'vale', 'basketball', 'acceleration')
  club = trainTechnical(club, 'vale', 'basketball', 'footwork')
  const active = beginClubFixture(club)
  const { match, opponent } = openClubFixture(active)
  const vale = match.athletes.find(athlete => athlete.team === 0 && athlete.name === 'Vale')
  assert.equal(vale.speedster, true)
  assert.equal(vale.footwork, 1)
  assert.equal(vale.signature, 'acceleration')
  assert.equal(ratings(clubAthlete(club, 'vale'), 'soccer').footwork, undefined)
  const orders = [basketball.legalCommands(match, vale.id).find(order => order.kind === 'cut' && order.target === 1)]
  const defense = opponent(match, 1)
  const resolved = basketball.resolveTurn(match, [orders, defense])
  const saved = reload(saveClubTurn(active, orders, resolved.match, undefined, defense))
  const resumed = openClubFixture(saved)
  assert.deepEqual(resumed.match, resolved.match)
  assert.deepEqual(resumed.history[0].events, resolved.events)
  assert.ok(resolved.events.some(event => event.ability?.signature === 'acceleration'))
  assert.equal(ratings(clubAthlete(specialize(club, 'vale', 'Finisher'), 'vale'), 'basketball').signature, 'acceleration')
})

test('older career saves get empty Speedster mastery and Footwork without changing their active fixture', () => {
  for (const sport of ['basketball', 'soccer', 'hockey', 'football']) {
    const v9 = beginClubFixture(createClub(sport))
    v9.version = 9
    for (const player of v9.roster) {
      delete player.mastery.Speedster
      delete player.mastery.Enforcer
      delete player.mastery.Tactician
      for (const drills of Object.values(player.technical)) {
        delete drills.footwork
        delete drills.contact
        delete drills.timing
      }
    }
    const after = reload(v9)
    assert.equal(after.version, CLUB_VERSION)
    assert.equal(clubAthlete(after, 'vale').mastery.Speedster, 0)
    assert.equal(clubAthlete(after, 'vale').technical[sport].footwork, 0)
    assert.deepEqual(after.pending, v9.pending)
  }
})

test('basketball separates a stronger drive from a longer off-ball cut', () => {
  const match = basketball.createMatch(2)
  const driver = basketball.athleteById(match, match.holder)
  const cutter = basketball.athleteById(match, '0-1')
  const drive = { athlete: driver.id, kind: 'drive', target: 'right' }
  const cut = { athlete: cutter.id, kind: 'cut', target: 1 }
  const base = basketball.previewDrive(match, drive)
  const baseCut = distance(cutter.position, basketball.projectAssignment(match, cutter, cut))
  driver.technique = 'lane-runner'
  assert.equal(basketball.previewDrive(match, drive).distance, base.distance)
  driver.technique = 'first-step'
  assert.ok(basketball.previewDrive(match, drive).distance > base.distance + 4)
  const crowded = { ...drive, target: 'middle' }
  assert.equal(basketball.previewDrive(match, crowded).cause, 'defender')
  cutter.technique = 'first-step'
  assert.equal(distance(cutter.position, basketball.projectAssignment(match, cutter, cut)), baseCut)
  cutter.technique = 'lane-runner'
  cutter.footwork = 2
  assert.ok(distance(cutter.position, basketball.projectAssignment(match, cutter, cut)) > baseCut + 2)
})

for (const [sport, engine, orderKind, project, id] of [
  ['soccer', soccer, 'run', soccer.previewMovement, '0-8'],
  ['hockey', hockey, 'skate', hockey.previewSkating, '0-1'],
]) {
  test(`${sport} footwork helps only wide runs and Acceleration depends on stamina`, () => {
    const match = engine.createMatch(2)
    const player = engine.athleteById(match, id)
    const wide = { athlete: id, kind: orderKind, target: 2 }
    const inside = { ...wide, target: 1 }
    const base = project(match, wide)
    const baseInside = project(match, inside)
    player.footwork = 2
    assert.ok(distance(player.position, project(match, wide)) > distance(player.position, base))
    assert.deepEqual(project(match, inside), baseInside)
    player.signature = 'acceleration'
    player.stamina = 65
    const before = project(match, wide)
    const fresh = engine.resolveTurn(match, [[wide], []])
    assert.deepEqual(engine.athleteById(fresh.match, id).position, before)
    assert.ok(fresh.events.some(event => event.ability?.signature === 'acceleration'))
    player.stamina = 64
    const tired = engine.resolveTurn(match, [[wide], []])
    assert.ok(!tired.events.some(event => event.ability?.signature === 'acceleration'))
  })
}

test('football Speedster builds give different yardage for sweeps and receiver routes', () => {
  const match = football.createMatch(2)
  const runner = match.athletes.find(athlete => athlete.id === '0-o-1')
  const receiver = match.athletes.find(athlete => athlete.id === '0-o-7')
  const sweep = { athlete: match.holder, kind: 'sweep-right' }
  const handoff = { athlete: match.holder, kind: 'inside' }
  const pass = { athlete: match.holder, kind: 'deep-pass', target: receiver.id }
  const route = { athlete: receiver.id, kind: 'go' }
  const yards = (play, orders = [play]) => football.playEstimate(match, play, orders).yards
  const fill = [{ athlete: '1-d-3', kind: 'fill' }]
  const defended = football.playEstimate(match, sweep, [sweep], fill).yards
  const base = yards(sweep), middle = yards(handoff), long = yards(pass, [pass, route])
  runner.technique = 'first-step'
  receiver.technique = 'lane-runner'
  receiver.footwork = 2
  receiver.signature = 'acceleration'
  assert.equal(yards(sweep), base + 2)
  runner.signature = 'acceleration'
  assert.equal(yards(sweep), base + 3)
  assert.equal(football.playEstimate(match, sweep, [sweep], fill).yards, defended)
  assert.ok(!football.resolveTurn(match, [[sweep], fill]).events.some(event => event.ability?.signature === 'acceleration'))
  assert.equal(yards(handoff), middle)
  assert.equal(yards(pass, [pass, route]), long + 7)
  receiver.stamina = 64
  const tired = yards(pass, [pass, route])
  assert.equal(tired, long + 5)
  const underneath = { ...route, kind: 'chip-release' }
  const baseOutlet = yards(pass, [pass, underneath])
  delete receiver.footwork
  delete receiver.technique
  assert.equal(yards(pass, [pass, underneath]), baseOutlet)
})
