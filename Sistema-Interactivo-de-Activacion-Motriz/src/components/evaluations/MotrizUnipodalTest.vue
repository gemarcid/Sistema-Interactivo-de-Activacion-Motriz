<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import { useCamera } from '../../composables/useCamera'
import { useProfiles } from '../../composables/useProfiles'
import { useActivityRecorder } from '../../composables/useActivityRecorder'
import { playClickTone, playSelectTone, playSuccessChime, playFanfareTune } from '../../composables/useAudio'
import MotrizCalibrationView from '../views/MotrizCalibrationView.vue'

const emit = defineEmits(['finish', 'exit', 'activity'])

const { bodyState } = useCamera()
const { isLeftHanded } = useProfiles()

const TEST_DURATION = 30
const currentStage = ref('intro') // 'intro' | 'measuring' | 'completed'
const timeLeft = ref(TEST_DURATION)
const isMeasuring = ref(false)
const testAborted = ref(false)

const baseline = reactive({ x: 0.5, y: 0.5 })
const currentSway = reactive({ x: 0, y: 0 })

const liveMetrics = reactive({
  raisedSide: 'Detectando...',
  footHeightPct: 0,
  kneeAngle: 180,
  standingKneeAngle: 180,
  footMovement: 0,
})

const results = ref(null)
const comTrajectory = ref([])

const liveCanvasRef = ref(null)
const miniCanvasRef = ref(null)
const reportCanvasRef = ref(null)

const recorder = useActivityRecorder(
  () => (isMeasuring.value ? 'exercise' : 'restSeconds'),
  [11, 12, 23, 24, 25, 26, 27, 28],
  (timing) => recordUnipodal(timing, 'INICIADA')
)

function recordUnipodal(timing, status) {
  if (!timing) return
  emit('activity', {
    ...timing,
    status,
    unipodal: results.value,
    ...(status === 'INICIADA' ? {} : { finishedAt: new Date().toISOString() }),
  })
}

let timerInterval = null
let animationFrameId = null
let activeTrajectory = []
let maxSwayX = 0
let maxSwayY = 0
let comPathLength = 0
let lastComX = 0
let lastComY = 0

// Métricas específicas de estación unipodal
let maxFootHeightPct = 0
let heightSamples = []
let minKneeAngle = 180
let maxKneeAngle = 0
let footPathLength = 0
let maxFootSway = 0
let footBaseline = null
let lastFootPt = null
let heldFrames = 0
let totalFrames = 0
let wasRaised = false
let dropCount = 0

const clinicalOutcome = computed(() => {
  if (!results.value) return ''
  const { heldPct, maxSwayX: sx, kneeRom } = results.value
  if (heldPct >= 85 && sx <= 10) {
    return `Control monopodal óptimo: mantuvo el pie elevado el ${heldPct}% del tiempo con mínima oscilación (${sx} cm) y rango articular de ${kneeRom}°.`
  }
  if (heldPct >= 55) {
    return `Equilibrio monopodal moderado: sostuvo la postura el ${heldPct}% del tiempo con rango de estiramiento/encogimiento de ${kneeRom}°.`
  }
  return `Estabilidad monopodal reducida: sostuvo el pie elevado el ${heldPct}% del tiempo. Se recomienda apoyo supervisado.`
})

function angle3(a, b, c) {
  if (!a || !b || !c) return null
  const v1x = a.x - b.x
  const v1y = a.y - b.y
  const v2x = c.x - b.x
  const v2y = c.y - b.y
  const mag1 = Math.hypot(v1x, v1y)
  const mag2 = Math.hypot(v2x, v2y)
  if (mag1 < 1e-4 || mag2 < 1e-4) return null
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (mag1 * mag2)))
  return Math.round((Math.acos(cos) * 180) / Math.PI)
}

function isVisible(pt) {
  return Boolean(pt && (pt.visibility ?? 1) > 0.35)
}

function resizeOverlayCanvas() {
  const canvas = liveCanvasRef.value
  if (!canvas) return
  canvas.width = window.innerWidth
  canvas.height = window.innerHeight
}

function resetTracking() {
  activeTrajectory = []
  maxSwayX = 0
  maxSwayY = 0
  comPathLength = 0
  lastComX = 0
  lastComY = 0
  currentSway.x = 0
  currentSway.y = 0

  maxFootHeightPct = 0
  heightSamples = []
  minKneeAngle = 180
  maxKneeAngle = 0
  footPathLength = 0
  maxFootSway = 0
  footBaseline = null
  lastFootPt = null
  heldFrames = 0
  totalFrames = 0
  wasRaised = false
  dropCount = 0

  liveMetrics.raisedSide = 'Detectando...'
  liveMetrics.footHeightPct = 0
  liveMetrics.kneeAngle = 180
  liveMetrics.standingKneeAngle = 180
  liveMetrics.footMovement = 0
}

function startTest() {
  recordUnipodal(recorder.stop(), 'CANCELADA')
  recorder.begin('unipodal')
  playSelectTone()
  if (bodyState.centerPoint) {
    baseline.x = bodyState.centerPoint.x
    baseline.y = bodyState.centerPoint.y
  } else {
    baseline.x = 0.5
    baseline.y = 0.5
  }
  resetTracking()
  currentStage.value = 'measuring'
  timeLeft.value = TEST_DURATION
  testAborted.value = false
  isMeasuring.value = true

  setTimeout(resizeOverlayCanvas, 50)

  stopTimer()
  timerInterval = setInterval(() => {
    if (timeLeft.value > 0) {
      timeLeft.value--
    } else {
      stopTimer()
      isMeasuring.value = false
      finishTest()
    }
  }, 1000)
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval)
    timerInterval = null
  }
}

function finishTest() {
  playFanfareTune()
  const avgHeight = heightSamples.length
    ? parseFloat((heightSamples.reduce((a, b) => a + b, 0) / heightSamples.length).toFixed(1))
    : 0
  const safeMinKnee = minKneeAngle <= maxKneeAngle ? minKneeAngle : 180
  const safeMaxKnee = maxKneeAngle >= safeMinKnee ? maxKneeAngle : 180
  const heldPct = totalFrames ? Math.round((heldFrames / totalFrames) * 100) : 0

  results.value = {
    heldSeconds: Math.round((heldPct / 100) * TEST_DURATION),
    heldPct,
    dropCount,
    maxFootHeightPct: parseFloat(maxFootHeightPct.toFixed(1)),
    avgFootHeightPct: avgHeight,
    minKneeAngle: safeMinKnee,
    maxKneeAngle: safeMaxKnee,
    kneeRom: Math.max(0, safeMaxKnee - safeMinKnee),
    footPathLength: parseFloat(footPathLength.toFixed(1)),
    maxFootSway: parseFloat(maxFootSway.toFixed(1)),
    maxSwayX: parseFloat(maxSwayX.toFixed(2)),
    maxSwayY: parseFloat(maxSwayY.toFixed(2)),
    comPathLength: parseFloat(comPathLength.toFixed(2)),
  }
  comTrajectory.value = [...activeTrajectory]
  currentStage.value = 'completed'
  recordUnipodal(recorder.stop(), 'FINALIZADA')

  setTimeout(() => {
    drawReportChart()
  }, 150)
}

function trackingLoop() {
  if (isMeasuring.value && bodyState.centerPoint) {
    const dx = parseFloat(((bodyState.centerPoint.x - baseline.x) * 100).toFixed(2))
    const dy = parseFloat(((bodyState.centerPoint.y - baseline.y) * 100).toFixed(2))
    currentSway.x = dx
    currentSway.y = dy

    if (Math.abs(dx) > maxSwayX) maxSwayX = Math.abs(dx)
    if (Math.abs(dy) > maxSwayY) maxSwayY = Math.abs(dy)
    if (lastComX !== 0 || lastComY !== 0) {
      comPathLength += Math.hypot(dx - lastComX, dy - lastComY)
    }
    lastComX = dx
    lastComY = dy
    activeTrajectory.push({ x: dx, y: dy })

    if (Math.abs(dx) > 34 || Math.abs(dy) > 34) {
      stopTimer()
      isMeasuring.value = false
      testAborted.value = true
    }

    const mapped = bodyState.mapped
    if (mapped && mapped.length >= 29) {
      const lHip = mapped[23]
      const rHip = mapped[24]
      const lKnee = mapped[25]
      const rKnee = mapped[26]
      const lAnkle = mapped[27]
      const rAnkle = mapped[28]

      if (isVisible(lHip) && isVisible(rHip) && isVisible(lAnkle) && isVisible(rAnkle)) {
        totalFrames++
        // En imagen, menor Y = más arriba
        const leftIsHigher = lAnkle.y < rAnkle.y
        const raisedHip = leftIsHigher ? lHip : rHip
        const raisedKnee = leftIsHigher ? lKnee : rKnee
        const raisedAnkle = leftIsHigher ? lAnkle : rAnkle
        const standHip = leftIsHigher ? rHip : lHip
        const standKnee = leftIsHigher ? rKnee : lKnee
        const standAnkle = leftIsHigher ? rAnkle : lAnkle

        liveMetrics.raisedSide = leftIsHigher ? 'Pierna Izquierda' : 'Pierna Derecha'

        const legLen = Math.max(0.12, Math.abs(standAnkle.y - standHip.y))
        const rawLift = Math.max(0, standAnkle.y - raisedAnkle.y)
        const liftPct = Math.min(100, (rawLift / legLen) * 100)
        liveMetrics.footHeightPct = parseFloat(liftPct.toFixed(1))

        if (liftPct > maxFootHeightPct) maxFootHeightPct = liftPct
        heightSamples.push(liftPct)

        const isCurrentlyRaised = liftPct >= 8
        if (isCurrentlyRaised) {
          heldFrames++
          wasRaised = true
        } else if (wasRaised) {
          dropCount++
          wasRaised = false
        }

        const rAngle = angle3(raisedHip, raisedKnee, raisedAnkle)
        if (rAngle !== null) {
          liveMetrics.kneeAngle = rAngle
          if (rAngle < minKneeAngle) minKneeAngle = rAngle
          if (rAngle > maxKneeAngle) maxKneeAngle = rAngle
        }

        const sAngle = angle3(standHip, standKnee, standAnkle)
        if (sAngle !== null) {
          liveMetrics.standingKneeAngle = sAngle
        }

        if (!footBaseline) {
          footBaseline = { x: raisedAnkle.x, y: raisedAnkle.y }
        }
        const footDistFromBase = Math.hypot(
          (raisedAnkle.x - footBaseline.x) * 100,
          (raisedAnkle.y - footBaseline.y) * 100
        )
        if (footDistFromBase > maxFootSway) maxFootSway = footDistFromBase

        if (lastFootPt) {
          footPathLength += Math.hypot(
            (raisedAnkle.x - lastFootPt.x) * 100,
            (raisedAnkle.y - lastFootPt.y) * 100
          )
        }
        lastFootPt = { x: raisedAnkle.x, y: raisedAnkle.y }
        liveMetrics.footMovement = parseFloat(footPathLength.toFixed(1))
      }
    }
  }

  drawLiveOverlay()
  drawMiniRadar()
  animationFrameId = requestAnimationFrame(trackingLoop)
}

function drawLiveOverlay() {
  const canvas = liveCanvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  ctx.clearRect(0, 0, w, h)
  if (currentStage.value !== 'measuring') return

  const mapped = bodyState.mapped
  if (mapped && mapped.length >= 29) {
    const lAnkle = mapped[27]
    const rAnkle = mapped[28]
    if (isVisible(lAnkle) && isVisible(rAnkle)) {
      const leftHigher = lAnkle.y < rAnkle.y
      const raised = leftHigher ? lAnkle : rAnkle
      const stand = leftHigher ? rAnkle : lAnkle
      const raisedKnee = leftHigher ? mapped[25] : mapped[26]
      const raisedHip = leftHigher ? mapped[23] : mapped[24]

      ctx.save()
      // Línea base horizontal a nivel del tobillo de apoyo
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)'
      ctx.lineWidth = 2
      ctx.setLineDash([8, 8])
      ctx.beginPath()
      ctx.moveTo(w * 0.25, stand.y * h)
      ctx.lineTo(w * 0.75, stand.y * h)
      ctx.stroke()

      // Línea vertical de altura del pie elevado
      ctx.strokeStyle = liveMetrics.footHeightPct >= 8 ? '#16A34A' : '#F59E0B'
      ctx.lineWidth = 4
      ctx.setLineDash([])
      ctx.beginPath()
      ctx.moveTo(raised.x * w, stand.y * h)
      ctx.lineTo(raised.x * w, raised.y * h)
      ctx.stroke()

      // Esqueleto de la pierna elevada
      if (isVisible(raisedHip) && isVisible(raisedKnee)) {
        ctx.strokeStyle = '#F59E0B'
        ctx.lineWidth = 5
        ctx.beginPath()
        ctx.moveTo(raisedHip.x * w, raisedHip.y * h)
        ctx.lineTo(raisedKnee.x * w, raisedKnee.y * h)
        ctx.lineTo(raised.x * w, raised.y * h)
        ctx.stroke()

        // Etiqueta de ángulo en rodilla
        ctx.fillStyle = '#FFFDF9'
        ctx.strokeStyle = '#8C1D2C'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(raisedKnee.x * w, raisedKnee.y * h, 8, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }

      // Punto en tobillo elevado
      ctx.fillStyle = liveMetrics.footHeightPct >= 8 ? '#16A34A' : '#F59E0B'
      ctx.beginPath()
      ctx.arc(raised.x * w, raised.y * h, 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#FFFFFF'
      ctx.lineWidth = 2.5
      ctx.stroke()
      ctx.restore()
    }
  }

  if (bodyState.centerPoint) {
    const comX = bodyState.centerPoint.x * w
    const comY = bodyState.centerPoint.y * h
    ctx.save()
    ctx.fillStyle = 'rgba(245, 158, 11, 0.25)'
    ctx.beginPath()
    ctx.arc(comX, comY, 20, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#F59E0B'
    ctx.beginPath()
    ctx.arc(comX, comY, 9, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#FFFFFF'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.restore()
  }
}

function drawMiniRadar() {
  const canvas = miniCanvasRef.value
  if (!canvas || currentStage.value !== 'measuring') return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const size = canvas.width
  const half = size / 2
  ctx.clearRect(0, 0, size, size)

  ctx.strokeStyle = 'rgba(140, 29, 44, 0.16)'
  ctx.lineWidth = 1.5
  for (const r of [25, 50, 75]) {
    ctx.beginPath()
    ctx.arc(half, half, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(half, 6)
  ctx.lineTo(half, size - 6)
  ctx.moveTo(6, half)
  ctx.lineTo(size - 6, half)
  ctx.stroke()

  if (activeTrajectory.length > 1) {
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.7)'
    ctx.lineWidth = 2
    ctx.beginPath()
    const recent = activeTrajectory.slice(-45)
    for (let i = 0; i < recent.length; i++) {
      const px = half + recent[i].x * 2.5
      const py = half + recent[i].y * 2.5
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
  }

  ctx.fillStyle = '#8C1D2C'
  ctx.beginPath()
  ctx.arc(half + currentSway.x * 2.5, half + currentSway.y * 2.5, 6, 0, Math.PI * 2)
  ctx.fill()
}

function drawReportChart() {
  const canvas = reportCanvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const size = canvas.width
  const half = size / 2
  ctx.clearRect(0, 0, size, size)

  ctx.strokeStyle = '#E8DDD0'
  ctx.lineWidth = 1.5
  for (const r of [35, 70, 105]) {
    ctx.beginPath()
    ctx.arc(half, half, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(half, 10)
  ctx.lineTo(half, size - 10)
  ctx.moveTo(10, half)
  ctx.lineTo(size - 10, half)
  ctx.stroke()

  if (comTrajectory.value.length > 1) {
    ctx.strokeStyle = '#8C1D2C'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    for (let i = 0; i < comTrajectory.value.length; i++) {
      const px = Math.max(10, Math.min(size - 10, half + comTrajectory.value[i].x * 3.5))
      const py = Math.max(10, Math.min(size - 10, half + comTrajectory.value[i].y * 3.5))
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
  }
}

function handleFinish() {
  playSuccessChime()
  emit('finish')
}

function handleExit() {
  playClickTone()
  stopTimer()
  isMeasuring.value = false
  emit('exit')
}

onMounted(() => {
  resizeOverlayCanvas()
  window.addEventListener('resize', resizeOverlayCanvas)
  animationFrameId = requestAnimationFrame(trackingLoop)
})

onBeforeUnmount(() => {
  stopTimer()
  if (animationFrameId) cancelAnimationFrame(animationFrameId)
  window.removeEventListener('resize', resizeOverlayCanvas)
})
</script>

<template>
  <div class="unipodal-container">
    <MotrizCalibrationView
      v-if="currentStage === 'intro'"
      mode="full"
      title="Estación Unipodal"
      lead-text="Equilibrio en una pierna • Mide altura del pie, estiramiento/encogimiento y estabilidad"
      button-text="COMENZAR EVALUACIÓN"
      start-status="Colócate de cuerpo completo dentro de la silueta antes de levantar un pie."
      :custom-tips="[
        { icon: '1', title: 'Eleva una pierna', text: 'Mantente apoyado en un solo pie durante 30 segundos.' },
        { icon: '2', title: 'Altura y rodilla', text: 'El sistema mide la altura del pie elevado y el ángulo de estiramiento o encogimiento.' },
        { icon: '3', title: 'Control postural', text: 'Procura mantener el cuerpo estable y evitar bajar el pie antes de tiempo.' },
      ]"
      @start-play="startTest"
      @exit="handleExit"
    />

    <template v-else-if="currentStage === 'measuring'">
      <canvas ref="liveCanvasRef" class="camera-live-overlay-canvas"></canvas>

      <div class="active-test-hud-overlay">
        <header class="hud-top-floating-bar">
          <button type="button" class="btn-motriz-secondary btn-floating-nav" @click="handleExit">
            ← Volver a Evaluaciones
          </button>

          <div class="phase-floating-pill">
            <span class="pill-dot"></span>
            <span>{{ liveMetrics.raisedSide }}</span>
          </div>

          <div class="timer-floating-badge" :class="{ 'timer-urgent': timeLeft <= 5 }">
            <span class="timer-sec-num">{{ timeLeft }}</span>
            <span class="timer-sec-unit">seg</span>
          </div>
        </header>

        <aside class="hud-side-radar-card" :class="{ 'radar-left': isLeftHanded }">
          <div class="radar-card-header">
            <span class="radar-title">Estabilidad y Pierna</span>
          </div>
          <canvas ref="miniCanvasRef" width="170" height="170" class="mini-radar-canvas"></canvas>
          <div class="radar-metrics-grid">
            <div class="radar-metric">
              <span class="m-label">Altura pie</span>
              <strong class="m-val">{{ liveMetrics.footHeightPct }}%</strong>
            </div>
            <div class="radar-metric">
              <span class="m-label">Rodilla</span>
              <strong class="m-val">{{ liveMetrics.kneeAngle }}°</strong>
            </div>
            <div class="radar-metric">
              <span class="m-label">Mov. pie</span>
              <strong class="m-val">{{ liveMetrics.footMovement }}</strong>
            </div>
            <div class="radar-metric">
              <span class="m-label">CoM X</span>
              <strong class="m-val">{{ Math.abs(currentSway.x).toFixed(1) }} cm</strong>
            </div>
          </div>
        </aside>

        <footer class="hud-bottom-guidance-bar">
          <div class="guidance-floating-pill">
            <span class="guidance-text">
              Mantén una pierna elevada • Altura actual: {{ liveMetrics.footHeightPct }}% · Rodilla: {{ liveMetrics.kneeAngle }}°
            </span>
            <div class="guidance-progress-track">
              <div
                class="guidance-progress-fill"
                :style="{ width: `${((TEST_DURATION - timeLeft) / TEST_DURATION) * 100}%` }"
              ></div>
            </div>
          </div>
        </footer>
      </div>

      <div v-if="testAborted" class="abort-modal-backdrop">
        <div class="abort-dialog">
          <h3 class="abort-title">Pérdida de Equilibrio Detectada</h3>
          <p class="abort-text">
            Se registró un desplazamiento brusco del centro de masa. Puedes repetir la prueba cuando estés listo.
          </p>
          <div class="abort-actions">
            <button type="button" class="btn-motriz-primary" @click="startTest">
              Reintentar Evaluación
            </button>
            <button type="button" class="btn-motriz-secondary" @click="handleExit">
              Cancelar y Salir
            </button>
          </div>
        </div>
      </div>
    </template>

    <div v-else-if="currentStage === 'completed'" class="eval-report-panel-wrapper">
      <div class="eval-report-panel">
        <div class="report-header">
          <div class="report-badge">Evaluación Completada</div>
          <h2 class="report-title">Resultado: Estación Unipodal</h2>
          <p class="report-subtitle">{{ clinicalOutcome }}</p>
        </div>

        <div class="report-body-grid">
          <div class="report-chart-container">
            <h3 class="chart-legend-title">Trayectoria del Centro de Masa (CoM)</h3>
            <canvas ref="reportCanvasRef" width="260" height="260" class="report-canvas"></canvas>
          </div>

          <div class="report-metrics-table">
            <div class="metric-row-card">
              <span class="card-metric-title">Tiempo con pie elevado</span>
              <div class="metric-comparison">
                <span>Sostenido: <strong>{{ results?.heldSeconds }}s / {{ TEST_DURATION }}s ({{ results?.heldPct }}%)</strong></span>
                <span>Apoyos: <strong>{{ results?.dropCount }}</strong></span>
              </div>
            </div>

            <div class="metric-row-card">
              <span class="card-metric-title">Altura del pie elevado (% pierna)</span>
              <div class="metric-comparison">
                <span>Máxima: <strong>{{ results?.maxFootHeightPct }}%</strong></span>
                <span>Promedio: <strong>{{ results?.avgFootHeightPct }}%</strong></span>
              </div>
            </div>

            <div class="metric-row-card">
              <span class="card-metric-title">Estiramiento / Encogimiento (Rodilla)</span>
              <div class="metric-comparison">
                <span>Encogida: <strong>{{ results?.minKneeAngle }}°</strong></span>
                <span>Estirada: <strong>{{ results?.maxKneeAngle }}°</strong></span>
                <span>Rango: <strong>{{ results?.kneeRom }}°</strong></span>
              </div>
            </div>

            <div class="metric-row-card">
              <span class="card-metric-title">Movimiento del pie y Oscilación CoM</span>
              <div class="metric-comparison">
                <span>Recorrido pie: <strong>{{ results?.footPathLength }} u</strong></span>
                <span>Máx pie: <strong>{{ results?.maxFootSway }} u</strong></span>
                <span>CoM X/Y: <strong>{{ results?.maxSwayX }} / {{ results?.maxSwayY }} cm</strong></span>
              </div>
            </div>
          </div>
        </div>

        <div class="report-actions">
          <button type="button" class="btn-motriz-secondary" @click="startTest">
            Repetir Evaluación
          </button>
          <button type="button" class="btn-motriz-primary" @click="handleFinish">
            Volver a Evaluaciones
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.unipodal-container {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: calc(100vh - 88px);
  background: transparent;
  display: flex;
  flex-direction: column;
}

.camera-live-overlay-canvas {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 15;
}

.active-test-hud-overlay {
  position: relative;
  z-index: 20;
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 18px 24px 24px;
  pointer-events: none;
}

.hud-top-floating-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  pointer-events: auto;
}

.btn-floating-nav {
  padding: 10px 18px;
  font-size: 0.95rem;
}

.phase-floating-pill {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  background: rgba(255, 253, 249, 0.94);
  backdrop-filter: blur(10px);
  border: 2px solid var(--motriz-red-primary);
  border-radius: 9999px;
  padding: 10px 22px;
  font-weight: 900;
  color: var(--motriz-red-primary);
  box-shadow: var(--motriz-shadow-md);
}

.pill-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #16A34A;
}

.timer-floating-badge {
  background: rgba(255, 253, 249, 0.94);
  border: 2px solid var(--motriz-card-border);
  border-radius: 20px;
  padding: 8px 18px;
  display: flex;
  align-items: baseline;
  gap: 5px;
  box-shadow: var(--motriz-shadow-md);
}

.timer-floating-badge.timer-urgent {
  border-color: #DC2626;
  color: #DC2626;
}

.timer-sec-num {
  font-size: 1.8rem;
  font-weight: 900;
  color: var(--motriz-red-primary);
}

.timer-sec-unit {
  font-size: 0.85rem;
  font-weight: 800;
  color: var(--motriz-text-muted);
}

.hud-side-radar-card {
  position: absolute;
  top: 50%;
  right: 24px;
  transform: translateY(-50%);
  width: 210px;
  background: rgba(255, 253, 249, 0.92);
  backdrop-filter: blur(12px);
  border: 2px solid var(--motriz-card-border);
  border-radius: 24px;
  padding: 14px;
  box-shadow: var(--motriz-shadow-md);
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.hud-side-radar-card.radar-left {
  right: auto;
  left: 24px;
}

.radar-title {
  font-size: 0.9rem;
  font-weight: 900;
  color: var(--motriz-red-primary);
}

.radar-metrics-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  width: 100%;
}

.radar-metric {
  background: var(--motriz-bg-warm);
  border-radius: 12px;
  padding: 6px 8px;
  text-align: center;
}

.m-label {
  display: block;
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--motriz-text-muted);
}

.m-val {
  font-size: 0.92rem;
  font-weight: 900;
  color: var(--motriz-text-main);
}

.hud-bottom-guidance-bar {
  display: flex;
  justify-content: center;
  pointer-events: auto;
}

.guidance-floating-pill {
  background: rgba(255, 253, 249, 0.94);
  backdrop-filter: blur(12px);
  border: 2px solid var(--motriz-card-border);
  border-radius: 22px;
  padding: 12px 24px;
  min-width: min(560px, 90vw);
  text-align: center;
  box-shadow: var(--motriz-shadow-md);
}

.guidance-text {
  display: block;
  font-weight: 800;
  color: var(--motriz-text-main);
  margin-bottom: 8px;
}

.guidance-progress-track {
  width: 100%;
  height: 8px;
  background: #EDE4D8;
  border-radius: 9999px;
  overflow: hidden;
}

.guidance-progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--motriz-red-primary), var(--motriz-gold));
  transition: width 0.4s ease;
}

.abort-modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(30, 15, 18, 0.55);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 60;
}

.abort-dialog {
  background: var(--motriz-bg-card);
  border: 3px solid var(--motriz-card-border);
  border-radius: 28px;
  padding: 28px;
  max-width: 440px;
  text-align: center;
  box-shadow: var(--motriz-shadow-lg);
}

.abort-title {
  margin: 0 0 10px;
  color: var(--motriz-red-primary);
}

.abort-text {
  color: var(--motriz-text-muted);
  margin-bottom: 20px;
}

.abort-actions {
  display: flex;
  gap: 12px;
  justify-content: center;
  flex-wrap: wrap;
}

.eval-report-panel-wrapper {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.eval-report-panel {
  background: rgba(255, 253, 249, 0.96);
  backdrop-filter: blur(14px);
  border: 3px solid var(--motriz-card-border);
  border-radius: 32px;
  padding: 28px 32px;
  max-width: 960px;
  width: 100%;
  box-shadow: var(--motriz-shadow-lg);
}

.report-header {
  text-align: center;
  margin-bottom: 24px;
}

.report-badge {
  display: inline-block;
  background: #DCFCE7;
  color: #166534;
  font-size: 0.8rem;
  font-weight: 800;
  padding: 4px 14px;
  border-radius: 9999px;
  margin-bottom: 8px;
}

.report-title {
  margin: 0 0 6px;
  font-size: 1.9rem;
  font-weight: 900;
  color: var(--motriz-red-primary);
}

.report-subtitle {
  margin: 0;
  color: var(--motriz-text-muted);
  font-weight: 600;
}

.report-body-grid {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 24px;
  align-items: center;
  margin-bottom: 24px;
}

.report-chart-container {
  background: var(--motriz-bg-warm);
  border: 2px solid var(--motriz-card-border);
  border-radius: 22px;
  padding: 16px;
  text-align: center;
}

.chart-legend-title {
  margin: 0 0 10px;
  font-size: 0.95rem;
  color: var(--motriz-red-primary);
}

.report-metrics-table {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.metric-row-card {
  background: var(--motriz-bg-warm);
  border: 1.5px solid var(--motriz-card-border);
  border-radius: 16px;
  padding: 12px 16px;
}

.card-metric-title {
  display: block;
  font-size: 0.86rem;
  font-weight: 800;
  color: var(--motriz-red-primary);
  margin-bottom: 4px;
}

.metric-comparison {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
  font-size: 0.95rem;
  color: var(--motriz-text-main);
}

.report-actions {
  display: flex;
  justify-content: center;
  gap: 16px;
  flex-wrap: wrap;
}

@media (max-width: 820px) {
  .report-body-grid {
    grid-template-columns: 1fr;
  }
}
</style>
