import { actionArtAt, sportActionArt } from '../src/sport-action-art.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { replaySubjects } from '../src/match-camera.ts'
import { actionPose, flightFrames, STRIDE_FRAMES, strideCycle, strideFrame, timedPath } from '../src/replay-motion.ts'

test('a drive reuses the exact waypoint order and distributes time by path distance', () => {
  const path = [{ x: 3, y: 5 }, { x: 5, y: 5 }, { x: 5, y: 11 }]
  const timed = timedPath(path)
  assert.equal(timed.length, 8)
  assert.deepEqual(timed.waypoints.map(({ point }) => point), path)
  assert.deepEqual(timed.waypoints.map(({ offset }) => offset), [0, .25, 1])
  assert.deepEqual(timedPath([path[0]]).waypoints, [{ point: path[0], offset: 0 }])
})

test('an airborne replay preserves its world endpoints and the receiver contact height', () => {
  const from = { x: 24, y: 17 }
  const to = { x: 52, y: 9 }
  const frames = flightFrames(from, to, 18, 27, 12)
  assert.deepEqual(frames[0], { point: from, offset: 0, lift: 18 })
  assert.deepEqual(frames[4], { point: { x: 38, y: 13 }, offset: .5, lift: 42 })
  assert.deepEqual(frames.at(-1), { point: to, offset: 1, lift: 12 })
})

test('stride sampling spans all authored frames and keeps stationary ball carriers separate', () => {
  const cycle = strideCycle(360, 37)
  assert.ok(strideCycle(360, 90) < cycle)
  for (let phase = 0; phase < STRIDE_FRAMES; phase++) {
    const elapsed = (phase + .4) * cycle / STRIDE_FRAMES
    assert.equal(strideFrame(elapsed, cycle), phase)
    assert.equal(strideFrame(elapsed, cycle, true), phase + 1)
  }
  assert.equal(strideFrame(cycle, cycle), 0)
  assert.equal(actionPose('shoot', 2).drawing, 'ready')
  assert.equal(actionPose('shoot', 4).drawing, 'shoot')
  assert.equal(actionPose('shoot', 9).drawing, 'ready')
  assert.ok(actionPose('recoil', 4).lean > actionPose('recoil', 9).lean)
})

test('focus replay follows the resolved defender and the rebound beyond the shot', () => {
  const blocker = { x: 12, y: 8 }
  const receiver = { x: 10, y: 33 }
  const rebound = { x: 4, y: 41 }
  const values = replaySubjects([
    { cue: { type: 'move', moves: [{ athlete: '1-4', from: { x: 8, y: 4 }, to: blocker }] } },
    { cue: { type: 'contact', athlete: '0-4', opponent: '1-4' } },
    { cue: { type: 'ball', action: 'shot', from: receiver, to: { x: 7, y: 34 } } },
    { cue: { type: 'ball', action: 'rebound', from: { x: 7, y: 34 }, to: rebound } },
  ], receiver, [{ id: '0-4', position: receiver }, { id: '1-4', position: { x: 8, y: 4 } }])
  assert.ok(values.includes(blocker))
  assert.ok(values.includes(rebound))
})


test('sport-specific action art has different body movement and retains the same foot anchor', () => {
  const actions = [sportActionArt('basketball', 'shoot', false), sportActionArt('soccer', 'catch', false),
    sportActionArt('hockey', 'catch', true), sportActionArt('football', 'catch', false)]
  const contact = 131 / 144
  assert.equal(new Set(actions).size, 4)
  for (const action of actions) {
    for (let frame = 0; frame <= 10; frame++) {
      const foot = actionArtAt(action, frame, contact)
      assert.ok(Math.abs(foot.x) < 1e-9 && Math.abs(foot.y - contact) < 1e-9 && Math.abs(foot.width - 1) < 1e-9)
      let last = -1
      for (let slice = 0; slice <= 24; slice++) {
        const point = actionArtAt(action, frame, slice / 24)
        assert.ok(point.y > last && point.width > 0)
        last = point.y
      }
    }
  }
  assert.ok(actionArtAt('jump-release', 5, .35).y < .35)
  assert.ok(actionArtAt('pad-save', 5, .74).width > 1.2)
})
