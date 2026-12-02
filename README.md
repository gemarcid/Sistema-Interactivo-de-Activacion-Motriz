# Sistema Interactivo de Activación Motriz (SIAM)

> **Plataforma interactiva de estimulación física, cognitiva y evaluación biomecánica para adultos mayores basada en visión artificial, control gestual sin contacto y persistencia en Cloudflare D1.**

---

## Descripción del Proyecto

El **Sistema Interactivo de Activación Motriz (SIAM)** es una solución tecnológica diseñada para kinesiología, terapia ocupacional y activación física en adultos mayores. Elimina por completo la necesidad de controles manuales, *wearables* o mandos físicos complejos: el paciente interactúa de forma natural utilizando **su propio cuerpo, manos y dedos frente a una cámara web convencional**.

### Pilares y Características Principales

1. **Visión Artificial en el Navegador (Edge AI):**
   * Impulsado por `@mediapipe/tasks-vision` de Google (`PoseLandmarker` y `HandLandmarker`).
   * Detección tridimensional en tiempo real de **33 puntos corporales clave** (*landmarks*) y **21 puntos por mano** para el conteo de dedos.
   * Aceleración por **GPU** con *fallback* automático y seguro a **CPU** si el hardware del equipo no dispone de aceleración gráfica.

2. **Control Gestual sin Contacto (*Virtual Hand Cursor & Dwell Click*):**
   * El paciente puede controlar la interfaz levantando su mano o utilizando el mouse de forma nativa.
   * **Dwell Click (Clic por permanencia):** al sostener la mano sobre cualquier botón o tarjeta, se activa un indicador de progreso visual que ejecuta el clic automáticamente sin requerir ratón ni teclado.

3. **Ergonomía Adaptativa y Accesibilidad Kinesiológica:**
   * **Botones en zona superior:** los controles principales se ubican en la parte superior o lateral accesible para evitar que el adulto mayor tenga que agacharse, previniendo pérdidas de equilibrio o fatiga postural.
   * **Lateralidad Zurdo / Diestro:** la interfaz se reconfigura dinámicamente según la mano dominante del paciente (`useProfiles`), desplazando los menús al lado correspondiente.
   * **Cabecera auto-ocultable en juego:** durante las actividades activas, la barra superior se oculta para dar visibilidad completa a la cámara y reaparece al acercar el cursor arriba.

4. **Privacidad Médica de Retención Cero (RNF6):**
   * El flujo de video de la cámara web se procesa estrictamente en la memoria RAM del equipo del usuario.
   * **Ninguna imagen o video se almacena en disco ni se envía a servidores externos**, almacenándose únicamente métricas numéricas, tiempos y resultados de sesión.

---

## Estructura del Sistema y Módulos

### Menú Principal
Al iniciar la aplicación se solicitan o seleccionan los datos del paciente y se muestra el menú lateral con acceso a:
1. **EVALUACIONES**: batería de pruebas clínicas estandarizadas.
2. **JUEGOS**: selector interactivo en carrusel 3D estilo *WiiFlow* sobre la cámara en vivo, con flechas en los extremos.
3. **PACIENTES**: gestión de perfiles (nombre, edad, estatura, dificultad, avatar y mano dominante).
4. **Reportes** *(barra superior)*: historial clínico por paciente, gráficos de evolución (diaria, semanal, mensual) y exportación a **PDF**.

### Evaluaciones Clínicas
* **Prueba de Equilibrio Estático (Romberg):** dos fases de 30 segundos (ojos abiertos y ojos cerrados), midiendo oscilación del Centro de Masa (CoM) en X/Y, trayectoria y razón de Romberg.
* **Test de Marcha:** caminata en el lugar con medición de pasos, cadencia (pasos/min), amplitud articular (ROM) de rodillas, caderas, hombros y codos, inclinación del torso y oscilación del CoM.
* **Prueba de Estación Unipodal:** equilibrio sostenido en una pierna durante 30 segundos; registra tiempo sostenido, apoyos, altura del pie elevado (`%` de pierna), rango de estiramiento/encogimiento de rodilla (`°`), movimiento del pie y trayectoria del CoM.

### Juegos Terapéuticos
Cada actividad incluye su pantalla previa de calibración frente a la cámara y reporte de estrellas al finalizar:
* **Ordena los Números:** ecuaciones matemáticas simples (sumas y restas del 1 al 10) arrastrando tarjetas con las manos (calibración de cintura para arriba).
* **Mueve y Recuerda:** memorización y ejecución en orden de secuencias de 4 posturas corporales.
* **Globos de Colores:** alcance corporal y discriminación selectiva del color objetivo.
* **Cuenta con los Dedos:** detección dedicada de manos y dedos (`HandLandmarker`) con silueta de calibración propia para formar números del 1 al 10 frente a la cámara.
* **Desafío UNACH CIF** *(ruta independiente)*: accesible directamente en `http://localhost:5173/desafio-unach` (o `#/desafio-unach`), oculto del menú principal de juegos.

---

## Métricas Biomecánicas Evaluadas en Vivo

* **Intensidad y Cadencia:** detección de pasos alternados y cálculo de pasos por minuto.
* **Postura y Fatiga del Torso:** porcentaje de encogimiento vertical respecto a la calibración e inclinación lateral en grados.
* **Amplitud Articular (ROM):** grados de flexión y extensión en rodillas, caderas, hombros y codos.
* **Centro de Masa (CoM) y Estabilidad:** oscilación horizontal/vertical y estabilometría en pruebas de equilibrio.
* **Tiempos de Sesión:** movimiento observado, descanso, quietud observada, memorización y pérdida de seguimiento.

---

## Tecnologías y Base de Datos en Cloudflare

| Categoría | Tecnología | Uso en el Proyecto |
|---|---|---|
| **Framework Frontend** | `Vue 3` (Composition API) | Componentes SFC (`.vue`), gestión de vistas, calibración y modales. |
| **Build y Dev Server** | `Vite 5` | Servidor de desarrollo y middleware `/api/*` en modo web. |
| **Visión Artificial** | `@mediapipe/tasks-vision` | `PoseLandmarker` (cuerpo) y `HandLandmarker` (manos/dedos). |
| **Base de Datos en la Nube** | **Cloudflare D1** | SQLite administrado en Cloudflare (API REST + `src/database/init.sql`). |
| **Reportes y Gráficos** | `Chart.js` + `pdf-lib` | Gráficos de evolución por período y generación de informes PDF. |
| **Escritorio** | `Electron` + `electron-builder` | Empaquetado como aplicación nativa de escritorio (IPC + `preload.cjs`). |
| **Audio Sintetizado** | `Web Audio API` | Tonos y fanfarrias generados proceduralmente sin archivos externos. |

---

## Configuración e Instalación

### 1. Requisitos Previos
* **Node.js** `20.0.0` o superior (`npm` incluido).
* **Cámara web** conectada y funcional.
* **Conexión a internet** para sincronización con **Cloudflare D1** y carga inicial de modelos MediaPipe.
* Archivo **`.env`** en la raíz del proyecto (`Sistema-Interactivo-de-Activacion-Motriz/.env`) con las credenciales de Cloudflare D1:

```env
CLOUDFLARE_ACCOUNT_ID=tu_account_id
CLOUDFLARE_D1_DATABASE_ID=tu_database_id
CLOUDFLARE_API_TOKEN=tu_api_token
```

> El esquema de tablas se encuentra en `src/database/init.sql`.

### 2. Instalación de Dependencias
```bash
npm install
```

---

## Ejecución en Desarrollo

### Modo Web (Vite)
```bash
npm run dev
```
* Aplicación principal: `http://localhost:5173`
* Desafío UNACH CIF: `http://localhost:5173/desafio-unach`

### Modo Escritorio (Electron)
* Compilar y abrir en Electron:
  ```bash
  npm run electron:start
  ```
* Desarrollo con recarga en vivo (en dos terminales):
  ```bash
  npm run dev
  npm run electron:dev
  ```

---

## Empaquetado con Electron y Despliegue (Cómo pasarlo a otra persona)

El proyecto está configurado con `electron-builder` en `package.json` (`appId: cl.unach.siam`, salida en `release/`).

### 1. Generar instaladores / ejecutables
```bash
npm run electron:dist
```
Los archivos finales se generan dentro de **`release/`**:
* **En Linux:** `.AppImage` y `.deb`.
* **En Windows** *(ejecutando `npm run electron:dist` desde Windows)*: instalador `.exe` (`NSIS`).

### 2. Generar carpeta portable sin instalador
```bash
npm run electron:pack
```
Genera la aplicación lista para ejecutar en `release/linux-unpacked/` (o `release/win-unpacked/` en Windows).

### 3. Consideraciones al entregar o compartir la aplicación
* **Si entregas el instalador o carpeta empaquetada (`release/`):**
  * El archivo `.env` se incluye automáticamente como `extraResources` en el paquete para que la aplicación se conecte a la base de datos en **Cloudflare D1**.
  * La otra persona **no necesita instalar Node.js ni configurar SQLite**: solo instala o ejecuta la app, concede permiso a la cámara y requiere acceso a internet para guardar y consultar reportes en Cloudflare D1.
  * Si no deseas incluir tus credenciales de Cloudflare en el paquete que compartes, edita o vacía `.env` antes de correr `npm run electron:dist`.
* **Si compartes el código fuente (repositorio):**
  * Quien lo reciba debe crear su propio archivo `.env` con las variables de Cloudflare D1 y ejecutar `npm install` antes de iniciar con `npm run dev` o `npm run electron:dist`.

---

## Scripts Disponibles y Pruebas

* `npm run dev`: inicia el servidor de desarrollo Vite.
* `npm run build`: compila el frontend de producción en `dist/`.
* `npm run preview`: previsualiza la compilación de producción.
* `npm run electron:start`: compila Vite y abre la aplicación en Electron.
* `npm run electron:pack`: genera la versión desempaquetada de Electron en `release/`.
* `npm run electron:dist`: genera los instaladores finales de Electron en `release/`.
* **Pruebas automatizadas (Cloudflare D1, CSV y PDF):**
  ```bash
  node --test src/database/controllers/sessionReportsController.test.js src/game/reportDocument.test.js
  ```


