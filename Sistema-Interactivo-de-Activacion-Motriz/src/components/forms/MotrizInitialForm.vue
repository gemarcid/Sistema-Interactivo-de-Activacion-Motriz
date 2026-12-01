<script setup>
import { computed, ref, onBeforeUnmount, onMounted } from 'vue'
import { useProfiles } from '../../composables/useProfiles'
import { playClickTone, playSelectTone, playSuccessChime } from '../../composables/useAudio'

const emit = defineEmits(['complete', 'cancel'])

const { profiles, activeProfile, selectProfile, addProfile, syncFromDatabase } = useProfiles()

// Campos del formulario (atributos de init.sql: nombre, edad, estatura_cm, mano_dominante)
// SIN usuario, contraseña ni correo electrónico
const nombre = ref('')
const edad = ref(74)
const estaturaCm = ref(165)
const manoDominante = ref('DERECHA') // 'IZQUIERDA' o 'DERECHA'
const dificultad = ref('facil') // 'facil' | 'medio' | 'adaptado'
const avatar = ref('👴')

let completionTimer
onBeforeUnmount(() => clearTimeout(completionTimer))
const isSaving = ref(false)
const saveSuccess = ref(false)
const errorMessage = ref('')
const screen = ref('welcome')
const search = ref('')
const loadingProfiles = ref(true)
const normalizeName = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es')
const filteredProfiles = computed(() => profiles.value.filter(p => normalizeName(p.name).includes(normalizeName(search.value.trim()))))

const avatarOptions = ['👴', '👵', '🧑', '🌸', '🌿', '☕', '⭐']

onMounted(async () => {
  try { await syncFromDatabase(true) }
  finally { loadingProfiles.value = false }
})
function openCreate() {
  nombre.value = ''
  edad.value = 74
  estaturaCm.value = 165
  manoDominante.value = 'DERECHA'
  dificultad.value = 'facil'
  avatar.value = '👴'
  saveSuccess.value = false
  errorMessage.value = ''
  screen.value = 'create'
}

function selectDominantHand(hand) {
  playSelectTone()
  manoDominante.value = hand
}

function selectExistingProfile(p) {
  playSelectTone()
  selectProfile(p.id)
  emit('complete', p)
}

async function handleSubmit() {
  if (isSaving.value || saveSuccess.value) return
  if (!nombre.value.trim()) {
    errorMessage.value = 'Por favor, ingresa el nombre del paciente.'
    return
  }

  if (!Number.isInteger(edad.value) || edad.value < 50 || edad.value > 120) {
    errorMessage.value = 'Ingresa una edad entre 50 y 120 años.'
    return
  }
  if (!Number.isFinite(estaturaCm.value) || estaturaCm.value < 120 || estaturaCm.value > 220) {
    errorMessage.value = 'Ingresa una estatura entre 120 y 220 cm.'
    return
  }
  errorMessage.value = ''
  isSaving.value = true
  playSelectTone()

  try {
    const nuevoPerfil = await addProfile({
      name: nombre.value.trim(),
      age: edad.value,
      heightCm: estaturaCm.value,
      mano_dominante: manoDominante.value,
      difficulty: dificultad.value,
      avatar: avatar.value,
    })

    playSuccessChime()
    saveSuccess.value = true

    completionTimer = setTimeout(() => {
      emit('complete', nuevoPerfil)
    }, 600)
  } catch (err) {
    console.error('Error al guardar datos del paciente:', err)
    errorMessage.value = 'Ocurrió un error al guardar en la base de datos.'
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <div class="initial-form-backdrop">
    <div
      class="initial-form-card motriz-card"
      :class="{ 'is-welcome': screen === 'welcome', 'is-existing': screen === 'existing', 'is-create': screen === 'create', 'align-left': manoDominante === 'IZQUIERDA', 'align-right': manoDominante === 'DERECHA' }"
    >
      <header class="form-header">
        <button v-if="screen !== 'welcome'" type="button" class="btn-motriz-secondary welcome-back" :disabled="isSaving || saveSuccess" @click="screen = 'welcome'">← Volver</button>
        <h1 class="header-title">{{ { welcome: 'Bienvenido', existing: 'Elegir usuario', create: 'Crear usuario nuevo' }[screen] }}</h1>
      </header>

      <div v-if="screen === 'welcome'" class="welcome-options">
        <button type="button" class="welcome-option" @click="screen = 'existing'">
          <span class="welcome-symbol" aria-hidden="true">👥</span>
          <strong>Elegir usuario</strong><span>Continuar con un usuario ya creado y consultar su progreso.</span>
          <small>{{ loadingProfiles ? 'Cargando usuarios…' : profiles.length + ' usuarios disponibles' }}</small>
        </button>
        <button type="button" class="welcome-option" @click="openCreate">
          <span class="welcome-symbol" aria-hidden="true">＋</span>
          <strong>Crear usuario nuevo</strong><span>Registrar sus datos y adaptar la experiencia a su comodidad.</span>
        </button>
      </div>
      <div v-if="screen === 'existing'" class="existing-profiles-drawer">
        <label class="field-label" for="profile-search">Buscar usuario por nombre</label>
        <input id="profile-search" v-model="search" type="search" class="motriz-input input-large" placeholder="Escribe un nombre" />
        <p v-if="loadingProfiles" role="status">Cargando usuarios…</p>
        <p v-else-if="!profiles.length" role="status">Todavía no hay usuarios. Crea uno nuevo para comenzar.</p>
        <p v-else-if="!filteredProfiles.length" role="status">No hay usuarios que coincidan con la búsqueda.</p>
        <div class="existing-grid">
          <button
            v-for="p in filteredProfiles"
            :key="p.id"
            type="button"
            class="existing-card-btn"
            :class="{ 'existing-active': activeProfile?.id === p.id }"
            @click="selectExistingProfile(p)"
          >
            <span class="p-emoji">{{ p.avatar }}</span>
            <div class="p-info">
              <strong class="p-name">{{ p.name }}</strong>
              <span class="p-meta">{{ p.age }} años • Mano {{ p.mano_dominante === 'IZQUIERDA' ? 'Izquierda' : 'Derecha' }}</span>
            </div>
          </button>
        </div>
      </div>

      <!-- FORMULARIO PRINCIPAL -->
      <form v-if="screen === 'create'" class="main-form" :aria-busy="isSaving" @submit.prevent="handleSubmit">
        <!-- 1. Nombre -->
        <div class="form-field">
          <label class="field-label" for="nombre-paciente">
            <span>Nombre del Paciente:</span>
            <span class="required-star">*</span>
          </label>
          <input
            id="nombre-paciente"
            v-model="nombre"
            type="text"
            class="motriz-input input-large"
            placeholder="Ej. Alberto Morales"
            autocomplete="off"
            maxlength="100"
            required
            autofocus
          />
        </div>

        <!-- 2. Fila: Edad y Estatura -->
        <div class="form-row-2">
          <!-- Edad -->
          <div class="form-field">
            <label class="field-label" for="edad-paciente">
              <span>Edad (Años):</span>
            </label>
            <div class="stepper-input">
              <button
                type="button"
                class="btn-stepper"
                @click="edad = Math.max(50, edad - 1)"
                aria-label="Restar un año"
              >
                −
              </button>
              <input
                id="edad-paciente"
                v-model.number="edad"
                type="number"
                min="50"
                max="120"
                class="motriz-input input-stepper"
              />
              <button
                type="button"
                class="btn-stepper"
                @click="edad = Math.min(120, edad + 1)"
                aria-label="Sumar un año"
              >
                +
              </button>
            </div>
            <span class="field-hint">Años cumplidos</span>
          </div>

          <!-- Estatura -->
          <div class="form-field">
            <label class="field-label" for="estatura-paciente">
              <span>Estatura (cm):</span>
            </label>
            <div class="stepper-input">
              <button
                type="button"
                class="btn-stepper"
                @click="estaturaCm = Math.max(120, estaturaCm - 2)"
                aria-label="Restar 2 centímetros"
              >
                −
              </button>
              <input
                id="estatura-paciente"
                v-model.number="estaturaCm"
                type="number"
                min="120"
                max="220"
                class="motriz-input input-stepper"
              />
              <button
                type="button"
                class="btn-stepper"
                @click="estaturaCm = Math.min(220, estaturaCm + 2)"
                aria-label="Sumar 2 centímetros"
              >
                +
              </button>
            </div>
            <span class="field-hint">Calibra la altura en pantalla</span>
          </div>
        </div>

        <!-- 3. MANO DOMINANTE (ELEMENTO CLAVE) -->
        <div class="form-field dominant-hand-section">
          <label class="field-label">
            <span>Mano Dominante del Paciente:</span>
            <span class="required-star">*</span>
          </label>
          <p class="section-explanation">
            Selecciona con qué mano tiene mayor fuerza y comodidad. <strong>Los botones de la pantalla se ubicarán en ese lado</strong> para que no tenga que forzar sus brazos.
          </p>

          <div class="hand-selector-grid">
            <!-- TARJETA MANO IZQUIERDA -->
            <button
              type="button"
              class="hand-card-btn hand-left-card"
              :class="{ 'hand-card-active': manoDominante === 'IZQUIERDA' }"
              :aria-pressed="manoDominante === 'IZQUIERDA'"
              @click="selectDominantHand('IZQUIERDA')"
            >
              <div class="hand-card-icon">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="19" y1="12" x2="5" y2="12"></line>
                  <polyline points="12 19 5 12 12 5"></polyline>
                </svg>
              </div>
              <div class="hand-card-text">
                <strong class="hand-card-name">Mano Izquierda (Zurdo)</strong>
                <span class="hand-card-desc">
                  Los botones de acción y menús se ubicarán en el <strong>lado izquierdo</strong> de la pantalla.
                </span>
              </div>
              <div class="hand-card-check" v-if="manoDominante === 'IZQUIERDA'">
                ✓ Seleccionada
              </div>
            </button>

            <!-- TARJETA MANO DERECHA -->
            <button
              type="button"
              class="hand-card-btn hand-right-card"
              :class="{ 'hand-card-active': manoDominante === 'DERECHA' }"
              :aria-pressed="manoDominante === 'DERECHA'"
              @click="selectDominantHand('DERECHA')"
            >
              <div class="hand-card-icon">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                  <polyline points="12 5 19 12 12 19"></polyline>
                </svg>
              </div>
              <div class="hand-card-text">
                <strong class="hand-card-name">Mano Derecha (Diestro)</strong>
                <span class="hand-card-desc">
                  Los botones de acción y menús se ubicarán en el <strong>lado derecho</strong> de la pantalla.
                </span>
              </div>
              <div class="hand-card-check" v-if="manoDominante === 'DERECHA'">
                ✓ Seleccionada
              </div>
            </button>
          </div>
        </div>

        <!-- 4. Nivel de Movilidad & Avatar -->
        <div class="form-row-2">
          <!-- Dificultad / Movilidad -->
          <div class="form-field">
            <label class="field-label">Nivel de Movilidad:</label>
            <div class="mobility-selector">
              <button
                type="button"
                class="diff-btn"
                :class="{ 'diff-btn-active': dificultad === 'facil' }"
                @click="dificultad = 'facil'"
              >
                Suave / Asistido
              </button>
              <button
                type="button"
                class="diff-btn"
                :class="{ 'diff-btn-active': dificultad === 'medio' }"
                @click="dificultad = 'medio'"
              >
                Intermedio
              </button>
              <button
                type="button"
                class="diff-btn"
                :class="{ 'diff-btn-active': dificultad === 'adaptado' }"
                @click="dificultad = 'adaptado'"
              >
                Sentado / Adaptado
              </button>
            </div>
          </div>

          <!-- Avatar -->
          <div class="form-field">
            <label class="field-label">Icono o Avatar:</label>
            <div class="avatar-pill-row">
              <button
                v-for="av in avatarOptions"
                :key="av"
                type="button"
                class="av-opt-btn"
                :class="{ 'av-active': avatar === av }"
                @click="avatar = av"
              >
                {{ av }}
              </button>
            </div>
          </div>
        </div>

        <!-- Mensaje de Error si falta algún dato -->
        <div v-if="errorMessage" class="error-banner" role="alert">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          <span>{{ errorMessage }}</span>
        </div>

        <!-- Botones de Acción Final -->
        <div
          class="form-submit-row"
          :class="{
            'submit-left': manoDominante === 'IZQUIERDA',
            'submit-right': manoDominante === 'DERECHA',
          }"
        >
          <button
            type="submit"
            class="btn-motriz-primary btn-save-patient"
            :disabled="isSaving || saveSuccess"
          >
            <span v-if="isSaving">Guardando en Base de Datos...</span>
            <span v-else-if="saveSuccess">¡Guardado con Éxito! ✓</span>
            <span v-else>Guardar y Continuar</span>
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.initial-form-card.is-existing { width: calc(111.11vw - 36px); max-width: 1240px; height: calc(111.11dvh - 36px); display: flex; flex-direction: column; }
.is-existing .existing-profiles-drawer { min-height: 0; flex: 1; display: flex; flex-direction: column; margin: 0; padding: 20px; }
.is-existing .existing-grid { flex: 1; min-height: 0; max-height: none; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); align-content: start; gap: 16px; overflow-y: auto; padding: 4px; }
.is-existing .existing-card-btn { min-height: 110px; padding: 20px; gap: 18px; border-radius: 18px; }
.is-existing .p-emoji { font-size: 2.6rem; }
.is-existing .p-name { font-size: 1.25rem; }
.is-existing .p-meta { font-size: 1rem; line-height: 1.5; }
.is-existing .p-info { min-width: 0; overflow-wrap: anywhere; }
.is-existing .welcome-back { align-self: flex-start; flex-shrink: 0; }
.is-existing #profile-search { min-height: 54px; flex-shrink: 0; }
.initial-form-card.is-welcome { overflow: visible; }
.welcome-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; margin: 28px 0; }
.welcome-option { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 30px 22px; background: var(--motriz-bg-warm); border: 2px solid var(--motriz-card-border); border-radius: 22px; color: var(--motriz-text-main); font: inherit; text-align: center; cursor: pointer; }
.welcome-option strong { font-size: 1.5rem; color: var(--motriz-red-primary); }
.welcome-option span { line-height: 1.5; }
.welcome-option:hover, .welcome-option:focus-visible { border-color: var(--motriz-red-primary); box-shadow: var(--motriz-shadow-md); }
.welcome-symbol { font-size: 2.8rem; color: var(--motriz-red-primary); }
.welcome-back { position: absolute; top: 0; left: 0; margin: 0; min-height: 44px; padding: 10px 18px; font-size: 1rem; }
#profile-search { box-sizing: border-box; width: 100%; margin-bottom: 20px; }
@media (max-width: 600px) { .welcome-options { grid-template-columns: 1fr; gap: 12px; margin: 16px 0 0; } .welcome-option { padding: 16px; gap: 8px; } }
@media (max-height: 560px) { .is-welcome .welcome-options { margin: 12px 0 0; gap: 12px; } .is-welcome .welcome-option { padding: 12px; gap: 6px; } .is-welcome .welcome-symbol { font-size: 2rem; } }

.initial-form-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: radial-gradient(circle at center, rgba(30, 20, 15, 0.72) 0%, rgba(10, 5, 2, 0.94) 100%);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  box-sizing: border-box;
  overflow: hidden;
}

.initial-form-card {
  width: 100%;
  max-width: 620px;
  box-sizing: border-box;
  zoom: 0.9;
  max-height: calc(111.11dvh - 36px);
  overflow-y: auto;
  background: #FFFDF9;
  border: 2.5px solid #E6D2BD;
  border-radius: 22px;
  padding: 20px 26px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.8) inset;
  animation: formSlideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1);
  transition: all 0.3s ease;
}

@keyframes formSlideUp {
  from {
    opacity: 0;
    transform: translateY(20px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

/* Header */
.form-header {
  position: relative;
  min-height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 135px;
  text-align: center;
  margin-bottom: 18px;
  flex-shrink: 0;
}
.is-welcome .form-header { padding: 0; }
@media (max-width: 600px) { .form-header { padding: 56px 0 0; } }



.header-title {
  font-size: 1.48rem;
  font-weight: 900;
  color: #2D1A1E;
  margin: 0 0 4px;
  line-height: 1.15;
}



/* Quick switch */


.existing-profiles-drawer {
  background: #F4EFEB;
  border: 2px solid #DECFC1;
  border-radius: 14px;
  padding: 12px;
  margin-bottom: 14px;
}



.existing-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 8px;
  max-height: 150px;
  overflow-y: auto;
}

.existing-card-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  background: #FFFDF9;
  border: 2px solid #D5C2B1;
  border-radius: 10px;
  text-align: left;
  cursor: pointer;
  transition: all 0.18s;
}

.existing-card-btn:hover {
  border-color: #8C1D2C;
  transform: translateY(-2px);
}

.existing-active {
  border-color: #8C1D2C;
  background: #FDF1F3;
}

.p-emoji {
  font-size: 1.5rem;
}

.p-name {
  display: block;
  font-size: 0.9rem;
  color: #2D1A1E;
}

.p-meta {
  display: block;
  font-size: 0.74rem;
  color: #6E5E56;
}

/* Main Form Elements */
.main-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field-label {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 0.92rem;
  font-weight: 700;
  color: #38241D;
}

.required-star {
  color: #C02638;
}

.input-large {
  font-size: 1.05rem;
  padding: 9px 14px;
  border-radius: 10px;
  border: 2px solid #D5C2B1;
  background: #FFFFFF;
}

.input-large:focus {
  border-color: #8C1D2C;
  outline: none;
  box-shadow: 0 0 0 3px rgba(140, 29, 44, 0.15);
}

.form-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

/* Stepper Input */
.stepper-input {
  display: flex;
  align-items: center;
  border: 2px solid #D5C2B1;
  border-radius: 10px;
  overflow: hidden;
  background: #FFFFFF;
}

.btn-stepper {
  width: 40px;
  height: 40px;
  background: #F4EFEB;
  border: none;
  font-size: 1.3rem;
  font-weight: 700;
  color: #8C1D2C;
  cursor: pointer;
  transition: background 0.15s;
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-stepper:hover {
  background: #E8DED3;
}

.input-stepper {
  flex: 1;
  border: none;
  text-align: center;
  font-size: 1.08rem;
  font-weight: 800;
  color: #2D1A1E;
  padding: 6px;
  background: transparent;
}

.field-hint {
  font-size: 0.74rem;
  color: #7A6961;
}

/* DOMINANT HAND SECTION */
.dominant-hand-section {
  background: #FAF6F0;
  border: 2px dashed #CBB5A1;
  border-radius: 14px;
  padding: 12px 14px;
}

.section-explanation {
  margin: 0 0 10px;
  font-size: 0.82rem;
  color: #55443B;
  line-height: 1.35;
}

.hand-selector-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.hand-card-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 12px 12px;
  background: #FFFFFF;
  border: 2.5px solid #D8C7B8;
  border-radius: 14px;
  cursor: pointer;
  transition: all 0.22s cubic-bezier(0.16, 1, 0.3, 1);
  position: relative;
}

.hand-card-btn:hover {
  border-color: #8C1D2C;
  transform: translateY(-2px);
  box-shadow: 0 8px 18px rgba(140, 29, 44, 0.12);
}

.hand-card-active {
  border-color: #8C1D2C !important;
  background: #FFF5F6 !important;
  box-shadow: 0 6px 18px rgba(140, 29, 44, 0.2) !important;
  transform: scale(1.015);
}

.hand-card-icon {
  font-size: 2rem;
  margin-bottom: 4px;
  filter: drop-shadow(0 3px 4px rgba(0, 0, 0, 0.1));
}

.hand-card-name {
  font-size: 1rem;
  font-weight: 800;
  color: #2D1A1E;
  margin-bottom: 3px;
}

.hand-card-desc {
  font-size: 0.78rem;
  color: #63534C;
  line-height: 1.25;
}

.hand-card-check {
  margin-top: 6px;
  padding: 2px 10px;
  background: #8C1D2C;
  color: #FFFFFF;
  border-radius: 9999px;
  font-size: 0.74rem;
  font-weight: 800;
  letter-spacing: 0.04em;
}

/* Mobility & Avatar */
.mobility-selector {
  display: flex;
  gap: 6px;
}

.diff-btn {
  flex: 1;
  padding: 7px 6px;
  font-size: 0.8rem;
  font-weight: 700;
  background: #FFFFFF;
  border: 2px solid #D5C2B1;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.15s;
}

.diff-btn-active {
  background: #8C1D2C;
  color: #FFFFFF;
  border-color: #8C1D2C;
}

.avatar-pill-row {
  display: flex;
  gap: 6px;
}

.av-opt-btn {
  flex: 1;
  height: 36px;
  font-size: 1.25rem;
  background: #FFFFFF;
  border: 2px solid #D5C2B1;
  border-radius: 10px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s;
}

.av-active {
  border-color: #8C1D2C;
  background: #FFF0F2;
  transform: scale(1.06);
}

/* Error */
.error-banner {
  padding: 8px 14px;
  background: #FFEBEE;
  border: 1.5px solid #FFCDD2;
  border-radius: 10px;
  color: #C62828;
  font-weight: 700;
  font-size: 0.88rem;
}

/* Submit Row - Reposiciona los botones según la mano dominante */
.form-submit-row {
  display: flex;
  margin-top: 6px;
  transition: all 0.3s ease;
}

.submit-left {
  justify-content: flex-start;
}

.submit-right {
  justify-content: flex-end;
}

.btn-save-patient {
  padding: 12px 28px;
  font-size: 1.1rem;
  font-weight: 900;
  border-radius: 9999px;
  min-width: 240px;
  box-shadow: 0 8px 20px rgba(140, 29, 44, 0.32);
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.btn-save-patient:hover:not(:disabled) {
  transform: translateY(-2px) scale(1.02);
  box-shadow: 0 12px 26px rgba(140, 29, 44, 0.42);
}

.btn-save-patient:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

@media (max-width: 720px) {
  .initial-form-card {
    padding: 18px 16px;
  }
  .form-row-2, .hand-selector-grid {
    grid-template-columns: 1fr;
  }
  .form-submit-row {
    justify-content: center !important;
  }
  .btn-save-patient {
    width: 100%;
  }
}

/* Formulario amplio: datos personales a la izquierda y lateralidad a la derecha. */
.initial-form-card.is-create { max-width: 1080px; }
.is-create .main-form { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 18px 24px; align-items: start; }
.is-create .main-form > .form-field:first-child { grid-column: 1; grid-row: 1; }
.is-create .main-form > .form-row-2:nth-child(2) { grid-column: 1; grid-row: 2; }
.is-create .dominant-hand-section { grid-column: 2; grid-row: 1 / 3; }
.is-create .main-form > .form-row-2:nth-child(4), .is-create .error-banner, .is-create .form-submit-row { grid-column: 1 / -1; }
.is-create .field-label { font-size: 1.05rem; }
.is-create .input-large, .is-create .input-stepper { box-sizing: border-box; width: 100%; min-width: 0; font-size: 1.15rem; min-height: 50px; }
.is-create .btn-stepper { min-width: 48px; height: 50px; flex-shrink: 0; }
.is-create .stepper-input { min-width: 0; }
.is-create .field-hint, .is-create .section-explanation, .is-create .hand-card-desc { font-size: .95rem; }
.is-create .hand-card-btn { min-height: 150px; }
.is-create .hand-card-name { font-size: 1.1rem; }
.is-create .diff-btn, .is-create .av-opt-btn { min-height: 50px; font-size: 1rem; }
.is-create .av-opt-btn { font-size: 1.5rem; }
.is-create .avatar-pill-row { flex-wrap: wrap; }
.is-create .av-opt-btn { flex: 1 0 40px; }
.is-create .form-submit-row { position: sticky; bottom: -20px; background: var(--motriz-bg-card); padding: 10px 0; }
@media (max-width: 800px) {
  .is-create .main-form { display: flex; flex-direction: column; gap: 16px; }
  .is-create .main-form > * { width: 100%; box-sizing: border-box; }
  .is-create .form-row-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .is-create .hand-selector-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .is-create .hand-card-btn { min-height: 130px; padding: 10px; }
}
@media (max-width: 440px) { .is-create .form-row-2:nth-child(4) { grid-template-columns: 1fr; } }
</style>

