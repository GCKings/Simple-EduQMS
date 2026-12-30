const path = require('path');
const { app, BrowserWindow, dialog } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');

const isDev = process.env.NODE_ENV === 'development' || process.defaultApp || /[\\/]electron-prebuilt([\\/]|$)|[\\/]electron([\\/]|$)/.test(process.execPath);
const SERVER_PORT = Number(process.env.PORT || 3001);
const SERVER_URL = `http://127.0.0.1:${SERVER_PORT}`;

let mainWindow = null;
let serverProcess = null;

// Prevent multiple instances
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
    app.quit();
    return;
}

app.on('second-instance', () => {
    // Someone tried to run a second instance, focus the main window
    if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
    }
});

const getServerScript = () => {
    if (isDev) {
        return path.join(__dirname, '..', 'server.js');
    }

    const candidates = [
        path.join(app.getAppPath(), 'dist-server', 'server.cjs'),
        path.join(app.getAppPath(), 'dist-server', 'server.mjs'),
        path.join(process.resourcesPath, 'app', 'dist-server', 'server.cjs'),
        path.join(process.resourcesPath, 'app', 'dist-server', 'server.mjs'),
        path.join(process.resourcesPath, 'app.asar.unpacked', 'dist-server', 'server.cjs'),
        path.join(process.resourcesPath, 'app.asar.unpacked', 'dist-server', 'server.mjs')
    ];

    for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
            return candidate;
        }
    }

    return candidates[0];
};

const getAppDistPath = () => {
    const candidates = [
        path.join(app.getAppPath(), 'dist'),
        path.join(process.resourcesPath, 'app', 'dist'),
        path.join(process.resourcesPath, 'app.asar.unpacked', 'dist')
    ];

    for (const candidate of candidates) {
        if (fs.existsSync(path.join(candidate, 'index.html'))) {
            return candidate;
        }
    }

    return candidates[0];
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isServerReachable = async () => {
    try {
        const response = await fetch(`${SERVER_URL}/api/health`);
        return response.ok;
    } catch {
        return false;
    }
};

const startApiServer = async () => {
    if (await isServerReachable()) {
        console.log('[Server] Ya existe un servidor listo en el puerto configurado');
        return true;
    }

    const serverScript = getServerScript();
    if (!serverScript || !fs.existsSync(serverScript)) {
        console.error('No se encontró el script del servidor API:', serverScript);
        return false;
    }

    const userDataPath = isDev 
        ? path.join(__dirname, '..')
        : app.getPath('userData');
    const appDistPath = getAppDistPath();

    serverProcess = spawn(process.execPath, [serverScript], {
        cwd: path.dirname(serverScript),
        stdio: 'pipe',
        windowsHide: true,
        env: {
            ...process.env,
            ELECTRON_RUN_AS_NODE: '1',
            NODE_ENV: isDev ? 'development' : 'production',
            USER_DATA_PATH: userDataPath,
            APP_DIST_PATH: appDistPath,
            PORT: String(SERVER_PORT),
            HOST: '0.0.0.0'
        }
    });

    serverProcess.stdout?.on('data', (data) => {
        process.stdout.write(`[server] ${data}`);
    });

    serverProcess.stderr?.on('data', (data) => {
        process.stderr.write(`[server] ${data}`);
    });

    serverProcess.on('error', (error) => {
        console.error('Error al iniciar el servidor API:', error);
    });

    serverProcess.on('exit', (code, signal) => {
        console.log(`Servidor API finalizado. code=${code} signal=${signal}`);
        serverProcess = null;
    });

    return true;
};

const waitForServer = (maxAttempts = 30) => {
    return new Promise((resolve) => {
        let attempts = 0;
        const checkServer = () => {
            fetch(`${SERVER_URL}/api/health`)
                .then((response) => {
                    if (!response.ok) {
                        throw new Error(`HTTP ${response.status}`);
                    }
                    console.log('[Server] API servidor está listo');
                    resolve(true);
                })
                .catch(() => {
                    attempts++;
                    if (attempts < maxAttempts) {
                        setTimeout(checkServer, 500);
                    } else {
                        console.warn('[Server] Timeout esperando servidor');
                        resolve(false);
                    }
                });
        };
        checkServer();
    });
};

const buildStartupErrorHtml = () => {
    const serverScript = getServerScript();
    const appDistPath = getAppDistPath();
    const userDataPath = isDev ? path.join(__dirname, '..') : app.getPath('userData');

    return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Simple Edu-QMS</title>
  <style>
    body { font-family: Segoe UI, sans-serif; background:#f6f7fb; color:#172033; margin:0; padding:32px; }
    .card { max-width:760px; margin:40px auto; background:#fff; border-radius:16px; padding:28px; box-shadow:0 18px 50px rgba(0,0,0,.08); }
    h1 { margin-top:0; }
    code { background:#eef2ff; padding:2px 6px; border-radius:6px; }
    pre { background:#0f172a; color:#e2e8f0; padding:16px; border-radius:12px; overflow:auto; }
  </style>
</head>
<body>
  <div class="card">
    <h1>No se pudo iniciar el servidor local</h1>
    <p>La interfaz no se abrió porque el backend no respondió en <code>${SERVER_URL}</code>.</p>
    <p>Verifica que el puerto <code>${SERVER_PORT}</code> no esté ocupado y que el servidor empaquetado exista en la ruta esperada.</p>
    <pre>Servidor: ${serverScript}
Frontend: ${appDistPath}
Datos: ${userDataPath}</pre>
  </div>
</body>
</html>`;
};

const createWindow = async () => {
    const iconPath = isDev 
        ? path.join(__dirname, '..', 'public', 'icon.png')
        : path.join(getAppDistPath(), 'icon.png');

    mainWindow = new BrowserWindow({
        width: 1280,
        height: 820,
        minWidth: 1024,
        minHeight: 720,
        show: false,
        autoHideMenuBar: true,
        icon: iconPath,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    mainWindow.once('ready-to-show', () => {
        mainWindow?.show();
    });

    if (isDev) {
        await mainWindow.loadURL('http://localhost:5173');
        mainWindow.webContents.openDevTools({ mode: 'detach' });
    } else {
        const serverReady = await waitForServer(40);
        if (serverReady) {
            await mainWindow.loadURL(SERVER_URL);
        } else {
            await mainWindow.loadURL(`data:text/html;charset=UTF-8,${encodeURIComponent(buildStartupErrorHtml())}`);
            dialog.showErrorBox(
                'Simple Edu-QMS',
                `El servidor local no pudo iniciarse en ${SERVER_URL}. Revisa si el puerto ${SERVER_PORT} está en uso o si el build está incompleto.`
            );
        }
    }

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
};

app.on('ready', async () => {
    if (!isDev) {
        await startApiServer();
    } else {
        console.log('Esperando servidor Vite en desarrollo...');
        for (let attempt = 0; attempt < 30; attempt += 1) {
            try {
                const response = await fetch('http://localhost:5173/');
                if (response.ok) break;
            } catch {
                await wait(200);
            }
        }
    }
    await createWindow();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});

app.on('before-quit', () => {
    if (serverProcess && !serverProcess.killed) {
        serverProcess.kill('SIGTERM');
    }
});
