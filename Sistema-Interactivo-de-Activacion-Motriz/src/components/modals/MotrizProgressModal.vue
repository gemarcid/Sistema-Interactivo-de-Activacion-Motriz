<script setup>
import { computed, ref, watch } from 'vue'
import { Bar } from 'vue-chartjs'
import { Chart as ChartJS, BarElement, CategoryScale, LinearScale, Tooltip, Legend } from 'chart.js'
import { useSessionReports } from '../../composables/useSessionReports'
import { useProfiles } from '../../composables/useProfiles'
import { requestReport } from '../../services/sessionReports'
import { activityNames, activityEntries, asDate, dayKey, formatReportDate, describeActivity, motorFields } from '../../game/activityProgress'
import { summarizeActivities, formatDuration } from '../../game/sessionReport'
import { buildReportDocument, clinicalNote, mobilityNote } from '../../game/reportDocument'
import { movements } from '../../game/moveRemember/round'

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend)
const emit = defineEmits(['close'])
const { activeProfile, ensureProfileSaved } = useProfiles()
const { retrySave } = useSessionReports()
const period = ref('30')
const game = ref('walk')
const grouping = ref('day')
const rows = ref([])
const loading = ref(false)
const error = ref('')
const selectedId = ref(null)
const movementLabels = new Map(movements.map(({ id, label }) => [id, label]))
let requestId = 0

async function refresh() {
  const currentRequest = ++requestId
  loading.value = true
  error.value = ''
  rows.value = []
  const profile = activeProfile.value
  try {
    if (!profile) throw new Error('Selecciona un perfil para consultar sus reportes.')
    await retrySave()
    const id = await ensureProfileSaved(profile)
    const data = await requestReport('listar', { id_perfil: id })
    if (currentRequest !== requestId) return
    rows.value = data
    selectedId.value = data.some(row => row.id_sesion === selectedId.value) ? selectedId.value : data[0]?.id_sesion ?? null
  } catch (failure) {
    if (currentRequest === requestId) error.value = failure.message
  } finally {
    if (currentRequest === requestId) loading.value = false
  }
}

watch(() => activeProfile.value?.id, refresh, { immediate: true })
const entries = computed(() => activityEntries(rows.value, game.value, period.value))
const visibleRows = computed(() => rows.value.filter(row => entries.value.some(e => e.sessionId === row.id_sesion)))
watch(visibleRows, items => {
  if (!items.some(row => row.id_sesion === selectedId.value)) selectedId.value = items[0]?.id_sesion ?? null
})
const selected = computed(() => visibleRows.value.find(row => row.id_sesion === selectedId.value) || visibleRows.value[0])
const report = computed(() => selected.value?.report)
const selectedActivities = computed(() => entries.value.filter(e => e.sessionId === selected.value?.id_sesion).map(e => e.activity))
const totals = computed(() => summarizeActivities(entries.value.map(e => e.activity)))
const completed = computed(() => entries.value.filter(e => e.activity.status === 'FINALIZADA').length)
const dateLabel = value => asDate(value).toLocaleString('es-CL', { timeZone: 'America/Santiago' })
const exportModel = computed(() => buildReportDocument({
  entries: entries.value, game: game.value, grouping: grouping.value, period: period.value,
  profileName: activeProfile.value?.name, session: selected.value,
}))
const comparison = computed(() => exportModel.value.comparison)
const chartData = computed(() => exportModel.value.charts.primary.data)
const mobilityData = computed(() => exportModel.value.charts.mobility.data)
const timeData = computed(() => exportModel.value.charts.timing.data)
const exportingPdf = ref(false)
const exportError = ref('')
const options = { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }
const mobilityOptions = { ...options, scales: { y: { beginAtZero: true, title: { display: true, text: 'Promedio de amplitud máxima por intento (°)' } } } }
const timeOptions = { ...options, scales: { y: { beginAtZero: true, title: { display: true, text: 'Segundos' } } } }
function downloadFile(bytes, type, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
async function downloadPdf() {
  if (exportingPdf.value) return
  exportingPdf.value = true
  exportError.value = ''
  const snapshot = JSON.parse(JSON.stringify(exportModel.value))
  snapshot.generatedAt = formatReportDate(new Date().toISOString())
  const filename = `reporte-${game.value}-${grouping.value}-sesion-${selected.value?.id_sesion}-${dayKey(new Date().toISOString())}.pdf`
  try {
    const { createReportPdf } = await import('../../services/reportPdf')
    const bytes = await createReportPdf(snapshot)
    downloadFile(bytes, 'application/pdf', filename)
  } catch (failure) {
    exportError.value = 'No se pudo generar el PDF. Inténtalo nuevamente.'
    console.error('Error al exportar el reporte PDF:', failure)
  } finally {
    exportingPdf.value = false
  }
}
</script>

<template>
  <div class="motriz-modal-overlay reports-overlay" @click.self="emit('close')">
    <section class="motriz-card reports-card" role="dialog" aria-modal="true" aria-labelledby="reports-title">
      <header class="reports-header">
        <div>
          <h2 id="reports-title">Seguimiento de rehabilitación</h2>
          <p>{{ activeProfile?.name }}</p>
        </div>
        <button type="button" class="btn-motriz-secondary" @click="emit('close')">Cerrar</button>
      </header>
      <div class="reports-filters">
        <label>Actividad a revisar
          <select v-model="game"><option v-for="(name, id) in activityNames" :key="id" :value="id">{{ name }}</option></select>
        </label>
        <label>Evolución
          <select v-model="grouping"><option value="day">Diaria</option><option value="week">Semanal</option><option value="month">Mensual</option></select>
        </label>
        <label>Período
          <select v-model="period">
            <option value="1">Hoy</option>
            <option value="7">Últimos 7 días</option>
            <option value="30">Últimos 30 días</option>
            <option value="365">Últimos 365 días</option>
            <option value="all">Todo el historial</option>
          </select>
        </label>
        <button type="button" class="btn-motriz-secondary" :disabled="loading" @click="refresh">Actualizar</button>
        <button type="button" class="btn-motriz-primary" :disabled="loading || !!error || !entries.length || exportingPdf" @click="downloadPdf">{{ exportingPdf ? 'Generando PDF…' : 'Descargar PDF' }}</button>
      </div>
      <p v-if="exportError" role="alert">{{ exportError }}</p>
      <p v-if="loading" role="status">Guardando datos pendientes y cargando sesiones…</p>
      <p v-else-if="error" role="alert">{{ error }}</p>
      <p v-else-if="!visibleRows.length" role="status">No hay registros de {{ activityNames[game] }} en el período seleccionado.</p>
      <template v-else>
        <h3>{{ activityNames[game] }} · Evolución {{ { day: 'diaria', week: 'semanal', month: 'mensual' }[grouping] }}</h3>
        <dl class="reports-totals">
          <div><dt>Sesiones</dt><dd>{{ visibleRows.length }}</dd></div>
          <div><dt>Intentos</dt><dd>{{ entries.length }}</dd></div>
          <div><dt>Intentos finalizados</dt><dd>{{ completed }} / {{ entries.length }}</dd></div>
          <div v-if="game === 'walk'"><dt>Pasos detectados</dt><dd>{{ totals.steps }}</dd></div>
          <div><dt>Movimiento observado</dt><dd>{{ formatDuration(totals.activeSeconds) }}</dd></div>
          <div><dt>Sin seguimiento</dt><dd>{{ formatDuration(totals.trackingLostSeconds) }}</dd></div>
        </dl>
        <aside class="clinical-summary">
          <h4>Lectura para el profesional</h4>
          <p>{{ comparison }}</p>
          <p class="report-note">{{ clinicalNote }}</p>
        </aside>
        <div class="report-chart"><Bar :data="chartData" :options="options" aria-label="Evolución de la actividad seleccionada" /></div>
        <template v-if="game === 'walk'">
          <h3>Movilidad por período</h3>
          <p class="report-note">{{ mobilityNote }}</p>
          <div class="report-chart"><Bar :data="mobilityData" :options="mobilityOptions" aria-label="Evolución de amplitud articular" /></div>
        </template>
        <div class="progress-table">
          <table>
            <caption>Avance por período · hora de Chile · semanas desde el lunes</caption>
            <thead><tr><th v-for="header in exportModel.progress.headers" :key="header">{{ header }}</th></tr></thead>
            <tbody><tr v-for="(row, index) in exportModel.progress.rows" :key="index"><td v-for="(value, cell) in row" :key="cell">{{ value }}</td></tr></tbody>
          </table>
        </div>
        <details class="report-timing">
          <summary>Tiempos de la actividad (información complementaria)</summary>
          <div class="report-chart"><Bar :data="timeData" :options="timeOptions" aria-label="Tiempos por período" /></div>
        </details>
        <label class="session-picker">Sesión
          <select v-model="selectedId">
            <option v-for="row in visibleRows" :key="row.id_sesion" :value="row.id_sesion">
              #{{ row.id_sesion }} · {{ dateLabel(row.inicio) }} · {{ row.estado }}
            </option>
          </select>
        </label>
        <p v-if="!report">Esta sesión anterior no contiene un reporte detallado compatible.</p>
        <template v-else>
          <h3>Sesión #{{ selected.id_sesion }} · {{ selected.estado }}</h3>
          <p>{{ report.profile?.nombre }} · {{ dateLabel(selected.inicio) }}<span v-if="selected.fin"> — {{ dateLabel(selected.fin) }}</span></p>
          <p class="report-note">La amplitud se expresa respecto a la calibración de cada intento. Las medidas de torso y centro corporal son estimaciones de la cámara.</p>
          <p v-if="!selectedActivities.length">Todavía no se han registrado actividades.</p>
          <article v-for="(activity, index) in selectedActivities" :key="activity.id" class="activity-report">
            <h4>{{ index + 1 }}. {{ activityNames[activity.game] }} · {{ activity.status }}</h4>
            <p>{{ describeActivity(activity) }}</p>
            <dl v-if="activity.game !== 'walk'" class="activity-times">
              <div><dt>Activo</dt><dd>{{ formatDuration(activity.activeSeconds) }}</dd></div>
              <div><dt>Descanso</dt><dd>{{ formatDuration(activity.restSeconds) }}</dd></div>
              <div><dt>Quietud</dt><dd>{{ formatDuration(activity.observedIdleSeconds) }}</dd></div>
              <div><dt>Sin seguimiento</dt><dd>{{ formatDuration(activity.trackingLostSeconds) }}</dd></div>
              <div v-if="activity.game === 'memory'"><dt>Memorización</dt><dd>{{ formatDuration(activity.memorySeconds) }}</dd></div>
            </dl>
            <template v-if="activity.game === 'walk'">
              <p v-if="!activity.measuredFrames">Sin muestras corporales válidas para evaluar el movimiento.</p>
              <dl v-else class="motor-metrics">
                <div v-for="[label, key, unit] in motorFields" :key="key"><dt>{{ label }}</dt><dd>{{ activity[key] == null ? 'Sin datos' : Math.round(activity[key] * 10) / 10 + ' ' + unit }}</dd></div>
              </dl>
              <details>
                <summary>Tiempos de registro y cadencia (información complementaria)</summary>
                <p>Movimiento observado: {{ formatDuration(activity.activeSeconds) }} · Quietud: {{ formatDuration(activity.observedIdleSeconds) }} · Sin seguimiento: {{ formatDuration(activity.trackingLostSeconds) }}</p>
                <p v-if="activity.measuredFrames && activity.cadence != null">Cadencia: {{ activity.cadence }} pasos/min</p>
              </details>
            </template>
            <p v-if="activity.game === 'balloons'">{{ activity.correctHits || 0 }} colores correctos · {{ activity.wrongHits || 0 }} colores incorrectos · {{ activity.score || 0 }} puntos</p>
            <p v-if="activity.game === 'cif'">{{ activity.interactions || 0 }} interacciones · {{ activity.score || 0 }} puntos</p>
            <template v-if="activity.game === 'romberg'">
              <p>Razón de oscilación: {{ activity.phase1 && activity.phase2 ? activity.rombergRatio : 'Sin ambas fases' }}</p>
              <dl class="motor-metrics"><div v-for="(phase, key) in { 'Ojos abiertos': activity.phase1, 'Ojos cerrados': activity.phase2 }" :key="key"><dt>{{ key }}</dt><dd>{{ phase ? `Oscilación X: ${phase.maxSwayX} · Y: ${phase.maxSwayY} · Trayectoria: ${phase.pathLength} (unidades de imagen × 100)` : 'Sin datos' }}</dd></div></dl>
            </template>
            <template v-if="activity.game === 'unipodal' && activity.unipodal">
              <p>Sostenido: {{ activity.unipodal.heldSeconds }}s ({{ activity.unipodal.heldPct }}%) · Apoyos: {{ activity.unipodal.dropCount }}</p>
              <dl class="motor-metrics">
                <div><dt>Altura pie elevado</dt><dd>Máx {{ activity.unipodal.maxFootHeightPct }}% · Prom {{ activity.unipodal.avgFootHeightPct }}%</dd></div>
                <div><dt>Rodilla (encogida / estirada)</dt><dd>{{ activity.unipodal.minKneeAngle }}° – {{ activity.unipodal.maxKneeAngle }}° (ROM {{ activity.unipodal.kneeRom }}°)</dd></div>
                <div><dt>Movimiento pie y CoM</dt><dd>Pie: {{ activity.unipodal.footPathLength }} · CoM X/Y: {{ activity.unipodal.maxSwayX }} / {{ activity.unipodal.maxSwayY }} cm</dd></div>
              </dl>
            </template>
            <p v-if="activity.game === 'fingers'">{{ activity.solved || 0 }} / {{ activity.totalRounds || 5 }} números acertados · Puntaje: {{ activity.score || 0 }}</p>
            <p v-if="activity.game === 'math'">{{ activity.solved || 0 }} / {{ activity.totalRounds }} ecuaciones resueltas · {{ activity.solutionErrors || 0 }} soluciones incorrectas · Puntaje: {{ activity.score || 0 }}</p>
            <template v-if="activity.game === 'memory'">
              <p>{{ activity.correct }} / {{ activity.requested }} posturas completadas · {{ activity.orderErrors }} errores de orden · {{ activity.hints }} pistas</p>
              <p>Secuencia solicitada</p>
              <ol><li v-for="(movement, step) in activity.sequence" :key="step">{{ movementLabels.get(movement) || movement }}</li></ol>
              <details>
                <summary>Movimientos reconocidos ({{ (activity.attempts || []).length }})</summary>
                <ol><li v-for="(attempt, attemptIndex) in activity.attempts" :key="attemptIndex">
                  {{ movementLabels.get(attempt.movement) || attempt.movement }} · Postura {{ attempt.position + 1 }} · {{ attempt.correct ? 'Correcto' : 'Error de orden' }}
                </li></ol>
              </details>
            </template>
          </article>
        </template>
      </template>
    </section>
  </div>
</template>

<style scoped>
.reports-card { min-width: 0; box-sizing: border-box; overflow-wrap: anywhere; width: min(1100px, 100%); max-height: calc(100dvh - 32px); padding: clamp(16px, 3vw, 30px); overflow: auto; }
.reports-header, .reports-filters { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
.reports-header h2, h3, h4 { margin: 0 0 8px; color: var(--motriz-red-primary); }
.reports-header p { margin: 0; }
.reports-card button { padding: 8px 18px; font-size: 1rem; min-height: 44px; }
.reports-card label { display: grid; min-width: 0; gap: 6px; font-weight: 700; }
.reports-card select { width: 100%; min-height: 44px; min-width: 0; max-width: 100%; padding: 8px; font: inherit; color: inherit; background: #fffdf9; border: 2px solid var(--motriz-card-border); border-radius: 10px; }
.reports-totals, .activity-times { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; }
.reports-totals > div { background: var(--motriz-bg-warm); padding: 12px; border-radius: 12px; }
dd { margin: 0; font-weight: 800; color: var(--motriz-red-primary); }
.reports-totals dd { font-size: 1.5rem; }
.report-chart { position: relative; min-width: 0; width: 100%; height: 260px; margin: 12px 0 24px; }
.report-note { color: var(--motriz-text-muted); font-size: 0.95rem; line-height: 1.45; }
.clinical-summary { background: var(--motriz-bg-warm); border-left: 4px solid var(--motriz-red-primary); padding: 16px; border-radius: 12px; margin: 16px 0; }
.progress-table { overflow-x: auto; margin: 20px 0; }
table { width: 100%; border-collapse: collapse; text-align: left; }
caption { text-align: left; color: var(--motriz-text-muted); margin-bottom: 10px; }
th, td { padding: 12px; border-bottom: 1px solid var(--motriz-card-border); }
thead { background: var(--motriz-bg-cream); color: var(--motriz-red-dark); }
button:disabled { opacity: .55; cursor: default; }
.session-picker { margin: 16px 0; }
.activity-report { border: 2px solid var(--motriz-card-border); border-radius: 16px; padding: 16px; margin: 12px 0; }
.motor-metrics { display: grid; gap: 6px; }
.motor-metrics > div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; border-bottom: 1px solid var(--motriz-card-border); padding: 4px 0; }
.activity-report li { padding: 3px 0; }
@media (max-width: 600px) {
  .reports-overlay { padding: 8px; }
  .reports-card { max-height: calc(100dvh - 16px); }
  .reports-card h2 { font-size: 1.5rem; }
}
</style>
