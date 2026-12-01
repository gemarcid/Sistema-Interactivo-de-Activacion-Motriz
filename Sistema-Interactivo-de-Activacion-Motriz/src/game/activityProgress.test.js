import assert from 'node:assert/strict'
import test from 'node:test'
import { aggregate, activityEntries, activitiesCsv, dayKey, periodKey, inRange } from './activityProgress.js'
const timing = { activeSeconds: 10, restSeconds: 2, observedIdleSeconds: 3, trackingLostSeconds: 1, memorySeconds: 4 }
const row = { id_sesion: 1, inicio: '2026-12-01 03:30:00', report: { profile: { nombre: '=HYPERLINK("test")' }, activities: [
  { ...timing, id: 'a', game: 'memory', startedAt: '2026-12-01T03:30:00Z', status: 'FINALIZADA', correct: 4, requested: 4, hints: 1 },
  { ...timing, id: 'b', game: 'memory', startedAt: '2026-12-02T03:30:00Z', status: 'CANCELADA', correct: 1, requested: 4 },
  { ...timing, id: 'c', game: 'walk', measuredFrames: 3, maxLeftKneeROM: 0, maxRightKneeROM: 20 },
] } }
test('uses Chilean calendar boundaries and Monday weeks across months and years', () => {
  assert.equal(dayKey('2026-12-01T02:59:00Z'), '2026-11-30')
  assert.equal(periodKey('2027-01-01T12:00:00Z', 'week'), '2026-12-28')
  assert.equal(periodKey('2026-12-01T03:00:00Z', 'month'), '2026-12')
  assert.equal(inRange('2026-11-30T23:00:00Z', '1', '2026-12-01T12:00:00Z'), false)
  assert.equal(inRange('2026-12-01T03:01:00Z', '1', '2026-12-01T12:00:00Z'), true)
  assert.equal(dayKey('2026-07-01T03:30:00Z'), '2026-06-30')
})
test('isolates activities, includes cancelled attempts and weights completion by requested tasks', () => {
  const entries = activityEntries([row], 'memory')
  assert.equal(entries.length, 2)
  assert.equal(activityEntries([row], 'math').length, 0)
  assert.equal(activityEntries([row], 'memory', '1', '2026-12-02T12:00:00Z').length, 1)
  const [group] = aggregate(entries, 'month')
  assert.equal(group.count, 2)
  assert.equal(group.completed, 1)
  assert.equal(group.completion, 62.5)
  assert.equal(group.totals.activeSeconds, 20)
  assert.equal(aggregate(entries, 'day').length, 2)
})
test('mobility ignores missing samples but preserves measured zero and uses all attempts', () => {
  const entries = activityEntries([row], 'walk')
  entries.push({ ...entries[0], activity: { measuredFrames: 0, maxRightKneeROM: 999 } })
  entries.push({ ...entries[0], activity: { measuredFrames: 2, maxRightKneeROM: 40 } })
  const [group] = aggregate(entries, 'month')
  assert.equal(group.motor.maxRightKneeROM, 30)
  assert.equal(group.motor.maxLeftKneeROM, 0)
  assert.equal(group.motor.maxHipROM, null)
})
test('CSV exports filtered attempts with BOM, safe cells, quotes and missing values', () => {
  const csv = activitiesCsv(activityEntries([row], 'memory'), 'week')
  assert.ok(csv.startsWith('\uFEFF'))
  assert.equal(csv.split('\r\n').length, 3)
  assert.ok(csv.includes(`"'=HYPERLINK(""test"")"`))
  assert.ok(csv.includes('CANCELADA'))
  assert.ok(!csv.includes('Caminata'))
})
