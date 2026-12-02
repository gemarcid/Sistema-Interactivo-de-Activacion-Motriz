import { summarizeActivities } from './sessionReport.js'
import { movements } from './moveRemember/round.js'

export const activityNames = { walk: 'Caminata', memory: 'Mueve y Recuerda', math: 'Ordena los Números', fingers: 'Cuenta con los Dedos', rest: 'Descanso', balloons: 'Alcanza los colores', cif: 'Globos CIF', romberg: 'Romberg', unipodal: 'Estación Unipodal' }
export const motorFields = [
  ['Pasos detectados', 'steps', ''],
  ['Amplitud rodilla izquierda', 'maxLeftKneeROM', '°'], ['Amplitud rodilla derecha', 'maxRightKneeROM', '°'],
  ['Amplitud cadera', 'maxHipROM', '°'],
  ['Amplitud hombro izquierdo', 'maxLeftShoulderROM', '°'], ['Amplitud hombro derecho', 'maxRightShoulderROM', '°'],
  ['Amplitud codo izquierdo', 'maxLeftElbowROM', '°'], ['Amplitud codo derecho', 'maxRightElbowROM', '°'],
  ['Altura mínima del torso respecto a calibración', 'minTorsoHeightPct', '%'],
  ['Inclinación máxima del torso', 'maxTrunkTiltAngle', '°'],
  ['Oscilación horizontal estimada en cámara', 'comMaxSwayX', '%'],
  ['Oscilación vertical estimada en cámara', 'comMaxSwayY', '%'],
]
export const asDate = value => new Date(value?.includes('T') ? value : value?.replace(' ', 'T') + 'Z')
const calendar = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit' })
export function dayKey(value) {
  const parts = Object.fromEntries(calendar.formatToParts(asDate(value)).map(p => [p.type, p.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}
export function periodKey(value, grouping) {
  const day = dayKey(value)
  if (grouping === 'month') return day.slice(0, 7)
  if (grouping !== 'week') return day
  const date = new Date(day + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
  return date.toISOString().slice(0, 10)
}
export function inRange(value, days, now = new Date().toISOString()) {
  if (days === 'all') return true
  const end = dayKey(now)
  const start = new Date(end + 'T12:00:00Z')
  start.setUTCDate(start.getUTCDate() - Number(days) + 1)
  const day = dayKey(value)
  return day >= start.toISOString().slice(0, 10) && day <= end
}
export function activityEntries(rows, game, days = 'all', now) {
  return rows.flatMap(row => (row.report?.activities || []).filter(a =>
    a.game === game && inRange(a.startedAt || row.inicio, days, now))
    .map(activity => ({ sessionId: row.id_sesion, profile: row.report.profile?.nombre || '', activity,
      date: activity.startedAt || row.inicio }))).sort((a, b) => asDate(a.date) - asDate(b.date))
}
export function aggregate(entries, grouping) {
  const groups = new Map()
  for (const entry of entries) {
    const key = periodKey(entry.date, grouping)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(entry)
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([key, items]) => {
    const activities = items.map(e => e.activity)
    const totals = summarizeActivities(activities)
    const correct = activities.reduce((s, a) => s + (['math', 'fingers'].includes(a.game) ? a.solved || 0 : a.correct || 0), 0)
    const requested = activities.reduce((s, a) => s + (['math', 'fingers'].includes(a.game) ? a.totalRounds || 0 : a.requested || 0), 0)
    const correctHits = activities.reduce((s, a) => s + (a.correctHits || 0), 0)
    const wrongHits = activities.reduce((s, a) => s + (a.wrongHits || 0), 0)
    const interactions = activities.reduce((s, a) => s + (a.interactions || 0), 0)
    const score = activities.reduce((s, a) => s + (a.score || 0), 0)
    const ratios = activities.filter(a => a.status === 'FINALIZADA' && a.phase1 && a.phase2 && Number.isFinite(a.rombergRatio)).map(a => a.rombergRatio)
    const unipodalHeld = activities.filter(a => a.status === 'FINALIZADA' && a.unipodal && Number.isFinite(a.unipodal.heldPct)).map(a => a.unipodal.heldPct)
    const errors = activities.reduce((s, a) => s + (a.game === 'math' ? a.solutionErrors || 0 : a.orderErrors || 0), 0)
    return { key, entries: items, totals, correct, requested, errors, correctHits, wrongHits, interactions, score,
      rombergRatio: ratios.length ? ratios.reduce((s, v) => s + v, 0) / ratios.length : null,
      unipodalHeldPct: unipodalHeld.length ? unipodalHeld.reduce((s, v) => s + v, 0) / unipodalHeld.length : null,
      count: items.length, completed: activities.filter(a => a.status === 'FINALIZADA').length,
      completion: requested ? 100 * correct / requested : null,
      motor: Object.fromEntries(motorFields.filter(([, k]) => k !== 'steps').map(([, k]) => {
        const values = activities.filter(a => a.measuredFrames > 0 && Number.isFinite(a[k])).map(a => a[k])
        return [k, values.length ? values.reduce((s, v) => s + v, 0) / values.length : null]
      })),
    }
  })
}
export function describeActivity(a) {
  if (a.game === 'walk') return a.measuredFrames > 0
    ? `${a.steps || 0} pasos detectados. Revisar la amplitud de ambos lados y las compensaciones del torso respecto a la calibración de este intento.`
    : 'Sin muestras válidas de movilidad. No se puede interpretar este intento.'
  if (a.game === 'memory') return `${a.correct || 0} de ${a.requested || 0} posturas completadas; ${a.orderErrors || 0} errores de orden y ${a.hints || 0} pistas. Observar reproducción de la secuencia, lateralidad y necesidad de ayuda.`
  if (a.game === 'math') return `${a.solved || 0} de ${a.totalRounds || 0} ecuaciones resueltas; ${a.solutionErrors || 0} soluciones incorrectas. Observar resolución de problemas y coordinación para colocar los números.`
  if (a.game === 'fingers') return `${a.solved || 0} de ${a.totalRounds || 0} números formados con los dedos; ${a.score || 0} puntos. Observar conteo y movilidad fina.`
  if (a.game === 'balloons') return `${a.correctHits || 0} aciertos y ${a.wrongHits || 0} contactos con colores incorrectos. Observar alcance y selección del color solicitado.`
  if (a.game === 'cif') return `${a.interactions || 0} interacciones detectadas; ${a.score || 0} puntos. Las interacciones pueden incluir objetivos y obstáculos.`
  if (a.game === 'romberg') return a.phase1 && a.phase2 ? 'Comparar oscilación con ojos abiertos y cerrados en las mismas condiciones de cámara. Los valores son estimaciones en imagen.' : 'Evaluación incompleta; no se dispone de ambas fases para comparar.'
  if (a.game === 'unipodal') return a.unipodal ? `${a.unipodal.heldSeconds}s sostenidos (${a.unipodal.heldPct}%); altura máx ${a.unipodal.maxFootHeightPct}%, rango rodilla ${a.unipodal.kneeRom}° y oscilación CoM ${a.unipodal.maxSwayX} cm.` : 'Evaluación unipodal incompleta; sin métricas finales registradas.'
  if (a.game === 'rest') return 'Pausa registrada entre actividades. Interpretar su duración junto con la tolerancia y las observaciones del profesional.'
  return 'Registro de la actividad. Revisar los resultados y la disponibilidad de seguimiento corporal.'
}
export const groupingNames = { day: 'Diaria', week: 'Semanal', month: 'Mensual' }
export function formatReportNumber(value, digits = 2) {
  return Number.isFinite(value) ? Number(value.toFixed(digits)).toLocaleString('es-CL', { useGrouping: false, maximumFractionDigits: digits }) : 'Sin datos'
}
export function formatReportDate(value) {
  return value ? asDate(value).toLocaleString('es-CL', { timeZone: 'America/Santiago', hour12: false }) : 'Sin finalizar'
}
const movementNames = new Map(movements.map(m => [m.id, m.label]))
export const movementName = id => movementNames.get(id) || id
const csvCell = value => {
  let text = typeof value === 'number' ? formatReportNumber(value) : String(value ?? 'Sin datos')
  if (/^[\s]*[=+@-]/.test(text)) text = "'" + text
  return '"' + text.replaceAll('"', '""') + '"'
}
export const encodeCsv = rows => '\uFEFF' + rows.map(row => row.map(csvCell).join(';')).join('\r\n')
const timingFields = [
  ['Movimiento observado (s)', 'activeSeconds'], ['Descanso (s)', 'restSeconds'],
  ['Quietud (s)', 'observedIdleSeconds'], ['Sin seguimiento (s)', 'trackingLostSeconds'],
]
export function activityMetricFields(game) {
  if (game === 'walk') return [
    ['Muestras válidas', a => a.measuredFrames],
    ...motorFields.map(([label, key, unit]) => [label + (unit ? ` (${unit})` : ''), a => a.measuredFrames > 0 ? a[key] : null]),
    ['Cadencia (pasos/min)', a => a.measuredFrames > 0 ? a.cadence : null],
  ]
  const numeric = fields => fields.map(([label, key]) => [label, a => a[key]])
  if (game === 'memory') return [
    ...numeric([['Posturas completadas', 'correct'], ['Posturas solicitadas', 'requested'], ['Errores de orden', 'orderErrors'], ['Pistas', 'hints'], ['Memorización (s)', 'memorySeconds']]),
    ['Secuencia solicitada', a => (a.sequence || []).map(movementName).join(' → ')],
    ['Movimientos reconocidos', a => (a.attempts || []).map(t => `${movementName(t.movement)}: postura ${t.position + 1}, ${t.correct ? 'correcto' : 'error de orden'}`).join(' | ')],
  ]
  if (game === 'math') return numeric([['Ecuaciones resueltas', 'solved'], ['Ecuaciones solicitadas', 'totalRounds'], ['Soluciones incorrectas', 'solutionErrors'], ['Puntaje', 'score']])
  if (game === 'fingers') return numeric([['Números acertados', 'solved'], ['Rondas solicitadas', 'totalRounds'], ['Puntaje', 'score']])
  if (game === 'balloons') return numeric([['Colores correctos', 'correctHits'], ['Colores incorrectos', 'wrongHits'], ['Puntaje', 'score']])
  if (game === 'cif') return numeric([['Interacciones', 'interactions'], ['Puntaje', 'score']])
  if (game === 'romberg') return [
    ['Razón de oscilación', a => a.phase1 && a.phase2 ? a.rombergRatio : null],
    ...[['Ojos abiertos', 'phase1'], ['Ojos cerrados', 'phase2']].flatMap(([label, phase]) =>
      [['Oscilación X', 'maxSwayX'], ['Oscilación Y', 'maxSwayY'], ['Trayectoria', 'pathLength']].map(([metric, key]) => [`${label}: ${metric} (imagen × 100)`, a => a[phase]?.[key]])),
  ]
  if (game === 'unipodal') return [
    ['Tiempo sostenido (s)', a => a.unipodal?.heldSeconds],
    ['Sostenimiento (%)', a => a.unipodal?.heldPct],
    ['Altura máx pie (%)', a => a.unipodal?.maxFootHeightPct],
    ['Altura promedio pie (%)', a => a.unipodal?.avgFootHeightPct],
    ['Rodilla encogida (°)', a => a.unipodal?.minKneeAngle],
    ['Rodilla estirada (°)', a => a.unipodal?.maxKneeAngle],
    ['Rango rodilla (°)', a => a.unipodal?.kneeRom],
    ['Recorrido pie', a => a.unipodal?.footPathLength],
    ['Oscilación CoM X (cm)', a => a.unipodal?.maxSwayX],
    ['Oscilación CoM Y (cm)', a => a.unipodal?.maxSwayY],
  ]
  return []
}
export function activitiesCsv(entries, grouping) {
  const games = [...new Set(entries.map(e => e.activity.game))]
  const fields = [
    ['Perfil', e => e.profile], ['Sesión', e => e.sessionId], ['Actividad', e => activityNames[e.activity.game] || e.activity.game],
    ['Evolución', () => groupingNames[grouping]], ['Período (Chile)', e => periodKey(e.date, grouping)],
    ['Inicio (Chile)', e => formatReportDate(e.date)], ['Fin (Chile)', e => formatReportDate(e.activity.finishedAt)], ['Estado', e => e.activity.status],
    ...timingFields.map(([label, key]) => [label, e => e.activity[key]]),
    ...games.flatMap(game => activityMetricFields(game).map(([label, get]) => [label, e => e.activity.game === game ? get(e.activity) : null])),
  ]
  return encodeCsv([fields.map(([label]) => label), ...entries.map(e => fields.map(([, get]) => get(e)))])
}
