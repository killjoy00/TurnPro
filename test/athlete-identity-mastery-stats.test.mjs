import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { athleteSeason } from '../src/athlete-season.ts'
import { ADVANCED_SIGNATURES, masteryOrder, SIGNATURES } from '../src/athlete-abilities.ts'
import { beginClubFixture, openClubFixture } from '../src/club-fixture.ts'
import { athleteIdentity, clubAthlete, createClub, ratings, readClub, recruit, setDevelopmentGoal, settleFixture } from '../src/club.ts'
import { compareBuilds, createBuildTrial, equippedLoadout } from '../src/build-comparison.ts'
import { tallyFixtureTurn } from '../src/fixture-contributions.ts'
import { distance } from '../src/math.ts'
import { masteryCap, SPECIALTY_NAMES } from '../src/progression.ts'

const restore = club => readClub(JSON.stringify(club))

test('intrinsic attributes and signed ceilings survive position changes, export, and fixture capture', () => {
  const club = recruit(createClub('all'), 'cruz')
  const vale = clubAthlete(club, 'vale')
  assert.deepEqual(athleteIdentity(vale).base, { speed: 1, strength: 0, endurance: 0, composure: 1, awareness: 6 })
  assert.deepEqual(ratings(vale, 'basketball', 1).athletics, ratings(vale, 'soccer', 8).athletics)
  assert.equal(ratings(vale, 'basketball', 1).clubId, 'vale')
  const captured = restore(beginClubFixture(club, undefined, { reserve: 'cruz', slot: 1 })).pending.start
  assert.equal(captured.version, 2)
  assert.deepEqual(captured.identities[5].technicalPotential, [['basketball', 'finishing'], ['basketball', 'contact']])
  assert.equal(captured.match.rotation.players[1].clubId, 'cruz')
  assert.equal(captured.match.athletes.find(player => player.name === 'Vale' && player.team === 0).clubId, 'vale')
})

test('a hypothetical job, branch or drill uses the real build trial without spending camp time', () => {
  const club = createClub('all')
  const vale = clubAthlete(club, 'vale')
  const start = structuredClone(club)
  const original = equippedLoadout(vale, 'basketball')
  const forecast = { ...original, specialty: 'Playmaker', branch: 'thread-pass', drill: 'passing', signature: 'court-vision' }
  const result = compareBuilds(club, 'vale', 'basketball', 1, forecast)
  assert.ok(result.trialRatings.passing > result.currentRatings.passing)
  assert.equal(result.trialRank, 1)
  assert.equal(result.drillEligible, false)
  const trial = createBuildTrial(club, 'vale', 'basketball', 1, forecast, 0)
  const player = trial.match.athletes.find(player => player.id === trial.athleteId)
  assert.equal(player.passing, result.trialRatings.passing)
  assert.equal(player.signatureVariant, 'primary')
  assert.deepEqual(club, start)
})

test('all six jobs have 10/15 progression and all 24 job and sport pairs have an advanced signature', () => {
  for (const job of SPECIALTY_NAMES) {
    assert.equal(masteryCap(job), 15)
    assert.ok(Object.keys(ADVANCED_SIGNATURES).some(key => SIGNATURES[key].specialty === job))
  }
  for (const job of SPECIALTY_NAMES) {
    const covered = Object.keys(ADVANCED_SIGNATURES).filter(key => SIGNATURES[key].specialty === job)
      .flatMap(key => SIGNATURES[key].sports)
    assert.equal(covered.length, 4)
    assert.deepEqual(new Set(covered), new Set(['basketball', 'soccer', 'hockey', 'football']))
  }
  const athlete = { signature: 'burst-cut', signatureVariant: 'primary' }
  assert.equal(masteryOrder(athlete, 'cut').label, 'Burst cut')
  assert.equal(masteryOrder(athlete, 'lead'), undefined)
  const expert = { ...athlete, signatureVariant: 'both' }
  assert.equal(masteryOrder(expert, 'lead').label, 'Lead on the break')
})

test('basketball bursts extend a real cut and show the variant in resolved events', () => {
  const match = basketball.createPickAndRollPractice()
  const player = basketball.athleteById(match, '0-1')
  const cuts = basketball.legalCommands(match, player.id).filter(order => order.kind === 'cut')
  const base = cuts.map(order => basketball.projectAssignment(match, player, order))
  Object.assign(player, { signature: 'burst-cut', signatureVariant: 'primary' })
  const order = cuts.find((order, i) => distance(player.position, basketball.projectAssignment(match, player, order)) > distance(player.position, base[i]))
  assert.ok(order)
  const turn = basketball.resolveTurn(match, [[order], []])
  assert.ok(turn.events.some(event => event.ability?.signature === 'burst-cut'))
})

test('soccer Finisher preparation improves the open shot and loses its edge when marked', () => {
  const match = soccer.createBylinePractice()
  const player = soccer.athleteById(match, match.holder)
  Object.assign(player, { signature: 'finishing-runs', signatureVariant: 'primary', position: { x: 85, y: 26 } })
  for (const athlete of match.athletes.filter(athlete => athlete.team !== player.team && athlete.slot > 0)) athlete.position = { x: 60, y: athlete.slot * 5 }
  const base = soccer.shotEstimate(match, player)
  const setup = soccer.shotEstimate(match, player, true)
  assert.ok(setup.onTarget > base.onTarget)
  soccer.athleteById(match, '1-2').position = { x: 86, y: 26 }
  assert.deepEqual(soccer.shotEstimate(match, player, true), soccer.shotEstimate(match, player))
})

test('hockey net-front skating changes screen reach and shows its on-ice move', () => {
  const match = hockey.createBackPostPractice()
  const skater = hockey.athleteById(match, '0-1')
  skater.position.x = 64
  const screen = hockey.legalCommands(match, skater.id).find(order => order.kind === 'screen')
  assert.ok(screen)
  const before = hockey.previewSkating(match, screen)
  Object.assign(skater, { signature: 'net-front', signatureVariant: 'primary' })
  const after = hockey.previewSkating(match, screen)
  assert.ok(distance(skater.position, after) > distance(skater.position, before))
  assert.ok(hockey.resolveTurn(match, [[screen], []]).events.some(event => event.ability?.signature === 'net-front'))
})

test('football double move has a deep coverage counter and coverage handoff checks the lane', () => {
  const match = football.createMatch(19)
  const receiver = match.athletes.find(player => player.id === '0-o-8')
  const pass = { athlete: match.holder, kind: 'deep-pass', target: receiver.id }
  const go = { athlete: receiver.id, kind: 'go' }
  const normal = football.playEstimate(match, pass, [pass, go])
  Object.assign(receiver, { signature: 'double-move', signatureVariant: 'primary' })
  assert.equal(football.playEstimate(match, pass, [pass, go]).yards, normal.yards + 4)
  const cover = match.athletes.filter(player => player.team === 1)
    .map(player => ({ athlete: player.id, kind: 'cover-deep' }))
    .find(order => football.playEstimate(match, pass, [pass, go], [order]).coverageDefender)
  assert.ok(cover)
  const covered = football.playEstimate(match, pass, [pass, go], [cover])
  const defender = match.athletes.find(player => player.id === cover.athlete)
  Object.assign(defender, { signature: 'coverage-handoff', signatureVariant: 'alternate' })
  const switched = football.playEstimate(match, pass, [pass, go], [cover])
  assert.equal(switched.yards, normal.yards)
  assert.ok(switched.chance < covered.chance)
})

test('role goals count tracked games only, and zero-stat fixtures differ from missing history', () => {
  let club = setDevelopmentGoal(createClub('basketball'), 'okafor', 'stat/basketball/rebounds')
  for (const stats of [undefined, new Map(), new Map([['okafor', { rebounds: 4 }]])]) {
    const active = beginClubFixture(club)
    club = restore(settleFixture(active, [2, 0], openClubFixture(active).match.athletes, undefined, undefined, stats))
  }
  const log = athleteSeason(club, club.season, 'okafor')
  assert.deepEqual(log.progress, { count: 1, target: 3 })
  assert.equal(log.games[0].stats, undefined)
  assert.deepEqual(log.games[1].stats, {})
  assert.deepEqual(log.sportStats, [{ sport: 'basketball', totals: { rebounds: 4 }, games: 2 }])
})

test('a rebound credit goes to the basketball reserve in the slot at the time of the event', () => {
  const start = beginClubFixture(createClub('basketball'), undefined, { reserve: 'rowan', slot: 1 }).pending.start
  const stats = new Map()
  const rebound = { kind: 'ball', text: 'rebound', stats: [{ athlete: '0-1', stat: 'rebounds' }] }
  tallyFixtureTurn(new Map(), start, start.match, [rebound, { kind: 'movement', text: 'substitution',
    cue: { type: 'substitution', athletes: [] } }, rebound], stats)
  assert.deepEqual(stats, new Map([['vale', { rebounds: 1 }], ['rowan', { rebounds: 1 }]]))
})

test('new mastery paths expose one branch at ten and both at fifteen', () => {
  const moves = [
    ['field-vision', 'through', 'switch-field'], ['breakout-vision', 'wall-outlet', 'pass'],
    ['pocket-command', 'play-action', 'quick-pass'], ['scoring-instinct', 'shoot', 'cut'],
    ['sniper-instinct', 'shoot', 'back-post-run'], ['route-finisher', 'slant', 'go'],
    ['paint-reader', 'deny', 'protect'], ['last-line', 'mark-runner', 'press'],
    ['gap-reader', 'cover-short', 'fill'],
  ]
  for (const [signature, first, second] of moves) {
    const athlete = { signature, signatureVariant: 'primary' }
    assert.equal(masteryOrder(athlete, first).signature, signature)
    assert.equal(masteryOrder(athlete, second), undefined)
    athlete.signatureVariant = 'alternate'
    assert.equal(masteryOrder(athlete, first), undefined)
    assert.equal(masteryOrder(athlete, second).signature, signature)
    athlete.signatureVariant = 'both'
    assert.ok(masteryOrder(athlete, first))
    assert.ok(masteryOrder(athlete, second))
  }
})

test('basketball and hockey finishing mastery improves open shots but not contested shots', () => {
  for (const [game, match, signature] of [
    [basketball, basketball.createPickAndRollPractice(), 'scoring-instinct'],
    [hockey, hockey.createBackPostPractice(), 'sniper-instinct'],
  ]) {
    const player = game.athleteById(match, match.holder)
    const defenders = match.athletes.filter(a => a.team !== player.team)
    const far = { x: player.position.x + 40, y: player.position.y + 20 }
    defenders.forEach(a => { a.position = { ...far } })
    player.shooting = 4
    player.finishing = 4
    const stat = shot => shot.chance ?? shot.onTarget
    const baseline = stat(game.shotEstimate(match, player))
    Object.assign(player, { signature, signatureVariant: 'primary' })
    assert.ok(stat(game.shotEstimate(match, player)) > baseline, signature)
    const marker = defenders.find(a => a.slot !== 5)
    marker.position = { x: player.position.x + 1, y: player.position.y }
    const contested = stat(game.shotEstimate(match, player))
    delete player.signature
    assert.equal(stat(game.shotEstimate(match, player)), contested)
  }
})

test('soccer through-ball mastery rewards an actual matched run and respects the lane', () => {
  const match = soccer.createBylinePractice()
  const passer = soccer.athleteById(match, match.holder)
  passer.position = { x: 35, y: 25 }
  passer.passing = 5
  const target = { x: 65, y: 25 }
  const opponents = match.athletes.filter(a => a.team !== passer.team)
  opponents.forEach(a => { a.position = { x: 45, y: 45 } })
  const baseline = soccer.passEstimate(match, passer, target, 'through', true).chance
  Object.assign(passer, { signature: 'field-vision', signatureVariant: 'primary' })
  assert.ok(soccer.passEstimate(match, passer, target, 'through', true).chance > baseline)
  assert.equal(soccer.passEstimate(match, passer, target, 'through', false).mastery, 0)
  opponents[0].position = { x: 50, y: 25 }
  assert.equal(soccer.passEstimate(match, passer, target, 'through', true).mastery, 0)
})

test('football route and pocket mastery can combine but aligned coverage stops them', () => {
  const match = football.createMatch(19)
  const receiver = match.athletes.find(p => p.id === '0-o-8')
  const passer = match.athletes.find(p => p.id === match.holder)
  passer.passing = 4
  receiver.finishing = 4
  const pass = { athlete: passer.id, kind: 'quick-pass', target: receiver.id }
  const slant = { athlete: receiver.id, kind: 'slant' }
  const normal = football.playEstimate(match, pass, [pass, slant])
  Object.assign(passer, { signature: 'pocket-command', signatureVariant: 'alternate' })
  Object.assign(receiver, { signature: 'route-finisher', signatureVariant: 'primary' })
  const enhanced = football.playEstimate(match, pass, [pass, slant])
  assert.ok(enhanced.chance > normal.chance)
  assert.equal(enhanced.pocketMastery?.id, passer.id)
  assert.equal(enhanced.routeMastery?.player.id, receiver.id)
  const cover = match.athletes.filter(p => p.team === 1)
    .map(p => ({ athlete: p.id, kind: 'cover-short' }))
    .find(order => football.playEstimate(match, pass, [pass, slant], [order]).coverageDefender)
  assert.ok(cover)
  const covered = football.playEstimate(match, pass, [pass, slant], [cover])
  assert.equal(covered.pocketMastery, undefined)
  assert.equal(covered.routeMastery, undefined)
})
