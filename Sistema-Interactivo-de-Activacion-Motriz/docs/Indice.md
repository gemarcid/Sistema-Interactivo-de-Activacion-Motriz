# Documentación Técnica por Módulos — SIAM

Esta carpeta contiene la documentación detallada del **Sistema Interactivo de Activación Motriz (SIAM)** organizada por módulos, explicando conceptos base, librerías, arquitectura, archivos y funciones principales.

## Índice de Documentos

1. [01 — Arquitectura General y Librerías](01-arquitectura-y-librerias.md)  
   Conceptos fundamentales (Edge AI, *landmarks*, *Dwell Click*, Retención Cero RNF6) y el rol de cada librería instalada en `package.json`.
2. [02 — Visión Artificial, Cámara y Cursor Gestual](02-vision-camara-y-cursor.md)  
   Detección de cuerpo (`PoseLandmarker`), detección de dedos (`HandLandmarker`), cámara compartida, colisiones y cursor virtual.
3. [03 — Interfaz Principal, Perfiles, Lateralidad y Audio](03-interfaz-perfiles-y-navegacion.md)  
   Enrutamiento de vistas en `App.vue`, menú lateral, cabecera auto-ocultable, gestión de pacientes y audio sintetizado.
4. [04 — Evaluaciones Clínicas](04-evaluaciones-clinicas.md)  
   Calibración postural, Prueba de Romberg, Test de Marcha y Prueba de Estación Unipodal con sus métricas biomecánicas.
5. [05 — Juegos Terapéuticos y Efectos](05-juegos-terapeuticos.md)  
   Selector 3D estilo *WiiFlow*, Ordena los Números, Mueve y Recuerda, Globos de Colores, Cuenta con los Dedos, Desafío UNACH CIF (`/desafio-unach`) y pantalla de estrellas.
6. [06 — Base de Datos (Cloudflare D1), Reportes, PDF y Electron](06-base-de-datos-reportes-y-electron.md)  
   Persistencia en Cloudflare D1, grabación de actividades, agregación estadística, exportación PDF/CSV y empaquetado de escritorio con Electron.
