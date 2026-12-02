# 04 — Evaluaciones Clínicas

Este módulo agrupa las pruebas estandarizadas para evaluar equilibrio, marcha y control postural.

---

## 1. Hub de Evaluaciones
**Archivo:** `src/components/views/MotrizEvaluationsView.vue`
- `openRomberg()`, `openWalkTest()`, `openUnipodal()`: inician sesión en `useSessionReports()` (`reports.startSession()`), reproducen tono de selección y activan la prueba correspondiente (`'romberg'`, `'walk-test'`, `'unipodal'`).
- `returnHub(status)`: cierra la sesión activa (`FINALIZADA` o `CANCELADA`) y regresa al selector de evaluaciones.
- `handleRombergFinish()`, `handleWalkTestFinish()`, `handleUnipodalFinish()`: cierran la prueba como `FINALIZADA`.

---

## 2. Calibración Postural Reutilizable
**Archivo:** `src/components/views/MotrizCalibrationView.vue`
- Modos soportados: `'full'` (cuerpo completo), `'lower-body'` (cintura para abajo), `'upper-body'` / `'math-order'` (cintura para arriba).
- `startRenderLoop()` y `drawCalibrationSilhouette(ctx, width, height, aligned, detected)`: dibujan sobre canvas la silueta guía discontinua; cuando `isAligned` pasa a verdadero, la silueta brilla en verde y suena `playSuccessChime()`.

---

## 3. Prueba de Equilibrio Estático (Romberg)
**Archivo:** `src/components/evaluations/MotrizRombergTest.vue`
- Duración: dos fases de 30 segundos (`phase1`: ojos abiertos, `phase2`: ojos cerrados).
- `trackingLoop()`: calcula el desplazamiento del Centro de Masa (`bodyState.centerPoint`) respecto a `baseline`, acumulando `maxSwayX`, `maxSwayY`, `pathLength` y `activeTrajectory`. Si supera el umbral de seguridad, detiene la fase (`handleExcessiveSway`).
- `rombergRatio` y `clinicalOutcome`: calculan la razón entre oscilación con ojos cerrados y abiertos.
- `drawLiveScreenOverlay()`, `drawMiniRadar()`, `drawReportChart()`: dibujan diana visual, radar en vivo y estatocinesigrama comparativo final.
- `recordBalance(timing, status)`: emite el evento `'activity'` con `game: 'romberg'`, `phase1`, `phase2` y `rombergRatio`.

---

## 4. Test de Marcha
**Archivo:** `src/components/views/MotrizWalkTestView.vue`
- Mide caminata en el lugar durante 30 segundos tras calibración de cuerpo completo.
- Registra pasos alternados, cadencia (`steps/min`), amplitud articular máxima (ROM) de rodillas izquierda/derecha, cadera, hombros, codos, encogimiento vertical del torso, inclinación lateral del tronco y oscilación del CoM.
- `recordWalk(status)` / `emitWalk(timing, status)`: emiten `'activity'` con `game: 'walk'` y todas las métricas biomecánicas.

---

## 5. Prueba de Estación Unipodal
**Archivo:** `src/components/evaluations/MotrizUnipodalTest.vue`
- Duración: 30 segundos en apoyo monopodal tras calibración `'full'`.
- `trackingLoop()`: detecta automáticamente qué tobillo (`27` izquierdo o `28` derecho) está más elevado y calcula:
  - **Altura del pie elevado** (`footHeightPct`, `maxFootHeightPct`, `avgFootHeightPct`): porcentaje relativo al largo de la pierna.
  - **Estiramiento / encogimiento** (`angle3(hip, knee, ankle)`): registra ángulo mínimo (encogida), máximo (estirada) y rango articular (`kneeRom`).
  - **Movimiento del pie elevado** (`footPathLength`, `maxFootSway`): desplazamiento acumulado y máximo del tobillo elevado.
  - **Tiempo sostenido y apoyos** (`heldSeconds`, `heldPct`, `dropCount`): tiempo manteniendo el pie sobre el umbral de elevación (`>= 8%`).
  - **Oscilación del Centro de Masa** (`maxSwayX`, `maxSwayY`, `comPathLength`).
- `drawLiveOverlay()`, `drawMiniRadar()`, `drawReportChart()`: dibujan línea base del pie de apoyo, barra vertical de elevación, esqueleto de la pierna elevada, radar en vivo y trayectoria final del CoM.
- `recordUnipodal(timing, status)`: emite `'activity'` con `game: 'unipodal'` y el objeto `unipodal`.
