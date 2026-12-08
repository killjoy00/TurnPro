import { actionArtAt, sportActionArt } from '../src/sport-action-art.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { replaySubjects } from '../src/match-camera.ts'
import { actionPose, actionTiming, flightFrames, movementTransition, STRIDE_FRAMES, strideCycle, strideFrame, timedPath } from '../src/replay-motion.ts'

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

test('long travel makes room for an illustrated push and brake without changing its duration', () => {
  const duration = 420
  const samples = [0, 65, 210, 350, 410].map(elapsed => movementTransition(elapsed, duration))
  assert.deepEqual(samples, [{ pose: 'push-off', frame: 0 }, { pose: 'push-off', frame: 1 }, undefined,
    { pose: 'brake', frame: 0 }, { pose: 'brake', frame: 1 }])
  assert.equal(movementTransition(20, 190), undefined)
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
  const actions = [
    ['basketball', 'shoot'], ['basketball', 'catch'], ['basketball', 'brace'], ['basketball', 'recoil'],
    ['soccer', 'catch'], ['soccer', 'pass'], ['soccer', 'catch', true],
    ['hockey', 'pass'], ['hockey', 'catch'], ['hockey', 'catch', true],
    ['football', 'catch'], ['football', 'brace'], ['football', 'pass'], ['football', 'handoff'], ['football', 'take-handoff'],
  ].map(([sport, pose, keeper]) => sportActionArt(sport, pose, Boolean(keeper)))
  const contact = 131 / 144
  assert.ok(actions.every(Boolean))
  assert.equal(new Set(actions).size, actions.length)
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
  assert.ok(actionArtAt('handoff-tuck', 5, .56).width < actionArtAt('handoff-reach', 5, .56).width)
  assert.ok(actionArtAt('screen-brace', 5, .35).width > actionArtAt('contact-recoil', 5, .35).width)
})

test('a first-time strike skips the full setup but keeps a release and follow-through', () => {
  const normal = actionTiming('soccer', 'shoot')
  const quick = actionTiming('soccer', 'shoot', true)
  assert.ok(quick.windup < normal.windup && quick.release > 0 && quick.recovery > 0)
  assert.ok(actionTiming('football', 'pass').windup > actionTiming('hockey', 'pass').windup)
  assert.equal(actionTiming('soccer', 'run'), undefined)
})

test('the screen, first touch, puck reception and handoff have preparation and recovery beats', () => {
  for (const [sport, pose] of [['basketball', 'brace'], ['soccer', 'catch'], ['hockey', 'catch'], ['football', 'take-handoff']]) {
    const timing = actionTiming(sport, pose)
    assert.ok(timing.windup >= 70 && timing.release > 0 && timing.recovery >= 80, sport)
  }
})
