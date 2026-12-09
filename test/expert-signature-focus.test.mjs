import test from 'node:test'
import assert from 'node:assert/strict'
import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { ADVANCED_SIGNATURES, SIGNATURES, SIGNATURE_FOCUS_DRILLS } from '../src/athlete-abilities.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { chooseMasteryBranch, clubAthlete, createClub, learnSignature, ratings, readClub, setExpertFocus, trainTechnical } from '../src/club.ts'
import { compareBuilds, equippedLoadout } from '../src/build-comparison.ts'

const athlete = (match, id) => match.athletes.find(player => player.id === id)
const copy = club => readClub(JSON.stringify(club))
const legal = (sport, match, order) => sport.legalCommands(match, order.athlete)
  .some(candidate => candidate.kind === order.kind && candidate.target === order.target)

test('each expert branch can trade a second move for specialized orders in every sport', () => {
  for (const [signature, path] of Object.entries(ADVANCED_SIGNATURES)) {
    const { specialty, sports: [sport] } = SIGNATURES[signature]
    for (const [side, branch] of [['primary', path.primary], ['alternate', path.alternate]]) {
      let club = createClub(sport)
      const player = clubAthlete(club, 'vale')
      player.specialty = specialty
      player.xp[sport] = 6
      player.mastery[specialty] = 15
      club = chooseMasteryBranch(club, 'vale', branch)
      assert.throws(() => setExpertFocus(club, 'vale', sport, true), /learn the advanced signature/i)
      club = learnSignature(club, 'vale', sport, signature)
      assert.equal(ratings(clubAthlete(club, 'vale'), sport).signatureVariant, 'both')
      assert.throws(() => setExpertFocus(club, 'vale', sport, true), /focus drill/i)
      club = trainTechnical(club, 'vale', sport, SIGNATURE_FOCUS_DRILLS[branch])
      club = setExpertFocus(club, 'vale', sport, true)
      const build = ratings(clubAthlete(club, 'vale'), sport)
      assert.equal(build.signatureVariant, `focused-${side}`)
      assert.equal(build.technique, undefined)
      assert.equal(ratings(clubAthlete(setExpertFocus(club, 'vale', sport, false), 'vale'), sport).signatureVariant, 'both')
    }
  }
})

test('basketball post focus affords a seal under fatigue and still allows the same fronting counter', () => {
  const match = basketball.createPickAndRollPractice()
  const post = athlete(match, '0-4')
  const mark = athlete(match, '1-4')
  const order = { athlete: post.id, kind: 'seal-post', target: mark.id }
  const attack = [{ athlete: match.holder, kind: 'pass', target: post.id }, order]
  Object.assign(post, { position: { x: 24, y: 13 }, signature: 'paint-control', signatureVariant: 'both' })
  mark.position = { x: 24, y: 9 }
  const standard = basketball.resolveTurn(match, [attack, []])
  post.signatureVariant = 'focused-primary'
  const focused = basketball.resolveTurn(match, [attack, []])
  assert.equal(athlete(focused.match, post.id).stamina - athlete(standard.match, post.id).stamina, 3)
  post.stamina = basketball.ACTIONS[order.kind].stamina - 1
  assert.equal(legal(basketball, match, order), true)
  mark.position.y = 15
  const deny = { athlete: mark.id, kind: 'deny', target: post.id }
  assert.ok(basketball.resolveTurn(match, [attack, [deny]]).events.some(event => /breaks the post seal/.test(event.text)))
  post.signatureVariant = 'both'
  assert.equal(legal(basketball, match, order), false)
})

test('soccer outlet focus keeps the short option under fatigue and gives up the run behind', () => {
  const match = soccer.createPressPractice()
  const runner = athlete(match, '0-9')
  const check = { athlete: runner.id, kind: 'check-feet' }
  const burst = { athlete: runner.id, kind: 'burst-behind', target: 1 }
  Object.assign(runner, { position: { x: 72, y: 30 }, signature: 'change-of-pace', signatureVariant: 'both' })
  assert.equal(legal(soccer, match, burst), true)
  const standard = soccer.resolveTurn(match, [[check], []])
  runner.signatureVariant = 'focused-alternate'
  assert.equal(legal(soccer, match, burst), false)
  const focused = soccer.resolveTurn(match, [[check], []])
  assert.equal(athlete(focused.match, runner.id).stamina - athlete(standard.match, runner.id).stamina, 3)
  assert.ok(focused.events.some(event => /checks to feet/.test(event.text)))
  runner.stamina = soccer.ACTIONS[check.kind].stamina - 1
  assert.equal(legal(soccer, match, check), true)
})

test('hockey back-post focus saves energy on the actual skate and forgoes the wall outlet', () => {
  const match = hockey.createBackPostPractice()
  const wing = athlete(match, '0-2')
  const burst = { athlete: wing.id, kind: 'edge-burst' }
  Object.assign(wing, { position: { x: 76, y: 38 }, signature: 'edge-work', signatureVariant: 'both' })
  const standard = hockey.resolveTurn(match, [[burst], []])
  wing.signatureVariant = 'focused-primary'
  const focused = hockey.resolveTurn(match, [[burst], []])
  assert.equal(athlete(focused.match, wing.id).stamina - athlete(standard.match, wing.id).stamina, 3)
  wing.stamina = hockey.ACTIONS[burst.kind].stamina - 1
  wing.position = { x: 90, y: 42 }
  assert.equal(legal(hockey, match, burst), true)
  const breakout = hockey.createBreakoutPractice()
  const outlet = athlete(breakout, '0-1')
  Object.assign(outlet, { signature: 'edge-work', signatureVariant: 'both' })
  const wall = { athlete: outlet.id, kind: 'wall-flash' }
  assert.equal(legal(hockey, breakout, wall), true)
  outlet.signatureVariant = 'focused-primary'
  assert.equal(legal(hockey, breakout, wall), false)
})

test('football middle focus stops an inside run while giving up the specialized edge order', () => {
  const match = football.createMatch(19, 1)
  const defender = athlete(match, '0-d-0')
  const middle = { athlete: defender.id, kind: 'plug-middle' }
  const edge = { athlete: defender.id, kind: 'set-edge' }
  const inside = { athlete: match.holder, kind: 'inside' }
  Object.assign(defender, { signature: 'front-control', signatureVariant: 'both' })
  assert.equal(legal(football, match, edge), true)
  const standard = football.resolveTurn(match, [[middle], [inside]])
  defender.signatureVariant = 'focused-primary'
  assert.equal(legal(football, match, edge), false)
  const focused = football.resolveTurn(match, [[middle], [inside]])
  assert.equal(focused.match.energy[0].d[0] - standard.match.energy[0].d[0], 3)
  assert.ok(focused.events.some(event => event.ability?.signature === 'front-control'))
  defender.stamina = football.ACTIONS[middle.kind].stamina - 1
  assert.equal(legal(football, match, middle), true)
})

test('focus comparisons preserve current gear and the active fixture stores the committed variant', () => {
  let club = createClub('soccer')
  const vale = clubAthlete(club, 'vale')
  vale.specialty = 'Speedster'
  vale.athletics.speed = 1
  vale.mastery.Speedster = 15
  vale.xp.soccer = 6
  club = chooseMasteryBranch(club, 'vale', 'first-step')
  club = learnSignature(club, 'vale', 'soccer', 'change-of-pace')
  club = trainTechnical(club, 'vale', 'soccer', 'footwork')
  const before = structuredClone(club)
  const candidate = { ...equippedLoadout(clubAthlete(club, 'vale'), 'soccer'), focus: true }
  const changes = compareBuilds(club, 'vale', 'soccer', 8, candidate)
  assert.ok(changes.examples.some(example => example.costs.some(order => order.label === 'Check to feet' && order.before === 10 && order.after === 7)))
  assert.ok(changes.examples.some(example => example.removed.some(order => order.label.startsWith('Burst behind'))))
  assert.deepEqual(club, before)
  club = copy(setExpertFocus(club, 'vale', 'soccer', true))
  const start = beginClubFixture(club)
  assert.throws(() => setExpertFocus(start, 'vale', 'soccer', false))
  const session = openClubFixture(copy(start))
  assert.equal(session.match.athletes.find(player => player.clubId === 'vale').signatureVariant, 'focused-alternate')
  const own = soccer.legalCommands(session.match, '0-8').filter(order => order.kind === 'check-feet')
  const reply = session.opponent(session.match, 1)
  const turn = soccer.resolveTurn(session.match, [own, reply])
  const resumed = openClubFixture(copy(saveClubTurn(start, own, turn.match, undefined, reply, turn.events)))
  assert.deepEqual(resumed.match, turn.match)
  assert.deepEqual(resumed.history[0].events, turn.events)
  clubAthlete(club, 'vale').technical.soccer.footwork = 0
  assert.throws(() => copy(club), /roster in this save is invalid/)
})
