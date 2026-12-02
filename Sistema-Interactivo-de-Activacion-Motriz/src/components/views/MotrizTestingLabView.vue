<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { playClickTone, playSelectTone } from '../../composables/useAudio'
import BalloonColorGame from '../games/balloons/BalloonColorGame.vue'
import MotrizMoveRememberView from './MotrizMoveRememberView.vue'
import MotrizMathOrderView from './MotrizMathOrderView.vue'
import MotrizFingerCountView from './MotrizFingerCountView.vue'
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

const games = [
  {
    id: 'ordena-numeros',
    title: 'Ordena los Números',
    subtitle: 'Cognitivo y Motriz',
    description: 'Ecuaciones matemáticas simples con números del 1 al 10 para estimulación cognitiva y motriz.',
    icon: '🔢',
    tag: 'Cintura para arriba',
  },
  {
    id: 'move-remember',
    title: 'Mueve y Recuerda',
    subtitle: 'Memoria Motriz',
    description: 'Memoriza cuatro posturas y reprodúcelas en orden con tu cuerpo frente a la cámara.',
    icon: 'memory',
    tag: 'Cuerpo / Brazos',
  },
  {
    id: 'alcanza-colores',
    title: 'Globos de Colores',
    subtitle: 'Coordinación y Reflejos',
    description: 'Mecánica cognitivo-motora: indicación del color objetivo en la parte superior, combo dinámico y discriminación selectiva.',
    icon: '🎈',
    tag: 'Cuerpo completo',
  },
  {
    id: 'cuenta-dedos',
    title: 'Cuenta con los Dedos',
    subtitle: 'Detección de Dedos',
    description: 'Muestra con tus dedos frente a la cámara el número que aparece en pantalla.',
    icon: '🖐️',
    tag: 'Manos y dedos',
  },
]

const selectedIndex = ref(0)
const selectedGame = computed(() => games[selectedIndex.value])

function getCircularOffset(index) {
  const len = games.length
  let diff = index - selectedIndex.value
  if (diff > len / 2) diff -= len
  if (diff < -len / 2) diff += len
  return diff
}

function getCoverStyle(index) {
  const diff = getCircularOffset(index)
  const abs = Math.abs(diff)
  if (diff === 0) {
    return {
      transform: 'translateX(0px) translateZ(80px) rotateY(0deg) scale(1)',
      zIndex: 20,
      opacity: 1,
    }
  }
  const sign = diff < 0 ? -1 : 1
  const x = diff * 215 + sign * 28
  const z = -abs * 95
  const rotY = sign * -48
  const scale = Math.max(0.72, 0.86 - (abs - 1) * 0.1)
  return {
    transform: `translateX(${x}px) translateZ(${z}px) rotateY(${rotY}deg) scale(${scale})`,
    zIndex: 15 - abs,
    opacity: abs > 1 ? 0.68 : 0.9,
  }
}

function prevGame() {
  playClickTone()
  selectedIndex.value = (selectedIndex.value - 1 + games.length) % games.length
}

function nextGame() {
  playClickTone()
  selectedIndex.value = (selectedIndex.value + 1) % games.length
}

function selectOrLaunch(index) {
  if (index === selectedIndex.value) {
    handleSelect(games[index].id)
  } else {
    playClickTone()
    selectedIndex.value = index
  }
}

function handleKeydown(event) {
  if (activeTab.value !== 'hub') return
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    prevGame()
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    nextGame()
  } else if (event.key === 'Enter') {
    event.preventDefault()
    handleSelect(selectedGame.value.id)
  }
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', handleKeydown))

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

    <div v-else-if="activeTab === 'cuenta-dedos'" class="subgame-wrapper">
      <MotrizFingerCountView
        @activity="emit('activity', $event)"
        @finish="(res) => handleGameFinish('cuenta-dedos', res)"
        @exit="returnHub()"
      />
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

    <div v-else-if="activeTab === 'completed'" class="completed-wrapper">
      <MotrizCompletedView
        :results="completedResults"
        @choose-another="returnHub('FINALIZADA')"
        @repeat="handleRepeatActivity"
        @view-progress="emit('view-progress')"
        @menu="emit('back')"
      />
    </div>

    <div v-else class="wiiflow-hub">
      <!-- Barra superior estilo WiiFlow -->
      <div class="wiiflow-topbar">
        <span class="wiiflow-pill-badge">Juegos</span>

        <div class="wiiflow-title-block">
          <h1 class="wiiflow-game-title">{{ selectedGame.title }}</h1>
          <p class="wiiflow-game-subtitle">{{ selectedGame.description }}</p>
        </div>

        <span class="wiiflow-pill-badge wiiflow-count-badge">
          Total Juegos: {{ games.length }}
        </span>
      </div>

      <!-- Escenario Coverflow 3D con flechas en los extremos -->
      <div class="wiiflow-stage-row">
        <button
          type="button"
          class="wiiflow-arrow-btn wiiflow-arrow-left"
          aria-label="Juego anterior"
          @click="prevGame"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        <div class="wiiflow-coverflow" role="region" aria-label="Selector de juegos">
          <div
            v-for="(game, index) in games"
            :key="game.id"
            class="wiiflow-cover"
            :class="{ 'is-selected': index === selectedIndex }"
            :style="getCoverStyle(index)"
            @click="selectOrLaunch(index)"
          >
            <div class="cover-box-header">
              <span class="cover-brand">SIAM</span>
              <span class="cover-ready-tag">{{ game.tag }}</span>
            </div>

            <div class="cover-box-body">
              <div class="cover-icon-stage">
                <MotrizMovementIcon
                  v-if="game.icon === 'memory'"
                  :arms="memoryIcon.arms"
                  class="cover-memory-svg"
                />
                <span v-else class="cover-emoji-icon">{{ game.icon }}</span>
              </div>
              <h2 class="cover-title">{{ game.title }}</h2>
              <span class="cover-subtitle">{{ game.subtitle }}</span>
            </div>

            <div class="cover-box-footer">
              <button
                v-if="index === selectedIndex"
                type="button"
                class="btn-motriz-primary cover-play-btn"
                @click.stop="handleSelect(game.id)"
              >
                JUGAR
              </button>
              <span v-else class="cover-select-hint">Toca para ver</span>
            </div>

            <div class="cover-reflection" aria-hidden="true"></div>
          </div>
        </div>

        <button
          type="button"
          class="wiiflow-arrow-btn wiiflow-arrow-right"
          aria-label="Siguiente juego"
          @click="nextGame"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      <!-- Barra inferior estilo WiiFlow -->
      <div class="wiiflow-bottombar">
        <div class="wiiflow-dots" role="tablist" aria-label="Juegos disponibles">
          <button
            v-for="(game, index) in games"
            :key="game.id"
            type="button"
            class="wiiflow-dot"
            :class="{ 'is-active': index === selectedIndex }"
            :aria-label="game.title"
            @click="selectOrLaunch(index)"
          />
        </div>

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
  background: transparent;
}

.wiiflow-hub {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 18px 24px 28px;
  box-sizing: border-box;
  width: 100%;
  max-width: 1400px;
  margin: 0 auto;
  background: transparent;
}

/* Barra superior estilo WiiFlow */
.wiiflow-topbar {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: start;
  gap: 16px;
  width: 100%;
}

.wiiflow-pill-badge {
  justify-self: start;
  background: rgba(255, 253, 249, 0.92);
  backdrop-filter: blur(10px);
  border: 2px solid var(--motriz-card-border);
  color: var(--motriz-red-primary);
  font-weight: 800;
  font-size: 0.95rem;
  padding: 8px 18px;
  border-radius: 9999px;
  box-shadow: var(--motriz-shadow-sm);
}

.wiiflow-count-badge {
  justify-self: end;
}

.wiiflow-title-block {
  text-align: center;
  background: rgba(255, 253, 249, 0.9);
  backdrop-filter: blur(12px);
  border: 2px solid var(--motriz-card-border);
  border-radius: 24px;
  padding: 12px 28px;
  box-shadow: var(--motriz-shadow-md);
  max-width: 620px;
}

.wiiflow-game-title {
  margin: 0;
  font-size: clamp(1.6rem, 3vw, 2.3rem);
  font-weight: 900;
  color: var(--motriz-red-primary);
  line-height: 1.15;
}

.wiiflow-game-subtitle {
  margin: 6px 0 0;
  font-size: 0.96rem;
  font-weight: 600;
  color: var(--motriz-text-muted);
  line-height: 1.35;
}

/* Escenario Coverflow 3D */
.wiiflow-stage-row {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  flex: 1;
  min-height: 390px;
  margin: 10px 0;
}

.wiiflow-coverflow {
  position: relative;
  flex: 1;
  height: 370px;
  display: flex;
  align-items: center;
  justify-content: center;
  perspective: 1200px;
  transform-style: preserve-3d;
  overflow: visible;
}

.wiiflow-cover {
  position: absolute;
  width: 245px;
  height: 330px;
  background: rgba(255, 253, 249, 0.96);
  border: 3px solid var(--motriz-card-border);
  border-radius: 22px;
  box-shadow: 0 18px 36px rgba(60, 25, 20, 0.22);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: visible;
  cursor: pointer;
  transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1),
              opacity 0.35s ease,
              border-color 0.25s ease,
              box-shadow 0.25s ease;
  user-select: none;
}

.wiiflow-cover.is-selected {
  border-color: var(--motriz-red-primary);
  box-shadow:
    0 22px 46px rgba(140, 29, 44, 0.34),
    0 0 0 4px rgba(245, 158, 11, 0.32);
}

.cover-box-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  background: linear-gradient(135deg, var(--motriz-red-primary), var(--motriz-red-dark));
  color: #FFFFFF;
  border-radius: 18px 18px 0 0;
}

.cover-brand {
  font-size: 0.8rem;
  font-weight: 900;
  letter-spacing: 0.1em;
  color: var(--motriz-gold-light);
}

.cover-ready-tag {
  font-size: 0.7rem;
  font-weight: 800;
  background: rgba(255, 255, 255, 0.18);
  padding: 3px 9px;
  border-radius: 9999px;
}

.cover-box-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 16px 14px 8px;
  text-align: center;
}

.cover-icon-stage {
  width: 92px;
  height: 92px;
  border-radius: 24px;
  background: linear-gradient(180deg, var(--motriz-bg-warm), var(--motriz-bg-cream));
  border: 2px solid var(--motriz-card-border);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 14px;
  box-shadow: inset 0 2px 6px rgba(70, 30, 20, 0.08);
}

.cover-emoji-icon {
  font-size: 3.1rem;
  line-height: 1;
}

.cover-memory-svg {
  width: 58px;
  height: 58px;
  color: var(--motriz-red-primary);
}

.cover-title {
  margin: 0;
  font-size: 1.24rem;
  font-weight: 900;
  color: var(--motriz-text-main);
  line-height: 1.2;
}

.cover-subtitle {
  margin-top: 6px;
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--motriz-amber);
}

.cover-box-footer {
  padding: 12px 16px 16px;
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 54px;
}

.cover-play-btn {
  width: 100%;
  padding: 10px 18px;
  font-size: 1.08rem;
}

.cover-select-hint {
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--motriz-text-muted);
}

/* Reflejo sutil en el suelo estilo WiiFlow */
.cover-reflection {
  position: absolute;
  left: 8%;
  right: 8%;
  bottom: -26px;
  height: 18px;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(61, 27, 32, 0.28) 0%, transparent 72%);
  pointer-events: none;
}

/* Flechas en los extremos */
.wiiflow-arrow-btn {
  position: relative;
  z-index: 30;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  border: 3px solid var(--motriz-card-border);
  background: linear-gradient(180deg, #FFFFFF 0%, #F8F1E7 65%, #EDE2D3 100%);
  color: var(--motriz-red-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  box-shadow: 0 10px 24px rgba(70, 30, 20, 0.22);
  transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease;
}

.wiiflow-arrow-btn svg {
  width: 36px;
  height: 36px;
}

.wiiflow-arrow-btn:hover {
  transform: scale(1.08);
  border-color: var(--motriz-red-primary);
  background: linear-gradient(180deg, #A82435 0%, #8C1D2C 100%);
  color: #FFFFFF;
}

.wiiflow-arrow-btn:active {
  transform: scale(0.96);
}

/* Barra inferior */
.wiiflow-bottombar {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.wiiflow-dots {
  display: flex;
  gap: 10px;
  padding: 8px 16px;
  border-radius: 9999px;
  background: rgba(255, 253, 249, 0.85);
  backdrop-filter: blur(8px);
  border: 1.5px solid var(--motriz-card-border);
}

.wiiflow-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid var(--motriz-red-primary);
  background: transparent;
  cursor: pointer;
  padding: 0;
  transition: all 0.2s ease;
}

.wiiflow-dot.is-active {
  width: 30px;
  border-radius: 9999px;
  background: var(--motriz-red-primary);
}

.btn-volver {
  padding: 13px 32px;
  font-size: 1.1rem;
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

@media (max-width: 820px) {
  .wiiflow-topbar {
    grid-template-columns: 1fr;
    justify-items: center;
  }
  .wiiflow-pill-badge,
  .wiiflow-count-badge {
    justify-self: center;
  }
  .wiiflow-arrow-btn {
    width: 54px;
    height: 54px;
  }
  .wiiflow-arrow-btn svg {
    width: 26px;
    height: 26px;
  }
  .wiiflow-cover {
    width: 210px;
    height: 295px;
  }
}
</style>