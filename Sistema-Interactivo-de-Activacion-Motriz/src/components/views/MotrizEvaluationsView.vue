<script setup>
import { nextTick, ref, watch } from 'vue'
import { playClickTone, playSelectTone } from '../../composables/useAudio'
import MotrizRombergTest from '../evaluations/MotrizRombergTest.vue'
import MotrizUnipodalTest from '../evaluations/MotrizUnipodalTest.vue'
import MotrizWalkTestView from './MotrizWalkTestView.vue'

import { useSessionReports } from '../../composables/useSessionReports'
const reports = useSessionReports()
const sessionError = ref('')
const starting = ref(false)
const emit = defineEmits(['back', 'activity', 'subgame-active'])

const activeTab = ref('hub')

watch(activeTab, (val) => {
  emit('subgame-active', val !== 'hub')
})

defineExpose({
  goBackToHub: () => {
    returnHub()
  },
})

async function openRomberg() {
  if (starting.value) return
  starting.value = true
  sessionError.value = ''
  try { await reports.startSession(); playSelectTone(); activeTab.value = 'romberg' }
  catch (error) { sessionError.value = error.message }
  finally { starting.value = false }
}

async function openWalkTest() {
  if (starting.value) return
  starting.value = true
  sessionError.value = ''
  try { await reports.startSession(); playSelectTone(); activeTab.value = 'walk-test' }
  catch (error) { sessionError.value = error.message }
  finally { starting.value = false }
}

async function openUnipodal() {
  if (starting.value) return
  starting.value = true
  sessionError.value = ''
  try { await reports.startSession(); playSelectTone(); activeTab.value = 'unipodal' }
  catch (error) { sessionError.value = error.message }
  finally { starting.value = false }
}

async function returnHub(status = 'CANCELADA') {
  activeTab.value = 'hub'
  await nextTick()
  reports.closeSession(status).catch(error => { sessionError.value = error.message })
}

function handleRombergFinish() {
  playClickTone()
  returnHub('FINALIZADA')
}

function handleWalkTestFinish() {
  playClickTone()
  returnHub('FINALIZADA')
}

function handleUnipodalFinish() {
  playClickTone()
  returnHub('FINALIZADA')
}

function handleSubtestExit() {
  playClickTone()
  returnHub()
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
  <div class="eval-hub-container">
    <p v-if="sessionError || starting" role="status">{{ starting ? 'Preparando sesión…' : sessionError }}</p>
    <div v-if="activeTab === 'romberg'" class="subeval-wrapper">
      <MotrizRombergTest
        @finish="handleRombergFinish"
        @exit="handleSubtestExit"
        @activity="(act) => emit('activity', act)"
      />
    </div>

    <div v-else-if="activeTab === 'walk-test'" class="subeval-wrapper">
      <MotrizWalkTestView
        finish-label="FINALIZAR TEST"
        @finish="handleWalkTestFinish"
        @exit="handleSubtestExit"
        @activity="(act) => emit('activity', act)"
      />
    </div>

    <div v-else-if="activeTab === 'unipodal'" class="subeval-wrapper">
      <MotrizUnipodalTest
        @finish="handleUnipodalFinish"
        @exit="handleSubtestExit"
        @activity="(act) => emit('activity', act)"
      />
    </div>

    <div v-else class="eval-hub-content">
      <div class="eval-hub-header">
        <h1 class="eval-hub-title">Batería de Evaluaciones Clínicas</h1>
        <p class="eval-hub-subtitle">
          Selecciona un protocolo estandarizado para evaluar equilibrio estático, control postural y estabilidad motriz del paciente.
        </p>
      </div>

      <div class="eval-cards-grid">
        <div class="eval-card eval-card-active" @click="openRomberg">
          <div class="card-pill-tag tag-ready">Listo para evaluar</div>
          <div class="card-icon-wrapper">
            <svg class="eval-svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="5" r="3"></circle>
              <path d="M12 8v8"></path>
              <path d="m9 21 3-5 3 5"></path>
              <path d="M6 12h12"></path>
            </svg>
          </div>
          <h3>Prueba de Equilibrio Estático</h3>
          <p>
            Evaluación de Romberg frente a pantalla: mide la estabilidad postural en bipedestación con ojos abiertos y cerrados mediante el Centro de Masa.
          </p>
          <button type="button" class="btn-motriz-primary btn-launch">
            Iniciar Evaluación
          </button>
        </div>

        <div class="eval-card eval-card-active" @click="openWalkTest">
          <div class="card-pill-tag tag-ready">Listo para evaluar</div>
          <div class="card-icon-wrapper">
            <svg class="eval-svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="13" cy="4" r="2"></circle>
              <path d="M13 7v5l3 3v5"></path>
              <path d="M13 12l-3 4-2 4"></path>
              <path d="M9 10l4-2 4 2"></path>
            </svg>
          </div>
          <h3>Test de Marcha</h3>
          <p>
            Evaluación de caminata en el lugar: mide intensidad de pasos, ángulos de rodillas/caderas y centro de gravedad.
          </p>
          <button type="button" class="btn-motriz-primary btn-launch">
            Iniciar Evaluación
          </button>
        </div>

        <div class="eval-card eval-card-active" @click="openUnipodal">
          <div class="card-pill-tag tag-ready">Listo para evaluar</div>
          <div class="card-icon-wrapper">
            <svg class="eval-svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="5" r="2.5"></circle>
              <path d="M12 8v7"></path>
              <path d="M12 15v6"></path>
              <path d="M12 15l4-2 1 3"></path>
              <path d="M7 11h10"></path>
            </svg>
          </div>
          <h3>Prueba de Estación Unipodal</h3>
          <p>
            Equilibrio sostenido en un pie: mide altura del pie elevado, rango de estiramiento/encogimiento de rodilla y movimiento del pie y centro de masa.
          </p>
          <button type="button" class="btn-motriz-primary btn-launch">
            Iniciar Evaluación
          </button>
        </div>

        <div class="eval-card eval-card-disabled">
          <div class="card-pill-tag tag-upcoming">Próximamente</div>
          <div class="card-icon-wrapper">
            <svg class="eval-svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <polyline points="12 6 12 12 16 14"></polyline>
            </svg>
          </div>
          <h3>Timed Up and Go (TUG 3m)</h3>
          <p>
            Dinámica de movilidad de 3 repeticiones: el paciente parte sentado, se levanta, camina 3 metros, da la vuelta, regresa y vuelve a sentarse.
          </p>
          <button type="button" class="btn-motriz-secondary btn-launch" disabled>
            Próximamente
          </button>
        </div>
      </div>

      <div class="eval-footer">
        <button type="button" class="btn-motriz-secondary btn-volver" @click="handleBack">
          ← Volver al Menú Principal
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.eval-hub-container {
  min-height: calc(100vh - 88px);
  position: relative;
  z-index: 10;
  display: flex;
  flex-direction: column;
}

.subeval-wrapper {
  flex: 1;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
}

.eval-hub-content {
  max-width: 1200px;
  margin: 0 auto;
  padding: 30px 24px 40px;
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-grow: 1;
  width: 100%;
  box-sizing: border-box;
}

.eval-hub-header {
  text-align: center;
  margin-bottom: 32px;
}

.eval-hub-title {
  margin: 0;
  font-size: clamp(2rem, 3.5vw, 2.8rem);
  font-weight: 900;
  color: var(--motriz-red-primary);
}

.eval-hub-subtitle {
  margin: 10px auto 0;
  max-width: 680px;
  font-size: 1.1rem;
  color: var(--motriz-text-muted);
  line-height: 1.5;
}

.eval-cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 24px;
  width: 100%;
  margin-bottom: 36px;
}

.eval-card {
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
  transition: all 0.25s ease;
}

.eval-card-active {
  cursor: pointer;
}

.eval-card-active:hover {
  transform: translateY(-6px);
  border-color: var(--motriz-red-primary);
  box-shadow: 0 14px 32px rgba(140, 29, 44, 0.16);
}

.eval-card-disabled {
  opacity: 0.85;
  cursor: default;
}

.card-pill-tag {
  position: absolute;
  top: 14px;
  right: 14px;
  font-size: 0.72rem;
  font-weight: 800;
  padding: 4px 10px;
  border-radius: 9999px;
}

.tag-ready {
  background: #16A34A;
  color: #FFFFFF;
}

.tag-upcoming {
  background: #E5E7EB;
  color: #6B7280;
}

.card-icon-wrapper {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: rgba(140, 29, 44, 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 16px;
}

.eval-card-disabled .card-icon-wrapper {
  background: #F3F4F6;
}

.eval-svg-icon {
  width: 32px;
  height: 32px;
  color: var(--motriz-red-primary);
}

.eval-card-disabled .eval-svg-icon {
  color: #9CA3AF;
}

.eval-card h3 {
  margin: 0 0 10px 0;
  font-size: 1.35rem;
  font-weight: 800;
  color: var(--motriz-red-primary);
}

.eval-card-disabled h3 {
  color: var(--motriz-text-main);
}

.eval-card p {
  margin: 0 0 20px 0;
  font-size: 0.95rem;
  line-height: 1.45;
  color: var(--motriz-text-muted);
  flex-grow: 1;
}

.btn-launch {
  width: 100%;
  padding: 12px 20px;
  font-size: 1rem;
  font-weight: 800;
  border-radius: 9999px;
}

.eval-footer {
  margin-top: auto;
}

.btn-volver {
  padding: 12px 28px;
  font-size: 1rem;
  font-weight: 700;
  border-radius: 9999px;
}
</style>