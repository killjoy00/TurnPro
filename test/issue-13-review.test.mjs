import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { planTurn as hoops } from '../src/opponent.ts'
import { planTurn as pitch } from '../src/soccer-opponent.ts'
import { planTurn as rink } from '../src/hockey-opponent.ts'
import { planTurn as field } from '../src/football-opponent.ts'
import { beginClubFixture, openClubFixture } from '../src/club-fixture.ts'
import {
  availableProspects, chooseMasteryBranch, clubAthlete, createClub, equip, fixtureLineup, nextFixture, nextSeason, profile,
  readClub, recruit, setFixturePriority, setPriorityReserve, settleFixture,
} from '../src/club.ts'

const reload = club => readClub(JSON.stringify(club))

test('a replaced Playmaker branch keeps the old passive and offers a distinct one-time reselection', () => {
  const old = createClub('basketball')
  old.version = 8
  const reed = clubAthlete(old, 'reed')
  reed.branches.Playmaker = 'second-wind'
  reed.mastery.Playmaker = 6
  reed.equipped.basketball = 'second-wind'
  const migrated = reload(old)
  const revised = clubAthlete(migrated, 'reed')
  assert.equal(revised.equipped.basketball, 'second-wind')
  assert.equal(revised.branches.Playmaker, undefined)
  assert.equal(revised.replacePlaymakerBranch, true)
  const selected = reload(chooseMasteryBranch(migrated, 'reed', 'read-play'))
  assert.equal(clubAthlete(selected, 'reed').replacePlaymakerBranch, undefined)
  assert.throws(() => equip(selected, 'reed', 'basketball', 'read-play'), /locked/)
  assert.throws(() => chooseMasteryBranch(selected, 'reed', 'thread-pass'), /unavailable/)
})

test('a developed role can change its branch once between seasons', () => {
  let club = createClub('basketball')
  clubAthlete(club, 'reed').mastery.Playmaker = 10
  club = chooseMasteryBranch(club, 'reed', 'thread-pass')
  while (nextFixture(club)) {
    const active = beginClubFixture(club)
    club = settleFixture(active, [2, 0], openClubFixture(active).match.athletes)
  }
  club = nextSeason(club, 'basketball')
  club = reload(chooseMasteryBranch(club, 'reed', 'read-play'))
  assert.throws(() => chooseMasteryBranch(club, 'reed', 'thread-pass'), /unavailable/)
})

test('prospect classes repeat from their seed with separate stable IDs and a trained reserve keeper', () => {
  let club = createClub('basketball')
  for (let index = 0; index < 2; index++) {
    while (nextFixture(club)) {
      const active = beginClubFixture(club)
      club = settleFixture(active, [2, 0], openClubFixture(active).match.athletes)
    }
    club = nextSeason(club, 'basketball')
  }
  const intake = availableProspects(club)
  assert.equal(intake.length, 4)
  assert.ok(intake[0].keeper)
  assert.equal(new Set(intake.map(player => player.id)).size, 4)
  assert.deepEqual(intake, availableProspects(reload(club)))
  const signed = reload(recruit(club, intake[0].id))
  assert.equal(profile(clubAthlete(signed, intake[0].id).id).potential, intake[0].potential)
  assert.deepEqual(availableProspects(signed), [])
})

test('a priority reserve change only affects the chosen fixture and survives a save', () => {
  const club = setFixturePriority(recruit(createClub('all'), 'imani'), 'vale', 2)
  const original = fixtureLineup(club, nextFixture(club))
  const reserve = original.rotation.candidates.find(player => player.id !== original.rotation.in)
  assert.ok(reserve)
  const revised = reload(setPriorityReserve(club, 0, reserve.id))
  assert.equal(fixtureLineup(revised, nextFixture(revised)).rotation.in, reserve.id)
  assert.equal(beginClubFixture(revised).pending.start.starters[1], reserve.id)
  assert.equal(fixtureLineup(revised, nextFixture(revised), 2).rotation, undefined)
})

test('a lane-read outcome identifies the pass it actually changed', () => {
  const match = basketball.createMatch(1)
  const defender = basketball.athleteById(match, '1-2')
  defender.signature = 'jump-lane'
  const action = { athlete: '0-0', kind: 'pass', target: '0-3' }
  const result = basketball.resolveTurn(match, [[action], []])
  const delivery = result.events.find(event => event.outcome?.type === 'delivery').outcome
  assert.equal(delivery.reaction.actor.id, defender.id)
  assert.ok(delivery.chance < delivery.reaction.withoutReaction)
  assert.equal(delivery.reaction.decisive, true)
  assert.equal(delivery.completed, false)
})

test('tactical planners select legal ordinary counters and football emits the called fake and route', () => {
  const hoopsStart = basketball.createPickAndRollPractice()
  assert.ok(hoops(hoopsStart, 0).some(order => order.kind === 'roll-screen'))
  const pitchStart = soccer.createSwitchPractice()
  assert.ok(pitch(pitchStart, 0).some(order => order.kind === 'switch-field'))
  const rinkStart = hockey.createBreakoutPractice()
  const bank = rink(rinkStart, 0)
  assert.equal(bank[0].kind, 'wall-outlet')
  assert.ok(hockey.resolveTurn(rinkStart, [bank, []]).events.some(event => event.cue?.via))
  const fieldStart = football.createPlayActionPractice()
  fieldStart.sticks = fieldStart.yard + 8
  const play = field(fieldStart, 0)
  const defense = field(fieldStart, 1)
  assert.equal(play[0].kind, 'play-action')
  const snap = football.resolveTurn(fieldStart, [play, defense]).events.find(event => event.cue?.type === 'snap').cue
  assert.ok(snap.fakeTo)
  assert.ok(snap.assignments.some(order => order.order === 'slant'))
  assert.ok(snap.assignments.some(order => order.order === 'fill' || order.order.startsWith('cover')))
})

test('football signatures introduce distinct short-pass and run choices that can be countered', () => {
  const match = football.createThirdDownPractice()
  const quarterback = match.athletes.find(player => player.id === match.holder)
  const back = match.athletes.find(player => player.id === '0-o-1')
  quarterback.signature = 'alert-pass'
  back.signature = 'cutback-run'
  const orders = football.legalCommands(match, quarterback.id)
  const hot = orders.find(order => order.kind === 'alert-pass')
  const cutback = orders.find(order => order.kind === 'cutback-run')
  assert.ok(hot && cutback)
  const defense = match.athletes.filter(player => player.team === 1).flatMap(player => football.legalCommands(match, player.id))
  const cover = defense.find(order => order.kind === 'cover-short')
  assert.ok(football.playEstimate(match, hot, [hot], [cover]).chance < football.playEstimate(match, hot, [hot]).chance)
  assert.doesNotThrow(() => football.resolveTurn(match, [[cutback], []]))
})

test('pass and movement cues reconstruct the final soccer winger and hockey outlet', () => {
  for (const [engine, match, planner] of [[soccer, soccer.createSwitchPractice(), pitch], [hockey, hockey.createBreakoutPractice(), rink]]) {
    const before = new Map(match.athletes.map(player => [player.id, player.position]))
    const resolution = engine.resolveTurn(match, [planner(match, 0), []])
    let holder = match.holder
    for (const { cue } of resolution.events) {
      if (cue?.type === 'move' || cue?.type === 'reset') {
        for (const move of cue.moves) {
          assert.deepEqual(before.get(move.athlete), move.from)
          before.set(move.athlete, move.to)
        }
        if (cue.type === 'reset') holder = cue.holder
      } else if (cue?.type === 'ball' && cue.holder) {
        if (cue.action === 'pass') assert.deepEqual(before.get(holder), cue.from)
        holder = cue.holder
        before.set(holder, cue.to)
      }
    }
    assert.equal(holder, resolution.match.holder)
    for (const player of resolution.match.athletes) assert.deepEqual(before.get(player.id), player.position)
  }
})

test('a club athlete carries the same physical speed into another position', async () => {
  const { setStarter } = await import('../src/club.ts')
  const club = createClub('basketball')
  const first = openClubFixture(beginClubFixture(club)).match.athletes.find(player => player.clubId === 'vale')
  const moved = setStarter(club, 'basketball', 4, 'vale')
  const second = openClubFixture(beginClubFixture(moved)).match.athletes.find(player => player.clubId === 'vale')
  assert.notEqual(first.role, second.role)
  assert.equal(first.speed, second.speed)
  assert.equal(first.strength, second.strength)
})
