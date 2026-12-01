<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import { useCamera } from '../../composables/useCamera'
import { useProfiles } from '../../composables/useProfiles'
import { playClickTone, playSelectTone, playSuccessChime, playFanfareTune, playPopTone } from '../../composables/useAudio'
import MotrizCalibrationView from '../views/MotrizCalibrationView.vue'

import { useActivityRecorder } from '../../composables/useActivityRecorder'
const recorder = useActivityRecorder(() => isMeasuring.value ? 'exercise' : 'restSeconds', [11, 12, 23, 24], timing => recordBalance(timing, 'INICIADA'))
function recordBalance(timing, status) {
  if (timing) emit('activity', { ...timing, status, phase1: phase1Results.value, phase2: phase2Results.value, rombergRatio: rombergRatio.value, ...(status === 'INICIADA' ? {} : { finishedAt: new Date().toISOString() }) })
}
onBeforeUnmount(() => recordBalance(recorder.stop(), 'CANCELADA'))
const emit = defineEmits(['finish', 'exit', 'activity'])

const { bodyDetected, bodyState } = useCamera()
const { activeProfile, isLeftHanded } = useProfiles()

const currentStage = ref('intro')

const TEST_DURATION = 30

const timeLeft = ref(TEST_DURATION)
const isMeasuring = ref(false)
const testAborted = ref(false)

const baseline = reactive({ x: 0.5, y: 0.5 })
const currentSway = reactive({ x: 0, y: 0 })

const phase1Results = ref(null)
const phase2Results = ref(null)

const phase1Trajectory = ref([])
const phase2Trajectory = ref([])

const liveCanvasRef = ref(null)
const miniCanvasRef = ref(null)
const reportCanvasRef = ref(null)

let timerInterval = null
let animationFrameId = null
let activeTrajectory = []
let maxSwayX = 0
let maxSwayY = 0
let pathLength = 0
let lastX = 0
let lastY = 0
let pulseRingRadius = 0

const rombergRatio = computed(() => {
  if (!phase1Results.value || !phase2Results.value) return 1
  const p1 = Math.max(0.1, phase1Results.value.maxSwayX + phase1Results.value.maxSwayY)
  const p2 = Math.max(0.1, phase2Results.value.maxSwayX + phase2Results.value.maxSwayY)
  return parseFloat((p2 / p1).toFixed(2))
})

const clinicalOutcome = computed(() => {
  if (!phase1Results.value || !phase2Results.value) return ''
  const ratio = rombergRatio.value
  if (ratio <= 1.4) {
    return 'Romberg Negativo: Control postural normal. Oscilación mínima con oclusión visual.'
  }
  if (ratio <= 2.2) {
    return 'Romberg Leve: Dependencia visual moderada. Aumento admisible del balanceo.'
  }
  return 'Romberg Aumentado: Dependencia somatosensorial o vestibular disminuida.'
})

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

function resizeOverlayCanvas() {
  const canvas = liveCanvasRef.value
  if (!canvas) return
  canvas.width = window.innerWidth
  canvas.height = window.innerHeight
}

function trackingLoop() {
  if (isMeasuring.value && bodyState.centerPoint) {
    const cx = bodyState.centerPoint.x
    const cy = bodyState.centerPoint.y

    const dx = parseFloat(((cx - baseline.x) * 100).toFixed(2))
    const dy = parseFloat(((cy - baseline.y) * 100).toFixed(2))

    currentSway.x = dx
    currentSway.y = dy

    if (Math.abs(dx) > maxSwayX) maxSwayX = Math.abs(dx)
    if (Math.abs(dy) > maxSwayY) maxSwayY = Math.abs(dy)

    if (lastX !== 0 || lastY !== 0) {
      pathLength += Math.hypot(dx - lastX, dy - lastY)
    }
    lastX = dx
    lastY = dy

    activeTrajectory.push({ x: dx, y: dy })

    if (Math.abs(dx) > 30 || Math.abs(dy) > 32) {
      handleExcessiveSway()
    }
  }

  drawLiveScreenOverlay()
  drawMiniRadar()

  animationFrameId = requestAnimationFrame(trackingLoop)
}

function handleExcessiveSway() {
  stopTimer()
  isMeasuring.value = false
  testAborted.value = true
}

function startPhase1() {
  recordBalance(recorder.stop(), 'CANCELADA')
  recorder.begin('romberg')
  playSelectTone()
  calibrateBaseline()
  resetPhaseTracking()
  currentStage.value = 'phase1'
  timeLeft.value = TEST_DURATION
  testAborted.value = false
  isMeasuring.value = true

  setTimeout(resizeOverlayCanvas, 50)

  startTimer(() => {
    finishPhase1()
  })
}

function startPhase2() {
  playSelectTone()
  calibrateBaseline()
  resetPhaseTracking()
  currentStage.value = 'phase2'
  timeLeft.value = TEST_DURATION
  testAborted.value = false
  isMeasuring.value = true

  setTimeout(resizeOverlayCanvas, 50)

  startTimer(() => {
    finishPhase2()
  })
}

function calibrateBaseline() {
  if (bodyState.centerPoint) {
    baseline.x = bodyState.centerPoint.x
    baseline.y = bodyState.centerPoint.y
  } else {
    baseline.x = 0.5
    baseline.y = 0.5
  }
}

function resetPhaseTracking() {
  activeTrajectory = []
  maxSwayX = 0
  maxSwayY = 0
  pathLength = 0
  lastX = 0
  lastY = 0
  currentSway.x = 0
  currentSway.y = 0
  pulseRingRadius = 0
}

function startTimer(onComplete) {
  stopTimer()
  timerInterval = setInterval(() => {
    if (timeLeft.value > 0) {
      timeLeft.value--
      if (currentStage.value === 'phase2' && timeLeft.value > 0 && timeLeft.value % 10 === 0) {
        playPopTone()
        pulseRingRadius = 20
      }
    } else {
      stopTimer()
      isMeasuring.value = false
      onComplete()
    }
  }, 1000)
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval)
    timerInterval = null
  }
}

function finishPhase1() {
  playSuccessChime()
  phase1Results.value = {
    maxSwayX: parseFloat(maxSwayX.toFixed(2)),
    maxSwayY: parseFloat(maxSwayY.toFixed(2)),
    pathLength: parseFloat(pathLength.toFixed(2)),
  }
  phase1Trajectory.value = [...activeTrajectory]
  currentStage.value = 'phase2_intro'
}

function finishPhase2() {
  playFanfareTune()
  phase2Results.value = {
    maxSwayX: parseFloat(maxSwayX.toFixed(2)),
    maxSwayY: parseFloat(maxSwayY.toFixed(2)),
    pathLength: parseFloat(pathLength.toFixed(2)),
  }
  phase2Trajectory.value = [...activeTrajectory]
  currentStage.value = 'completed'

  recordBalance(recorder.stop(), 'FINALIZADA')

  setTimeout(() => {
    drawReportChart()
  }, 150)
}

function retryCurrentPhase() {
  playClickTone()
  if (currentStage.value === 'phase1') {
    startPhase1()
  } else {
    startPhase2()
  }
}

function drawLiveScreenOverlay() {
  const canvas = liveCanvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const w = canvas.width
  const h = canvas.height
  ctx.clearRect(0, 0, w, h)

  if (currentStage.value !== 'phase1' && currentStage.value !== 'phase2') return

  const gazeX = w * 0.5
  const gazeY = h * 0.28

  if (currentStage.value === 'phase1') {
    ctx.save()
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.45)'
    ctx.lineWidth = 2
    ctx.setLineDash([8, 6])
    ctx.beginPath()
    ctx.arc(gazeX, gazeY, 44, 0, Math.PI * 2)
    ctx.stroke()

    ctx.strokeStyle = '#D97706'
    ctx.lineWidth = 3
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.arc(gazeX, gazeY, 20, 0, Math.PI * 2)
    ctx.moveTo(gazeX - 28, gazeY)
    ctx.lineTo(gazeX + 28, gazeY)
    ctx.moveTo(gazeX, gazeY - 28)
    ctx.lineTo(gazeX, gazeY + 28)
    ctx.stroke()

    ctx.fillStyle = '#D97706'
    ctx.beginPath()
    ctx.arc(gazeX, gazeY, 6, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#FFFFFF'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.restore()
  }

  if (currentStage.value === 'phase2' && pulseRingRadius > 0) {
    ctx.save()
    ctx.strokeStyle = `rgba(140, 29, 44, ${Math.max(0, 1 - pulseRingRadius / 160)})`
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(gazeX, gazeY, pulseRingRadius, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    pulseRingRadius += 4
    if (pulseRingRadius > 160) pulseRingRadius = 0
  }

  if (bodyState.centerPoint) {
    const comX = bodyState.centerPoint.x * w
    const comY = bodyState.centerPoint.y * h

    ctx.save()
    ctx.fillStyle = 'rgba(245, 158, 11, 0.25)'
    ctx.beginPath()
    ctx.arc(comX, comY, 22, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#F59E0B'
    ctx.beginPath()
    ctx.arc(comX, comY, 10, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#FFFFFF'
    ctx.lineWidth = 2.5
    ctx.stroke()

    ctx.font = 'bold 12px sans-serif'
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)'
    ctx.fillRect(comX - 44, comY - 28, 88, 20)
    ctx.fillStyle = '#F59E0B'
    ctx.textAlign = 'center'
    ctx.fillText('Centro de Masa', comX, comY - 14)
    ctx.restore()
  }
}

function drawMiniRadar() {
  const canvas = miniCanvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const w = canvas.width
  const h = canvas.height
  const cx = w / 2
  const cy = h / 2

  ctx.clearRect(0, 0, w, h)

  ctx.strokeStyle = 'rgba(140, 29, 44, 0.2)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(cx, cy, 24, 0, Math.PI * 2)
  ctx.arc(cx, cy, 52, 0, Math.PI * 2)
  ctx.arc(cx, cy, 80, 0, Math.PI * 2)
  ctx.moveTo(cx, 10)
  ctx.lineTo(cx, h - 10)
  ctx.moveTo(10, cy)
  ctx.lineTo(w - 10, cy)
  ctx.stroke()

  if (activeTrajectory.length > 1) {
    ctx.strokeStyle = currentStage.value === 'phase1' ? '#2563EB' : '#8C1D2C'
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()

    const scale = 3.6
    for (let i = 0; i < activeTrajectory.length; i++) {
      const px = cx + activeTrajectory[i].x * scale
      const py = cy + activeTrajectory[i].y * scale
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
  }

  const curPx = cx + currentSway.x * 3.6
  const curPy = cy + currentSway.y * 3.6
  ctx.beginPath()
  ctx.arc(curPx, curPy, 5, 0, Math.PI * 2)
  ctx.fillStyle = '#D97706'
  ctx.fill()
  ctx.strokeStyle = '#FFFFFF'
  ctx.lineWidth = 1.5
  ctx.stroke()
}

function drawReportChart() {
  const canvas = reportCanvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const w = canvas.width
  const h = canvas.height
  const cx = w / 2
  const cy = h / 2

  ctx.clearRect(0, 0, w, h)

  ctx.strokeStyle = '#E2D2C1'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(cx, cy, 35, 0, Math.PI * 2)
  ctx.arc(cx, cy, 75, 0, Math.PI * 2)
  ctx.arc(cx, cy, 115, 0, Math.PI * 2)
  ctx.moveTo(cx, 15)
  ctx.lineTo(cx, h - 15)
  ctx.moveTo(15, cy)
  ctx.lineTo(w - 15, cy)
  ctx.stroke()

  const scale = 4.8

  if (phase1Trajectory.value.length > 1) {
    ctx.strokeStyle = '#2563EB'
    ctx.lineWidth = 2.2
    ctx.beginPath()
    for (let i = 0; i < phase1Trajectory.value.length; i++) {
      const px = cx + phase1Trajectory.value[i].x * scale
      const py = cy + phase1Trajectory.value[i].y * scale
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
  }

  if (phase2Trajectory.value.length > 1) {
    ctx.strokeStyle = '#8C1D2C'
    ctx.lineWidth = 2.2
    ctx.beginPath()
    for (let i = 0; i < phase2Trajectory.value.length; i++) {
      const px = cx + phase2Trajectory.value[i].x * scale
      const py = cy + phase2Trajectory.value[i].y * scale
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
  }
}

function handleExit() {
  playClickTone()
  stopTimer()
  emit('exit')
}

function handleFinish() {
  playSelectTone()
  emit('finish')
}
</script>

<template>
  <div class="romberg-stage">
    <MotrizCalibrationView
      v-if="currentStage === 'intro'"
      mode="upper-body"
      title="Prueba de Romberg"
      lead-text="Equilibrio estático • Mantén postura erguida frente a la cámara"
      button-text="COMENZAR PRUEBA"
      start-status="Colócate dentro de la silueta. La prueba medirá la oscilación de tu Centro de Masa en dos fases de 30 segundos."
      :custom-tips="[
        { icon: '1', title: 'Fase 1: Ojos Abiertos', text: '30 segundos mirando el punto fijo central en pantalla.' },
        { icon: '2', title: 'Fase 2: Ojos Cerrados', text: '30 segundos con ojos cerrados guiado por señales de audio.' },
        { icon: '3', title: 'Postura Estable', text: 'Pies juntos y brazos a los lados manteniendo el equilibrio.' },
      ]"
      @start-play="startPhase1"
      @exit="handleExit"
    />

    <template v-else-if="currentStage === 'phase1' || currentStage === 'phase2'">
      <canvas ref="liveCanvasRef" class="camera-live-overlay-canvas"></canvas>

      <div class="active-test-hud-overlay">
        <header class="hud-top-floating-bar">
          <button type="button" class="btn-motriz-secondary btn-floating-nav" @click="handleExit">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <line x1="19" y1="12" x2="5" y2="12"></line>
              <polyline points="12 19 5 12 12 5"></polyline>
            </svg>
            <span>Volver a Evaluaciones</span>
          </button>

          <div
            class="phase-floating-pill"
            :class="{ 'pill-phase-1': currentStage === 'phase1', 'pill-phase-2': currentStage === 'phase2' }"
          >
            <span class="pill-dot"></span>
            <span>
              {{ currentStage === 'phase1' ? 'FASE 1: OJOS ABIERTOS' : 'FASE 2: OJOS CERRADOS' }}
            </span>
          </div>

          <div class="timer-floating-badge" :class="{ 'timer-urgent': timeLeft <= 5 }">
            <span class="timer-sec-num">{{ timeLeft }}</span>
            <span class="timer-sec-unit">seg</span>
          </div>
        </header>

        <aside class="hud-side-radar-card" :class="{ 'radar-left': isLeftHanded }">
          <div class="radar-card-header">
            <span class="radar-title">Oscilación CoM</span>
          </div>
          <canvas ref="miniCanvasRef" width="180" height="180" class="mini-radar-canvas"></canvas>
          <div class="radar-metrics-row">
            <div class="radar-metric">
              <span class="m-label">Eje X</span>
              <strong class="m-val">{{ Math.abs(currentSway.x).toFixed(1) }} cm</strong>
            </div>
            <div class="radar-metric">
              <span class="m-label">Eje Y</span>
              <strong class="m-val">{{ Math.abs(currentSway.y).toFixed(1) }} cm</strong>
            </div>
          </div>
        </aside>

        <footer class="hud-bottom-guidance-bar">
          <div class="guidance-floating-pill">
            <span class="guidance-text">
              {{
                currentStage === 'phase1'
                  ? 'Fija la mirada en el centro de la diana y mantén los pies juntos'
                  : 'Mantén los ojos cerrados. Escucharás una señal acústica periódica'
              }}
            </span>
            <div class="guidance-progress-track">
              <div
                class="guidance-progress-fill"
                :class="{ 'fill-phase-2': currentStage === 'phase2' }"
                :style="{ width: `${((TEST_DURATION - timeLeft) / TEST_DURATION) * 100}%` }"
              ></div>
            </div>
          </div>
        </footer>
      </div>

      <div v-if="testAborted" class="abort-modal-backdrop">
        <div class="abort-dialog">
          <h3 class="abort-title">Movimiento Excesivo Registrado</h3>
          <p class="abort-text">
            Se detectó una alteración postural súbita. Puedes intentarlo de nuevo manteniendo los brazos a los lados.
          </p>
          <div class="abort-actions">
            <button
              type="button"
              class="btn-motriz-primary"
              @click="retryCurrentPhase"
            >
              Reintentar Fase {{ currentStage === 'phase1' ? '1' : '2' }}
            </button>
            <button type="button" class="btn-motriz-secondary" @click="handleExit">
              Cancelar y Salir
            </button>
          </div>
        </div>
      </div>
    </template>

    <div v-else-if="currentStage === 'phase2_intro'" class="phase2-transition-overlay">
      <div class="transition-glass-card">
        <div class="success-check-badge">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </div>
        <h2 class="transition-title">Fase 1 Completada con Éxito</h2>
        <p class="transition-text">
          Ahora procederemos con la <strong>Fase 2 (Ojos Cerrados)</strong>. Cierra suavemente los ojos una vez que presiones el botón. El sistema emitirá sonidos periódicos para orientarte.
        </p>

        <div class="transition-stat-pill">
          <span>Fase 1 registrada con balanceo lateral de {{ phase1Results?.maxSwayX }} cm</span>
        </div>

        <div class="transition-actions">
          <button
            type="button"
            class="btn-motriz-primary btn-start-phase"
            @click="startPhase2"
          >
            Comenzar Fase 2 (Ojos Cerrados)
          </button>
          <button type="button" class="btn-motriz-secondary" @click="handleExit">
            Salir
          </button>
        </div>
      </div>
    </div>

    <div v-else-if="currentStage === 'completed'" class="eval-report-panel-wrapper">
      <div class="eval-report-panel">
        <div class="report-header">
          <div class="report-badge">Evaluación Completada</div>
          <h2 class="report-title">Resultado de la Prueba de Romberg</h2>
          <p class="report-subtitle">{{ clinicalOutcome }}</p>
        </div>

        <div class="report-body-grid">
          <div class="report-chart-container">
            <h3 class="chart-legend-title">Estatocinesigrama Comparativo (CoM)</h3>
            <canvas ref="reportCanvasRef" width="280" height="280" class="report-canvas"></canvas>
            <div class="chart-legend-row">
              <div class="legend-chip">
                <span class="legend-color-p1"></span>
                <span>Ojos Abiertos</span>
              </div>
              <div class="legend-chip">
                <span class="legend-color-p2"></span>
                <span>Ojos Cerrados</span>
              </div>
            </div>
          </div>

          <div class="report-metrics-table">
            <div class="metric-row-card">
              <span class="card-metric-title">Oscilación Máxima Lateral (X)</span>
              <div class="metric-comparison">
                <span>Abiertos: <strong>{{ phase1Results?.maxSwayX }} cm</strong></span>
                <span>Cerrados: <strong>{{ phase2Results?.maxSwayX }} cm</strong></span>
              </div>
            </div>

            <div class="metric-row-card">
              <span class="card-metric-title">Oscilación Anteroposterior (Y)</span>
              <div class="metric-comparison">
                <span>Abiertos: <strong>{{ phase1Results?.maxSwayY }} cm</strong></span>
                <span>Cerrados: <strong>{{ phase2Results?.maxSwayY }} cm</strong></span>
              </div>
            </div>

            <div class="metric-row-card metric-row-highlight">
              <span class="card-metric-title">Cociente de Romberg</span>
              <strong class="highlight-val">{{ rombergRatio }}</strong>
              <span class="highlight-desc">Relación de área de oscilación entre ambas fases</span>
            </div>
          </div>
        </div>

        <div class="report-actions-row">
          <button type="button" class="btn-motriz-primary btn-finish-eval" @click="handleFinish">
            Volver al Menú de Evaluaciones
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.romberg-stage {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: calc(100vh - 88px);
  background: transparent;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-sizing: border-box;
}

.camera-live-overlay-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 2;
}

.active-test-hud-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 24px;
  pointer-events: none;
  z-index: 10;
  box-sizing: border-box;
}

.hud-top-floating-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  pointer-events: auto;
}

.btn-floating-nav {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 18px;
  font-size: 0.95rem;
  font-weight: 700;
  border-radius: 9999px;
  background: rgba(255, 253, 249, 0.92);
  backdrop-filter: blur(10px);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08);
}

.phase-floating-pill {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 10px 22px;
  border-radius: 9999px;
  font-size: 0.95rem;
  font-weight: 800;
  backdrop-filter: blur(12px);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.1);
}

.pill-phase-1 {
  background: rgba(219, 234, 254, 0.92);
  color: #1E40AF;
  border: 2px solid #93C5FD;
}

.pill-phase-2 {
  background: rgba(254, 226, 226, 0.92);
  color: #991B1B;
  border: 2px solid #FCA5A5;
}

.pill-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: currentColor;
}

.timer-floating-badge {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 68px;
  height: 68px;
  background: rgba(255, 253, 249, 0.94);
  backdrop-filter: blur(12px);
  border: 3px solid var(--motriz-card-border);
  border-radius: 20px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.1);
}

.timer-sec-num {
  font-size: 1.85rem;
  font-weight: 900;
  line-height: 1;
  color: var(--motriz-red-primary);
}

.timer-sec-unit {
  font-size: 0.72rem;
  font-weight: 800;
  color: var(--motriz-text-muted);
  text-transform: uppercase;
}

.timer-urgent .timer-sec-num {
  color: #DC2626;
  animation: pulse-urgent 1s infinite;
}

@keyframes pulse-urgent {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.15); }
}

.hud-side-radar-card {
  position: absolute;
  top: 100px;
  right: 24px;
  width: 204px;
  background: rgba(255, 253, 249, 0.9);
  backdrop-filter: blur(12px);
  border: 2.5px solid var(--motriz-card-border);
  border-radius: 22px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  align-items: center;
  pointer-events: auto;
  box-shadow: 0 8px 24px rgba(70, 30, 20, 0.12);
}

.hud-side-radar-card.radar-left {
  right: auto;
  left: 24px;
}

.radar-card-header {
  margin-bottom: 8px;
}

.radar-title {
  font-size: 0.82rem;
  font-weight: 800;
  color: var(--motriz-red-primary);
  text-transform: uppercase;
}

.mini-radar-canvas {
  width: 176px;
  height: 176px;
  background: #FFFFFF;
  border: 1px solid var(--motriz-card-border);
  border-radius: 14px;
}

.radar-metrics-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  width: 100%;
  margin-top: 10px;
}

.radar-metric {
  background: #FFFFFF;
  border: 1px solid #E5E7EB;
  border-radius: 10px;
  padding: 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.m-label {
  font-size: 0.68rem;
  color: var(--motriz-text-muted);
  font-weight: 700;
}

.m-val {
  font-size: 0.95rem;
  color: var(--motriz-text-main);
  font-weight: 800;
}

.hud-bottom-guidance-bar {
  display: flex;
  justify-content: center;
  pointer-events: auto;
}

.guidance-floating-pill {
  background: rgba(255, 253, 249, 0.94);
  backdrop-filter: blur(14px);
  border: 2.5px solid var(--motriz-card-border);
  border-radius: 24px;
  padding: 12px 28px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  max-width: 580px;
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.1);
}

.guidance-text {
  font-size: 1.05rem;
  font-weight: 800;
  color: var(--motriz-text-main);
  text-align: center;
}

.guidance-progress-track {
  width: 100%;
  height: 8px;
  border-radius: 9999px;
  background: #E5E7EB;
  overflow: hidden;
}

.guidance-progress-fill {
  height: 100%;
  background: #2563EB;
  transition: width 0.3s linear;
}

.fill-phase-2 {
  background: #8C1D2C;
}

.phase2-transition-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 20;
  background: rgba(0, 0, 0, 0.2);
  backdrop-filter: blur(4px);
  padding: 24px;
}

.transition-glass-card {
  max-width: 540px;
  background: rgba(255, 253, 249, 0.96);
  backdrop-filter: blur(16px);
  border: 3px solid var(--motriz-card-border);
  border-radius: 28px;
  padding: 36px 32px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.2);
}

.success-check-badge {
  width: 68px;
  height: 68px;
  border-radius: 50%;
  background: #DCFCE7;
  color: #16A34A;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 16px;
}

.transition-title {
  margin: 0 0 12px;
  font-size: 1.7rem;
  font-weight: 900;
  color: var(--motriz-red-primary);
}

.transition-text {
  margin: 0 0 18px;
  font-size: 1.05rem;
  line-height: 1.5;
  color: var(--motriz-text-muted);
}

.transition-stat-pill {
  background: #F0FDF4;
  border: 1px solid #86EFAC;
  color: #166534;
  padding: 8px 16px;
  border-radius: 9999px;
  font-size: 0.92rem;
  font-weight: 700;
  margin-bottom: 24px;
}

.transition-actions {
  display: flex;
  gap: 14px;
  justify-content: center;
}

.btn-start-phase {
  padding: 12px 30px;
  font-size: 1.05rem;
  font-weight: 800;
  border-radius: 9999px;
}

.eval-report-panel-wrapper {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 20;
  background: rgba(0, 0, 0, 0.25);
  backdrop-filter: blur(6px);
  padding: 24px;
  overflow-y: auto;
}

.eval-report-panel {
  max-width: 820px;
  width: 100%;
  background: rgba(255, 253, 249, 0.96);
  backdrop-filter: blur(18px);
  border: 3px solid var(--motriz-card-border);
  border-radius: 28px;
  padding: 32px 28px;
  display: flex;
  flex-direction: column;
  align-items: center;
  box-shadow: 0 16px 44px rgba(0, 0, 0, 0.2);
}

.report-header {
  text-align: center;
  margin-bottom: 24px;
}

.report-badge {
  display: inline-block;
  padding: 4px 14px;
  background: #DCFCE7;
  color: #166534;
  font-size: 0.85rem;
  font-weight: 800;
  border-radius: 9999px;
  margin-bottom: 10px;
}

.report-title {
  margin: 0 0 8px 0;
  font-size: 1.85rem;
  font-weight: 900;
  color: var(--motriz-red-primary);
}

.report-subtitle {
  margin: 0;
  font-size: 1rem;
  color: var(--motriz-text-muted);
  max-width: 600px;
}

.report-body-grid {
  display: grid;
  grid-template-columns: 300px 1fr;
  gap: 24px;
  width: 100%;
  margin-bottom: 28px;
}

.report-chart-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  background: #FFFFFF;
  border: 2px solid var(--motriz-card-border);
  border-radius: 20px;
  padding: 16px;
}

.chart-legend-title {
  margin: 0 0 10px 0;
  font-size: 0.88rem;
  font-weight: 800;
  color: var(--motriz-text-main);
  text-align: center;
}

.report-canvas {
  width: 250px;
  height: 250px;
  border-radius: 14px;
  background: #FFFDF9;
  border: 1px solid var(--motriz-card-border);
}

.chart-legend-row {
  display: flex;
  gap: 16px;
  margin-top: 10px;
}

.legend-chip {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.82rem;
  font-weight: 700;
}

.legend-color-p1 {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #2563EB;
}

.legend-color-p2 {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #8C1D2C;
}

.report-metrics-table {
  display: flex;
  flex-direction: column;
  gap: 12px;
  justify-content: center;
}

.metric-row-card {
  background: #FFFFFF;
  border: 1px solid #E5E7EB;
  border-radius: 14px;
  padding: 12px 16px;
}

.card-metric-title {
  display: block;
  font-size: 0.82rem;
  color: var(--motriz-text-muted);
  font-weight: 700;
  margin-bottom: 4px;
}

.metric-comparison {
  display: flex;
  justify-content: space-between;
  font-size: 0.95rem;
  color: var(--motriz-text-main);
}

.metric-row-highlight {
  background: #FEF3C7;
  border-color: #FCD34D;
  text-align: center;
  padding: 14px;
}

.highlight-val {
  display: block;
  font-size: 2.1rem;
  color: #B45309;
  font-weight: 900;
  line-height: 1.1;
  margin: 4px 0;
}

.highlight-desc {
  font-size: 0.78rem;
  color: #92400E;
  font-weight: 600;
}

.btn-finish-eval {
  padding: 12px 32px;
  font-size: 1.05rem;
  font-weight: 800;
  border-radius: 9999px;
}

.abort-modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  pointer-events: auto;
}

.abort-dialog {
  background: rgba(255, 253, 249, 0.96);
  backdrop-filter: blur(14px);
  border: 3px solid var(--motriz-card-border);
  border-radius: 24px;
  padding: 28px;
  max-width: 480px;
  text-align: center;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.2);
}

.abort-title {
  margin: 0 0 10px 0;
  font-size: 1.4rem;
  color: var(--motriz-red-primary);
  font-weight: 900;
}

.abort-text {
  font-size: 0.95rem;
  line-height: 1.5;
  color: var(--motriz-text-muted);
  margin-bottom: 20px;
}

.abort-actions {
  display: flex;
  gap: 12px;
  justify-content: center;
}
</style>