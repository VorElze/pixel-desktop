const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');
const si = require('systeminformation');

const APP_DIR = __dirname;
const DATA_DIR = path.join(app.getPath('appData'), 'pixel-desktop');
const DATA_FILE = path.join(DATA_DIR, 'data.json');
const CONFIG_FILE = path.join(APP_DIR, 'config.json');
const PS = path.join(APP_DIR, 'scripts');
const IS_WIN = process.platform === 'win32';

const THEMES = [
  { id: 'a', file: 'krem-hangat.html', label: 'Krem Hangat' },
  { id: 'b', file: 'midnight-crt.html', label: 'Midnight CRT' },
  { id: 'c', file: 'pastel-arcade.html', label: 'Pastel Arcade' }
];
function themeFile(id) {
  const found = THEMES.find((t) => t.id === id) || THEMES[0];
  return found.file;
}

let win = null;
let tray = null;
let quitting = false;
let didHideIcons = false;
const SHOT = process.argv.includes('--shot');

/* ---------------- config tema ---------------- */
function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  } catch {
    return {};
  }
}
function writeConfig(cfg) {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
  } catch (err) {
    console.error('gagal menyimpan config', err);
  }
}
const themeArg = (process.argv.find((a) => a.startsWith('--theme=')) || '').split('=')[1];
let theme = THEMES.some((t) => t.id === themeArg) ? themeArg : (readConfig().theme || 'a');
if (!THEMES.some((t) => t.id === theme)) theme = 'a';

function setTheme(id) {
  if (!THEMES.some((t) => t.id === id)) return;
  theme = id;
  const cfg = readConfig();
  cfg.theme = id;
  writeConfig(cfg);
  if (win && !win.isDestroyed()) {
    win.loadFile(path.join(APP_DIR, 'renderer', 'themes', themeFile(id)));
  }
  buildTrayMenu();
}

/* ---------------- data ---------------- */
function readData() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return { todos: null, events: null, notes: null };
  }
}
function writeData(data) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('gagal menyimpan data', err);
  }
}

/* ---------------- powershell helpers ---------------- */
function ps(script, args = []) {
  if (!IS_WIN) return Promise.resolve(null);
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', path.join(PS, script), ...args],
      { windowsHide: true, timeout: 15000 },
      (err, stdout) => resolve(err ? null : String(stdout).trim())
    );
  });
}

function hwndOf(w) {
  const buf = w.getNativeWindowHandle();
  return buf.length === 8 ? buf.readBigUInt64LE(0).toString() : buf.readUInt32LE(0).toString();
}

let bottomTimer = null;
function sendToBottom() {
  if (!win || win.isDestroyed() || !IS_WIN) return;
  clearTimeout(bottomTimer);
  bottomTimer = setTimeout(() => ps('window-bottom.ps1', ['-Hwnd', hwndOf(win)]), 60);
}

/* ---------------- stats ---------------- */
let nvidia = null; // null = belum dicek, false = tidak ada
let tempFallback = null;
let lastTempCheck = 0;
let netIface = null;
let pingCache = { value: null, at: 0 };

function exec(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true, timeout: 4000 }, (err, stdout) => resolve(err ? null : String(stdout)));
  });
}

async function gpuStats() {
  if (nvidia === null) {
    const list = await exec('nvidia-smi', ['-L']);
    nvidia = !!(list && /GPU \d/.test(list));
  }
  if (nvidia) {
    const out = await exec('nvidia-smi', [
      '--query-gpu=utilization.gpu,temperature.gpu,memory.used,memory.total',
      '--format=csv,noheader,nounits'
    ]);
    if (out) {
      const [usage, temp, used, total] = out.trim().split('\n')[0].split(',').map((v) => Number(v.trim()));
      return { usage: Number.isFinite(usage) ? usage : null, temp: Number.isFinite(temp) ? temp : null, vram: { used, total } };
    }
  }
  try {
    const gfx = await si.graphics();
    const c = (gfx.controllers || [])[0] || {};
    return {
      usage: Number.isFinite(c.utilizationGpu) ? c.utilizationGpu : null,
      temp: Number.isFinite(c.temperatureGpu) ? c.temperatureGpu : null,
      vram: c.memoryUsed && c.memoryTotal ? { used: c.memoryUsed, total: c.memoryTotal } : null
    };
  } catch {
    return { usage: null, temp: null, vram: null };
  }
}

async function cpuTemp() {
  try {
    const t = await si.cpuTemperature();
    if (t && t.main > 0) return t.main;
  } catch {}
  if (!IS_WIN) return null;
  const now = Date.now();
  if (now - lastTempCheck < 15000) return tempFallback;
  lastTempCheck = now;
  tempFallback = null;

  // ACPI thermal zone lewat performance counter (tidak butuh admin)
  const out = await exec('powershell.exe', [
    '-NoProfile', '-Command',
    "(Get-Counter '\\Thermal Zone Information(*)\\Temperature' -ErrorAction SilentlyContinue).CounterSamples | ForEach-Object { $_.CookedValue }"
  ]);
  const vals = String(out || '').split(/\s+/).map(Number).filter((v) => v > 200 && v < 400);
  if (vals.length) {
    tempFallback = Math.round(Math.max(...vals) - 273.15);
    return tempFallback;
  }

  // fallback terakhir: WMI (butuh admin)
  const wmi = await exec('powershell.exe', [
    '-NoProfile', '-Command',
    '(Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction SilentlyContinue | Select-Object -First 1).CurrentTemperature'
  ]);
  const raw = Number(String(wmi || '').trim());
  if (Number.isFinite(raw) && raw > 0) tempFallback = Math.round((raw / 10 - 273.15) * 10) / 10;
  return tempFallback;
}

async function netStats() {
  try {
    if (!netIface) netIface = await si.networkInterfaceDefault();
    const list = await si.networkStats(netIface || undefined);
    const sum = list.reduce((acc, n) => ({ rx: acc.rx + (n.rx_sec || 0), tx: acc.tx + (n.tx_sec || 0) }), { rx: 0, tx: 0 });
    let ping = pingCache.value;
    if (Date.now() - pingCache.at > 10000) {
      try {
        const p = await si.inetLatency();
        ping = Number.isFinite(p) && p > 0 ? Math.round(p) : null;
      } catch {
        ping = null;
      }
      pingCache = { value: ping, at: Date.now() };
    }
    return { rx: sum.rx, tx: sum.tx, ping };
  } catch {
    return { rx: 0, tx: 0, ping: null };
  }
}

async function collectStats() {
  const [load, mem, disks, temp, gpu, net] = await Promise.all([
    si.currentLoad().catch(() => null),
    si.mem().catch(() => null),
    si.fsSize().catch(() => []),
    cpuTemp(),
    gpuStats(),
    netStats()
  ]);
  const disk = (disks || []).find((d) => d.mount === 'C:') || (disks || [])[0] || null;
  return {
    cpu: load ? Math.round(load.currentLoad) : null,
    cpuTemp: temp === null ? null : Math.round(temp),
    gpu: gpu.usage === null ? null : Math.round(gpu.usage),
    gpuTemp: gpu.temp === null ? null : Math.round(gpu.temp),
    vram: gpu.vram,
    mem: mem ? { used: mem.used, total: mem.total, pct: Math.round((mem.used / mem.total) * 100) } : null,
    disk: disk ? { used: disk.used, total: disk.size, pct: Math.round(disk.use) } : null,
    net,
    uptime: os.uptime(),
    host: os.hostname()
  };
}

/* ---------------- window ---------------- */
let displayBounds = null;
function createWindow() {
  const { bounds } = screen.getPrimaryDisplay();
  displayBounds = bounds;
  win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    frame: false,
    show: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    backgroundColor: '#d7a63c',
    webPreferences: {
      preload: path.join(APP_DIR, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  win.setMenuBarVisibility(false);
  win.loadFile(path.join(APP_DIR, 'renderer', 'themes', themeFile(theme)));

  win.once('ready-to-show', () => {
    win.showInactive();
    sendToBottom();
    // cakup seluruh layar, termasuk area taskbar (butuh style tool window)
    setTimeout(() => {
      if (!win || win.isDestroyed()) return;
      try {
        win.setBounds({ x: displayBounds.x, y: displayBounds.y, width: displayBounds.width, height: displayBounds.height });
      } catch (e) {}
    }, 400);
    if (!SHOT) {
      if (IS_WIN) ps('toggle-icons.ps1', ['-Hide', '1']).then(() => { didHideIcons = true; });
    } else {
      setTimeout(async () => {
        try {
          const img = await win.webContents.capturePage();
          fs.writeFileSync(path.join(APP_DIR, 'shot-' + theme + '.png'), img.toPNG());
        } catch (err) {
          console.error(err);
        }
        app.quit();
      }, 5000);
    }
  });

  win.on('blur', sendToBottom);
  win.on('minimize', () => { win.restore(); sendToBottom(); });
  win.on('hide', () => { win.showInactive(); sendToBottom(); });
  win.on('closed', () => { win = null; });

  // watchdog: pastikan tetap menempel di desktop setelah Win+D / show desktop
  setInterval(() => {
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    if (!win.isVisible()) win.showInactive();
    sendToBottom();
  }, 4000);
}

/* ---------------- tray ---------------- */
function buildTrayMenu() {
  if (!tray) return;
  const template = [
    {
      label: 'Tema',
      submenu: THEMES.map((t) => ({
        label: t.label,
        type: 'radio',
        checked: theme === t.id,
        click: () => setTheme(t.id)
      }))
    },
    { type: 'separator' },
    { label: 'Buka folder data', click: () => { fs.mkdirSync(DATA_DIR, { recursive: true }); shell.openPath(DATA_DIR); } },
    { label: 'Muat ulang tampilan', click: () => win && win.reload() }
  ];
  if (IS_WIN) {
    template.push(
      { type: 'separator' },
      { label: 'Tampilkan ikon desktop', click: () => ps('toggle-icons.ps1', ['-Hide', '0']) },
      { label: 'Sembunyikan ikon desktop', click: () => ps('toggle-icons.ps1', ['-Hide', '1']) }
    );
  }
  template.push(
    { type: 'separator' },
    { label: 'Keluar', click: () => { quitting = true; app.quit(); } }
  );
  tray.setContextMenu(Menu.buildFromTemplate(template));
}

function createTray() {
  const iconPath = path.join(APP_DIR, 'assets', 'tray.png');
  const img = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty();
  tray = new Tray(img.isEmpty() ? nativeImage.createFromBuffer(Buffer.alloc(0)) : img);
  tray.setToolTip('Pixel Desktop');
  buildTrayMenu();
  tray.on('double-click', () => { if (win) { win.showInactive(); sendToBottom(); } });
}

/* ---------------- lifecycle ---------------- */
app.disableHardwareAcceleration();

app.whenReady().then(() => {
  createWindow();
  if (!SHOT) createTray();
});

let iconsRestored = false;
app.on('before-quit', (e) => {
  if (didHideIcons && !iconsRestored) {
    e.preventDefault();
    iconsRestored = true;
    ps('toggle-icons.ps1', ['-Hide', '0']).finally(() => {
      quitting = true;
      app.quit();
    });
    return;
  }
  quitting = true;
});

app.on('window-all-closed', () => {
  if (!quitting) app.quit();
});

/* ---------------- ipc ---------------- */
ipcMain.handle('data:load', () => readData());
ipcMain.handle('data:save', (_e, data) => { writeData(data); return true; });
ipcMain.handle('stats:get', () => collectStats());
