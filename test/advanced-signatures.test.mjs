import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { chooseMasteryBranch, clubAthlete, createClub, equipSignature, learnSignature, ratings, readClub, train } from '../src/club.ts'
import { compareBuilds, createBuildTrial } from '../src/build-comparison.ts'
import { planTurn as basketballAI } from '../src/opponent.ts'
import { planTurn as soccerAI } from '../src/soccer-opponent.ts'

test('mastery 10 unlocks the branch order while mastery 15 keeps both in a single signature slot', () => {
  let club = createClub('soccer')
  const prepare = state => clubAthlete(state, 'vale')
  const vale = prepare(club)
  vale.specialty = 'Speedster'
  vale.athletics.speed = 1
  vale.mastery.Speedster = 9
  vale.xp.soccer = 3
  const signature = 'change-of-pace'
  assert.throws(() => learnSignature(club, 'vale', 'soccer', signature))
  club = train(club, 'vale', 'soccer')
  assert.equal(prepare(club).mastery.Speedster, 10)
  assert.throws(() => learnSignature(club, 'vale', 'soccer', signature), /cannot be learned/)
  const other = chooseMasteryBranch(club, 'vale', 'lane-runner')
  club = chooseMasteryBranch(club, 'vale', 'first-step')
  club = readClub(JSON.stringify(learnSignature(club, 'vale', 'soccer', signature)))
  assert.equal(ratings(prepare(club), 'soccer').signatureVariant, 'alternate')
  assert.equal(ratings(prepare(learnSignature(other, 'vale', 'soccer', signature)), 'soccer').signatureVariant, 'primary')
  const comparison = compareBuilds(club, 'vale', 'soccer', 8, { passive: null, signature: null })
  assert.ok(comparison.examples.some(example => example.removed.some(order => order.label === 'Check to feet')))
  const trial = createBuildTrial(club, 'vale', 'soccer', 8, { passive: null, signature }, 1)
  assert.ok(soccer.legalCommands(trial.match, trial.athleteId).some(order => order.kind === 'check-feet'))
  assert.ok(!soccer.legalCommands(trial.match, trial.athleteId).some(order => order.kind === 'burst-behind'))

  const frozen = beginClubFixture(club)
  prepare(club).mastery.Speedster = 15
  assert.equal(ratings(prepare(readClub(JSON.stringify(club))), 'soccer').signatureVariant, 'both')
  const saved = openClubFixture(readClub(JSON.stringify(frozen)))
  const start = saved.match.athletes.find(player => player.team === 0 && player.name === 'Vale')
  assert.equal(start.signatureVariant, 'alternate')
  const reply = saved.opponent(saved.match, 1)
  const turn = soccer.resolveTurn(saved.match, [[], reply])
  const resumed = openClubFixture(readClub(JSON.stringify(saveClubTurn(frozen, [], turn.match, undefined, reply, turn.events))))
  assert.deepEqual(resumed.history[0].events, turn.events)
  const unequipped = equipSignature(club, 'vale', 'soccer', null)
  assert.equal(ratings(prepare(unequipped), 'soccer').signatureVariant, undefined)
})

test('Speedster can break behind for a through ball or check back for a short outlet', () => {
  const match = soccer.createPressPractice()
  match.randomState = 0
  Object.assign(soccer.athleteById(match, '0-9'), { signature: 'change-of-pace', signatureVariant: 'both', position: { x: 72, y: 30 } })
  for (const defender of match.athletes.filter(athlete => athlete.team === 1 && athlete.slot >= 5)) {
    defender.position = { x: 50 + defender.slot, y: defender.slot % 2 === 0 ? 41 : 22 }
  }
  const through = { athlete: '0-6', kind: 'through', target: '0-9' }
  const burst = { athlete: '0-9', kind: 'burst-behind', target: 1 }
  const check = { athlete: '0-9', kind: 'check-feet' }
  const pass = { ...through, kind: 'pass' }
  assert.ok(soccerAI(match, 0).some(order => order.kind === 'burst-behind'))
  assert.ok(soccer.previewPass(match, through, [burst]).destination.x > soccer.previewPass(match, through, [{ ...burst, kind: 'run' }]).destination.x)
  const long = soccer.resolveTurn(match, [[through, burst], []])
  const short = soccer.resolveTurn(match, [[pass, check], []])
  assert.ok(long.events.some(event => event.cue?.action === 'pass' && event.cue.to.x > 90))
  assert.ok(short.events.some(event => event.cue?.action === 'pass' && event.cue.to.x < 68))
  assert.equal(short.events.find(event => event.ability).ability.signature, 'change-of-pace')
  const offside = structuredClone(match)
  for (const defender of offside.athletes.filter(athlete => athlete.team === 1 && athlete.slot !== 0)) {
    defender.position.x = Math.min(defender.position.x, 68)
  }
  assert.ok(soccer.resolveTurn(offside, [[through, burst], []]).events.some(event => event.cue?.reason === 'offside'))
})

test('Enforcer can seal a defender for a post shot or wall off a roll at the rim', () => {
  let match = basketball.createPickAndRollPractice()
  const athlete = basketball.athleteById(match, '0-4')
  Object.assign(athlete, { signature: 'paint-control', signatureVariant: 'both', position: { x: 24, y: 13 } })
  const defender = basketball.athleteById(match, '1-4')
  defender.position = { x: 24, y: 9 }
  const attack = [{ athlete: '0-0', kind: 'pass', target: athlete.id }, { athlete: athlete.id, kind: 'seal-post', target: defender.id }]
  assert.deepEqual(basketballAI(match, 0), attack)
  const sealed = basketball.resolveTurn(match, [attack, []])
  assert.ok(sealed.events.some(event => event.cue?.action === 'shot'))
  assert.deepEqual(sealed.events.find(event => event.ability).ability, { signature: 'paint-control', athlete: athlete.id })
  defender.position.y = 15
  const counter = basketballAI(match, 1)
  assert.ok(counter.some(order => order.kind === 'deny' && order.target === athlete.id))
  const fronted = basketball.resolveTurn(match, [attack, counter])
  assert.ok(fronted.events.some(event => /breaks the post seal/.test(event.text)))
  assert.ok(!fronted.events.some(event => event.cue?.action === 'shot'))

  match = basketball.createScreenDefensePractice('tag-roll')
  Object.assign(basketball.athleteById(match, athlete.id), { signature: 'paint-control', signatureVariant: 'alternate' })
  const stopped = basketball.resolveTurn(match, [[{ athlete: athlete.id, kind: 'wall-rim' }], basketballAI(match, 1)])
  assert.ok(stopped.events.some(event => /walls off the rim/.test(event.text)))
  assert.ok(!stopped.events.some(event => event.cue?.action === 'shot'))
})

test('a Tactician can rotate to a zone before the cross arrives, leaving other service open', () => {
  const match = soccer.createBoxMarkPractice()
  const tactician = soccer.athleteById(match, '0-3')
  Object.assign(tactician, { signature: 'box-rotation', signatureVariant: 'primary' })
  const defend = { athlete: tactician.id, kind: 'rotate-box', target: 1 }
  assert.ok(!soccer.legalCommands(match, tactician.id).some(order => order.kind === 'rotate-box' && order.target === 2))
  const attack = soccerAI(match, 1)
  assert.ok(soccerAI(match, 0).some(order => order.kind === 'rotate-box' && order.target === 1))
  assert.deepEqual(soccerAI(match, 0), soccerAI({ ...match, randomState: 16 }, 0))
  const stopped = soccer.resolveTurn(match, [[defend], attack])
  assert.ok(stopped.events.some(event => event.cue?.type === 'box-coverage' && event.ability?.signature === 'box-rotation'))
  const wrong = soccer.resolveTurn(match, [[{ ...defend, target: 0 }], attack])
  assert.ok(wrong.events.some(event => event.cue?.firstTime))
  tactician.signatureVariant = 'both'
  assert.ok(soccer.legalCommands(match, tactician.id).some(order => order.kind === 'rotate-box' && order.target === 2))
})
