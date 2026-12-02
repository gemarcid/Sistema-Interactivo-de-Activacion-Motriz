# 06 — Base de Datos (Cloudflare D1), Reportes, PDF y Electron

Este módulo cubre la persistencia remota en Cloudflare D1, el cálculo de reportes clínicos, la exportación a PDF/CSV y la empaquetación de escritorio con Electron.

---

## 1. Conexión e Inicialización de Cloudflare D1
- **Archivo:** `src/database/connection.js`
  - Lee `.env` (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_DATABASE_ID`, `CLOUDFLARE_API_TOKEN`) y ejecuta consultas SQL mediante `fetch` contra la API REST de Cloudflare D1 (`all`, `run`, `batch`).
- **Archivo:** `src/database/init.js` y `src/database/init.sql`
  - `initDatabase()`: verifica la conexión a D1 (`SELECT 1 AS ok`), valida tablas y aplica migraciones seguras (`mano_dominante`, `dificultad`, `avatar`, tabla `sesion_rendimiento`).

---

## 2. Controladores de Base de Datos (`src/database/controllers/`)
- `patientController.js`: `crearPerfil`, `obtenerPerfiles`, `actualizarManoDominante`.
- `sessionReportsController.js`:
  - `validateSnapshot(snapshot)`: valida integridad de actividades permitiendo `walk`, `memory`, `rest`, `math`, `balloons`, `cif`, `romberg`, `unipodal`, `fingers`.
  - `iniciar`, `guardar`, `listar`: crean sesiones idempotentes en D1 (`sesion_rendimiento` + `reporte`), guardan snapshots con control de `revision` y listan reportes por paciente.
- `metricsController.js`: `iniciarSesion`, `registrarTelemetria`, `finalizarSesion`.
- `authController.js`: `crearUsuario`, `obtenerUsuarios`, `registrarAuditoria`.

---

## 3. Grabación de Sesiones y Actividades en Frontend
- **Archivo:** `src/composables/useActivityRecorder.js`
  - `useActivityRecorder(mode, joints, checkpoint)`: muestrea cada 100 ms el desplazamiento de las articulaciones indicadas (`joints`) para clasificar segundos en `activeSeconds`, `observedIdleSeconds`, `trackingLostSeconds`, `restSeconds` y `memorySeconds`, emitiendo *checkpoints* cada 5 segundos.
- **Archivo:** `src/composables/useSessionReports.js`
  - `useSessionReports()`: gestiona `startSession`, `recordActivity`, `closeSession`, `retrySave` y cola de reintentos respaldada en `localStorage` por si falla temporalmente la red.
- **Archivo:** `src/services/sessionReports.js`
  - `requestReport(action, payload)`: enruta hacia `window.apiSiam.reportes` (Electron) o `/api/reportes` (Vite).

---

## 4. Procesamiento de Reportes, CSV y PDF
- **Archivo:** `src/game/sessionReport.js`
  - `summarizeActivities(activities)`: suma tiempos y contadores de una lista de actividades.
  - `formatDuration(seconds)`: formatea segundos como `M:SS`.
- **Archivo:** `src/game/activityProgress.js`
  - `activityNames`: diccionario de nombres legibles para cada `game`.
  - `activityEntries`, `aggregate`: filtran por período (`America/Santiago`) y agrupan por día, semana o mes.
  - `describeActivity`, `activityMetricFields`, `activitiesCsv`: generan descripciones clínicas, tablas de métricas y exportación CSV con codificación UTF-8 BOM.
- **Archivo:** `src/game/reportDocument.js`
  - `progressComparison`, `progressColumns`, `progressCsv`, `buildReportDocument`: construyen el modelo unificado usado tanto en pantalla como para generar el PDF.
- **Archivo:** `src/services/reportPdf.js`
  - `createReportPdf(model)`: usa `pdf-lib` para dibujar encabezados, tablas paginadas, notas clínicas y gráficos de barras vectoriales.
- **Archivo:** `src/components/modals/MotrizProgressModal.vue`
  - Interfaz de **Reportes**: selector de actividad, agrupación (diaria/semanal/mensual), período, gráficos (`vue-chartjs`), detalle por intento y botón **Descargar PDF**.

---

## 5. Empaquetado de Escritorio con Electron
- **Archivo:** `src/electron/main.js`
  - Carga `.env` desde `process.resourcesPath` (empaquetado) o raíz (desarrollo).
  - Concede permisos de cámara (`media`) en `session.defaultSession`.
  - Inicializa D1 en `try/catch`, registra todos los handlers `ipcMain.handle(...)` y abre `BrowserWindow` apuntando a `http://localhost:5173` (dev) o `dist/index.html` (producción).
- **Archivo:** `src/electron/preload.cjs`
  - Expone `window.apiSiam` (`reportes`, `pacientes`, `metrics`) mediante `contextBridge` en formato CommonJS compatible con `"type": "module"`.
- **Archivos:** `vite.config.js` (`base: './'`) y `package.json` (sección `"build"` para `electron-builder` con salida en `release/` y `extraResources` para `.env`).
