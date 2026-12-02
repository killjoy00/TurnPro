import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { CLUB_VERSION,
  canLearnSignature, canSpecialize, chooseMasteryBranch, clubAthlete, createClub, equip, learnSignature,
  ratings, readClub, specialize, train, trainTechnical,
} from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'

const reload = club => readClub(JSON.stringify(club))
const effort = result => result.events.filter(event => event.ability?.signature === 'second-effort')

test('Enforcer unlocks through Strength and keeps exactly one portable mastery choice', () => {
  let club = createClub('all')
  const id = 'okafor'
  assert.equal(canSpecialize(clubAthlete(club, id), 'Enforcer'), false)
  assert.throws(() => specialize(club, id, 'Enforcer'), /2 natural or trained Strength/)
  club = train(club, id, 'strength')
  const defender = ratings(clubAthlete(club, id), 'basketball')
  club = specialize(club, id, 'Enforcer')
  const enforcer = ratings(clubAthlete(club, id), 'basketball')
  assert.equal(enforcer.enforcer, true)
  assert.equal(enforcer.passing, defender.passing - 1)
  assert.equal(enforcer.defense, defender.defense - 2)
  assert.deepEqual(enforcer.athletics, defender.athletics)
  assert.throws(() => chooseMasteryBranch(club, id, 'hold-ground'), /unavailable/)
  clubAthlete(club, id).mastery.Enforcer = 6
  club = chooseMasteryBranch(club, id, 'hold-ground')
  assert.throws(() => chooseMasteryBranch(club, id, 'close-down'), /unavailable/)
  assert.throws(() => equip(club, id, 'hockey', 'close-down'), /locked/)
  club = reload(equip(specialize(club, id, 'Defender'), id, 'hockey', 'hold-ground'))
  const switched = ratings(clubAthlete(club, id), 'hockey')
  assert.equal(switched.technique, 'hold-ground')
  assert.equal(switched.enforcer, undefined)
})

test('contact drills and Second effort are sport-specific and replay from the stored loadout', () => {
  const preseason = createClub('basketball')
  const id = 'okafor'
  const athlete = clubAthlete(preseason, id)
  athlete.athletics.strength = 1
  athlete.mastery.Enforcer = 3
  athlete.xp.basketball = 3
  let club = specialize(preseason, id, 'Enforcer')
  assert.ok(canLearnSignature(clubAthlete(club, id), 'basketball', 'second-effort'))
  assert.ok(!canLearnSignature(clubAthlete(club, id), 'hockey', 'second-effort'))
  club = learnSignature(club, id, 'basketball', 'second-effort')
  club = trainTechnical(club, id, 'basketball', 'contact')
  assert.equal(ratings(clubAthlete(club, id), 'football').contact, undefined)
  const active = beginClubFixture(club)
  const session = openClubFixture(active)
  const built = session.match.athletes.find(player => player.team === 0 && player.name === 'Okafor')
  assert.equal(built.enforcer, true)
  assert.equal(built.contact, 1)
  assert.equal(built.signature, 'second-effort')
  const defense = session.opponent(session.match, 1)
  const turn = basketball.resolveTurn(session.match, [[], defense])
  const saved = reload(saveClubTurn(active, [], turn.match, undefined, defense))
  assert.deepEqual(openClubFixture(saved).match, turn.match)
  assert.deepEqual(openClubFixture(saved).history[0].events, turn.events)
  assert.equal(ratings(clubAthlete(specialize(club, id, 'Defender'), id), 'basketball').signature, 'second-effort')
})

test('a version 10 fixture retains its starting roster and every committed order', () => {
  const entered = beginClubFixture(createClub('football'))
  const session = openClubFixture(entered)
  const defense = session.opponent(session.match, 1)
  const result = football.resolveTurn(session.match, [[], defense])
  const old = saveClubTurn(entered, [], result.match, undefined, defense)
  old.version = 10
  for (const player of old.roster) {
    delete player.mastery.Enforcer
    delete player.mastery.Tactician
    for (const drills of Object.values(player.technical)) {
      delete drills.contact
      delete drills.timing
    }
  }
  const migrated = reload(old)
  assert.equal(migrated.version, CLUB_VERSION)
  assert.equal(clubAthlete(migrated, 'okafor').mastery.Enforcer, 0)
  assert.equal(clubAthlete(migrated, 'okafor').technical.football.contact, 0)
  assert.deepEqual(migrated.pending, old.pending)
  assert.deepEqual(openClubFixture(migrated).match, result.match)
})

test('basketball separates ordered strip pressure from ball security and rewards a contested box-out', () => {
  const match = basketball.createMatch(2)
  const carrier = basketball.athleteById(match, match.holder)
  const defender = basketball.athleteById(match, '1-0')
  const drive = { athlete: carrier.id, kind: 'drive', target: 'middle' }
  const mark = { athlete: defender.id, kind: 'mark', target: carrier.id }
  const risk = () => basketball.resolveTurn(match, [[drive], [mark]]).events.find(event => event.drive).drive.risk
  const base = risk()
  defender.technique = 'close-down'
  assert.equal(risk(), base + 4)
  carrier.technique = 'hold-ground'
  assert.equal(risk(), base)

  const glass = basketball.createHalfCourtMatch(1, 1)
  const rebounder = basketball.athleteById(glass, '0-4')
  const shooting = [{ athlete: glass.holder, kind: 'shoot' }]
  const boxOut = [{ athlete: rebounder.id, kind: 'protect' }, { athlete: '0-3', kind: 'protect' }]
  const without = basketball.resolveTurn(glass, [boxOut, shooting])
  rebounder.signature = 'second-effort'
  const withSignature = basketball.resolveTurn(glass, [boxOut, shooting])
  assert.equal(effort(withSignature)[0].ability.athlete, rebounder.id)
  assert.equal(basketball.athleteById(withSignature.match, rebounder.id).stamina,
    basketball.athleteById(without.match, rebounder.id).stamina + 4)
  assert.equal(effort(basketball.resolveTurn(glass, [[], shooting])).length, 0)
})

for (const [sport, game, setup, kind] of [
  ['soccer', soccer, () => {
    const match = soccer.createPressPractice()
    match.randomState = 0
    match.holder = '1-8'
    soccer.athleteById(match, '1-8').position = { x: 51, y: 7 }
    soccer.athleteById(match, '0-8').position = { x: 51, y: 8 }
    return [match, '0-8']
  }, 'press'],
  ['hockey', hockey, () => {
    const match = hockey.createMatch(0, 1)
    hockey.athleteById(match, '0-0').position = { x: 50, y: 25 }
    return [match, '0-0']
  }, 'forecheck'],
]) {
  test(`${sport} pays Second effort only for a successful ordered challenge begun at 60 stamina`, () => {
    const [match, id] = setup()
    const athlete = game.athleteById(match, id)
    athlete.signature = 'second-effort'
    athlete.stamina = 60
    const order = { athlete: id, kind }
    const fresh = game.resolveTurn(match, [[order], []])
    assert.equal(fresh.match.holder, id)
    assert.equal(effort(fresh).length, 1)
    assert.equal(game.athleteById(fresh.match, id).stamina, 60 - game.ACTIONS[kind].stamina + 4)
    assert.equal(effort(game.resolveTurn(match, [[], []])).length, 0)
    const carrier = game.athleteById(match, match.holder)
    const outlet = game.legalCommands(match, carrier.id).find(command => command.kind === 'pass')
    assert.ok(outlet)
    assert.equal(effort(game.resolveTurn(match, [[order], [outlet]])).length, 0)
    athlete.stamina = 59
    assert.equal(effort(game.resolveTurn(match, [[order], []])).length, 0)
  })
}

test('football contact requires the correct gap and Second effort pays the defender who stops the run', () => {
  const match = football.createMatch(0)
  const player = id => match.athletes.find(athlete => athlete.id === id)
  const inside = { athlete: match.holder, kind: 'inside' }
  const fill = { athlete: '1-d-1', kind: 'fill' }
  const wrongGap = { athlete: '1-d-3', kind: 'fill' }
  const estimate = defense => football.playEstimate(match, inside, [inside], defense).yards
  const base = estimate([fill])
  const open = estimate([])
  player(fill.athlete).contact = 2
  player(fill.athlete).technique = 'close-down'
  assert.ok(estimate([fill]) < base)
  player('0-o-1').technique = 'hold-ground'
  assert.equal(estimate([]), open)
  assert.ok(estimate([fill]) >= base - 1)

  const defender = player(fill.athlete)
  defender.signature = 'second-effort'
  defender.stamina = 60
  player(wrongGap.athlete).signature = 'second-effort'
  const stopped = football.resolveTurn(match, [[inside], [fill]])
  assert.equal(effort(stopped)[0].ability.athlete, defender.id)
  assert.equal(stopped.match.energy[1].d[defender.slot], 56)
  assert.equal(effort(football.resolveTurn(match, [[inside], [wrongGap]])).length, 0)
  match.sticks = match.yard + 1
  match.randomState = 2654435769
  const reached = football.resolveTurn(match, [[inside], [fill]])
  assert.ok(reached.match.yard < match.sticks || effort(reached).length === 0)
})
