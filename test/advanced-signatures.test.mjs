import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { chooseMasteryBranch, clubAthlete, createClub, equip, equipSignature, learnSignature, nextFixture, nextSeason, ratings, readClub, respecializeBranch, settleFixture, train } from '../src/club.ts'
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

test('Edge work routes reach the post or boards and still face the existing counters', () => {
  const match = hockey.createBackPostPractice()
  const wing = hockey.athleteById(match, '0-2')
  Object.assign(wing, { signature: 'edge-work', signatureVariant: 'primary', position: { x: 76, y: 38 } })
  const burst = { athlete: wing.id, kind: 'edge-burst' }
  const base = { ...burst, kind: 'back-post-run' }
  const feed = { athlete: match.holder, kind: 'pass', target: wing.id }
  const cover = { athlete: '1-4', kind: 'cover-back-post' }
  const can = (state, order) => hockey.legalCommands(state, order.athlete).some(candidate => candidate.kind === order.kind)
  assert.ok(can(match, burst))
  assert.ok(!can(match, base))
  assert.ok(can(match, cover))
  assert.ok(hockey.previewDirectTarget(match, feed, [burst]).x > hockey.previewSkating(match, base).x)
  const tries = Array.from({ length: 64 }, (_, randomState) => ({ ...match, randomState }))
  const open = tries.map(state => hockey.resolveTurn(state, [[feed, burst], []])).find(turn =>
    turn.events.some(event => /reaches the back post and takes a one-timer/.test(event.text)))
  assert.ok(open?.events.some(event => event.ability?.signature === 'edge-work'))
  const covered = tries.map(state => hockey.resolveTurn(state, [[feed, burst], [cover]])).find(turn =>
    turn.events.some(event => /takes away the back-post one-timer/.test(event.text)))
  assert.ok(covered)
  assert.ok(covered.events.every(event => event.cue?.action !== 'shot'))

  const breakout = hockey.createBreakoutPractice()
  const outlet = hockey.athleteById(breakout, '0-1')
  outlet.position.x -= 5
  Object.assign(outlet, { signature: 'edge-work', signatureVariant: 'alternate' })
  const flash = { athlete: outlet.id, kind: 'wall-flash' }
  const bank = { athlete: breakout.holder, kind: 'wall-outlet', target: outlet.id }
  assert.ok(can(breakout, flash))
  assert.ok(!can(match, { ...burst, kind: 'wall-flash' }))
  assert.ok(hockey.previewOutletTarget(breakout, bank, [flash]).x >
    hockey.previewOutletTarget(breakout, bank, [{ ...flash, kind: 'show-outlet' }]).x)
  assert.ok(hockey.resolveTurn(breakout, [[bank, flash], []]).events.some(event =>
    event.ability?.signature === 'edge-work' && event.ability.athlete === outlet.id))
})

test('Front control rewards a correct gap call and exposes the wrong gap or a play fake', () => {
  const match = football.createMatch(19, 1)
  const defender = match.athletes.find(player => player.id === '0-d-0')
  Object.assign(defender, { signature: 'front-control', signatureVariant: 'primary' })
  const middle = { athlete: defender.id, kind: 'plug-middle' }
  const edge = { athlete: defender.id, kind: 'set-edge' }
  const inside = { athlete: match.holder, kind: 'inside' }
  const sweep = { ...inside, kind: 'sweep-left' }
  const fake = { ...inside, kind: 'play-action', target: '1-o-7' }
  const can = order => football.legalCommands(match, order.athlete).some(candidate => candidate.kind === order.kind)
  assert.ok(can(middle))
  assert.ok(!can(edge))
  defender.signatureVariant = 'both'
  assert.ok(can(edge))
  assert.ok(football.playEstimate(match, inside, [inside], [middle]).yards < football.playEstimate(match, inside, [inside], [edge]).yards)
  assert.ok(football.playEstimate(match, sweep, [sweep], [edge]).yards < football.playEstimate(match, sweep, [sweep], [middle]).yards)
  assert.ok(football.playEstimate(match, fake, [fake], [middle]).chance > football.playEstimate(match, fake, [fake]).chance)
  assert.ok(football.resolveTurn(match, [[middle], [inside]]).events.some(event => event.ability?.signature === 'front-control'))
  assert.ok(football.resolveTurn(match, [[edge], [inside]]).events.every(event => event.ability?.signature !== 'front-control'))
  defender.stamina = 10
  assert.ok(!can(edge) && !can(middle))
})

test('offseason branch changes preserve mastery, lessons and an active fixture snapshot', () => {
  let club = createClub('hockey')
  const vale = clubAthlete(club, 'vale')
  Object.assign(vale, { specialty: 'Speedster' })
  vale.athletics.speed = 1
  vale.mastery.Speedster = 10
  vale.xp.hockey = 3
  club = chooseMasteryBranch(club, 'vale', 'lane-runner')
  club = equip(learnSignature(club, 'vale', 'hockey', 'edge-work'), 'vale', 'hockey', 'lane-runner')
  assert.throws(() => respecializeBranch(club, 'vale', 'first-step'), /opening fixture/)
  while (nextFixture(club)) {
    const active = beginClubFixture(club)
    club = settleFixture(active, [2, 0], openClubFixture(active).match.athletes)
  }
  club = nextSeason(club, 'hockey')
  const change = readClub(JSON.stringify(respecializeBranch(club, 'vale', 'first-step')))
  const updated = clubAthlete(change, 'vale')
  assert.equal(updated.mastery.Speedster, clubAthlete(club, 'vale').mastery.Speedster)
  assert.equal(updated.equipped.hockey, null)
  assert.deepEqual(updated.learned.hockey, ['edge-work'])
  assert.equal(ratings(updated, 'hockey').signatureVariant, 'both')
  const trial = createBuildTrial(change, 'vale', 'hockey', 1, { passive: null, signature: 'edge-work' }, 3)
  assert.ok(hockey.legalCommands(trial.match, trial.athleteId).some(order => order.kind === 'wall-flash'))
  let started = beginClubFixture(change)
  assert.throws(() => respecializeBranch(started, 'vale', 'lane-runner'), /opening fixture/)
  const session = openClubFixture(readClub(JSON.stringify(started)))
  assert.ok(session.match.athletes.some(player => player.name === 'Vale' && player.signatureVariant === 'both'))
  const opponent = session.opponent(session.match, 1)
  const turn = hockey.resolveTurn(session.match, [[], opponent])
  started = saveClubTurn(started, [], turn.match, undefined, opponent, turn.events)
  assert.deepEqual(openClubFixture(readClub(JSON.stringify(started))).match, turn.match)
})
