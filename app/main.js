const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, shell, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile, execFileSync } = require('child_process');
const si = require('systeminformation');

const APP_DIR = __dirname;
const DATA_DIR = path.join(app.getPath('appData'), 'pixel-desktop');
const DATA_FILE = path.join(DATA_DIR, 'data.json');
const LOG_FILE = path.join(DATA_DIR, 'boot.log');

// log kecil untuk melacak kenapa aplikasi tidak muncul saat login
function log(...parts) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 262144) fs.unlinkSync(LOG_FILE);
    fs.appendFileSync(LOG_FILE, new Date().toISOString() + ' ' + parts.join(' ') + '\n');
  } catch {}
}
log('start', process.argv.slice(1).join(' ') || '-', 'cwd=' + process.cwd());
process.on('uncaughtException', (err) => log('uncaught', (err && err.stack) || String(err)));
process.on('unhandledRejection', (err) => log('reject', (err && err.stack) || String(err)));
const CONFIG_FILE = path.join(APP_DIR, 'config.json');
const PS = path.join(APP_DIR, 'scripts');
const IS_WIN = process.platform === 'win32';
const APP_ROOT = path.join(APP_DIR, '..');
const LINUX_AUTOSTART = path.join(os.homedir(), '.config', 'autostart', 'pixel-desktop.desktop');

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

/* ---------------- autostart lintas OS ---------------- */
const WIN_RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const RUN_NAME = 'Pixel Desktop';

function runEntry() {
  // saat dikemas, exe sudah menjadi aplikasi; saat dev, electron.exe butuh folder proyek
  return app.isPackaged ? `"${process.execPath}"` : `"${process.execPath}" "${APP_ROOT}"`;
}

function autostartEnabled() {
  if (process.platform === 'linux') return fs.existsSync(LINUX_AUTOSTART);
  if (IS_WIN) {
    try {
      const out = execFileSync('reg', ['query', WIN_RUN_KEY, '/v', RUN_NAME], { windowsHide: true }).toString();
      return out.includes(RUN_NAME);
    } catch {
      return false;
    }
  }
  try {
    return app.getLoginItemSettings().openAtLogin;
  } catch {
    return false;
  }
}

function setAutostart(on) {
  if (process.platform === 'linux') {
    try {
      if (on) {
        fs.mkdirSync(path.dirname(LINUX_AUTOSTART), { recursive: true });
        fs.writeFileSync(LINUX_AUTOSTART, [
          '[Desktop Entry]',
          'Type=Application',
          'Name=Pixel Desktop',
          'Comment=Widget desktop pixel-retro',
          'Exec=' + runEntry(),
          'Terminal=false',
          'X-GNOME-Autostart-enabled=true',
          ''
        ].join('\n'));
      } else if (fs.existsSync(LINUX_AUTOSTART)) {
        fs.unlinkSync(LINUX_AUTOSTART);
      }
    } catch (err) {
      console.error('gagal mengatur autostart', err);
    }
    buildTrayMenu();
    return;
  }
  if (IS_WIN) {
    try {
      execFileSync('reg', on
        ? ['add', WIN_RUN_KEY, '/v', RUN_NAME, '/t', 'REG_SZ', '/d', runEntry(), '/f']
        : ['delete', WIN_RUN_KEY, '/v', RUN_NAME, '/f'], { windowsHide: true });
    } catch (err) {
      console.error('gagal mengatur autostart', err);
    }
    buildTrayMenu();
    return;
  }
  try {
    app.setLoginItemSettings({
      openAtLogin: on,
      openAsHidden: true,
      path: process.execPath,
      args: app.isPackaged ? [] : [APP_ROOT]
    });
  } catch (err) {
    console.error('gagal mengatur autostart', err);
  }
  buildTrayMenu();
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
let wmctrlOk = null;
function sendToBottom() {
  if (!win || win.isDestroyed()) return;
  if (IS_WIN) {
    clearTimeout(bottomTimer);
    bottomTimer = setTimeout(() => ps('window-bottom.ps1', ['-Hwnd', hwndOf(win)]), 60);
    return;
  }
  // Linux: minta window manager menaruh jendela di bawah (butuh wmctrl, best effort).
  // macOS: level jendela normal sudah membuat widget tertutup jendela lain.
  if (process.platform === 'linux' && wmctrlOk !== false) {
    execFile('wmctrl', ['-r', 'Pixel Desktop', '-b', 'add,below'], { windowsHide: true, timeout: 2000 }, (err) => {
      wmctrlOk = !err;
    });
  }
}

/* ---------------- statistik ---------------- */
let tempFallback = null;
let lastTempCheck = 0;
let netIface = null;
let pingCache = { value: null, at: 0 };

function exec(cmd, args, timeout = 4000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true, timeout }, (err, stdout) => resolve(err ? null : String(stdout)));
  });
}

/* ---------------- GPU: NVIDIA / AMD / Intel / lain ---------------- */
let gpuDetect = null;
let nvidiaSmi = null;      // null = belum dicek
let countersOk = null;     // null = belum dicek
let counterCache = { value: null, at: 0 };
let gpuTempCache = { value: null, at: 0 };

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function vendorOf(c) {
  const s = [c && c.vendor, c && c.model, c && c.name].filter(Boolean).join(' ').toLowerCase();
  if (/nvidia|geforce|quadro|tesla|\brtx\b|\bgtx\b/.test(s)) return 'nvidia';
  if (/amd|radeon|\bati\b|firepro/.test(s)) return 'amd';
  if (/intel|\barc\b|iris|uhd|hd graphics/.test(s)) return 'intel';
  return 'lain';
}

// pilih adapter yang paling informatif: ada sensor, diskrit, VRAM besar
function scoreController(c) {
  let score = 0;
  if (num(c.utilizationGpu) !== null) score += 6;
  if (num(c.temperatureGpu) !== null) score += 3;
  if (num(c.memoryTotal) > 0) score += 2;
  if (vendorOf(c) !== 'intel') score += 2;
  score += Math.min(3, (num(c.vram) || 0) / 8192);
  return score;
}

async function hasNvidiaSmi() {
  if (nvidiaSmi === null) {
    const list = await exec('nvidia-smi', ['-L']);
    nvidiaSmi = !!(list && /GPU \d/.test(list));
  }
  return nvidiaSmi;
}

async function detectGpu() {
  if (gpuDetect) return gpuDetect;
  let controllers = [];
  try { controllers = (await si.graphics()).controllers || []; } catch {}
  const primary = controllers.slice().sort((a, b) => scoreController(b) - scoreController(a))[0] || null;
  const vendor = primary ? vendorOf(primary) : 'lain';
  const name = primary ? (primary.model || primary.name || '') : '';
  const vramMB = primary ? (num(primary.memoryTotal) || num(primary.vram) || 0) : 0;

  let source = 'systeminformation';
  if (await hasNvidiaSmi()) source = 'nvidia-smi';
  else if (IS_WIN) source = 'windows-counters';
  else if (process.platform === 'linux') source = 'sysfs';

  gpuDetect = { primary, vendor, name, source, vramMB };
  return gpuDetect;
}

async function gpuNvidia() {
  const out = await exec('nvidia-smi', [
    '--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total',
    '--format=csv,noheader,nounits'
  ], 5000);
  if (!out) return null;
  const [name, usage, temp, used, total] = out.trim().split('\n')[0].split(',').map((v) => v.trim());
  return {
    name,
    vendor: 'nvidia',
    source: 'nvidia-smi',
    usage: num(usage),
    temp: num(temp),
    vram: num(used) !== null && num(total) ? { used: num(used), total: num(total) } : null
  };
}

// Windows: performance counter GPU Engine berlaku untuk semua vendor (NVIDIA/AMD/Intel)
async function gpuWindows() {
  if (countersOk === false) return null;
  const now = Date.now();
  if (counterCache.value && now - counterCache.at < 4000) return counterCache.value;
  const out = await exec('powershell.exe', [
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(PS, 'gpu-counters.ps1')
  ], 8000);
  const m = String(out || '').trim().match(/^([\d.]+),(\d+)$/);
  if (!m) { countersOk = false; return null; }
  countersOk = true;
  const value = { usage: Math.round(Number(m[1])), memUsedMB: Number(m[2]) };
  counterCache = { value, at: now };
  return value;
}

// Linux/AMD: sysfs memberi pemakaian, suhu, dan VRAM tanpa dependensi tambahan
async function gpuSysfs() {
  const base = '/sys/class/drm';
  let cards = [];
  try { cards = fs.readdirSync(base).filter((n) => /^card\d+$/.test(n)); } catch { return null; }
  for (const card of cards) {
    const dir = path.join(base, card, 'device');
    let usage = null, temp = null, used = null, total = null;
    try { usage = num(fs.readFileSync(path.join(dir, 'gpu_busy_percent'), 'utf8').trim()); } catch {}
    try {
      const hw = fs.readdirSync(path.join(dir, 'hwmon')).filter((n) => n.startsWith('hwmon'));
      for (const h of hw) {
        try {
          const t = num(fs.readFileSync(path.join(dir, 'hwmon', h, 'temp1_input'), 'utf8').trim());
          if (t !== null && t > 0) { temp = t / 1000; break; }
        } catch {}
      }
    } catch {}
    try { used = num(fs.readFileSync(path.join(dir, 'mem_info_vram_used'), 'utf8').trim()); } catch {}
    try { total = num(fs.readFileSync(path.join(dir, 'mem_info_vram_total'), 'utf8').trim()); } catch {}
    if (usage !== null || temp !== null) {
      return {
        usage,
        temp,
        vram: used !== null && total ? { used: used / 1048576, total: total / 1048576 } : null
      };
    }
  }
  return null;
}

// suhu GPU Intel/AMD di Windows: hanya jika LibreHardwareMonitor berjalan
async function gpuTempLhm() {
  if (gpuTempCache.value !== null && Date.now() - gpuTempCache.at < 30000) return gpuTempCache.value;
  const out = await exec('powershell.exe', [
    '-NoProfile', '-Command',
    "(Get-CimInstance -Namespace root/LibreHardwareMonitor -ClassName Sensor -ErrorAction SilentlyContinue | Where-Object { $_.SensorType -eq 'Temperature' -and $_.Name -match 'GPU' } | Sort-Object Value -Descending | Select-Object -First 1).Value"
  ], 8000);
  const v = num(String(out || '').trim());
  gpuTempCache = { value: v !== null && v > 0 ? Math.round(v * 10) / 10 : null, at: Date.now() };
  return gpuTempCache.value;
}

async function gpuStats() {
  const g = await detectGpu();

  if (g.source === 'nvidia-smi') {
    const nv = await gpuNvidia();
    if (nv) return { ...nv, name: nv.name || g.name };
  }

  let usage = g.primary ? num(g.primary.utilizationGpu) : null;
  let temp = g.primary ? num(g.primary.temperatureGpu) : null;
  let vram = null;
  if (g.primary && num(g.primary.memoryUsed) !== null && num(g.primary.memoryTotal)) {
    vram = { used: num(g.primary.memoryUsed), total: num(g.primary.memoryTotal) };
  }

  if (IS_WIN) {
    const w = await gpuWindows();
    if (w) {
      usage = w.usage;
      if (w.memUsedMB > 0) vram = { used: w.memUsedMB, total: vram ? vram.total : g.vramMB };
    }
    if (temp === null) temp = await gpuTempLhm();
  } else if (process.platform === 'linux') {
    const s = await gpuSysfs();
    if (s) {
      if (s.usage !== null) usage = s.usage;
      if (s.temp !== null) temp = s.temp;
      if (s.vram) vram = s.vram;
    }
  }

  return {
    name: g.name,
    vendor: g.vendor,
    source: g.source,
    usage,
    temp,
    vram: vram && vram.total ? vram : null
  };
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
  const disk = (disks || []).find((d) => d.mount === (IS_WIN ? 'C:' : '/')) || (disks || [])[0] || null;
  return {
    cpu: load ? Math.round(load.currentLoad) : null,
    cpuTemp: temp === null ? null : Math.round(temp),
    gpu: gpu.usage === null ? null : Math.round(gpu.usage),
    gpuTemp: gpu.temp === null ? null : Math.round(gpu.temp),
    gpuName: gpu.name || null,
    gpuVendor: gpu.vendor || null,
    gpuSource: gpu.source || null,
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
    log('ready-to-show');
    win.showInactive();
    if (process.platform === 'darwin') {
      // widget ikut terlihat di semua Space, tanpa tombol jendela
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
      try { win.setWindowButtonVisibility(false); } catch (e) {}
    }
    sendToBottom();
    // cakup seluruh layar, termasuk area taskbar (butuh style tool window).
    // Diulang karena saat login ukuran monitor bisa belum terbaca benar.
    setTimeout(fitToScreen, 400);
    setTimeout(fitToScreen, 2500);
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
      }, 8000);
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
    const b = screen.getPrimaryDisplay().bounds;
    if (b.width !== displayBounds.width || b.height !== displayBounds.height) fitToScreen();
    sendToBottom();
  }, 4000);
}

function fitToScreen() {
  if (!win || win.isDestroyed()) return;
  const b = screen.getPrimaryDisplay().bounds;
  const changed = b.x !== displayBounds.x || b.y !== displayBounds.y || b.width !== displayBounds.width || b.height !== displayBounds.height;
  displayBounds = b;
  try { win.setBounds(b); } catch (e) {}
  if (changed) log('fit', b.width + 'x' + b.height);
  sendToBottom();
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
    { label: 'Muat ulang tampilan', click: () => win && win.reload() },
    {
      label: 'Jalankan saat login',
      type: 'checkbox',
      checked: autostartEnabled(),
      click: (item) => setAutostart(item.checked)
    }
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
// akselerasi hardware dibiarkan aktif supaya widget memakai GPU, bukan SwiftShader (software)

// satu instance saja: login + klik manual tidak menumpuk dua widget
if (!SHOT && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win && !win.isDestroyed()) {
      win.showInactive();
      sendToBottom();
    }
  });
}

app.whenReady().then(() => {
  const autoArg = (process.argv.find((a) => a.startsWith('--autostart=')) || '').split('=')[1];
  if (autoArg) {
    setAutostart(autoArg !== 'off');
    console.log('autostart=' + (autostartEnabled() ? 'aktif' : 'nonaktif') + ' · ' + runEntry());
    app.exit(0);
    return;
  }
  if (process.platform === 'darwin' && !SHOT) app.dock.hide();
  createWindow();
  if (!SHOT) createTray();
  screen.on('display-metrics-changed', fitToScreen);
  screen.on('display-added', fitToScreen);
  screen.on('display-removed', fitToScreen);
});

let iconsRestored = false;
app.on('before-quit', (e) => {
  log('before-quit', 'icons=' + didHideIcons);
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

// jaring pengaman terakhir: apa pun cara aplikasi berhenti, ikon dikembalikan
app.on('will-quit', () => {
  log('will-quit');
  if (!didHideIcons || iconsRestored || !IS_WIN) return;
  iconsRestored = true;
  try {
    execFileSync('powershell.exe', [
      '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(PS, 'toggle-icons.ps1'), '-Hide', '0'
    ], { windowsHide: true, timeout: 8000 });
  } catch (err) {
    log('will-quit-icons-gagal', String(err));
  }
});

// saat Windows dimatikan, before-quit tidak selalu jalan: kembalikan ikon lebih dulu
app.whenReady().then(() => {
  if (!IS_WIN) return;
  powerMonitor.on('shutdown', () => {
    log('shutdown');
    try {
      execFileSync('powershell.exe', [
        '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(PS, 'toggle-icons.ps1'), '-Hide', '0'
      ], { windowsHide: true, timeout: 8000 });
    } catch (err) {
      log('shutdown-icons-gagal', String(err));
    }
  });
});

app.on('window-all-closed', () => {
  log('window-all-closed');
  if (!quitting) app.quit();
});

/* ---------------- ipc ---------------- */
ipcMain.handle('data:load', () => readData());
ipcMain.handle('data:save', (_e, data) => { writeData(data); return true; });
ipcMain.handle('stats:get', () => collectStats());
