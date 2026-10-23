const { app, BrowserWindow, dialog, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

// Keep development and packaged builds on the same saved arcade profile.
// A separate profile can be passed when testing, without changing real coupons.
const profile = process.argv.find(argument => argument.startsWith('--user-data-dir='));
const profilePath = profile
  ? path.resolve(profile.slice('--user-data-dir='.length))
  : path.join(app.getPath('appData'), 'little-love-arcade');
fs.mkdirSync(profilePath, { recursive: true });
app.setPath('userData', profilePath);
app.setName('Little Love Arcade');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1120,
    height: 850,
    minWidth: 740,
    minHeight: 650,
    backgroundColor: '#a5a9d9',
    title: 'Little Love Arcade',
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', event => event.preventDefault());
  mainWindow.loadFile(path.join(__dirname, 'src/index.html')).catch(error => {
    dialog.showErrorBox('Little Love Arcade could not open', error.message);
    app.quit();
  });
}

// Reopening the app focuses the existing game instead of creating two copies
// that could overwrite one another's saved coupons.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) {
      if (app.isReady()) createWindow();
      return;
    }
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    createWindow();
    app.on('activate', () => {
      if (!BrowserWindow.getAllWindows().length) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
