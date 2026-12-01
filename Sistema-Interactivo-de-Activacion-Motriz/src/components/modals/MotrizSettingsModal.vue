<script setup>
import { onMounted, ref } from 'vue'
import { playClickTone } from '../../composables/useAudio'
import { useCamera } from '../../composables/useCamera'

const emit = defineEmits(['close', 'open-original-cif'])

const soundEnabled = ref(true)
const mirrorMode = ref(true)
const showSkeleton = ref(true)
const highContrast = ref(false)
const cameraChanging = ref(false)
const cameraStatus = ref('')
const {
  availableCameras,
  selectedCameraId,
  secondaryCameraId,
  refreshCameras,
  switchCamera,
  setSecondaryCamera,
} = useCamera()

onMounted(() => {
  refreshCameras()
})

async function handleCameraChange(event) {
  const nextDeviceId = event.target.value
  if (!nextDeviceId) return

  cameraChanging.value = true
  cameraStatus.value = 'Cambiando cámara…'
  const switched = await switchCamera(nextDeviceId)
  cameraStatus.value = switched
    ? 'Vista principal actualizada.'
    : 'No se pudo abrir esa cámara. Revisa que siga conectada y prueba de nuevo.'
  cameraChanging.value = false
}

async function handleSecondaryCameraChange(event) {
  cameraChanging.value = true
  cameraStatus.value = event.target.value ? 'Conectando segunda cámara…' : 'Cerrando segunda vista…'
  const connected = await setSecondaryCamera(event.target.value)
  cameraStatus.value = connected
    ? (event.target.value ? 'Las dos cámaras están activas.' : 'Se dejó activa una cámara.')
    : 'No se pudo abrir la segunda cámara. Confirma que no esté ocupada por otra aplicación.'
  cameraChanging.value = false
}

async function handleRefreshCameras() {
  await refreshCameras()
  cameraStatus.value = `${availableCameras.value.length} cámara(s) disponible(s).`
}

function handleClose() {
  playClickTone()
  emit('close')
}

function handleOpenOriginalCIF() {
  playClickTone()
  emit('open-original-cif')
}
</script>

<template>
  <div class="motriz-modal-overlay" @click.self="handleClose">
    <div class="motriz-card settings-card">
      <div class="modal-top">
        <h2 class="settings-title">Configuración del Sistema</h2>
        <button type="button" class="close-x-btn" @click="handleClose">✕</button>
      </div>

      <div class="settings-list">
        <!-- Camera selection -->
        <div class="setting-item camera-setting-item">
          <div class="camera-setting-copy">
            <strong class="item-title">Vista principal</strong>
            <p class="item-desc">Esta cámara entrega el seguimiento corporal principal.</p>
            <p v-if="cameraStatus" class="camera-status" role="status">{{ cameraStatus }}</p>
          </div>
          <div class="camera-controls">
            <select
              class="camera-select"
              :value="selectedCameraId"
              :disabled="cameraChanging || availableCameras.length === 0"
              aria-label="Seleccionar cámara para la prueba"
              @change="handleCameraChange"
            >
              <option v-for="(camera, index) in availableCameras" :key="camera.deviceId || index" :value="camera.deviceId">
                {{ camera.label }}
              </option>
              <option v-if="availableCameras.length === 0" value="">No se detectaron cámaras</option>
            </select>
            <button
              type="button"
              class="btn-motriz-secondary camera-refresh-btn"
              :disabled="cameraChanging"
              @click="handleRefreshCameras"
            >
              Actualizar
            </button>
          </div>
        </div>

        <div class="setting-item camera-setting-item">
          <div class="camera-setting-copy">
            <strong class="item-title">Segunda cámara</strong>
            <p class="item-desc">Actívala para mostrar ambas vistas lado a lado.</p>
          </div>
          <div class="camera-controls">
            <select
              class="camera-select"
              :value="secondaryCameraId"
              :disabled="cameraChanging || availableCameras.length < 2"
              aria-label="Seleccionar segunda cámara"
              @change="handleSecondaryCameraChange"
            >
              <option value="">Sin segunda cámara</option>
              <option
                v-for="(camera, index) in availableCameras"
                :key="camera.deviceId || index"
                :value="camera.deviceId"
                :disabled="camera.deviceId === selectedCameraId"
              >
                {{ camera.label }}{{ camera.deviceId === selectedCameraId ? ' (vista principal)' : '' }}
              </option>
            </select>
          </div>
        </div>

        <!-- Sound effects -->
        <div class="setting-item">
          <div>
            <strong class="item-title">Efectos de sonido</strong>
            <p class="item-desc">Sonidos de confirmación e interacciones estilo Motriz.</p>
          </div>
          <input
            v-model="soundEnabled"
            type="checkbox"
            class="motriz-switch"
          />
        </div>

        <!-- Mirror Mode -->
        <div class="setting-item">
          <div>
            <strong class="item-title">Modo espejo en cámara</strong>
            <p class="item-desc">Invierte la imagen horizontalmente para mayor naturalidad.</p>
          </div>
          <input
            v-model="mirrorMode"
            type="checkbox"
            class="motriz-switch"
          />
        </div>

        <!-- Skeleton overlay -->
        <div class="setting-item">
          <div>
            <strong class="item-title">Visualizar puntos corporales</strong>
            <p class="item-desc">Muestra los puntos de seguimiento en manos y cuerpo.</p>
          </div>
          <input
            v-model="showSkeleton"
            type="checkbox"
            class="motriz-switch"
          />
        </div>

        <!-- RNF6 Retención Cero -->
        <div class="setting-item privacy-item">
          <div>
            <strong class="item-title">Privacidad y Retención Cero (RNF6)</strong>
            <p class="item-desc">
              El procesamiento de video se realiza 100% en la memoria RAM local.
              No se almacena ni transmite ninguna imagen ni video a servidores externos.
            </p>
          </div>
          <span class="active-badge">✓ Activo</span>
        </div>

        <!-- Switch to original test game -->
        <div class="setting-item test-game-item">
          <div>
            <strong class="item-title">Juego de prueba CIF original</strong>
            <p class="item-desc">Acceder a la pantalla de prueba técnica original con tecnologías y bugs.</p>
          </div>
          <button
            type="button"
            class="btn-motriz-secondary btn-test-switch"
            @click="handleOpenOriginalCIF"
          >
            Abrir prueba
          </button>
        </div>
      </div>

      <div class="modal-actions">
        <button
          type="button"
          class="btn-motriz-primary btn-save-settings"
          @click="handleClose"
        >
          Aceptar
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.settings-card {
  width: 100%;
  max-width: 580px;
  padding: 34px 38px;
  background: #FFFDF9;
}

.modal-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24px;
}

.settings-title {
  margin: 0;
  font-size: 1.85rem;
  font-weight: 900;
  color: var(--motriz-red-primary);
}

.close-x-btn {
  background: #EFE7DE;
  border: none;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  font-size: 1.1rem;
  font-weight: 800;
  color: var(--motriz-text-muted);
  cursor: pointer;
}

.settings-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-bottom: 28px;
}

.camera-setting-item {
  align-items: flex-start;
}

.camera-setting-copy {
  min-width: 0;
}

.camera-controls {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  width: min(42%, 220px);
  flex-shrink: 0;
}

.camera-select {
  width: 100%;
  min-height: 44px;
  padding: 8px 10px;
  border: 1.5px solid #D8C6B7;
  border-radius: 12px;
  background: #fff;
  color: var(--motriz-text-primary, #3D302B);
  font: inherit;
}

.camera-refresh-btn {
  min-height: 40px;
  padding: 7px 12px;
}

.camera-status {
  margin: 8px 0 0;
  color: var(--motriz-text-muted, #71645D);
  font-size: 0.9rem;
}

.setting-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background: #FDFBF7;
  border: 1.5px solid #EADBCC;
  border-radius: 20px;
  padding: 16px 20px;
}

.item-title {
  display: block;
  font-size: 1.05rem;
  color: var(--motriz-text-main);
  margin-bottom: 4px;
}

.item-desc {
  margin: 0;
  font-size: 0.84rem;
  color: var(--motriz-text-muted);
  line-height: 1.35;
}

.motriz-switch {
  width: 26px;
  height: 26px;
  accent-color: var(--motriz-red-primary);
  cursor: pointer;
}

.privacy-item {
  background: #F0FDF4;
  border-color: #BBF7D0;
}

.active-badge {
  background: #16A34A;
  color: #FFFFFF;
  font-size: 0.8rem;
  font-weight: 800;
  padding: 6px 14px;
  border-radius: 9999px;
  white-space: nowrap;
}

.test-game-item {
  background: #FFF7ED;
  border-color: #FED7AA;
}

.btn-test-switch {
  padding: 8px 18px;
  font-size: 0.95rem;
  white-space: nowrap;
}

.modal-actions {
  display: flex;
  justify-content: center;
}

.btn-save-settings {
  padding: 12px 38px;
  font-size: 1.2rem;
}
</style>
