import assert from 'node:assert/strict'
import test from 'node:test'
import { buildReportDocument, progressCsv } from './reportDocument.js'
import { activitiesCsv } from './activityProgress.js'
import { createReportPdf } from '../services/reportPdf.js'
import { PDFDocument } from 'pdf-lib'

const entry = (id, fields = {}) => ({ sessionId: id, profile: 'Paciente de prueba', date: '2026-11-30T22:54:00Z', activity: {
  id: String(id), game: 'walk', startedAt: '2026-11-30T22:54:00Z', status: 'FINALIZADA',
  activeSeconds: 0, trackingLostSeconds: 30.0314000001, restSeconds: 0, observedIdleSeconds: 0, memorySeconds: 0, ...fields,
} })
const entries = [entry(12, { measuredFrames: 0 }), entry(13, { measuredFrames: 0 }), entry(14, { measuredFrames: 52, steps: 12, maxLeftKneeROM: 145, maxRightKneeROM: 171 })]
const options = { entries, game: 'walk', grouping: 'day', period: 'all', profileName: 'Paciente de prueba', session: { id_sesion: 14, estado: 'FINALIZADA', inicio: '2026-11-30T22:54:00Z' } }

test('PDF and screen model agree on filtered counts, charts, periods, and selected session', () => {
  const model = buildReportDocument(options)
  assert.deepEqual(model.overview.slice(0, 4).map(row => row[1]), ['3', '3', '3 / 3', '12'])
  assert.deepEqual(model.progress.rows, [['2026-11-30', '3', '3', '12', '1:30']])
  assert.deepEqual(model.charts.primary.data.datasets[0].data, [12])
  assert.deepEqual(model.charts.mobility.data.datasets[0].data, [145])
  assert.equal(model.details.length, 1)
  assert.ok(model.details[0].rows.some(([label, value]) => label === 'Amplitud rodilla derecha (°)' && value === '171'))
  options.entries[2].activity.steps = 99
  assert.equal(model.overview[3][1], '12', 'download snapshot must not change when live state changes')
  options.entries[2].activity.steps = 12
})

test('CSV uses activity-specific headers, rounded numbers, Chilean dates and explicit missing data', () => {
  const csv = activitiesCsv(entries, 'day')
  const headers = csv.split('\r\n')[0]
  assert.ok(headers.includes('Muestras válidas'))
  for (const irrelevant of ['Posturas', 'Ecuaciones', 'Romberg', 'Memorización', 'Colores', 'Secuencia']) assert.ok(!headers.includes(irrelevant))
  assert.ok(csv.includes('30,03'))
  assert.ok(!csv.includes('30.0314000001'))
  assert.ok(csv.includes('19:54:00'))
  assert.ok(csv.includes('"Sin datos"'))
  assert.ok(csv.includes('"Diaria"'))
  const summary = progressCsv(entries, 'walk', 'day')
  assert.equal(summary.split('\r\n').length, 2)
  assert.ok(summary.includes('"3";"3";"12";"1:30"'))
})

test('non-walking CSVs keep their own indicators without unrelated fields or raw JSON', () => {
  const cases = [
    ['memory', { correct: 1, requested: 4, sequence: ['crossed-arms-left-leg'], attempts: [{ movement: 'rest', position: 0, correct: false }] }, 'Brazos cruzados'],
    ['math', { solved: 2, totalRounds: 5, solutionErrors: 1 }, 'Ecuaciones resueltas'],
    ['balloons', { correctHits: 2, wrongHits: 1 }, 'Colores correctos'],
    ['cif', { interactions: 3 }, 'Interacciones'],
    ['romberg', { phase1: { maxSwayX: 0 }, phase2: { maxSwayX: 1 }, rombergRatio: 1 }, 'Ojos abiertos'],
  ]
  for (const [game, fields, expected] of cases) {
    const csv = activitiesCsv([entry(1, { ...fields, game })], 'week')
    assert.ok(csv.includes(expected), game)
    assert.ok(!csv.includes('Amplitud rodilla'), game)
    assert.ok(!csv.includes('{"'), game)
  }
})

test('generates valid paginated PDF for long histories, missing samples and long sequences', async () => {
  const history = Array.from({ length: 25 }, (_, index) => ({ ...entry(index), date: `2026-11-${String(index + 1).padStart(2, '0')}T12:00:00Z` }))
  const model = buildReportDocument({ ...options, entries: history, profileName: 'Ángela '.repeat(12) })
  model.details[0].rows.push(['Secuencia', 'Brazos cruzados sobre el pecho, pierna izquierda. '.repeat(180)])
  const bytes = await createReportPdf(model)
  const doc = await PDFDocument.load(bytes)
  assert.ok(doc.getPageCount() > 5)
  assert.equal(doc.getTitle(), 'Caminata - ' + model.profileName)
  for (const page of doc.getPages()) assert.ok(Math.abs(page.getHeight() - 841.89) < .1)
})
