import assert from 'node:assert/strict'
import test from 'node:test'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { athleteSeason } from '../src/athlete-season.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { clubAthlete, createClub, nextFixture, nextSeason, readClub, setDevelopmentGoal, settleFixture } from '../src/club.ts'
import { tallyFixtureTurn } from '../src/fixture-contributions.ts'

const reload = state => readClub(JSON.stringify(state))
const plays = turn => turn.events.flatMap(event => event.contributions ?? [])
const credit = (athlete, kind) => ({ athlete, kind })
const orders = (athlete, kind, target) => ({ athlete, kind, ...(target === undefined ? {} : { target }) })

test('basketball separates the screen, shot and pass and omits a score when the shot misses', () => {
  const start = basketball.createPickAndRollPractice()
  const plan = [orders('0-0', 'pass', '0-4'), orders('0-4', 'roll-screen')]
  assert.deepEqual(plays(basketball.resolveTurn(start, [plan, []])), [
    credit('0-4', 'support'), credit('0-4', 'scoring'), credit('0-0', 'creation'),
  ])
  const missed = plays(basketball.resolveTurn({ ...start, randomState: 998 }, [plan, []]))
  assert.ok(missed.some(play => play.kind === 'creation' && play.athlete === '0-0'))
  assert.ok(missed.every(play => play.kind !== 'scoring'))
})

test('soccer credits the cutback and finish without rewarding an unrelated run', () => {
  const start = { ...soccer.createBylinePractice(), randomState: 1 }
  const plan = [orders('0-8', 'cutback', '0-9'), orders('0-9', 'box-run', 2), orders('0-7', 'run', 1)]
  assert.deepEqual(plays(soccer.resolveTurn(start, [plan, []])), [credit('0-9', 'scoring'), credit('0-8', 'creation')])
})

test('hockey credits the screen and back-post feed independently of the scorer', () => {
  const start = hockey.createBackPostPractice()
  const plan = [orders('0-0', 'pass', '0-2'), orders('0-2', 'back-post-run'), orders('0-1', 'screen')]
  assert.deepEqual(plays(hockey.resolveTurn(start, [plan, []])), [
    credit('0-2', 'scoring'), credit('0-0', 'creation'), credit('0-1', 'support'),
  ])
})

test('football credits the pass and first-down catch, and only the defender who fits the actual run', () => {
  const start = football.createEdgePractice()
  const pass = [orders('0-o-0', 'quick-pass', '0-o-7'), orders('0-o-7', 'slant')]
  assert.deepEqual(plays(football.resolveTurn(start, [pass, []])), [credit('0-o-0', 'creation'), credit('0-o-7', 'support')])
  const defense = football.createMatch(19, 1)
  Object.assign(defense.athletes.find(athlete => athlete.id === '0-d-0'), { signature: 'front-control', signatureVariant: 'both' })
  const inside = [orders(defense.holder, 'inside')]
  assert.deepEqual(plays(football.resolveTurn(defense, [[orders('0-d-0', 'plug-middle')], inside])), [credit('0-d-0', 'defense')])
  assert.deepEqual(plays(football.resolveTurn(defense, [[orders('0-d-0', 'set-edge')], inside])), [])
})

test('credits use the roster in place at each event and keep football positions tied to their athletes', () => {
  const hoops = beginClubFixture(createClub('basketball'), undefined, { slot: 0, reserve: 'rowan' }).pending.start
  const ice = beginClubFixture(createClub('hockey')).pending.start
  const grid = beginClubFixture(createClub('football')).pending.start
  const event = (athlete, kind) => ({ kind: 'ball', text: '', contributions: [credit(athlete, kind)] })

  const courtTotals = new Map()
  tallyFixtureTurn(courtTotals, hoops, hoops.match, [
    event('0-0', 'creation'),
    { kind: 'movement', text: '', cue: { type: 'substitution', athletes: [] } },
    event('0-0', 'scoring'),
  ])
  assert.deepEqual(courtTotals, new Map([['reed', { creation: 1 }], ['rowan', { scoring: 1 }]]))

  const iceTotals = new Map()
  const skaters = ice.match.athletes.filter(player => player.team === 0 && player.slot < 5)
  tallyFixtureTurn(iceTotals, ice, ice.match, [
    event('0-0', 'creation'),
    { kind: 'movement', text: '', cue: { type: 'line-change', team: 0, line: 2, athletes: skaters } },
    event('0-0', 'support'),
    event('0-5', 'defense'),
  ])
  assert.deepEqual(iceTotals, new Map([['reed', { creation: 1 }], ['rowan', { support: 1 }], ['shaw', { defense: 1 }]]))

  const gridTotals = new Map()
  const awayDrive = football.createMatch(19, 1, grid.match.club.lineup)
  tallyFixtureTurn(gridTotals, grid, awayDrive, [event('0-d-0', 'defense')])
  assert.deepEqual(gridTotals, new Map([[grid.starters[2], { defense: 1 }]]))
})

test('a resumed fixture awards sports XP and mastery for contributions once, independently of orders', () => {
  function finishFixture(resume) {
    let club = beginClubFixture(createClub('football'))
    const session = openClubFixture(club)
    let match = football.setFormation(session.match, 'power')
    while (club.pending) {
      const plan = match.turn === 1
        ? [orders('0-o-0', 'play-action', '0-o-7'), orders('0-o-7', 'slant'), orders('0-o-2', 'protect')] : []
      const opponent = []
      const turn = football.resolveTurn(match, [plan, opponent])
      club = saveClubTurn(club, plan, turn.match, match.formation, opponent, turn.events)
      match = turn.match
      if (resume && club.pending && match.turn === 2) {
        club = reload(club)
        match = openClubFixture(club).match
      }
    }
    return reload(club)
  }
  const completed = finishFixture(true)
  assert.deepEqual(completed, finishFixture(false))
  for (const [id, kind] of [['reed', 'creation'], ['vale', 'support']]) {
    const { games } = athleteSeason(completed, 1, id)
    assert.equal(games[0].orders, 1)
    assert.equal(games[0].xp, 2)
    assert.equal(games[0].contributions[kind], 1)
    const athlete = clubAthlete(completed, id)
    assert.equal(athlete.mastery[athlete.specialty], 2)
  }
  const blake = athleteSeason(completed, 1, 'blake').games[0]
  assert.equal(blake.orders, 1)
  assert.equal(blake.xp, 1)
})

test('performance goals count subsequent fixtures once and retain records through rollover', () => {
  const settle = (club, contributions) => {
    const active = beginClubFixture(club)
    const { match } = openClubFixture(active)
    return reload(settleFixture(active, [2, 0], match.athletes, undefined, new Map([['reed', contributions]])))
  }
  let club = settle(createClub('all'), { scoring: 2 })
  club = setDevelopmentGoal(club, 'reed', 'scoring')
  const progress = () => athleteSeason(club, 1, 'reed').progress.count
  assert.equal(progress(), 0)
  club = settle(club, { scoring: 4 })
  assert.equal(progress(), 1)
  club = settle(club, { signatures: 2 })
  assert.equal(progress(), 1)
  assert.equal(athleteSeason(club, 1, 'reed').games.at(-1).xp, 1)
  club = settle(club, { scoring: 1 })
  assert.equal(progress(), 2)
  assert.ok(nextFixture(club))
  club = settle(club, { scoring: 1 })
  assert.equal(progress(), 3)
  assert.throws(() => setDevelopmentGoal(club, 'reed', null), /completed/)
  while (nextFixture(club)) club = settle(club, {})
  const archived = reload(nextSeason(club, 'hockey'))
  assert.deepEqual(athleteSeason(archived.history[0], 1, 'reed'), athleteSeason(club, 1, 'reed'))
})
