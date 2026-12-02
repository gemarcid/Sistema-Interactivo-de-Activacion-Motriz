# 01 — Arquitectura General y Librerías

## Conceptos Fundamentales del Sistema

### 1. Edge AI (Visión Artificial en el Navegador)
Todo el procesamiento de imagen de la cámara web ocurre **localmente en el dispositivo del usuario** mediante WebAssembly y WebGL (GPU) o CPU. Esto permite:
- **Baja latencia** sin depender de enviar video por red.
- **Privacidad médica de retención cero (RNF6)**: ningún cuadro de video se guarda en disco ni sale del equipo.

### 2. Landmarks (Puntos Clave Anatómicos)
- **Cuerpo (`PoseLandmarker`)**: extrae **33 puntos** normalizados (`x, y, z, visibility`) entre `0` y `1`, cubriendo cabeza, hombros (`11, 12`), codos (`13, 14`), muñecas (`15, 16`), manos (`19, 20`), caderas (`23, 24`), rodillas (`25, 26`) y tobillos (`27, 28`).
- **Manos (`HandLandmarker`)**: extrae **21 puntos por mano** (muñeca `0`, nudillos y falanges hasta las puntas `4, 8, 12, 16, 20`) para detectar dedos levantados en **Cuenta con los Dedos**.

### 3. Dwell Click (Clic por Permanencia)
Permite operar botones y tarjetas sin mouse: cuando el puntero virtual controlado por la mano permanece dentro de un elemento interactivo durante un umbral de tiempo, se dispara un clic automático.

### 4. Persistencia Híbrida (Vite Middleware + Electron IPC → Cloudflare D1)
Los servicios del frontend (`src/services/sessionReports.js` y `src/composables/useProfiles.js`) detectan automáticamente si la aplicación corre en **Electron** (`window.apiSiam`) o en **Navegador/Vite** (`/api/*`):
- En **Electron**, las llamadas pasan por `preload.cjs` e `ipcMain` hacia los controladores en `src/database/controllers/`.
- En **Vite**, el plugin `sqliteApiPlugin` (`vite.config.js`) intercepta `/api/pacientes` y `/api/reportes` y llama a los mismos controladores.
- Todos los controladores ejecutan consultas SQL contra **Cloudflare D1** vía API REST.

---

## Librerías Utilizadas (`package.json`)

| Librería | Versión | Propósito en SIAM |
|---|---|---|
| `vue` | `^3.4.0` | Framework principal de interfaz reactiva (Single File Components `.vue` con `<script setup>`). |
| `@mediapipe/tasks-vision` | `^0.10.35` | Motor de visión artificial de Google: provee `FilesetResolver`, `PoseLandmarker` (33 puntos del cuerpo) y `HandLandmarker` (21 puntos por mano). |
| `chart.js` / `vue-chartjs` | `^4.6.2` / `^5.3.7` | Renderizado de gráficos de barras en el modal de **Reportes** (`MotrizProgressModal.vue`) para evolución de actividades, tiempos y movilidad articular. |
| `pdf-lib` | `^1.17.1` | Generación de documentos **PDF vectoriales** multipágina (`src/services/reportPdf.js`) con tablas, notas clínicas y gráficos de barras nítidos. |
| `dotenv` | `^16.4.7` | Carga variables de entorno desde `.env` (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_DATABASE_ID`, `CLOUDFLARE_API_TOKEN`) en Node/Electron. |
| `vite` / `@vitejs/plugin-vue` | `^5.0.0` | Empaquetador, servidor de desarrollo con recarga en caliente (HMR) y middleware local de API. |
| `electron` | devDependency | Contenedor de escritorio basado en Chromium + Node.js para ejecutar la app sin navegador externo (`src/electron/main.js`). |
| `electron-builder` | devDependency | Empaquetador para generar ejecutables e instaladores nativos (`.AppImage`, `.deb`, `.exe`) en `release/`. |
| `wrangler` | `^4.166.0` | CLI de Cloudflare para administrar la base de datos D1 y aplicar migraciones como `src/database/init.sql`. |
