<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useProfiles } from '../../composables/useProfiles'
import { useHandDetection } from '../../composables/useHandDetection'
import { playClickTone, playSelectTone, playSuccessChime } from '../../composables/useAudio'
import { formatDuration } from '../../game/sessionReport'
import MotrizFingerCountGame from '../games/MotrizFingerCountGame.vue'

const emit = defineEmits(['finish', 'exit', 'activity'])

const { isLeftHanded, isRightHanded } = useProfiles()
const {
  isLoading,
  detectorError,
  handDetected,
  totalFingers,
  start,
  stop,
  drawHands,
} = useHandDetection()

const phase = ref('calibration')
const canvasRef = ref(null)
const gameStartedAt = ref(0)

let animId = null
let hasChimed = false

const isCalibrated = computed(() => handDetected.value && totalFingers.value >= 1)

const calibrationFeedback = computed(() => {
  if (isLoading.value) return 'Cargando detector de manos y dedos…'
  if (detectorError.value) return detectorError.value
  if (isCalibrated.value) {
    return `¡Manos calibradas! Dedos visibles: ${totalFingers.value}. Puedes comenzar.`
  }
  if (handDetected.value) {
    return 'Mano detectada. Abre tus dedos frente a la cámara.'
  }
  return 'Muestra una o ambas manos abiertas dentro de la guía.'
})

function resizeCanvas() {
  if (!canvasRef.value) return
  canvasRef.value.width = window.innerWidth
  canvasRef.value.height = window.innerHeight
}

function drawSingleHandSilhouette(ctx, cx, cy, scale, mirrorX = 1) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(mirrorX * scale, scale)

  // Palma + 5 dedos estilizados en contorno discontinuo
  ctx.beginPath()
  // Base de la muñeca izquierda -> pulgar
  ctx.moveTo(-48, 85)
  ctx.lineTo(-56, 30)
  // Pulgar
  ctx.quadraticCurveTo(-92, 10, -104, -18)
  ctx.arc(-96, -24, 11, Math.PI * 0.9, Math.PI * 1.95, false)
  ctx.lineTo(-68, 2)
  // Índice
  ctx.lineTo(-62, -98)
  ctx.arc(-48, -98, 14, Math.PI, 0, false)
  ctx.lineTo(-34, -22)
  // Medio
  ctx.lineTo(-26, -122)
  ctx.arc(-11, -122, 15, Math.PI, 0, false)
  ctx.lineTo(4, -24)
  // Anular
  ctx.lineTo(14, -108)
  ctx.arc(28, -108, 14, Math.PI, 0, false)
  ctx.lineTo(42, -16)
  // Meñique
  ctx.lineTo(52, -76)
  ctx.arc(64, -76, 12, Math.PI, 0, false)
  ctx.lineTo(74, 24)
  // Borde externo de la palma -> muñeca derecha
  ctx.quadraticCurveTo(72, 68, 48, 85)
  ctx.closePath()
  ctx.stroke()

  ctx.restore()
}

function renderCalibrationLoop() {
  if (phase.value !== 'calibration') return

  const canvas = canvasRef.value
  if (canvas) {
    const ctx = canvas.getContext('2d')
    const w = canvas.width
    const h = canvas.height
    ctx.clearRect(0, 0, w, h)

    if (isCalibrated.value && !hasChimed) {
      hasChimed = true
      playSuccessChime()
    } else if (!isCalibrated.value) {
      hasChimed = false
    }

    ctx.save()
    ctx.strokeStyle = isCalibrated.value
      ? 'rgba(34, 197, 94, 0.95)'
      : handDetected.value
        ? 'rgba(245, 158, 11, 0.9)'
        : 'rgba(255, 255, 255, 0.85)'
    ctx.lineWidth = 4
    ctx.setLineDash([12, 10])
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    if (isCalibrated.value) {
      ctx.shadowColor = 'rgba(34, 197, 94, 0.5)'
      ctx.shadowBlur = 16
    }

    const scale = Math.min(w, h) / 680
    const offset = Math.min(145, w * 0.14)
    const centerY = h * 0.54
    drawSingleHandSilhouette(ctx, w * 0.5 - offset, centerY, scale, 1)
    drawSingleHandSilhouette(ctx, w * 0.5 + offset, centerY, scale, -1)
    ctx.restore()

    drawHands(ctx, w, h, isCalibrated.value)
  }

  animId = requestAnimationFrame(renderCalibrationLoop)
}

function handleStartPlay() {
  playSelectTone()
  if (animId) {
    cancelAnimationFrame(animId)
    animId = null
  }
  gameStartedAt.value = Date.now()
  phase.value = 'playing'
}

function handleGameFinish(data) {
  const rounds = data?.rounds || 5
  const elapsedSeconds = gameStartedAt.value
    ? Math.max(1, Math.round((Date.now() - gameStartedAt.value) / 1000))
    : 0
  emit('finish', {
    activityName: 'Cuenta con los Dedos',
    score: data?.score ?? rounds * 100,
    scoreLabel: 'Puntaje obtenido',
    hits: rounds,
    requested: rounds,
    hitsLabel: 'Números acertados',
    timeSpent: formatDuration(elapsedSeconds),
    stars: 3,
  })
}

function handleExit() {
  playClickTone()
  emit('exit')
}

onMounted(async () => {
  resizeCanvas()
  window.addEventListener('resize', resizeCanvas)
  await start()
  animId = requestAnimationFrame(renderCalibrationLoop)
})

onBeforeUnmount(() => {
  if (animId) cancelAnimationFrame(animId)
  window.removeEventListener('resize', resizeCanvas)
  stop()
})
</script>

<template>
  <div class="finger-view-container">
    <div
      v-if="phase === 'calibration'"
      class="calibration-container"
      :class="{ 'cal-left-handed': isLeftHanded, 'cal-right-handed': isRightHanded }"
    >
      <canvas ref="canvasRef" class="silhouette-canvas"></canvas>

      <div class="top-status-overlay">
        <div
          class="alignment-pill"
          :class="{ 'is-aligned': isCalibrated, 'is-detected': handDetected && !isCalibrated }"
        >
          <span class="status-dot"></span>
          <span class="status-msg">{{ calibrationFeedback }}</span>
        </div>
      </div>

      <aside
        class="prep-dock-card"
        :class="{ 'dock-left': isLeftHanded, 'dock-right': isRightHanded }"
      >
        <div class="prep-header-row">
          <h1 class="prep-title">Cuenta con los Dedos</h1>
          <button type="button" class="btn-motriz-secondary btn-mini-back" @click="handleExit">
            ← Volver
          </button>
        </div>

        <p class="prep-lead">Calibración de manos y dedos frente a la cámara</p>

        <div class="prep-actions-top">
          <button
            type="button"
            class="btn-motriz-primary btn-start-game"
            @click="handleStartPlay"
          >
            COMENZAR JUEGO
          </button>
          <span class="ready-status-text">
            {{ isCalibrated ? 'Manos listas. ¡Puedes comenzar!' : 'Ubica tus manos abiertas frente a la cámara.' }}
          </span>
        </div>

        <div class="prep-tips-list">
          <div class="tip-row">
            <span class="tip-icon">🖐️</span>
            <div class="tip-info">
              <strong>Manos visibles</strong>
              <p>Coloca tus manos frente a la cámara con buena iluminación y los dedos separados.</p>
            </div>
          </div>
          <div class="tip-row">
            <span class="tip-icon">🔢</span>
            <div class="tip-info">
              <strong>Forma el número</strong>
              <p>Aparecerá un número del 1 al 10. Levanta esa cantidad de dedos y mantenla un instante.</p>
            </div>
          </div>
          <div class="tip-row">
            <span class="tip-icon">👐</span>
            <div class="tip-info">
              <strong>Una o dos manos</strong>
              <p>Para números del 1 al 5 basta una mano; del 6 al 10 usa ambas manos.</p>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <MotrizFingerCountGame
      v-else
      :hand-detected="handDetected"
      :total-fingers="totalFingers"
      :draw-hands="drawHands"
      @activity="emit('activity', $event)"
      @finish="handleGameFinish"
      @exit="handleExit"
    />
  </div>
</template>

<style scoped>
.finger-view-container {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: calc(100vh - 88px);
  background: transparent;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.calibration-container {
  position: relative;
  width: 100%;
  height: calc(100vh - 88px);
  overflow: hidden;
  pointer-events: none;
}

.silhouette-canvas {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 12;
  pointer-events: none;
}

.top-status-overlay {
  position: absolute;
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 25;
  pointer-events: auto;
}

.alignment-pill {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  background: rgba(255, 253, 249, 0.94);
  backdrop-filter: blur(12px);
  border: 2px solid var(--motriz-card-border);
  border-radius: 9999px;
  padding: 10px 24px;
  box-shadow: var(--motriz-shadow-md);
}

.alignment-pill.is-aligned {
  border-color: #16A34A;
}

.alignment-pill.is-detected {
  border-color: var(--motriz-gold);
}

.status-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #9CA3AF;
}

.alignment-pill.is-detected .status-dot {
  background: #F59E0B;
}

.alignment-pill.is-aligned .status-dot {
  background: #16A34A;
  box-shadow: 0 0 10px #16A34A;
}

.status-msg {
  font-size: 1rem;
  font-weight: 800;
  color: var(--motriz-text-main);
  white-space: nowrap;
}

.prep-dock-card {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: min(390px, calc(100% - 40px));
  background: rgba(255, 253, 249, 0.94);
  backdrop-filter: blur(14px);
  border: 3px solid var(--motriz-card-border);
  border-radius: 28px;
  padding: 24px;
  box-shadow: var(--motriz-shadow-lg);
  z-index: 25;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dock-left {
  left: 28px;
}

.dock-right {
  right: 28px;
}

.prep-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.prep-title {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 900;
  color: var(--motriz-red-primary);
}

.btn-mini-back {
  padding: 7px 14px;
  font-size: 0.9rem;
}

.prep-lead {
  margin: 0;
  font-size: 0.96rem;
  font-weight: 700;
  color: var(--motriz-text-muted);
}

.prep-actions-top {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.btn-start-game {
  width: 100%;
  padding: 14px 24px;
  font-size: 1.15rem;
}

.ready-status-text {
  text-align: center;
  font-size: 0.86rem;
  font-weight: 700;
  color: var(--motriz-text-muted);
}

.prep-tips-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tip-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  background: var(--motriz-bg-warm);
  border-radius: 16px;
  padding: 10px 12px;
}

.tip-icon {
  font-size: 1.5rem;
  line-height: 1;
}

.tip-info strong {
  display: block;
  font-size: 0.92rem;
  color: var(--motriz-text-main);
}

.tip-info p {
  margin: 2px 0 0;
  font-size: 0.82rem;
  color: var(--motriz-text-muted);
  line-height: 1.35;
}
</style>
