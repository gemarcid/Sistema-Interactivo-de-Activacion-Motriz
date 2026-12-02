# 05 — Juegos Terapéuticos y Efectos

Este módulo contiene el selector de juegos estilo *WiiFlow*, los mini-juegos cognitivo-motrices, la ruta independiente UNACH CIF y la pantalla final de estrellas.

---

## 1. Selector de Juegos Estilo *WiiFlow*
**Archivo:** `src/components/views/MotrizTestingLabView.vue`
- Presenta un carrusel 3D transparente sobre la cámara en vivo usando los colores del tema (`--motriz-red-primary`, `--motriz-bg-card`, `--motriz-gold`).
- `getCircularOffset(index)` y `getCoverStyle(index)`: calculan la posición 3D (`translateX`, `translateZ`, `rotateY`, `scale`) de cada carátula en el *coverflow*.
- `prevGame()`, `nextGame()`, `selectOrLaunch(index)`, `handleKeydown(event)`: permiten navegar con flechas laterales, puntos inferiores, clic/dwell o teclado (`ArrowLeft`, `ArrowRight`, `Enter`).
- `handleGameFinish(tab, payload)`: prepara los resultados (`score`, `hits`, `requested`, `timeSpent`, `stars`) y muestra `MotrizCompletedView`, cerrando la sesión como `FINALIZADA`.

---

## 2. Ordena los Números (Ecuaciones Simples)
- **Vista:** `src/components/views/MotrizMathOrderView.vue` — envuelve `MotrizCalibrationView` (`mode="math-order"`, cintura para arriba) y `MotrizMathOrderGame`.
- **Juego:** `src/components/games/MotrizMathOrderGame.vue` — el paciente toma tarjetas numéricas con sus manos y las coloca en dos casillas para resolver sumas/restas (5 rondas), registrando `game: 'math'` vía `useActivityRecorder`.
- **Lógica matemática:** `src/game/mathOrder/mathEquations.js`
  - `createEquation(round)`: genera la operación y resultado objetivo según la ronda.
  - `generateCardPool(equation)`: crea las 4 opciones numéricas (2 correctas + 2 distractores).
  - `validateSolution(firstVal, secondVal, operator, target)`: valida si los dos números elegidos resuelven la ecuación.

---

## 3. Mueve y Recuerda (Memoria Motriz)
- **Vista:** `src/components/views/MotrizMoveRememberView.vue` — 12 segundos para memorizar 4 posturas y luego ejecutarlas en orden frente a la cámara, registrando `game: 'memory'`.
- **Secuencia y puntaje:** `src/game/moveRemember/round.js`
  - `movements`: catálogo de posturas soportadas.
  - `generateSequence(random)`: genera la secuencia de `ROUND_LENGTH = 4` posturas.
  - `scoreRound(total, correct, orderErrors, hintsUsed)`: calcula el puntaje y estrellas de la ronda.
- **Reconocimiento de postura:** `src/game/moveRemember/poseRecognition.js`
  - `measurePose(landmarks, aspect)`: extrae ángulos de brazos y equilibrio.
  - `hasPoseTracking(pose, movement)` y `recognizePose(pose, targets)`: determinan qué postura está realizando el usuario.
  - `createPoseTracker(holdMs = 850)`: exige sostener la postura durante 850 ms para evitar falsos positivos.

---

## 4. Globos de Colores y Desafío UNACH CIF
- **Globos de Colores (`src/components/games/balloons/BalloonColorGame.vue`):** juego cognitivo-motor con color objetivo indicado arriba, combo y discriminación de globos correctos vs incorrectos (`game: 'balloons'`).
- **Desafío UNACH CIF (`src/components/games/balloons/BalloonOriginalCIF.vue`):** juego de detección corporal completa con objetivos de programación, IA y ciberseguridad (`game: 'cif'`). Está oculto del menú de Juegos y se accede por URL en `/desafio-unach` (gestionado en `src/App.vue`).

---

## 5. Cuenta con los Dedos
- **Vista y Calibración:** `src/components/views/MotrizFingerCountView.vue`
  - Usa `useHandDetection()` para dibujar en vivo el esqueleto de 21 puntos de las manos y una silueta discontinua de dos manos abiertas (`drawSingleHandSilhouette`). Cuando detecta dedos visibles, la silueta pasa a verde.
- **Juego:** `src/components/games/MotrizFingerCountGame.vue`
  - Muestra un número objetivo (1–5 en las primeras rondas, hasta 10 usando ambas manos) y una barra de estabilidad (`HOLD_MS = 1050` ms) que se llena al mantener esa cantidad de dedos frente a la cámara.
  - `recordFingers(timing, status)`: registra `game: 'fingers'` (`solved`, `totalRounds`, `score`) para los reportes.

---

## 6. Pantalla de Completado y Efectos Visuales
- `src/components/views/MotrizCompletedView.vue`: muestra trofeo dorado, 1 a 3 estrellas animadas, métricas de la actividad y botones para repetir o volver al menú.
- `src/effects/particles.js`: `burst`, `updateParticles`, `drawParticles`, `clearParticles` (explosiones de partículas al estallar globos).
- `src/effects/rainbow.js`: `rainbowColors`, `getRainbowColor`.
- `src/effects/bodyConnections.js`: `BODY_CONNECTIONS` para dibujar líneas del esqueleto corporal.
