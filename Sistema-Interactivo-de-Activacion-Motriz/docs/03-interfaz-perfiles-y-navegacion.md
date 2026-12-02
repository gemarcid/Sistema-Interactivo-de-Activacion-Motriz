# 03 — Interfaz Principal, Perfiles, Lateralidad y Audio

Este módulo coordina la navegación general, los perfiles de pacientes, el tema visual y los efectos de audio.

---

## 1. Orquestador Principal
**Archivo:** `src/App.vue`
- Gestiona `currentView` (`'home'`, `'lab'`, `'evaluations'`, `'unach-cif'`) y los modales (`showInitialForm`, `showProfileModal`, `showProgressModal`, `showSettingsModal`, `showHelpModal`).
- `isUnachRoute()`: detecta si la URL es `/desafio-unach` o `#/desafio-unach` para abrir directamente `BalloonOriginalCIF` oculto del menú normal.
- `isGameView`: propiedad computada que activa `:autohide="true"` en `MotrizHeader` cuando hay un juego o evaluación activa.
- `handleStartNewGame()`: inicia sesión de reporte (`reports.startSession()`) y abre el selector de juegos (`currentView = 'lab'`).
- `handleOpenEvaluations()`: abre el módulo de evaluaciones (`currentView = 'evaluations'`).
- `handleExitToHome()`: regresa al menú principal, limpia la ruta `/desafio-unach` si estaba activa y cierra la sesión de reporte como `FINALIZADA` (si hubo actividades) o `CANCELADA`.
- `handleHeaderBack()`: vuelve al sub-hub correspondiente (`labRef.value?.goBackToHub()` o `evalRef.value?.goBackToHub()`) o al menú principal.

---

## 2. Menú Principal y Cabecera
**Archivo:** `src/components/views/MotrizHomeView.vue`
- Muestra la píldora superior de estado de cámara/paciente y el dock lateral ergonómico (izquierda o derecha según mano dominante) con 3 botones principales en orden:
  1. **EVALUACIONES** (`handleEvaluations` → emite `'open-evaluations'`)
  2. **JUEGOS** (`handleStart` → emite `'start-game'`)
  3. **PACIENTES** (`handleProfile` → emite `'create-profile'`)
- `handleToggleHand()`: alterna la mano dominante entre izquierda y derecha (`toggleDominantHand`).

**Archivo:** `src/components/layout/MotrizHeader.vue`
- Barra superior con logo SIAM, píldora del paciente activo, botón **Reportes**, alternador de mano dominante, botón **Volver** contextual y accesos a Configuración y Ayuda.
- Soporta modo `autohide` con zona sensible superior (`header-hover-hotspot`) para ocultarse durante los juegos y mostrarse al subir el cursor.

---

## 3. Gestión de Perfiles y Pacientes
**Archivo:** `src/composables/useProfiles.js`
- Mantiene la lista de perfiles en memoria y sincronizada con `localStorage` y Cloudflare D1.
- `persistToDatabase(profileData)`: guarda un nuevo paciente mediante `window.apiSiam.pacientes.crearPerfil` (Electron) o `POST /api/pacientes` (Vite).
- `updateHandInDatabase(idPerfil, manoDominante)`: persiste el cambio de mano dominante en la base de datos.
- `syncFromDatabase(force)`: obtiene los perfiles registrados en D1 y los combina con el estado local.
- `useProfiles()`: expone `profiles`, `activeProfile`, `isLeftHanded`, `isRightHanded`, `dominantHand`, `toggleDominantHand`, `ensureProfileSaved`, etc.

**Formularios y Modales:**
- `src/components/forms/MotrizInitialForm.vue`: formulario inicial para registrar o seleccionar un paciente al abrir la app.
- `src/components/modals/MotrizProfileModal.vue`: lista, crea y cambia el paciente activo.
- `src/components/modals/MotrizSettingsModal.vue`: selección de cámara principal/secundaria, volumen de audio y ajustes.
- `src/components/modals/MotrizHelpModal.vue`: guía rápida para cuidadores y kinesiólogos.

---

## 4. Audio Sintetizado (Sin archivos MP3/WAV)
**Archivo:** `src/composables/useAudio.js`
- `getAudioContext()`: inicializa o reanuda el `AudioContext` del navegador.
- `playClickTone()`: tono corto de confirmación al pulsar botones.
- `playSelectTone()`: tono ascendente suave al elegir una actividad.
- `playSuccessChime()`: acorde armónico de acierto.
- `playPopTone()`: sonido breve de burbuja/error suave.
- `playFanfareTune()`: melodía de celebración al completar un nivel o evaluación.

---

## 5. Tema Visual
**Archivo:** `src/styles/motriz-theme.css`
- Define las variables CSS globales (`--motriz-bg-warm`, `--motriz-bg-card`, `--motriz-card-border`, `--motriz-red-primary`, `--motriz-amber`, `--motriz-gold`, `--motriz-text-main`) y las clases de botones 3D (`.btn-motriz-primary`, `.btn-motriz-secondary`).
