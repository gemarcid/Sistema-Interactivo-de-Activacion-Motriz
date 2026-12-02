# 02 — Visión Artificial, Cámara y Cursor Gestual

Este módulo gestiona la cámara web compartida, la detección de postura corporal, la detección dedicada de dedos y la interacción gestual sin contacto.

---

## 1. Detector de Postura Corporal
**Archivo:** `src/services/poseDetector.js`
- `initializePoseDetector()`: descarga/carga el runtime WASM de `@mediapipe/tasks-vision` (`0.10.35`) y el modelo `pose_landmarker_lite`. Configura `runningMode: 'VIDEO'` y `numPoses: 1`. Intenta usar aceleración `GPU` y, si falla, hace *fallback* automático a `CPU`.

---

## 2. Detector de Manos y Dedos (Aislado para *Cuenta con los Dedos*)
**Archivo:** `src/services/handDetector.js`
- `HAND_CONNECTIONS`: arreglo de pares de índices `[a, b]` para dibujar los huesos de la mano (21 landmarks).
- `initializeHandDetector()`: inicializa `HandLandmarker` con `numHands: 2` (permite contar de 1 a 10 dedos usando una o ambas manos), con *fallback* GPU → CPU.
- `dist(a, b)`: calcula la distancia euclidiana 2D entre dos landmarks.
- `countHandFingers(landmarks)`: cuenta los dedos extendidos de una mano usando distancias relativas a la muñeca (`0`) y nudillos (`5, 17`), lo que tolera inclinaciones de la mano.
- `countAllFingers(landmarksList)`: suma los dedos extendidos de todas las manos detectadas y retorna `{ totalFingers, perHand }`.

**Archivo:** `src/composables/useHandDetection.js`
- `useHandDetection()`: composable exclusivo para el juego de dedos que reutiliza el `stream` activo de `useCamera()`.
  - `start()` / `stop()`: inicia o detiene el bucle `requestAnimationFrame` sobre un `<video>` oculto ejecutando `detectForVideo`.
  - `mapPoint(pt, canvasWidth, canvasHeight)`: adapta coordenadas normalizadas espejadas (`1 - pt.x`) al ajuste `object-fit: cover` de la pantalla.
  - `drawHands(ctx, width, height, highlightMatched)`: dibuja en canvas las conexiones y puntas de dedos en tiempo real.

---

## 3. Cámara Compartida y Estado Corporal Global
**Archivo:** `src/composables/useCamera.js`
- `useCamera()`: mantiene un estado global único para que cambiar entre vistas no apague ni parpadee la webcam.
  - `refreshCameras()`: enumera dispositivos de video disponibles (`enumerateDevices`).
  - `initCamera(videoElement)`: inicializa `PoseLandmarker` si no está cargado y solicita acceso a la cámara (`getUserMedia` ideal `1280x720`).
  - `switchCamera(deviceId)` / `setSecondaryCamera(deviceId)`: permite cambiar la cámara principal o habilitar una segunda cámara de apoyo.
  - `attachVideo(videoElement)` / `attachSecondaryVideo(videoElement)`: enlaza el `MediaStream` activo a un elemento `<video>`.
  - Actualiza `bodyState` (`landmarks`, `mapped`, `points`, `segments`, `centerPoint`, `headY`, `feetY`, `armSpan`), `bodyDetected`, `isAligned` y `alignmentScore`.

**Archivo:** `src/components/layout/MotrizBackgroundCamera.vue`
- Renderiza la cámara de fondo espejada (`transform: scaleX(-1)`) ocupando toda la pantalla detrás de las vistas transparentes.

---

## 4. Colisiones Corporales
**Archivo:** `src/game/bodyCollision.js`
- `mapLandmark(landmark, stage, video)`: convierte coordenadas normalizadas de MediaPipe a coordenadas de pantalla considerando espejo horizontal y relación de aspecto.
- `buildBodyInteraction(landmarks, stage, video)`: construye los puntos y segmentos corporales interactivos (brazos, piernas, torso) usados en los juegos de globos.
- `findBodyHit(balloon, body)`: calcula la distancia mínima punto-segmento (`distanceSquaredPointToSegment`) para detectar si el cuerpo o mano tocó un objetivo circular.

---

## 5. Cursor Virtual de Mano
**Archivo:** `src/composables/useHandCursor.js`
- `handCursorState`: estado reactivo global con posición `{ x, y }`, estado `active`, progreso de *dwell* y elemento objetivo.
- `useHandCursor()`: expone `setMouseOnly(enabled)` (desactiva el cursor gestual en formularios o modales donde conviene solo mouse), `setHandCursorEnabled` y `setHandCursorArea` (restringe la zona activa cuando es necesario).

**Archivo:** `src/components/layout/MotrizHandCursor.vue`
- Dibuja el puntero flotante en pantalla y el aro de carga cuando el usuario mantiene la mano sobre un botón para ejecutar el *Dwell Click*.
