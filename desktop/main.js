// ─── Roksal · prodajna pisarna — namizna različica (Electron) ────────────────
// V istem procesu zažene obstoječi strežnik (server.js + SQLite) in ga pokaže
// v oknu. Baza in nastavitve živijo v %APPDATA%\Roksal, zato posodobitev
// programa ne izbriše podatkov.
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net');
const crypto = require('crypto');

const USER_DIR = app.getPath('userData');
const DATA_DIR = path.join(USER_DIR, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

// ── trajni podpis sej (ob prvem zagonu se ustvari in shrani) ─────────────────
function sessionSecret() {
  const f = path.join(USER_DIR, 'secret.key');
  try { return fs.readFileSync(f, 'utf8').trim(); } catch (e) { /* še ni */ }
  const s = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(f, s, { mode: 0o600 });
  return s;
}

process.env.DATA_DIR = DATA_DIR;
process.env.JWT_SECRET = process.env.JWT_SECRET || sessionSecret();
process.env.NODE_ENV = 'production';

// ── prosta vrata (privzeto 7731, sicer naslednja) ────────────────────────────
function freePort(start = 7731) {
  return new Promise((resolve) => {
    const tryPort = (p) => {
      const srv = net.createServer();
      srv.once('error', () => { if (p < start + 20) tryPort(p + 1); else resolve(start + 20); });
      srv.once('listening', () => srv.close(() => resolve(p)));
      srv.listen(p, '127.0.0.1');
    };
    tryPort(start);
  });
}

async function waitForHealth(base, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(base + '/api/health');
      if (r.ok) return true;
    } catch (e) { /* še se dviga */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

let mainWindow = null;

function createWindow(base) {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#0f0f0f',
    title: 'Roksal · prodajna pisarna',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  // povezave, ki niso del aplikacije, odpri v privzetem brskalniku
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url && !url.startsWith(base) && !url.startsWith('about:blank')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.loadURL(base);
  mainWindow.on('closed', () => { mainWindow = null; });
}

function buildMenu() {
  const item = (label, accelerator, click) => ({ label, accelerator, click });
  const template = [
    {
      label: 'Datoteka',
      submenu: [
        item('Natisni …', 'CmdOrCtrl+P', () => mainWindow && mainWindow.webContents.print({ silent: false })),
        { type: 'separator' },
        item('Odpri mapo s podatki', null, () => shell.openPath(DATA_DIR)),
        item('Varnostna kopija baze …', null, () => {
          const src = path.join(DATA_DIR, 'roksal.db');
          dialog.showSaveDialog(mainWindow, {
            title: 'Shrani kopijo baze',
            defaultPath: `roksal-${new Date().toISOString().slice(0, 10)}.db`,
            filters: [{ name: 'Baza SQLite', extensions: ['db'] }],
          }).then(({ canceled, filePath }) => {
            if (canceled || !filePath) return;
            try { fs.copyFileSync(src, filePath); dialog.showMessageBox(mainWindow, { message: 'Kopija shranjena.', detail: filePath }); }
            catch (e) { dialog.showErrorBox('Kopija ni uspela', String(e)); }
          });
        }),
        { type: 'separator' },
        { role: 'quit', label: 'Izhod' },
      ],
    },
    {
      label: 'Uredi',
      submenu: [
        { role: 'undo', label: 'Razveljavi' }, { role: 'redo', label: 'Ponovi' }, { type: 'separator' },
        { role: 'cut', label: 'Izreži' }, { role: 'copy', label: 'Kopiraj' }, { role: 'paste', label: 'Prilepi' },
        { role: 'selectAll', label: 'Izberi vse' },
      ],
    },
    {
      label: 'Pogled',
      submenu: [
        item('Osveži', 'CmdOrCtrl+R', () => mainWindow && mainWindow.reload()),
        item('Povečaj', 'CmdOrCtrl+Plus', () => mainWindow && mainWindow.webContents.setZoomLevel(mainWindow.webContents.getZoomLevel() + 0.5)),
        item('Pomanjšaj', 'CmdOrCtrl+-', () => mainWindow && mainWindow.webContents.setZoomLevel(mainWindow.webContents.getZoomLevel() - 0.5)),
        item('Dejansko velikost', 'CmdOrCtrl+0', () => mainWindow && mainWindow.webContents.setZoomLevel(0)),
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Celoten zaslon' },
        { role: 'toggleDevTools', label: 'Orodja za razvijalce' },
      ],
    },
    {
      label: 'Pomoč',
      submenu: [
        item('Kje so podatki?', null, () => dialog.showMessageBox(mainWindow, {
          type: 'info',
          message: 'Podatki aplikacije Roksal',
          detail: `Baza: ${path.join(DATA_DIR, 'roksal.db')}\nNastavitve: ${USER_DIR}\n\nZa varnostno kopijo uporabi Datoteka → Varnostna kopija baze.`,
        })),
        item('O aplikaciji', null, () => dialog.showMessageBox(mainWindow, {
          type: 'info',
          message: 'Roksal · prodajna pisarna',
          detail: `Različica 3.2.0 (namizna)\nWPC ograje · Kranj\n\nZajem s terena, meritveni listi, risbe, ponudbe, planer, računi.\nPodatki so shranjeni lokalno v tem računalniku.`,
        })),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ── ena instanca ────────────────────────────────────────────────────────────
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); }
  });

  app.whenReady().then(async () => {
    const port = await freePort();
    process.env.PORT = String(port);
    const base = `http://127.0.0.1:${port}`;

    try {
      require(path.join(__dirname, 'server.js')); // zažene Express na process.env.PORT
    } catch (e) {
      dialog.showErrorBox('Aplikacije ni bilo mogoče zagnati', String(e && e.stack ? e.stack : e));
      app.quit();
      return;
    }

    const ok = await waitForHealth(base);
    if (!ok) {
      dialog.showErrorBox('Strežnik se ni dvignil', `Aplikacija ne odgovarja na ${base}/api/health.`);
      app.quit();
      return;
    }

    buildMenu();
    createWindow(base);

    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(base); });
  });

  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
