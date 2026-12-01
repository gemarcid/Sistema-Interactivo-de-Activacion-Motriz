<script setup>
import { nextTick, ref, watch } from 'vue'
import { playClickTone, playSelectTone } from '../../composables/useAudio'
import BalloonOriginalCIF from '../games/balloons/BalloonOriginalCIF.vue'
import BalloonColorGame from '../games/balloons/BalloonColorGame.vue'
import MotrizWalkTestView from './MotrizWalkTestView.vue'
import MotrizMoveRememberView from './MotrizMoveRememberView.vue'
import MotrizMathOrderView from './MotrizMathOrderView.vue'
import MotrizCalibrationView from './MotrizCalibrationView.vue'
import MotrizCompletedView from './MotrizCompletedView.vue'
import MotrizMovementIcon from '../games/MotrizMovementIcon.vue'
import { movements } from '../../game/moveRemember/round'

import { useSessionReports } from '../../composables/useSessionReports'
const reports = useSessionReports()
const sessionError = ref('')
const starting = ref(false)

const emit = defineEmits(['back', 'subgame-active', 'activity', 'view-progress'])
const memoryIcon = movements.find(({ id }) => id === 'both-arms-up')

const activeTab = ref('hub')
const balloonsCalibrated = ref(false)
const unachCalibrated = ref(false)
const completedResults = ref(null)
const lastPlayedTab = ref('')

watch(activeTab, (val) => {
  emit('subgame-active', val !== 'hub' && val !== 'completed')
})

defineExpose({
  goBackToHub: () => {
    returnHub()
  },
})

async function handleSelect(tab) {
  if (starting.value) return
  starting.value = true
  sessionError.value = ''
  try {
    await reports.startSession()
    playSelectTone()
    balloonsCalibrated.value = false
    unachCalibrated.value = false
    activeTab.value = tab
  } catch (error) {
    sessionError.value = error.message
  } finally {
    starting.value = false
  }
}

async function returnHub(status = 'CANCELADA') {
  activeTab.value = 'hub'
  await nextTick()
  reports.closeSession(status).catch(error => { sessionError.value = error.message })
}

async function handleGameFinish(tab, payload = {}) {
  lastPlayedTab.value = tab
  completedResults.value = {
    activityName: payload.activityName || 'Actividad Motriz',
    score: payload.score ?? 0,
    scoreLabel: payload.scoreLabel || 'Puntaje obtenido',
    hits: payload.hits ?? payload.correctHits ?? 0,
    requested: payload.requested ?? 0,
    hitsLabel: payload.hitsLabel || 'Aciertos',
    hitsText: payload.hitsText || '',
    timeSpent: payload.timeSpent || '0:45',
    stars: payload.stars ?? 3,
  }
  activeTab.value = 'completed'
  await nextTick()
  reports.closeSession('FINALIZADA').catch(error => { sessionError.value = error.message })
}

function handleRepeatActivity() {
  if (lastPlayedTab.value) {
    handleSelect(lastPlayedTab.value)
  } else {
    activeTab.value = 'hub'
  }
}

function handleBack() {
  playClickTone()
  if (activeTab.value !== 'hub') {
    returnHub()
  } else {
    emit('back')
  }
}
</script>

<template>
  <div class="lab-container">
    <p v-if="sessionError || starting" role="status">{{ starting ? 'Preparando sesión…' : sessionError }}</p>
    <div v-if="activeTab === 'ordena-numeros'" class="subgame-wrapper">
      <MotrizMathOrderView
        @activity="emit('activity', $event)"
        @finish="(res) => handleGameFinish('ordena-numeros', res)"
        @exit="returnHub()"
      />
    </div>

    <div v-else-if="activeTab === 'move-remember'" class="subgame-wrapper">
      <MotrizMoveRememberView
        finish-label="VER PUNTUACIÓN"
        @finish="(res) => handleGameFinish('move-remember', res)"
        @exit="returnHub()"
        @activity="(act) => emit('activity', act)"
      />
    </div>

    <div v-else-if="activeTab === 'unach-cif'" class="subgame-wrapper cif-theme">
      <MotrizCalibrationView
        v-if="!unachCalibrated"
        mode="full"
        title="Desafío UNACH CIF"
        lead-text="Calibración de cuerpo completo • Ubícate en el centro frente a la cámara"
        button-text="COMENZAR DESAFÍO"
        @start-play="unachCalibrated = true"
        @exit="returnHub()"
      />
      <BalloonOriginalCIF v-else @activity="emit('activity', $event)" />
    </div>

    <div v-else-if="activeTab === 'alcanza-colores'" class="subgame-wrapper">
      <MotrizCalibrationView
        v-if="!balloonsCalibrated"
        mode="full"
        title="Globos de Colores"
        lead-text="Calibración de cuerpo completo • Espacio libre para levantar los brazos"
        button-text="COMENZAR JUEGO"
        @start-play="balloonsCalibrated = true"
        @exit="returnHub()"
      />
      <BalloonColorGame
        v-else
        @activity="emit('activity', $event)"
        @finish="(res) => handleGameFinish('alcanza-colores', {
          activityName: 'Globos de Colores',
          score: res?.score ?? 0,
          scoreLabel: 'Puntaje obtenido',
          hits: res?.correctHits ?? 0,
          requested: (res?.correctHits ?? 0) + (res?.wrongHits ?? 0),
          hitsLabel: 'Globos acertados',
          timeSpent: res?.timeSpent || '0:45',
          stars: res?.stars ?? 3,
        })"
        @exit="returnHub()"
      />
    </div>

    <div v-else-if="activeTab === 'caminata-lenta'" class="subgame-wrapper">
      <MotrizWalkTestView
        finish-label="VER PUNTUACIÓN"
        @finish="(res) => handleGameFinish('caminata-lenta', res)"
        @exit="returnHub()"
        @activity="(act) => emit('activity', act)"
      />
    </div>

    <div v-else-if="activeTab === 'completed'" class="completed-wrapper">
      <MotrizCompletedView
        :results="completedResults"
        @choose-another="returnHub('FINALIZADA')"
        @repeat="handleRepeatActivity"
        @view-progress="emit('view-progress')"
        @menu="emit('back')"
      />
    </div>

    <div v-else class="lab-hub-content">
      <div class="lab-header">
        <h1 class="lab-title">Nueva Partida • Selección de Actividad</h1>
        <p class="lab-subtitle">
          Elige el juego más conveniente para el paciente. Cada actividad cuenta con calibración postural previa frente a la cámara.
        </p>
      </div>

      <div class="lab-cards-grid">
        <div class="lab-card" @click="handleSelect('ordena-numeros')">
          <div class="card-pill-tag tag-ready">Listo para jugar</div>
          <div class="card-icon">🔢</div>
          <h3>Ordena los Números</h3>
          <p>
            Ecuaciones matemáticas simples con números del 1 al 10 para estimulación cognitiva y motriz.
          </p>
          <button type="button" class="btn-motriz-primary btn-launch">
            Abrir Ordena Números
          </button>
        </div>

        <div class="lab-card" @click="handleSelect('move-remember')">
          <div class="card-pill-tag tag-ready">Listo para jugar</div>
          <MotrizMovementIcon :arms="memoryIcon.arms" class="card-icon memory-icon" />
          <h3>Mueve y Recuerda</h3>
          <p>Memoriza cuatro posturas y reprodúcelas en orden con tu cuerpo frente a la cámara.</p>
          <button type="button" class="btn-motriz-primary btn-launch">
            Abrir Mueve y Recuerda
          </button>
        </div>

        <div class="lab-card" @click="handleSelect('unach-cif')">
          <div class="card-pill-tag tag-ready">Listo para jugar</div>
          <div class="card-icon">🎯</div>
          <h3>Desafío UNACH CIF</h3>
          <p>
            Juego de detección corporal completa: estallido de objetivos de programación, IA y ciberseguridad.
          </p>
          <button type="button" class="btn-motriz-primary btn-launch">
            Abrir Desafío UNACH
          </button>
        </div>

        <div class="lab-card" @click="handleSelect('alcanza-colores')">
          <div class="card-pill-tag tag-ready">Listo para jugar</div>
          <div class="card-icon">🎈</div>
          <h3>Globos de Colores</h3>
          <p>
            Mecánica cognitivo-motora: indicación del color objetivo en la parte superior, combo dinámico y discriminación selectiva.
          </p>
          <button type="button" class="btn-motriz-primary btn-launch">
            Abrir Juego
          </button>
        </div>

        <div class="lab-card" @click="handleSelect('caminata-lenta')">
          <div class="card-pill-tag tag-ready">Listo para jugar</div>
          <div class="card-icon">🚶</div>
          <h3>Prueba de Caminata Lenta</h3>
          <p>
            Medición de rendimiento biomecánico: intensidad de pasos, ángulos de rodillas/caderas y centro de gravedad.
          </p>
          <button type="button" class="btn-motriz-primary btn-launch">
            Abrir Caminata Lenta
          </button>
        </div>
      </div>

      <div class="lab-footer">
        <button type="button" class="btn-motriz-secondary btn-volver" @click="handleBack">
          ← Volver al Menú Principal
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lab-container {
  min-height: calc(100vh - 88px);
  position: relative;
  z-index: 10;
  display: flex;
  flex-direction: column;
  flex: 1;
}

.lab-hub-content {
  max-width: 1200px;
  margin: 0 auto;
  padding: 30px 24px 40px;
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-grow: 1;
}

.lab-header {
  text-align: center;
  margin-bottom: 32px;
}

.lab-title {
  margin: 0;
  font-size: clamp(2rem, 3.5vw, 2.8rem);
  font-weight: 900;
  color: var(--motriz-red-primary);
}

.lab-subtitle {
  margin: 10px auto 0;
  max-width: 680px;
  font-size: 1.1rem;
  color: var(--motriz-text-muted);
  line-height: 1.5;
}

.lab-cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 24px;
  width: 100%;
  margin-bottom: 36px;
}

.lab-card {
  background: rgba(255, 253, 249, 0.95);
  backdrop-filter: blur(12px);
  border: 3px solid var(--motriz-card-border);
  border-radius: 28px;
  padding: 28px 22px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  box-shadow: 0 10px 26px rgba(70, 30, 20, 0.08);
  position: relative;
  cursor: pointer;
  transition: all 0.25s ease;
}

.lab-card:hover {
  transform: translateY(-6px);
  border-color: var(--motriz-red-primary);
  box-shadow: 0 14px 32px rgba(140, 29, 44, 0.16);
}

.card-pill-tag {
  position: absolute;
  top: 14px;
  right: 14px;
  background: #E2D2C1;
  color: var(--motriz-text-main);
  font-size: 0.72rem;
  font-weight: 800;
  padding: 4px 10px;
  border-radius: 9999px;
}

.tag-ready {
  background: #16A34A;
  color: #FFFFFF;
}

.card-icon {
  font-size: 2.8rem;
  margin-bottom: 12px;
}

.lab-card h3 {
  margin: 0 0 10px;
  font-size: 1.25rem;
  font-weight: 800;
  color: var(--motriz-red-primary);
}

.lab-card p {
  margin: 0 0 20px;
  font-size: 0.9rem;
  color: var(--motriz-text-muted);
  line-height: 1.45;
  flex-grow: 1;
}

.btn-launch {
  width: 100%;
  padding: 12px 18px;
  font-size: 1.05rem;
}

.memory-icon {
  width: 54px;
  height: 54px;
  color: var(--motriz-red-primary);
}

.lab-footer {
  display: flex;
  justify-content: center;
}

.btn-volver {
  padding: 14px 34px;
  font-size: 1.15rem;
}

.subgame-wrapper {
  flex: 1;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: calc(100vh - 88px);
  overflow: hidden;
}

.completed-wrapper {
  flex: 1;
  display: flex;
  flex-direction: column;
  width: 100%;
}

@media (max-width: 900px) {
  .lab-cards-grid {
    grid-template-columns: 1fr;
  }
}
</style>