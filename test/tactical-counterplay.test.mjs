import assert from 'node:assert/strict'
import test from 'node:test'
import { clubAthlete, createClub, chooseMasteryBranch, equip, readClub } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { planTurn as soccerAI, planTurnV2 as soccerV2 } from '../src/soccer-opponent.ts'
import { planTurn as hockeyAI } from '../src/hockey-opponent.ts'
import { planTurn as footballAI } from '../src/football-opponent.ts'

const ability = (result, key) => result.events.find(event => event.ability?.signature === key)

test('v8 Playmakers can choose a new mastery while keeping legitimately equipped Second wind and committed fixtures', () => {
  const club = createClub('all')
  const reed = clubAthlete(club, 'reed')
  reed.xp.basketball = 5
  reed.mastery.Playmaker = 6
  reed.equipped.basketball = 'second-wind'
  const active = beginClubFixture(club)
  const { match, opponent } = openClubFixture(active)
  const reply = opponent(match, 1)
  const result = basketball.resolveTurn(match, [[], reply])
  const saved = saveClubTurn(active, [], result.match, undefined, reply)
  saved.version = 8
  clubAthlete(saved, 'reed').branches.Playmaker = 'second-wind'
  const migrated = readClub(JSON.stringify(saved))
  assert.equal(clubAthlete(migrated, 'reed').equipped.basketball, 'second-wind')
  assert.equal(clubAthlete(migrated, 'reed').branches.Playmaker, undefined)
  assert.deepEqual(openClubFixture(migrated).match, result.match)
  assert.deepEqual(migrated.pending, saved.pending)

  const obsolete = structuredClone(saved)
  delete obsolete.calendar
  obsolete.pending = null
  clubAthlete(obsolete, 'reed').xp.basketball = 4
  const roster = readClub(JSON.stringify(obsolete))
  assert.equal(clubAthlete(roster, 'reed').equipped.basketball, null)
  assert.throws(() => equip(roster, 'reed', 'soccer', 'tempo-control'), /locked/)
  const trained = equip(chooseMasteryBranch(roster, 'reed', 'tempo-control'), 'reed', 'soccer', 'tempo-control')
  assert.equal(clubAthlete(readClub(JSON.stringify(trained)), 'reed').equipped.soccer, 'tempo-control')
})

test('Tempo Control benefits a short open delivery and leaves long or guarded deliveries alone', () => {
  const passer = { ...basketball.createMatch(0).athletes[0], passing: 4, stamina: 70 }
  const specialist = { ...passer, technique: 'tempo-control' }
  assert.ok(basketball.passCompletion(specialist, 18, []) > basketball.passCompletion(passer, 18, []))
  assert.equal(basketball.passCompletion(specialist, 25, []), basketball.passCompletion(passer, 25, []))
  assert.equal(basketball.passCompletion(specialist, 18, [passer]), basketball.passCompletion(passer, 18, [passer]))
})

test('short open completions refund three stamina even at the completion chance cap', () => {
  for (const [name, engine] of [['soccer', soccer], ['hockey', hockey], ['football', football]]) {
    const match = engine.createMatch(2)
    const passer = match.athletes.find(player => player.id === match.holder)
    const receiver = match.athletes.find(player => player.id === (name === 'football' ? '0-o-7' : '0-1'))
    if (name !== 'football') {
      passer.position = { x: 24, y: 12 }
      receiver.position = { x: 34, y: 11 }
      for (const player of match.athletes.filter(player => player.team === 1)) player.position = { x: 70, y: 36 }
    }
    const order = { athlete: passer.id, target: receiver.id, kind: name === 'football' ? 'quick-pass' : 'pass' }
    const plain = engine.resolveTurn(match, [[order], []])
    passer.technique = 'tempo-control'
    const withTechnique = engine.resolveTurn(match, [[order], []])
    const stamina = result => result.match.athletes.find(player => player.id === passer.id).stamina
    assert.equal(stamina(withTechnique) - stamina(plain), 3, name)
  }
})

test('the hockey planner banks around the forecheck and relocates a pressured point shot', () => {
  const breakout = hockey.createBreakoutPractice()
  const plan = hockeyAI(breakout, 0)
  assert.deepEqual(plan.map(order => order.kind), ['wall-outlet', 'show-outlet'])
  assert.ok(hockey.resolveTurn(breakout, [plan, []]).events.some(event => event.cue?.action === 'pass' && event.cue.via))
  const rush = hockey.createRushPractice()
  hockey.athleteById(rush, rush.holder).signature = 'walk-point'
  hockey.athleteById(rush, '1-3').position = { x: 76, y: 17 }
  assert.equal(hockeyAI(rush, 0)[0].kind, 'walk-point')
})

test('the hockey Finisher needs a pass at the far post and the Defender can jump a bank outlet', () => {
  const rush = hockey.createRushPractice()
  hockey.athleteById(rush, '0-2').signature = 'backdoor-tip'
  const tip = hockey.legalCommands(rush, '0-2').find(order => order.kind === 'backdoor-tip')
  const supply = { athlete: rush.holder, kind: 'pass', target: '0-2' }
  const finish = hockey.resolveTurn(rush, [[supply, tip], []])
  assert.equal(ability(finish, 'backdoor-tip').ability.athlete, '0-2')
  assert.ok(finish.events.some(event => event.cue?.action === 'shot'))
  assert.equal(ability(hockey.resolveTurn(rush, [[tip], []]), 'backdoor-tip'), undefined)

  const breakout = hockey.createBreakoutPractice()
  breakout.randomState = 3668340011
  const reader = hockey.athleteById(breakout, '1-2')
  reader.position = { x: 29, y: 5 }
  const plan = [{ athlete: breakout.holder, kind: 'wall-outlet', target: '0-1' }, { athlete: '0-1', kind: 'show-outlet' }]
  assert.equal(hockey.resolveTurn(breakout, [plan, []]).match.holder, '0-1')
  reader.signature = 'read-the-boards'
  const counter = hockey.resolveTurn(breakout, [plan, []])
  assert.equal(ability(counter, 'read-the-boards').cue.moves[0].athlete, reader.id)
  assert.equal(counter.match.holder, reader.id)
  assert.equal(hockey.athleteById(counter.match, reader.id).stamina, reader.stamina - 8)
  const direct = { ...plan[0], kind: 'pass' }
  const hold = { athlete: reader.id, kind: 'guard' }
  assert.equal(ability(hockey.resolveTurn(breakout, [[direct], []]), 'read-the-boards'), undefined)
  assert.equal(ability(hockey.resolveTurn(breakout, [plan, [hold]]), 'read-the-boards'), undefined)
})

test('football Hot read beats rushers while Comeback attacks space under deep coverage', () => {
  const match = football.createMatch(9)
  const qb = match.athletes.find(player => player.id === match.holder)
  const receiver = match.athletes.find(player => player.id === '0-o-7')
  qb.signature = 'hot-read'
  receiver.signature = 'comeback'
  const hot = football.legalCommands(match, qb.id).find(order => order.kind === 'hot-read' && order.target === receiver.id)
  const quick = { ...hot, kind: 'quick-pass' }
  const deep = { ...hot, kind: 'deep-pass' }
  const back = { athlete: receiver.id, kind: 'comeback' }
  const go = { athlete: receiver.id, kind: 'go' }
  const blitz = ['1-d-0', '1-d-1'].map(athlete => ({ athlete, kind: 'blitz' }))
  const shell = ['1-d-7', '1-d-8'].map(athlete => ({ athlete, kind: 'cover-deep' }))
  const underneath = shell.map(order => ({ ...order, kind: 'cover-short' }))
  const hotRead = football.playEstimate(match, hot, [hot], blitz)
  assert.ok(hotRead.sack < football.playEstimate(match, quick, [quick], blitz).sack)
  assert.ok(hotRead.chance > football.playEstimate(match, quick, [quick], blitz).chance)
  assert.ok(hotRead.chance > football.playEstimate(match, hot, [hot], underneath).chance)
  const comeback = football.playEstimate(match, deep, [deep, back], shell)
  const goRoute = football.playEstimate(match, deep, [deep, go], shell)
  assert.ok(comeback.chance > goRoute.chance && comeback.yards < goRoute.yards)
  assert.ok(comeback.chance > football.playEstimate(match, deep, [deep, back], underneath).chance)
  assert.ok(ability(football.resolveTurn(match, [[hot], blitz]), 'hot-read'))
  assert.ok(ability(football.resolveTurn(match, [[deep, back], shell]), 'comeback'))
})

test('football calls play-action into run fits and can use a tight end outlet when protection is exhausted', () => {
  const playAction = football.createPlayActionPractice()
  playAction.sticks = playAction.yard + 9
  assert.equal(footballAI(playAction, 0)[0].kind, 'play-action')
  const outlet = football.createMatch(2)
  outlet.sticks = outlet.yard + 2
  for (const player of outlet.athletes.filter(player => player.team === 0)) {
    if (player.role === 'WR') player.stamina = 0
    if (player.slot > 0 && player.slot < 7) player.stamina = 5
    if (player.role === 'TE') Object.assign(player, { signature: 'chip-release', finishing: 15, athletics: { speed: 4 } })
  }
  const orders = footballAI(outlet, 0)
  assert.deepEqual(orders.map(order => order.kind), ['quick-pass', 'chip-release'])
  assert.equal(orders[0].target, orders[1].athlete)
  assert.match(football.resolveTurn(outlet, [orders, []]).events[0].text, /Chip and release/)
})

test('soccer switches to the unguarded flank in the pressing drill', () => {
  const match = soccer.createSwitchPractice()
  const updated = soccerAI(match, 0)
  assert.notEqual(soccerV2(match, 0)[0].kind, 'switch-field')
  assert.equal(updated[0].kind, 'switch-field')
  const preview = soccer.previewPass(match, updated[0], updated)
  assert.equal(preview.offside, false)
  assert.ok(preview.chance >= 66)
  assert.ok(soccer.resolveTurn(match, [updated, []]).events.some(event => /switch of play/.test(event.text)))
})

test('a scouted football signature persists after an offensive unit change and a saved reload', () => {
  const club = readClub(JSON.stringify(beginClubFixture(createClub('football'))))
  const { match } = openClubFixture(club)
  assert.equal(match.awaySignature, 'hot-read')
  let current = match
  while (current.offense === 0) {
    const punt = football.legalCommands(current, current.holder).find(order => order.kind === 'punt')
    current = football.resolveTurn(current, [punt ? [punt] : [], []]).match
  }
  const rival = current.athletes.find(player => player.id === current.holder)
  assert.equal(rival.signature, 'hot-read')
  assert.ok(football.legalCommands(current, rival.id).some(order => order.kind === 'hot-read'))
})
