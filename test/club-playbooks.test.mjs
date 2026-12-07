import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { createClub, readClub } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { openingPlaybook, scoutPlaybook, setClubPlaybook } from '../src/club-playbooks.ts'

const reads = {
  basketball: { engine: basketball, board: { attack: 'spread', defense: 'paint' } },
  soccer: { engine: soccer, board: { attack: 'counter', defense: 'wide-trap' } },
  hockey: { engine: hockey, board: { attack: 'crease', defense: 'trap' } },
  football: { engine: football, board: { attack: 'pistol', defense: 'contain' } },
}
const load = club => readClub(JSON.stringify(club))

for (const [sport, { engine, board }] of Object.entries(reads)) {
  test(`${sport} freezes an opening playbook and replays a subsequent tactical adjustment`, () => {
    const club = setClubPlaybook(createClub(sport), sport, board)
    const fixture = load(beginClubFixture(club))
    assert.deepEqual(openingPlaybook(fixture, sport, fixture.pending.start), board)
    assert.throws(() => setClubPlaybook(fixture, sport, { attack: 'balanced', defense: 'balanced' }), /before kickoff/)
    const testImport = structuredClone(fixture)
    testImport.playbooks[sport].attack = 'unsupported'
    assert.throws(() => load(testImport), /invalid/)
    const original = openClubFixture(fixture)
    const next = sport === 'football' ? football.setFormation(original.match, 'balanced')
      : engine.setTactics(original.match, { attack: 'balanced', defense: 'balanced' })
    const away = original.opponent(original.match, 1)
    const resolution = engine.resolveTurn(next, [[], away])
    const save = saveClubTurn(fixture, [], resolution.match, sport === 'football' ? 'balanced' : undefined, away, resolution.events)
    const resumed = openClubFixture(load(save))
    assert.deepEqual(resumed.match, resolution.match)
    assert.deepEqual(resumed.history[0].events, resolution.events)
    assert.deepEqual(openingPlaybook(load(save), sport, save.pending.start), board)
    assert.deepEqual(club.playbooks[sport], board)
  })
}

test('soccer counter selects fresh speed and the touchline trap mirrors after changing ends', () => {
  const match = soccer.setTactics(soccer.createMatch(11), reads.soccer.board)
  soccer.athleteById(match, match.holder).position = { x: 33, y: 34 }
  const forwards = match.athletes.filter(player => player.team === 0 && player.slot >= 8)
  for (const player of forwards) player.position.x = 39
  forwards[2].pace = 18
  forwards[0].stamina = 42
  const runner = forwards[2]
  const projected = soccer.baseAssignment(match, runner.id)
  assert.equal(projected.label, 'Lead the counter')
  assert.equal(soccer.baseAssignment(match, '0-7').label, 'Offer the first pass')
  const attack = soccer.resolveTurn(match, [[], []])
  const route = attack.events.flatMap(event => event.cue?.type === 'move' ? event.cue.moves : []).find(move => move.athlete === runner.id)
  assert.deepEqual(route?.to, projected.target)
  assert.deepEqual(soccer.previewPass(match, { athlete: match.holder, kind: 'pass', target: runner.id }, []).destination, projected.target)

  match.turn = 11
  match.holder = '1-8'
  const carrier = soccer.athleteById(match, match.holder)
  carrier.position = { x: 56, y: 8 }
  assert.equal(soccer.baseAssignment(match, '0-4').label, 'Block the line down the flank')
  assert.equal(soccer.baseAssignment(match, '0-1').label, 'Shift toward the trap')
  carrier.position.y = 34
  assert.equal(soccer.baseAssignment(match, '0-4').label, 'Hold defensive shape')
})

test('hockey uses a reachable crease screen in the shot forecast and the resolved play', () => {
  const match = hockey.setTactics(hockey.createMatch(37), reads.hockey.board)
  const shooter = hockey.athleteById(match, match.holder)
  shooter.position = { x: 73, y: 24 }
  const winger = hockey.athleteById(match, '0-2')
  winger.position = { x: 88, y: 24 }
  winger.contact = 2
  for (const rival of match.athletes.filter(player => player.team === 1 && player.role !== 'GK')) rival.position = { x: 66, y: 32 }
  assert.equal(hockey.baseAssignment(match, winger.id).label, 'Go net-front')
  const shot = { athlete: shooter.id, kind: 'shoot' }
  const forecast = hockey.forecastShot(match, shot, [])
  assert.equal(forecast.screen, winger.name)
  assert.equal(forecast.partial, true)
  const result = hockey.resolveTurn(match, [[shot], []])
  const cue = result.events.find(event => event.cue?.type === 'ball' && event.cue.action === 'shot')
  assert.match(cue.text, new RegExp(`${forecast.goal}% goal chance.*screens`))
  const instructed = [{ athlete: winger.id, kind: 'skate', target: 0 }]
  assert.equal(hockey.forecastShot(match, shot, instructed).screen, undefined)
  const away = hockey.setTactics(hockey.createMatch(37, 1), reads.hockey.board)
  assert.equal(away.athletes.filter(player => hockey.baseAssignment(away, player.id).label === 'Angle the puck toward the boards').length, 1)
})

test('football containment trades an inside gap for sweep defense and explains the queued fit', () => {
  const away = football.createMatch(39, 1)
  const contain = football.setDefensiveScheme(away, 'contain')
  const read = side => Object.fromEntries(football.forecastDefense(side, []).map(row => [row.label, Number.parseInt(row.base, 10)]))
  const baseline = read(away)
  const wide = read(contain)
  assert.ok(wide.Inside > baseline.Inside)
  assert.ok(wide['Sweep left'] < baseline['Sweep left'])
  assert.ok(wide['Flat pass'] <= baseline['Flat pass'])
  assert.equal(football.baseAssignment(contain, '0-d-0').label, 'Keep the runner inside')
  const fill = football.legalCommands(contain, '0-d-5').find(order => order.kind === 'fill')
  const inside = football.forecastDefense(contain, [fill]).find(row => row.label === 'Inside')
  assert.ok(Number.parseInt(inside.planned, 10) < Number.parseInt(inside.base, 10))
  const home = football.createMatch(39)
  const pistol = football.setFormation(home, 'pistol')
  assert.equal(pistol.athletes.find(player => player.id === '0-o-1').position.y, 27)
  assert.equal(scoutPlaybook({ sport: 'football', football: 'shell' }).attack, 'pistol')
})
