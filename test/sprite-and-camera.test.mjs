import assert from 'node:assert/strict'
import test from 'node:test'
import { spriteLook, paintSpriteColors, silhouetteWidth } from '../src/sprite-look.ts'
import { CLUB_UNIFORMS, jerseyInk } from '../src/club-uniforms.ts'
import { paintSpriteEquipment } from '../src/sprite-equipment.ts'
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
  assert.notEqual(spriteLook(first.name, first.id, false).portrait, spriteLook(second.name, second.id, false).portrait)
  for (let season = 2; season < 70; season++) {
    const faces = prospectClass(season).map(prospect => spriteLook(prospect.name, prospect.id, false).portrait)
    assert.equal(new Set(faces).size, 4)
  }
  assert.equal(spriteLook('Reed', 'reed', false).portrait, undefined)
  assert.notEqual(spriteLook('Blake', 'blake', false).portrait, spriteLook('Mora', 'mora', false).portrait)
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

test('football helmet paint separates rival shells and preserves the stripe, shoulders, and alpha', () => {
  const data = new Uint8ClampedArray(144 * 144 * 4)
  const index = (x, y) => (y * 144 + x) * 4
  const original = [194, 190, 180, 255]
  for (let y = 28; y < 80; y++) {
    for (let x = 64; x <= 88; x++) data.set(original, index(x, y))
  }
  const forge = data.slice()
  const breakers = data.slice()
  const tile = { sheet: 'ready', col: 3, row: 0 }
  paintSpriteEquipment({ data: forge, width: 144, height: 144 }, 'football', tile, spriteLook('Bell', undefined, true, 'Forge'))
  paintSpriteEquipment({ data: breakers, width: 144, height: 144 }, 'football', tile, spriteLook('Bell', undefined, true, 'Breakers'))
  const pixel = (bytes, x, y) => Array.from(bytes.slice(index(x, y), index(x, y) + 4))
  assert.notDeepEqual(pixel(forge, 84, 32), pixel(breakers, 84, 32))
  assert.deepEqual(pixel(forge, 76, 32), pixel(breakers, 76, 32))
  assert.deepEqual(pixel(forge, 76, 63), original)
  assert.deepEqual(pixel(forge, 61, 32), [0, 0, 0, 0])
})

test('each club gets distinct jersey artwork and the texture preserves non-fabric pixels', () => {
  const colors = Object.values(CLUB_UNIFORMS)
  assert.equal(new Set(colors.map(kit => kit.pattern)).size, 4)
  const source = new Uint8ClampedArray(72 * 72 * 4)
  for (let y = 22; y < 45; y++) {
    for (let x = 22; x < 50; x++) source.set([35, 94, 105, 255], (72 * y + x) * 4)
  }
  source.set([172, 113, 79, 255, 231, 231, 223, 255, 32, 79, 84, 0], 0)
  const rendered = colors.map(kit => {
    const image = source.slice()
    const player = spriteLook('Vale', 'vale', kit.name !== 'Comets', kit.name)
    paintSpriteColors(image, player, undefined, false, { width: 72, height: 72, sport: 'soccer' })
    assert.deepEqual(image.slice(0, 12), source.slice(0, 12))
    const material = new Set()
    for (let y = 22; y < 45; y++) for (let x = 22; x < 50; x++) {
      material.add(image.slice((72 * y + x) * 4, (72 * y + x) * 4 + 3).join(','))
    }
    assert.equal(material.size, 3, kit.name)
    return [...material].join('/')
  })
  assert.equal(new Set(rendered).size, 4)
  assert.deepEqual(jerseyInk(CLUB_UNIFORMS.Forge, 'football', .89, .28), CLUB_UNIFORMS.Forge.trim)
  assert.deepEqual(jerseyInk(CLUB_UNIFORMS.Rovers, 'hockey', .55, .81), CLUB_UNIFORMS.Rovers.trim)
})

test('athlete silhouettes have different shoulder and hip cuts with the same foot anchor', () => {
  const vale = spriteLook('Vale', 'vale', false)
  const okafor = spriteLook('Okafor', 'okafor', false)
  assert.ok(vale.height > okafor.height)
  assert.ok(silhouetteWidth(okafor, 'basketball', .385) > silhouetteWidth(vale, 'basketball', .385))
  assert.ok(silhouetteWidth(okafor, 'hockey', .675) > silhouetteWidth(vale, 'hockey', .675))
  for (const look of [vale, okafor]) {
    assert.equal(silhouetteWidth(look, 'football', 131 / 144), 1)
  }
  const home = spriteLook('Quinn', undefined, true, 'Forge')
  assert.equal(home.cut, spriteLook('Quinn', undefined, true, 'Breakers').cut)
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
