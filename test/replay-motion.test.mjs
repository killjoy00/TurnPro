import assert from 'node:assert/strict'
import test from 'node:test'
import { replaySubjects } from '../src/match-camera.ts'
import { actionPose, STRIDE_FRAMES, strideCycle, strideFrame, timedPath } from '../src/replay-motion.ts'

test('a drive reuses the exact waypoint order and distributes time by path distance', () => {
  const path = [{ x: 3, y: 5 }, { x: 5, y: 5 }, { x: 5, y: 11 }]
  const timed = timedPath(path)
  assert.equal(timed.length, 8)
  assert.deepEqual(timed.waypoints.map(({ point }) => point), path)
  assert.deepEqual(timed.waypoints.map(({ offset }) => offset), [0, .25, 1])
  assert.deepEqual(timedPath([path[0]]).waypoints, [{ point: path[0], offset: 0 }])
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
