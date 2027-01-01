const path = require('node:path');
const { app, BrowserWindow, session } = require('electron');
const { createStaticServer } = require('./static-server.cjs');

let staticServer;
let appOrigin;
let mainWindow;

async function createWindow() {
  if (!staticServer) {
    staticServer = createStaticServer(path.join(app.getAppPath(), 'dist'));
    appOrigin = await staticServer.listen();
  }

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 900,
    minHeight: 640,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      devTools: !app.isPackaged,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, target) => {
    if (new URL(target).origin !== appOrigin) event.preventDefault();
  });
  await mainWindow.loadURL(appOrigin);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  try {
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => {
      callback(false);
    });
    await createWindow();
  } catch (error) {
    console.error('GeoLab Desktop konnte nicht gestartet werden:', error);
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow().catch((error) => {
      console.error('GeoLab Desktop-Fenster konnte nicht geöffnet werden:', error);
      app.quit();
    });
  }
});

app.on('before-quit', () => {
  staticServer?.close().catch((error) => {
    console.error('Lokaler GeoLab-Server konnte nicht beendet werden:', error);
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
