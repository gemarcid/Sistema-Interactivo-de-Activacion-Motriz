<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useHandCursor } from './composables/useHandCursor'
import { useProfiles } from './composables/useProfiles'
import { useSessionReports } from './composables/useSessionReports'
import MotrizBackgroundCamera from './components/layout/MotrizBackgroundCamera.vue'
import MotrizHandCursor from './components/layout/MotrizHandCursor.vue'
import MotrizHeader from './components/layout/MotrizHeader.vue'
import MotrizHomeView from './components/views/MotrizHomeView.vue'
import MotrizEvaluationsView from './components/views/MotrizEvaluationsView.vue'
import MotrizTestingLabView from './components/views/MotrizTestingLabView.vue'
import MotrizCalibrationView from './components/views/MotrizCalibrationView.vue'
import BalloonOriginalCIF from './components/games/balloons/BalloonOriginalCIF.vue'
import MotrizInitialForm from './components/forms/MotrizInitialForm.vue'
import MotrizProfileModal from './components/modals/MotrizProfileModal.vue'
import MotrizProgressModal from './components/modals/MotrizProgressModal.vue'
import MotrizSettingsModal from './components/modals/MotrizSettingsModal.vue'
import MotrizHelpModal from './components/modals/MotrizHelpModal.vue'

const { isLeftHanded, isRightHanded, dominantHand } = useProfiles()
const reports = useSessionReports()
function isUnachRoute() {
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase()
  const hash = window.location.hash.toLowerCase()
  return path.endsWith('/desafio-unach') || hash.includes('desafio-unach')
}

const currentView = ref(isUnachRoute() ? 'unach-cif' : 'home')
const isLabSubgame = ref(false)
const labRef = ref(null)
const isEvalSubgame = ref(false)
const evalRef = ref(null)
const unachCalibrated = ref(false)

const isGameView = computed(() => {
  return currentView.value === 'unach-cif' ||
         (currentView.value === 'lab' && isLabSubgame.value) ||
         (currentView.value === 'evaluations' && isEvalSubgame.value)
})

const showInitialForm = ref(!isUnachRoute())

function syncUnachRoute() {
  if (isUnachRoute()) {
    unachCalibrated.value = false
    showInitialForm.value = false
    currentView.value = 'unach-cif'
  }
}

onMounted(() => {
  reports.retrySave().catch(() => {})
  window.addEventListener('popstate', syncUnachRoute)
  window.addEventListener('hashchange', syncUnachRoute)
})

onBeforeUnmount(() => {
  window.removeEventListener('popstate', syncUnachRoute)
  window.removeEventListener('hashchange', syncUnachRoute)
})

const starting = ref(false)
const sessionMessage = ref('')

const showProfileModal = ref(false)
const showProgressModal = ref(false)
const showSettingsModal = ref(false)
const showHelpModal = ref(false)
const { setMouseOnly } = useHandCursor()
watch(() => showInitialForm.value || showProfileModal.value || currentView.value === 'home', setMouseOnly, { immediate: true, flush: 'sync' })

function handleInitialFormComplete() {
  showInitialForm.value = false
}

async function handleStartNewGame() {
  if (starting.value) return
  starting.value = true
  sessionMessage.value = ''
  try {
    await reports.startSession()
    isLabSubgame.value = false
    currentView.value = 'lab'
  } catch (error) {
    sessionMessage.value = error.message
  } finally {
    starting.value = false
  }
}

function handleOpenEvaluations() {
  isEvalSubgame.value = false
  currentView.value = 'evaluations'
}

async function handleOpenOriginalCIF() {
  showSettingsModal.value = false
  unachCalibrated.value = false
  currentView.value = 'unach-cif'
}

async function handleExitToHome() {
  isLabSubgame.value = false
  isEvalSubgame.value = false
  unachCalibrated.value = false
  if (isUnachRoute()) {
    window.history.replaceState(null, '', '/')
  }
  currentView.value = 'home'
  await nextTick()
  const hasActivities = (reports.session.value?.snapshot?.activities?.length || 0) > 0
  reports.closeSession(hasActivities ? 'FINALIZADA' : 'CANCELADA').catch(() => {})
}

function handleHeaderBack() {
  if (currentView.value === 'lab' && isLabSubgame.value) {
    labRef.value?.goBackToHub()
  } else if (currentView.value === 'evaluations' && isEvalSubgame.value) {
    evalRef.value?.goBackToHub()
  } else {
    handleExitToHome()
  }
}
</script>

<template>
  <div
    class="app-root"
    :class="{
      'hand-left-active': isLeftHanded,
      'hand-right-active': isRightHanded,
    }"
    :data-dominant-hand="dominantHand.toLowerCase()"
  >
    <MotrizBackgroundCamera :show-startup="currentView === 'home'" />

    <!-- 2. VIRTUAL HAND CURSOR (Tracks hand movement & performs dwell click; mouse also works natively) -->
    <MotrizHandCursor />

    <!-- 3. TOP ASISTENCIA MOTRIZ HEADER (Auto-ocultable en juegos) -->
    <MotrizHeader
      :show-back="currentView !== 'home' || isLabSubgame || isEvalSubgame"
      :back-label="isLabSubgame ? 'Volver a Juegos' : (isEvalSubgame ? 'Volver a Evaluaciones' : (currentView === 'home' ? '' : 'Salir al Menú'))"
      :autohide="isGameView"
      @back="handleHeaderBack"
      @open-settings="showSettingsModal = true"
      @open-help="showHelpModal = true"
      @open-profiles="showProfileModal = true"
      @open-patient-form="showInitialForm = true"
      @open-progress="showProgressModal = true"
    />

    <div v-if="starting || sessionMessage || reports.error.value" class="session-notice" role="status">
      <span>{{ starting ? 'Iniciando sesión del perfil…' : (sessionMessage || reports.error.value) }}</span>
      <button v-if="reports.error.value" type="button" class="btn-motriz-secondary" @click="reports.retrySave().catch(() => {})">
        Reintentar guardado
      </button>
    </div>

    <main class="motriz-main-stage">
      <MotrizHomeView
        v-if="currentView === 'home'"
        @start-game="handleStartNewGame"
        @create-profile="showInitialForm = true"
        @open-evaluations="handleOpenEvaluations"
      />

      <MotrizTestingLabView
        v-else-if="currentView === 'lab'"
        ref="labRef"
        @back="handleExitToHome"
        @subgame-active="(active) => isLabSubgame = active"
        @activity="reports.recordActivity"
        @view-progress="showProgressModal = true"
      />

      <MotrizEvaluationsView
        v-else-if="currentView === 'evaluations'"
        ref="evalRef"
        @back="handleExitToHome"
        @subgame-active="(active) => isEvalSubgame = active"
        @activity="reports.recordActivity"
      />

      <!-- Desafío UNACH CIF (solo accesible vía URL /desafio-unach) -->
      <div v-else-if="currentView === 'unach-cif'" class="unach-route-wrapper">
        <MotrizCalibrationView
          v-if="!unachCalibrated"
          mode="full"
          title="Desafío UNACH CIF"
          lead-text="Calibración de cuerpo completo • Ubícate en el centro frente a la cámara"
          button-text="COMENZAR DESAFÍO"
          @start-play="unachCalibrated = true"
          @exit="handleExitToHome"
        />
        <BalloonOriginalCIF v-else @activity="reports.recordActivity" />
      </div>
    </main>

    <!-- 5. PANTALLA INICIAL: FORMULARIO DEL PACIENTE (Con mano dominante y guardado en SQLite) -->
    <MotrizInitialForm
      v-if="showInitialForm"
      @complete="handleInitialFormComplete"
      @cancel="showInitialForm = false"
    />

    <!-- 6. ASISTENCIA MOTRIZ MODALS -->
    <!-- Profile creation & selection (RF4, RF5, RF7) -->
    <MotrizProfileModal
      v-if="showProfileModal"
      @close="showProfileModal = false"
    />

    <!-- Progress & Activity Reports (RF3, RF9) -->
    <MotrizProgressModal
      v-if="showProgressModal"
      @close="showProgressModal = false"
    />

    <!-- Settings (Sound, camera, Zero-retention privacy RNF6) -->
    <MotrizSettingsModal
      v-if="showSettingsModal"
      @close="showSettingsModal = false"
      @open-original-cif="handleOpenOriginalCIF"
    />

    <!-- Help & Caregiver guidance -->
    <MotrizHelpModal
      v-if="showHelpModal"
      @close="showHelpModal = false"
    />
  </div>
</template>

<style scoped>
.app-root {
  position: relative;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.motriz-main-stage {
  flex: 1;
  min-height: 0;
  min-width: 0;
  position: relative;
  z-index: 10;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

.session-notice {
  position: relative;
  z-index: 40;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: var(--motriz-gold-light);
}

.session-notice button {
  padding: 6px 12px;
  font-size: 1rem;
}
</style>
