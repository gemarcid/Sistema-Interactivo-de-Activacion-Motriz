<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useHandCursor } from './composables/useHandCursor'
import { useProfiles } from './composables/useProfiles'
import { useSessionReports } from './composables/useSessionReports'
import MotrizBackgroundCamera from './components/layout/MotrizBackgroundCamera.vue'
import MotrizHandCursor from './components/layout/MotrizHandCursor.vue'
import MotrizHeader from './components/layout/MotrizHeader.vue'
import MotrizHomeView from './components/views/MotrizHomeView.vue'
import MotrizEvaluationsView from './components/views/MotrizEvaluationsView.vue'
import MotrizTestingLabView from './components/views/MotrizTestingLabView.vue'
import MotrizInitialForm from './components/forms/MotrizInitialForm.vue'
import MotrizProfileModal from './components/modals/MotrizProfileModal.vue'
import MotrizProgressModal from './components/modals/MotrizProgressModal.vue'
import MotrizSettingsModal from './components/modals/MotrizSettingsModal.vue'
import MotrizHelpModal from './components/modals/MotrizHelpModal.vue'

const { isLeftHanded, isRightHanded, dominantHand } = useProfiles()
const reports = useSessionReports()
onMounted(() => reports.retrySave().catch(() => {}))
const starting = ref(false)
const sessionMessage = ref('')

const currentView = ref('home')
const isLabSubgame = ref(false)
const labRef = ref(null)
const isEvalSubgame = ref(false)
const evalRef = ref(null)

const isGameView = computed(() => {
  return (currentView.value === 'lab' && isLabSubgame.value) ||
         (currentView.value === 'evaluations' && isEvalSubgame.value)
})

const showInitialForm = ref(true)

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
  await handleStartNewGame()
}

async function handleExitToHome() {
  isLabSubgame.value = false
  isEvalSubgame.value = false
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
      :back-label="isLabSubgame ? 'Volver a Nueva Partida' : (isEvalSubgame ? 'Volver a Evaluaciones' : (currentView === 'home' ? '' : 'Salir al Menú'))"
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
