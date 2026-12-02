import { activityNames, aggregate, describeActivity, activityMetricFields, encodeCsv, formatReportDate, formatReportNumber, groupingNames, motorFields } from './activityProgress.js'
import { formatDuration, summarizeActivities } from './sessionReport.js'

export const clinicalNote = 'Datos descriptivos de la cámara y del juego; no constituyen un diagnóstico ni una escala clínica validada. Los intentos iniciados o cancelados se incluyen con su estado. La quietud puede corresponder a una postura sostenida. Los períodos sin registros no equivalen a rendimiento cero.'
export const mobilityNote = 'Promedio de la amplitud máxima de cada intento con muestras válidas, respecto a su propia calibración. Se incluyen todos los intentos válidos. Un mayor rango no indica por sí solo mejoría.'
export const periodNames = { 1: 'Hoy', 7: 'Últimos 7 días', 30: 'Últimos 30 días', 365: 'Últimos 365 días', all: 'Todo el historial' }

export function progressComparison(groups, game) {
  const latest = groups.at(-1)
  const previous = groups.at(-2)
  if (!previous) return 'Se necesitan al menos dos períodos con registros para comparar la evolución.'
  if (['memory', 'math', 'fingers'].includes(game)) {
    if (latest.completion == null || previous.completion == null) return 'Sin tareas solicitadas suficientes para comparar el cumplimiento entre períodos.'
    const delta = latest.completion - previous.completion
    return `Cumplimiento de tareas: ${delta > 0 ? '+' : ''}${delta.toFixed(1)} puntos porcentuales respecto al período anterior con registros. Comparar también errores y ayudas; completar más tareas no implica por sí solo mejoría clínica.`
  }
  if (game === 'walk') return `Pasos registrados: ${latest.totals.steps} frente a ${previous.totals.steps} en el período anterior con registros. Revisar número de intentos y amplitud articular para contextualizar la diferencia.`
  return `Intentos registrados: ${latest.count} frente a ${previous.count} en el período anterior con registros.`
}

export function progressColumns(game) {
  return [
    ['Período', g => g.key], ['Intentos', g => g.count], ['Finalizados', g => g.completed],
    ...(['memory', 'math', 'fingers'].includes(game) ? [
      ['Tareas completadas', g => `${g.correct} / ${g.requested}`],
      ['Cumplimiento', g => g.completion == null ? 'Sin datos' : formatReportNumber(g.completion, 1) + '%'],
      ['Errores', g => g.errors],
    ] : []),
    ...(game === 'memory' ? [['Pistas', g => g.totals.hints]] : []),
    ...(game === 'walk' ? [['Pasos', g => g.totals.steps]] : []),
    ['Sin seguimiento', g => formatDuration(g.totals.trackingLostSeconds)],
  ]
}

export function progressCsv(entries, game, grouping) {
  const columns = [
    ['Perfil', () => entries[0]?.profile], ['Actividad', () => activityNames[game]], ['Evolución', () => groupingNames[grouping]],
    ...progressColumns(game),
    ...(game === 'walk' ? motorFields.filter(([, key]) => key.includes('ROM')).map(([label, key]) => [`${label} media (°)`, g => g.motor[key]]) : []),
  ]
  return encodeCsv([columns.map(([label]) => label), ...aggregate(entries, grouping).map(g => columns.map(([, get]) => get(g)))])
}

// Esta instantánea se usa en pantalla y en el PDF: los filtros no se vuelven a consultar durante la descarga.
export function buildReportDocument({ entries, game, grouping, period, profileName, session, generatedAt = new Date().toISOString() }) {
  const groups = aggregate(entries, grouping)
  const totals = summarizeActivities(entries.map(e => e.activity))
  const labels = groups.map(g => grouping === 'week' ? 'Semana del ' + g.key : g.key)
  const datasets = fields => fields.map(([label, get, backgroundColor]) => ({ label, backgroundColor, data: groups.map(get) }))
  const primaryFields = game === 'walk' ? [['Pasos detectados', g => g.totals.steps, '#8C1D2C']]
    : ['memory', 'math', 'fingers'].includes(game) ? [
      ['Tareas completadas', g => g.correct, '#8C1D2C'], ['Tareas solicitadas', g => g.requested, '#D98A91'], ['Errores', g => g.errors, '#D97706'],
      ...(game === 'memory' ? [['Pistas', g => g.totals.hints, '#E3B660']] : []),
    ] : game === 'balloons' ? [['Colores correctos', g => g.correctHits, '#8C1D2C'], ['Colores incorrectos', g => g.wrongHits, '#D97706']]
      : game === 'cif' ? [['Interacciones', g => g.interactions, '#8C1D2C']]
        : game === 'romberg' ? [['Razón de oscilación media', g => g.rombergRatio, '#8C1D2C']]
          : game === 'unipodal' ? [['Sostenimiento (%)', g => g.unipodalHeldPct, '#8C1D2C']]
            : [['Descanso (s)', g => g.totals.restSeconds, '#D97706']]
  const columns = progressColumns(game)
  const selectedEntries = entries.filter(e => e.sessionId === session?.id_sesion)
  return JSON.parse(JSON.stringify({
    title: 'Seguimiento de rehabilitación', profileName: profileName || entries[0]?.profile || 'Sin nombre',
    game, activityName: activityNames[game], grouping: groupingNames[grouping], period: periodNames[period] || period,
    generatedAt: formatReportDate(generatedAt), timezone: 'America/Santiago',
    range: entries.length ? `${formatReportDate(entries[0].date)} - ${formatReportDate(entries.at(-1).date)}` : 'Sin registros',
    overview: [
      ['Sesiones', String(new Set(entries.map(e => e.sessionId)).size)], ['Intentos', String(entries.length)],
      ['Intentos finalizados', `${entries.filter(e => e.activity.status === 'FINALIZADA').length} / ${entries.length}`],
      ...(game === 'walk' ? [['Pasos detectados', String(totals.steps)]] : []),
      ['Movimiento observado', formatDuration(totals.activeSeconds)], ['Sin seguimiento', formatDuration(totals.trackingLostSeconds)],
    ],
    comparison: progressComparison(groups, game), clinicalNote, mobilityNote,
    progress: { headers: columns.map(([label]) => label), rows: groups.map(g => columns.map(([, get]) => String(get(g)))) },
    charts: {
      primary: { title: 'Evolución de la actividad', unit: game === 'romberg' ? 'Razón de oscilación' : game === 'unipodal' ? 'Sostenimiento (%)' : game === 'rest' ? 'Segundos' : 'Cantidad', data: { labels, datasets: datasets(primaryFields) } },
      mobility: { title: 'Movilidad por período', unit: 'Amplitud respecto a calibración (°)', note: mobilityNote,
        data: { labels, datasets: motorFields.filter(([, key]) => key.includes('ROM')).map(([label, key], index) => ({ label,
          backgroundColor: ['#8C1D2C', '#D98A91', '#D97706', '#6B1320', '#A62435', '#E3B660', '#7E6A6D'][index], data: groups.map(g => g.motor[key]),
        })) } },
      timing: { title: 'Tiempos de la actividad', unit: 'Segundos', data: { labels, datasets: datasets([
        ['Movimiento observado', g => Number(g.totals.activeSeconds.toFixed(1)), '#8C1D2C'], ['Descanso', g => Number(g.totals.restSeconds.toFixed(1)), '#D97706'],
        ['Quietud', g => Number(g.totals.observedIdleSeconds.toFixed(1)), '#E3B660'], ['Sin seguimiento', g => Number(g.totals.trackingLostSeconds.toFixed(1)), '#7E6A6D'],
        ['Memorización', g => Number(g.totals.memorySeconds.toFixed(1)), '#D98A91'],
      ]) } },
    },
    session: session ? { id: session.id_sesion, status: session.estado, start: formatReportDate(session.inicio), end: formatReportDate(session.fin) } : null,
    details: selectedEntries.map(({ activity: a }, index) => ({
      title: `Intento ${index + 1} - ${a.status}`, description: describeActivity(a), start: formatReportDate(a.startedAt), end: formatReportDate(a.finishedAt),
      rows: [
        ...activityMetricFields(game).map(([label, get]) => [label, typeof get(a) === 'number' ? formatReportNumber(get(a)) : get(a) || 'Sin datos']),
        ...[['Movimiento observado', 'activeSeconds'], ['Descanso', 'restSeconds'], ['Quietud', 'observedIdleSeconds'], ['Sin seguimiento', 'trackingLostSeconds']].map(([label, key]) => [label, formatDuration(a[key])]),
      ],
    })),
  }))
}
