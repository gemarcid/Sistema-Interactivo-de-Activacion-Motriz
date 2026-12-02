import { app, BrowserWindow, ipcMain, session } from 'electron';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envCandidates = [
    process.resourcesPath ? path.join(process.resourcesPath, '.env') : null,
    path.join(__dirname, '../../.env'),
].filter(Boolean);

for (const envFile of envCandidates) {
    if (existsSync(envFile)) {
        dotenv.config({ path: envFile });
        break;
    }
}

import { initDatabase } from '../database/init.js';
import authController from '../database/controllers/authController.js';
import patientController from '../database/controllers/patientController.js';
import metricsController from '../database/controllers/metricsController.js';

function createWindow() {
    const mainWindow = new BrowserWindow({
        width: 1280,
        height: 800,
        minWidth: 960,
        minHeight: 640,
        autoHideMenuBar: true,
        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            nodeIntegration: false,
            contextIsolation: true
        }
    });

    if (process.env.NODE_ENV === 'development') {
        mainWindow.loadURL('http://localhost:5173');
    } else {
        mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
    }
}

app.whenReady().then(async () => {
    session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
        return permission === 'media';
    });
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
        callback(permission === 'media');
    });

    try {
        await initDatabase();
    } catch (err) {
        console.warn('Advertencia al inicializar base de datos en Electron:', err.message);
    }

    const reportsController = (await import('../database/controllers/sessionReportsController.js')).default;
    ipcMain.handle('reportes:iniciar', reportsController.iniciar);
    ipcMain.handle('reportes:guardar', reportsController.guardar);
    ipcMain.handle('reportes:listar', reportsController.listar);

    // Rutas IPC Auth
    ipcMain.handle('auth:crearUsuario', authController.crearUsuario);
    ipcMain.handle('auth:obtenerUsuarios', authController.obtenerUsuarios);
    ipcMain.handle('auth:auditoria', authController.registrarAuditoria);

    // Rutas IPC Pacientes (Perfiles)
    ipcMain.handle('pacientes:crearPerfil', patientController.crearPerfil);
    ipcMain.handle('pacientes:crear', patientController.crearPerfil);
    ipcMain.handle('pacientes:obtenerPerfiles', patientController.obtenerPerfiles);
    ipcMain.handle('pacientes:obtener', patientController.obtenerPerfiles);
    ipcMain.handle('pacientes:actualizarMano', patientController.actualizarManoDominante);

    // Rutas IPC Métricas y Sesiones
    ipcMain.handle('metrics:iniciarSesion', metricsController.iniciarSesion);
    ipcMain.handle('metrics:registrarTelemetria', metricsController.registrarTelemetria);
    ipcMain.handle('metrics:finalizarSesion', metricsController.finalizarSesion);

    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
