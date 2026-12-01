<script setup>
import { computed, onMounted } from 'vue'
import { playClickTone, playSelectTone, playFanfareTune } from '../../composables/useAudio'

const props = defineProps({
  results: {
    type: Object,
    default: () => ({
      activityName: 'Actividad Motriz',
      score: 0,
      scoreLabel: 'Puntaje obtenido',
      hits: 0,
      requested: 0,
      hitsLabel: 'Aciertos',
      hitsText: '',
      timeSpent: '0:00',
      stars: 3,
    }),
  },
})

const emit = defineEmits(['menu', 'choose-another', 'repeat', 'view-progress'])

const hitsDisplay = computed(() => {
  if (props.results?.hitsText) return props.results.hitsText
  const hits = props.results?.hits ?? 0
  const requested = props.results?.requested ?? 0
  if (requested > 0) return `${hits} / ${requested}`
  return `${hits}`
})

const motivationalTitle = computed(() => {
  const stars = props.results?.stars ?? 3
  if (stars >= 3) return '¡Excelente trabajo!'
  if (stars === 2) return '¡Muy bien hecho!'
  return '¡Buen esfuerzo!'
})

const motivationalMessage = computed(() => {
  const stars = props.results?.stars ?? 3
  if (stars >= 3) {
    return {
      lead: 'Tu dedicación fortalece tu cuerpo y mente.',
      body: 'Completaste la actividad con gran coordinación. Sigue practicando a tu propio ritmo.',
    }
  }
  if (stars === 2) {
    return {
      lead: 'Cada movimiento suma a tu bienestar.',
      body: 'Vas avanzando paso a paso. Puedes repetir esta actividad o probar otra distinta cuando quieras.',
    }
  }
  return {
    lead: 'Tu esfuerzo cuenta todos los días.',
    body: 'La constancia mejora la movilidad y el equilibrio. Tómate tu tiempo y continúa con entusiasmo.',
  }
})

onMounted(() => {
  playFanfareTune()
})

function handleMenu() {
  playClickTone()
  emit('menu')
}

function handleChooseAnother() {
  playSelectTone()
  emit('choose-another')
}

function handleRepeat() {
  playSelectTone()
  emit('repeat')
}

function handleProgress() {
  playClickTone()
  emit('view-progress')
}
</script>

<template>
  <div class="completed-container motriz-ambient-bg">
    <div class="completed-card-shell">
      <div v-if="results.activityName" class="activity-name-pill">
        {{ results.activityName }}
      </div>

      <div class="trophy-wrapper">
        <div class="trophy-badge">
          <svg viewBox="0 0 100 100" class="trophy-svg">
            <path d="M25 25 L75 25 L70 55 C68 68 56 75 50 75 C44 75 32 68 30 55 Z" fill="#FBBF24" stroke="#D97706" stroke-width="3" />
            <path d="M26 30 C15 30 15 50 28 52" fill="none" stroke="#D97706" stroke-width="5" stroke-linecap="round" />
            <path d="M74 30 C85 30 85 50 72 52" fill="none" stroke="#D97706" stroke-width="5" stroke-linecap="round" />
            <rect x="45" y="75" width="10" height="12" fill="#D97706" />
            <rect x="30" y="87" width="40" height="8" rx="3" fill="#B45309" />
            <circle cx="50" cy="45" r="10" fill="#FEF08A" opacity="0.8" />
          </svg>
        </div>
        <h1 class="completed-title">{{ motivationalTitle }}</h1>
      </div>

      <div class="stars-row">
        <div
          v-for="i in 3"
          :key="i"
          class="star-item"
          :class="{ 'star-earned': i <= (results.stars || 0) }"
          :style="{ animationDelay: `${i * 0.2}s` }"
        >
          <svg viewBox="0 0 100 100" class="star-svg">
            <polygon
              points="50,5 64,36 98,38 72,61 80,95 50,76 20,95 28,61 2,38 36,36"
              fill="url(#starGrad)"
              stroke="#D97706"
              stroke-width="3"
            />
            <defs>
              <linearGradient id="starGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#FEF08A" />
                <stop offset="50%" stop-color="#FBBF24" />
                <stop offset="100%" stop-color="#F59E0B" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>

      <div class="metrics-grid">
        <div class="metric-card">
          <div class="metric-icon-bubble">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#8C1D2C" stroke-width="2.5">
              <circle cx="12" cy="12" r="10"/>
              <polyline points="12 6 12 12 16 14"/>
            </svg>
          </div>
          <div class="metric-info">
            <span class="metric-label">Tiempo activo</span>
            <strong class="metric-value">{{ results.timeSpent || '0:00' }}</strong>
          </div>
        </div>

        <div class="metric-card">
          <div class="metric-icon-bubble">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#D97706" stroke-width="2.5">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
            </svg>
          </div>
          <div class="metric-info">
            <span class="metric-label">{{ results.scoreLabel || 'Puntaje obtenido' }}</span>
            <strong class="metric-value">{{ results.score ?? 0 }}</strong>
          </div>
        </div>

        <div class="metric-card">
          <div class="metric-icon-bubble">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#16A34A" stroke-width="3">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>
          <div class="metric-info">
            <span class="metric-label">{{ results.hitsLabel || 'Aciertos' }}</span>
            <strong class="metric-value">{{ hitsDisplay }}</strong>
          </div>
        </div>
      </div>

      <div class="cheer-banner">
        <div class="cheer-icon-wrap">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="#E11D48" stroke="#E11D48" stroke-width="1.5">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
          </svg>
        </div>
        <div class="cheer-text">
          <strong>{{ motivationalMessage.lead }}</strong>
          <span>{{ motivationalMessage.body }}</span>
        </div>
      </div>

      <div class="completed-actions">
        <button
          type="button"
          class="btn-motriz-primary btn-comp-action btn-comp-main"
          @click="handleChooseAnother"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <rect x="3" y="3" width="7" height="7" rx="1"/>
            <rect x="14" y="3" width="7" height="7" rx="1"/>
            <rect x="3" y="14" width="7" height="7" rx="1"/>
            <rect x="14" y="14" width="7" height="7" rx="1"/>
          </svg>
          <span>Elegir otro juego</span>
        </button>

        <button
          type="button"
          class="btn-motriz-secondary btn-comp-action"
          @click="handleRepeat"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="1 4 1 10 7 10"/>
            <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>
          </svg>
          <span>Repetir actividad</span>
        </button>

        <button
          type="button"
          class="btn-motriz-secondary btn-comp-action"
          @click="handleProgress"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <line x1="18" y1="20" x2="18" y2="10"/>
            <line x1="12" y1="20" x2="12" y2="4"/>
            <line x1="6" y1="20" x2="6" y2="14"/>
          </svg>
          <span>Ver mi progreso</span>
        </button>

        <button
          type="button"
          class="btn-motriz-secondary btn-comp-action"
          @click="handleMenu"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
          </svg>
          <span>Menú principal</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.completed-container {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: calc(100vh - 96px);
  padding: 28px 20px;
  box-sizing: border-box;
}

.completed-card-shell {
  width: 100%;
  max-width: 860px;
  background: rgba(255, 253, 249, 0.96);
  backdrop-filter: blur(14px);
  border: 3px solid var(--motriz-card-border);
  border-radius: 36px;
  padding: 38px 44px;
  box-shadow: var(--motriz-shadow-lg);
  display: flex;
  flex-direction: column;
  align-items: center;
  position: relative;
  overflow: hidden;
}

.activity-name-pill {
  background: rgba(140, 29, 44, 0.08);
  color: var(--motriz-red-primary);
  font-size: 0.9rem;
  font-weight: 800;
  padding: 6px 18px;
  border-radius: 9999px;
  margin-bottom: 14px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.trophy-wrapper {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 22px;
}

.trophy-badge {
  width: 58px;
  height: 58px;
}

.trophy-svg {
  width: 100%;
  height: 100%;
}

.completed-title {
  margin: 0;
  font-size: clamp(2.1rem, 4vw, 2.75rem);
  font-weight: 900;
  color: var(--motriz-red-primary);
}

.stars-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20px;
  margin-bottom: 30px;
}

.star-item {
  width: 72px;
  height: 72px;
  opacity: 0.28;
  filter: grayscale(1);
  animation: motrizPopIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275) backwards;
}

.star-item.star-earned {
  opacity: 1;
  filter: drop-shadow(0 4px 10px rgba(245, 158, 11, 0.45));
}

.star-svg {
  width: 100%;
  height: 100%;
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 18px;
  width: 100%;
  margin-bottom: 26px;
}

.metric-card {
  background: #FDF9F3;
  border: 2px solid #E8DDD0;
  border-radius: 24px;
  padding: 18px 20px;
  display: flex;
  align-items: center;
  gap: 16px;
  box-shadow: 0 4px 12px rgba(80, 40, 30, 0.05);
}

.metric-icon-bubble {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: #FFFFFF;
  border: 1.5px solid #E5D5C4;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.metric-info {
  display: flex;
  flex-direction: column;
}

.metric-label {
  font-size: 0.8rem;
  font-weight: 700;
  color: var(--motriz-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.metric-value {
  font-size: 1.45rem;
  font-weight: 900;
  color: var(--motriz-text-main);
}

.cheer-banner {
  display: flex;
  align-items: center;
  gap: 16px;
  background: #FFF1F2;
  border: 2px solid #FECDD3;
  border-radius: 22px;
  padding: 16px 24px;
  width: 100%;
  box-sizing: border-box;
  margin-bottom: 30px;
}

.cheer-icon-wrap {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: #FFFFFF;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  box-shadow: 0 2px 8px rgba(225, 29, 72, 0.14);
}

.cheer-text {
  display: flex;
  flex-direction: column;
}

.cheer-text strong {
  color: var(--motriz-red-primary);
  font-size: 1.05rem;
}

.cheer-text span {
  color: var(--motriz-text-muted);
  font-size: 0.94rem;
  line-height: 1.4;
}

.completed-actions {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
  width: 100%;
}

.btn-comp-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 16px 22px;
  font-size: 1.12rem;
}

@media (max-width: 768px) {
  .metrics-grid,
  .completed-actions {
    grid-template-columns: 1fr;
  }
  .completed-card-shell {
    padding: 28px 20px;
  }
}
</style>
