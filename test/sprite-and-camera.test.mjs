import assert from 'node:assert/strict'
import test from 'node:test'
import { spriteLook, paintSpriteColors } from '../src/sprite-look.ts'
import { prospectClass } from '../src/prospects.ts'
import { closeUp, projectCamera, replaySubjects } from '../src/match-camera.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as basketball from '../src/basketball.ts'
import * as football from '../src/football.ts'

test('a generated recruit keeps its look by ID even when another athlete has its display name', () => {
  const classes = Array.from({ length: 15 }, (_, index) => prospectClass(index + 2)).flat()
  const pair = classes.flatMap((first, index) => classes.slice(index + 1).filter(second => first.name === second.name)
    .map(second => [first, second]))[0]
  assert.ok(pair)
  const [first, second] = pair
  assert.notDeepEqual(spriteLook(first.name, first.id, false), spriteLook(second.name, second.id, false))
  assert.deepEqual(spriteLook(first.name, first.id, false), spriteLook('Temporary display name', first.id, false))
  const forge = spriteLook(first.name, first.id, true, 'Forge')
  const breakers = spriteLook(first.name, first.id, true, 'Breakers')
  assert.deepEqual(forge.skin, breakers.skin)
  assert.notDeepEqual(forge.kit, breakers.kit)
  const sample = new Uint8ClampedArray([37, 88, 99, 255, 0, 0, 0, 0, 224, 223, 221, 255])
  const rival = sample.slice()
  paintSpriteColors(rival, forge)
  assert.ok(rival[0] > rival[1])
  assert.deepEqual(rival.slice(3), sample.slice(3))
})

test('whole-play framing covers both soccer cutback legs, a hockey board bounce, and a basketball drive', () => {
  const overlap = soccer.resolveTurn(soccer.createOverlapPractice(), [[
    { athlete: '0-8', kind: 'pass', target: '0-1' },
    { athlete: '0-1', kind: 'overlap', target: '0-6' },
  ], []])
  const passes = overlap.events.filter(event => event.cue?.action === 'pass').map(event => event.cue)
  assert.equal(passes.length, 2)
  const cutback = replaySubjects(overlap.events, { x: 0, y: 0 })
  assert.deepEqual(cutback[0], passes[0].from)
  assert.deepEqual(cutback.at(-1), passes[1].to)

  const breakout = hockey.resolveTurn(hockey.createBreakoutPractice(), [[
    { athlete: '0-1', kind: 'show-outlet' },
    { athlete: '0-3', kind: 'wall-outlet', target: '0-1' },
  ], []])
  const bounce = breakout.events.find(event => event.cue?.via)?.cue.via
  assert.ok(bounce)
  assert.ok(replaySubjects(breakout.events, { x: 0, y: 0 }).some(point => point.x === bounce.x && point.y === bounce.y))

  const action = basketball.resolveTurn(basketball.createKickOutPractice(2026), [[
    { athlete: '0-0', kind: 'kickout', target: '0-1' },
    { athlete: '0-4', kind: 'screen' },
    { athlete: '0-1', kind: 'catch-shoot' },
  ], []])
  const drive = action.events.find(event => event.cue?.type === 'drive').cue.result.path
  assert.ok(replaySubjects(action.events, { x: 0, y: 0 }).includes(drive[0]))
})

test('a long football throw fits its actual release, route start and catch', () => {
  const bounds = { left: .1, right: .9, top: .1, bottom: .9 }
  const plan = [{ athlete: '0-o-0', kind: 'deep-pass', target: '0-o-7' }, { athlete: '0-o-7', kind: 'go' }]
  const attempts = Array.from({ length: 10 }, (_, seed) => football.resolveTurn(football.createMatch(seed), [plan, []]))
  const caught = attempts.find(play => play.events.some(event => event.cue?.action === 'pass' && event.cue.holder === '0-o-7'))
  assert.ok(caught)
  const subjects = replaySubjects(caught.events, { x: 0, y: 0 }).map(point => ({
    x: .1 + point.x / football.FIELD.width * .8, y: .1 + point.y / football.FIELD.height * .8,
  }))
  const frame = closeUp(bounds, subjects, 1.87)
  assert.ok(subjects.length >= 3)
  assert.ok(subjects.map(point => projectCamera(point, frame)).every(point =>
    point.x > 0 && point.x < 1 && point.y > 0 && point.y < 1))
})
