<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { playClickTone, playFanfareTune, playSuccessChime } from '../../composables/useAudio'
import { useActivityRecorder } from '../../composables/useActivityRecorder'

const props = defineProps({
  handDetected: {
    type: Boolean,
    default: false,
  },
  totalFingers: {
    type: Number,
    default: 0,
  },
  drawHands: {
    type: Function,
    required: true,
  },
})

const emit = defineEmits(['finish', 'exit', 'activity'])

const TOTAL_ROUNDS = 5
const HOLD_MS = 1050

const currentRound = ref(1)
const solved = ref(0)
const score = ref(0)
const targetNumber = ref(3)
const holdProgress = ref(0)
const roundSuccess = ref(false)
const feedback = ref('Muestra con tus dedos el número indicado')

const recorder = useActivityRecorder(
  () => 'exercise',
  [15, 16, 19, 20],
  (timing) => recordFingers(timing, 'INICIADA')
)

function recordFingers(timing, status) {
  if (!timing) return
  emit('activity', {
    ...timing,
    status,
    solved: solved.value,
    totalRounds: TOTAL_ROUNDS,
    score: score.value,
    ...(status === 'INICIADA' ? {} : { finishedAt: new Date().toISOString() }),
  })
}

const canvasRef = ref(null)

let rafId = null
let matchStartTime = 0
let roundTimeout = null
let lastTarget = 0

const isMatching = computed(() =>
  !roundSuccess.value && props.handDetected && props.totalFingers === targetNumber.value
)

function pickTarget(roundNum) {
  const min = roundNum <= 3 ? 1 : 2
  const max = roundNum <= 3 ? 5 : 10
  let next = min
  for (let i = 0; i < 10; i++) {
    next = Math.floor(Math.random() * (max - min + 1)) + min
    if (next !== lastTarget) break
  }
  lastTarget = next
  return next
}

function setupRound(roundNum) {
  currentRound.value = roundNum
  targetNumber.value = pickTarget(roundNum)
  holdProgress.value = 0
  roundSuccess.value = false
  matchStartTime = 0
  feedback.value = targetNumber.value <= 5
    ? `Levanta ${targetNumber.value} ${targetNumber.value === 1 ? 'dedo' : 'dedos'} frente a la cámara`
    : `Usa ambas manos para mostrar ${targetNumber.value} dedos`
}

function resizeCanvas() {
  if (!canvasRef.value) return
  canvasRef.value.width = window.innerWidth
  canvasRef.value.height = window.innerHeight
}

function loop(now) {
  const canvas = canvasRef.value
  if (canvas) {
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    props.drawHands(ctx, canvas.width, canvas.height, isMatching.value || roundSuccess.value)
  }

  if (!roundSuccess.value) {
    if (props.handDetected && props.totalFingers === targetNumber.value) {
      if (!matchStartTime) matchStartTime = now
      const elapsed = now - matchStartTime
      holdProgress.value = Math.min(100, Math.round((elapsed / HOLD_MS) * 100))

      if (elapsed >= HOLD_MS) {
        roundSuccess.value = true
        solved.value += 1
        score.value += 100
        feedback.value = `¡Excelente! Mostraste ${targetNumber.value} ${targetNumber.value === 1 ? 'dedo' : 'dedos'}`
        playSuccessChime()

        roundTimeout = setTimeout(() => {
          if (currentRound.value < TOTAL_ROUNDS) {
            setupRound(currentRound.value + 1)
          } else {
            recordFingers(recorder.stop(), 'FINALIZADA')
            playFanfareTune()
            emit('finish', { score: score.value, rounds: TOTAL_ROUNDS })
          }
        }, 1400)
      }
    } else {
      matchStartTime = 0
      holdProgress.value = Math.max(0, holdProgress.value - 6)
    }
  }

  rafId = requestAnimationFrame(loop)
}

function handleExit() {
  playClickTone()
  emit('exit')
}

onMounted(() => {
  recorder.begin('fingers')
  setupRound(1)
  resizeCanvas()
  window.addEventListener('resize', resizeCanvas)
  rafId = requestAnimationFrame(loop)
})

onBeforeUnmount(() => {
  recordFingers(recorder.stop(), 'CANCELADA')
  if (rafId) cancelAnimationFrame(rafId)
  if (roundTimeout) clearTimeout(roundTimeout)
  window.removeEventListener('resize', resizeCanvas)
})
</script>

<template>
  <div class="finger-game-stage">
    <canvas ref="canvasRef" class="finger-overlay-canvas"></canvas>

    <!-- HUD superior -->
    <div class="finger-hud-top">
      <div class="hud-pill">
        <span class="hud-label">Ronda</span>
        <strong class="hud-value">{{ currentRound }} / {{ TOTAL_ROUNDS }}</strong>
      </div>

      <div class="hud-feedback-pill" :class="{ 'is-success': roundSuccess, 'is-matching': isMatching }">
        {{ feedback }}
      </div>

      <div class="hud-pill-group">
        <div class="hud-pill">
          <span class="hud-label">Puntos</span>
          <strong class="hud-value">{{ score }}</strong>
        </div>
        <button type="button" class="btn-motriz-secondary btn-exit-game" @click="handleExit">
          Salir
        </button>
      </div>
    </div>

    <!-- Tarjeta objetivo central-superior -->
    <div class="target-card-wrap">
      <div class="target-card" :class="{ 'is-success': roundSuccess, 'is-matching': isMatching }">
        <span class="target-caption">Haz este número con tus dedos</span>
        <div class="target-number">{{ targetNumber }}</div>

        <div class="target-dots" aria-hidden="true">
          <span
            v-for="n in targetNumber"
            :key="n"
            class="target-dot"
            :class="{ 'is-lit': handDetected && n <= totalFingers }"
          />
        </div>

        <div class="hold-bar-track">
          <div class="hold-bar-fill" :style="{ width: `${holdProgress}%` }"></div>
        </div>
      </div>
    </div>

    <!-- Indicador inferior de dedos detectados -->
    <div class="finger-hud-bottom">
      <div class="detected-pill" :class="{ 'is-active': handDetected, 'is-match': isMatching }">
        <span class="detected-dot"></span>
        <span>
          {{
            handDetected
              ? `Dedos detectados: ${totalFingers}`
              : 'Muestra tu mano frente a la cámara'
          }}
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.finger-game-stage {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: calc(100vh - 88px);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 20px 28px 28px;
  box-sizing: border-box;
  overflow: hidden;
  background: transparent;
}

.finger-overlay-canvas {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 12;
}

.finger-hud-top {
  position: relative;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.hud-pill-group {
  display: flex;
  align-items: center;
  gap: 12px;
}

.hud-pill {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  background: rgba(255, 253, 249, 0.94);
  backdrop-filter: blur(10px);
  border: 2px solid var(--motriz-card-border);
  border-radius: 9999px;
  padding: 8px 18px;
  box-shadow: var(--motriz-shadow-sm);
}

.hud-label {
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--motriz-text-muted);
}

.hud-value {
  font-size: 1.2rem;
  font-weight: 900;
  color: var(--motriz-red-primary);
}

.hud-feedback-pill {
  background: rgba(255, 253, 249, 0.94);
  backdrop-filter: blur(12px);
  border: 2px solid var(--motriz-card-border);
  border-radius: 9999px;
  padding: 10px 26px;
  font-size: 1.05rem;
  font-weight: 800;
  color: var(--motriz-text-main);
  box-shadow: var(--motriz-shadow-md);
  transition: all 0.25s ease;
}

.hud-feedback-pill.is-matching {
  border-color: var(--motriz-gold);
  background: #FEF3C7;
}

.hud-feedback-pill.is-success {
  border-color: #16A34A;
  background: #DCFCE7;
  color: #166534;
}

.btn-exit-game {
  padding: 9px 20px;
  font-size: 0.95rem;
}

.target-card-wrap {
  position: relative;
  z-index: 20;
  display: flex;
  justify-content: center;
  margin-top: 8px;
}

.target-card {
  background: rgba(255, 253, 249, 0.94);
  backdrop-filter: blur(14px);
  border: 3px solid var(--motriz-card-border);
  border-radius: 28px;
  padding: 18px 34px 20px;
  min-width: 280px;
  max-width: 380px;
  text-align: center;
  box-shadow: var(--motriz-shadow-lg);
  transition: all 0.25s ease;
}

.target-card.is-matching {
  border-color: var(--motriz-gold);
  transform: scale(1.03);
}

.target-card.is-success {
  border-color: #16A34A;
  box-shadow: 0 14px 36px rgba(22, 163, 74, 0.28);
}

.target-caption {
  display: block;
  font-size: 0.92rem;
  font-weight: 800;
  color: var(--motriz-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.target-number {
  font-size: 4.5rem;
  font-weight: 900;
  line-height: 1.05;
  color: var(--motriz-red-primary);
  margin: 4px 0 8px;
}

.target-dots {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}

.target-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #E8DDD0;
  border: 2px solid #D5C5B4;
  transition: all 0.2s ease;
}

.target-dot.is-lit {
  background: #16A34A;
  border-color: #15803D;
  transform: scale(1.15);
}

.hold-bar-track {
  width: 100%;
  height: 10px;
  background: #EDE4D8;
  border-radius: 9999px;
  overflow: hidden;
}

.hold-bar-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--motriz-gold), #16A34A);
  border-radius: 9999px;
  transition: width 0.08s linear;
}

.finger-hud-bottom {
  position: relative;
  z-index: 20;
  display: flex;
  justify-content: center;
}

.detected-pill {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  background: rgba(255, 253, 249, 0.94);
  backdrop-filter: blur(10px);
  border: 2px solid var(--motriz-card-border);
  border-radius: 9999px;
  padding: 10px 24px;
  font-size: 1.1rem;
  font-weight: 800;
  color: var(--motriz-text-main);
  box-shadow: var(--motriz-shadow-md);
}

.detected-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #F59E0B;
}

.detected-pill.is-active .detected-dot {
  background: #16A34A;
  box-shadow: 0 0 10px #16A34A;
}

.detected-pill.is-match {
  border-color: #16A34A;
  color: #166534;
}
</style>
