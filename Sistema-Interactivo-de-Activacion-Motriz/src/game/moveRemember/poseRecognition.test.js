import assert from 'node:assert/strict'
import test from 'node:test'
import { createPoseTracker, hasPoseTracking, measurePose, recognizePose } from './poseRecognition.js'

const poses = {
  down: [[0, 0.15], [0, 0.29]],
  up: [[0.08, -0.11], [0.10, -0.25]],
  adaptedUp: [[0.13, 0.034], [0.14, -0.09]],
  lateral: [[0.14, 0], [0.28, 0]],
  hip: [[0.12, 0.15], [0.01, 0.26]],
}

function landmarks(right, left) {
  const frame = []
  for (const [position, mode, direction] of [[12, right, -1], [11, left, 1]]) {
    const shoulderX = 0.5 + direction * 0.09
    const points = [[0, 0], ...poses[mode], [0, 0.28]]
    for (const [index, offset] of [0, 2, 4, 12].entries()) {
      frame[position + offset] = {
        x: shoulderX + direction * points[index][0],
        y: 0.38 + points[index][1],
        visibility: 0.99,
      }
    }
  }
  return frame
}

test('recognizes the six movements and preserves anatomical sides', () => {
  const targets = { right: 120, left: 120 }
  for (const [right, left, id] of [
    ['up', 'down', 'right-arm-up'],
    ['down', 'up', 'left-arm-up'],
    ['up', 'up', 'both-arms-up'],
    ['lateral', 'lateral', 'arms-open'],
    ['hip', 'hip', 'hands-on-hips'],
    ['down', 'down', 'rest'],
  ]) {
    const frame = landmarks(right, left)
    assert.equal(recognizePose(measurePose(frame, 1), targets), id)
    assert.equal(recognizePose(measurePose(frame.map((point) => ({ ...point, x: 1 - point.x })), 1), targets), id)
  }
})

test('uses the confirmed target independently for each arm', () => {
  const right = measurePose(landmarks('adaptedUp', 'down'), 1)
  const left = measurePose(landmarks('down', 'adaptedUp'), 1)
  assert.equal(recognizePose(right, { right: 75, left: 130 }), 'right-arm-up')
  assert.equal(recognizePose(left, { right: 75, left: 130 }), null)
  assert.equal(recognizePose(right, { right: null, left: 130 }), null)
  assert.equal(recognizePose(right), 'right-arm-up')
  assert.equal(recognizePose(left), 'left-arm-up')
})

test('missing, out-of-frame or low-confidence joints suspend tracking', () => {
  const frame = landmarks('up', 'down')
  assert.equal(measurePose(null, 1), null)
  assert.equal(measurePose(frame, 0), null)
  assert.equal(measurePose(frame, 1) !== null, true)
  frame[16].visibility = 0.2
  assert.equal(measurePose(frame, 1), null)
  frame[16].visibility = 1
  frame[16].y = -0.01
  assert.equal(measurePose(frame, 1), null)
})

test('requires continuous tracking and registers a held posture only once', () => {
  const tracker = createPoseTracker(800)
  const id = 'right-arm-up'
  const times = [0, 200, 400, 600, 800, 1000]
  assert.deepEqual(times.map((time) => tracker.observe(id, time, true)), [null, null, null, null, id, null])
  tracker.interrupt()
  assert.deepEqual(times.slice(0, 5).map((time) => tracker.observe(id, time + 1500, true)), Array(5).fill(null))
  assert.equal(tracker.observe('rest', 2500, false), null)
  assert.equal(tracker.observe('rest', 2800, false), null)
  assert.deepEqual(times.map((time) => tracker.observe(id, time + 3000, true)), [null, null, null, null, id, null])
})

test('a gap between frames discards partial confirmation', () => {
  const tracker = createPoseTracker(800)
  const id = 'left-arm-up'
  for (const time of [0, 300, 600, 1100, 1300, 1600]) {
    assert.equal(tracker.observe(id, time, true), null)
  }
  assert.equal(tracker.observe(id, 1900, true), id)
})

function balanceFrame(side) {
  const frame = landmarks('down', 'down')
  Object.assign(frame[15], { x: 0.47, y: 0.43 })
  Object.assign(frame[16], { x: 0.53, y: 0.43 })
  for (const [i, x, y] of [[25, .59, .80], [26, .41, .80], [27, .59, .96], [28, .41, .96]]) {
    frame[i] = { x, y, visibility: .99 }
  }
  if (side === 'left') { frame[25].y = .73; frame[27].y = .86 }
  if (side === 'right') { frame[26].y = .73; frame[28].y = .86 }
  return frame
}
test('recognizes crossed arms with each raised leg, including mirrored and wide camera frames', () => {
  for (const side of ['left', 'right']) {
    const frame = balanceFrame(side)
    const expected = `crossed-arms-${side}-leg`
    assert.equal(recognizePose(measurePose(frame, 1)), expected)
    const mirrored = frame.map(p => ({ ...p, x: 1 - p.x }))
    assert.equal(recognizePose(measurePose(mirrored, 1)), expected)
    const wide = frame.map(p => ({ ...p, x: .5 + (p.x - .5) / (16 / 9) }))
    assert.equal(recognizePose(measurePose(wide, 16 / 9)), expected)
  }
})
test('balance rejects planted feet, invisible leg joints, and uncrossed hands', () => {
  assert.equal(recognizePose(measurePose(balanceFrame(null), 1)), null)
  for (const index of [25, 26, 27, 28]) {
    const frame = balanceFrame('left')
    frame[index].visibility = .1
    assert.equal(measurePose(frame, 1).balance, null)
    assert.notEqual(recognizePose(measurePose(frame, 1)), 'crossed-arms-left-leg')
  }
  const frame = balanceFrame('left')
  frame[25].y = .80
  assert.notEqual(recognizePose(measurePose(frame, 1)), 'crossed-arms-left-leg')
  frame[15].x = .63
  frame[16].x = .37
  assert.notEqual(recognizePose(measurePose(frame, 1)), 'crossed-arms-left-leg')
})

test('accepts folded arms with short projected forearms and wrists near the middle of the chest', () => {
  for (const side of ['left', 'right']) {
    const frame = balanceFrame(side)
    Object.assign(frame[15], { x: .51, y: .46 })
    Object.assign(frame[16], { x: .49, y: .46 })
    Object.assign(frame[13], { x: .53, y: .47 })
    Object.assign(frame[14], { x: .47, y: .47 })
    const pose = measurePose(frame, 1)
    assert.equal(pose.left, null, 'forearm is foreshortened in the camera projection')
    assert.equal(hasPoseTracking(pose, `crossed-arms-${side}-leg`), true)
    assert.equal(recognizePose(pose), `crossed-arms-${side}-leg`)
  }
})

test('crossed arms tolerate partial wrist occlusion and can use a visible hand landmark', () => {
  const frame = balanceFrame('left')
  frame[15].visibility = .4
  frame[16].visibility = .4
  assert.equal(recognizePose(measurePose(frame, 1)), 'crossed-arms-left-leg')
  frame[19] = { ...frame[15], visibility: .8 }
  frame[20] = { ...frame[16], visibility: .8 }
  frame[15].visibility = .1
  frame[16].visibility = .1
  assert.equal(recognizePose(measurePose(frame, 1)), 'crossed-arms-left-leg')
  frame[19].visibility = .1
  frame[20].visibility = .1
  assert.equal(hasPoseTracking(measurePose(frame, 1), 'crossed-arms-left-leg'), false)
})

test('recognizes a modest forward lift or a bent leg behind without demanding knee elevation', () => {
  for (const side of ['left', 'right']) {
    const [knee, ankle] = side === 'left' ? [25, 27] : [26, 28]
    const forward = balanceFrame(side)
    forward[knee].y = .78
    forward[ankle].y = .915
    const backward = balanceFrame(side)
    backward[knee].y = .80
    backward[ankle].y = .86
    backward[ankle].x += .07
    for (const frame of [forward, backward]) {
      assert.equal(recognizePose(measurePose(frame, 1)), `crossed-arms-${side}-leg`)
      const mirror = frame.map(p => ({ ...p, x: 1 - p.x }))
      assert.equal(recognizePose(measurePose(mirror, 1)), `crossed-arms-${side}-leg`)
    }
  }
})

test('rejects ankle jitter and apparent lift caused only by pelvic tilt', () => {
  const frame = balanceFrame(null)
  frame[27].y -= .008
  assert.equal(recognizePose(measurePose(frame, 1)), null)
  frame[23].y -= .08
  frame[25].y -= .08
  frame[27].y = .88
  assert.equal(recognizePose(measurePose(frame, 1)), null)
})

test('requires lower body tracking for balance but allows arm tasks when feet leave the frame', () => {
  const arms = measurePose(landmarks('up', 'down'), 1)
  assert.equal(hasPoseTracking(arms, 'right-arm-up'), true)
  assert.equal(hasPoseTracking(arms, 'crossed-arms-left-leg'), false)
  assert.equal(hasPoseTracking(arms, 'full-body'), false)
  assert.equal(hasPoseTracking(measurePose(balanceFrame('left'), 1), 'full-body'), true)
})

test('holds each corrected balance posture continuously and registers it once', () => {
  for (const side of ['left', 'right']) {
    const frame = balanceFrame(side)
    frame[15].visibility = .4
    frame[16].visibility = .4
    const tracker = createPoseTracker()
    const results = [0, 200, 400, 600, 800, 1000, 1200].map(time =>
      tracker.observe(recognizePose(measurePose(frame, 1)), time, true))
    assert.deepEqual(results.filter(Boolean), [`crossed-arms-${side}-leg`])
  }
})
