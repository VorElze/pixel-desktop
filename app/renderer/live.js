/* Pixel Desktop — lapisan data & interaksi bersama untuk semua tema.
   Dipakai oleh themes/a.html, b.html, c.html.
   Di Electron memakai window.api (preload.js); di browser biasa memakai
   localStorage + statistik simulasi supaya tema tetap bisa dipreview. */
(function () {
  'use strict';

  const body = document.body;
  const UPPER = body.dataset.case === 'upper';
  const CLOCK_LONG = body.dataset.clock === 'long';
  const COUNT_MODE = body.dataset.count || 'dari';

  const DOW = ['MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU'];
  const DOW_S = UPPER
    ? ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB']
    : ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const MONTH = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const MONTH_S = UPPER
    ? ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES']
    : ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  const DEFAULT_TODOS = [
    { text: 'bug fixing web-produktif.id', time: '09.00', done: true },
    { text: 'take video untuk brand', time: '13.30', done: false },
    { text: 'siapkan ide konten 1 minggu', time: '16.00', done: false },
    { text: 'buat materi untuk kemenPU', time: '20.00', done: false }
  ];
  const DEFAULT_NOTES = ['jangan lupa bayar kelas besok', 'ide konten: meja kerja pixel', 'target minggu ini: 3 video'];

  const hasApi = typeof window.api !== 'undefined' && window.api;
  const STORE_KEY = 'pixel-desktop';
  let state = {
    todos: JSON.parse(JSON.stringify(DEFAULT_TODOS)),
    events: {},
    notes: DEFAULT_NOTES.slice()
  };
  let saveTimer = null;

  /* ---------- util ---------- */
  function iso(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  function el(id) { return document.getElementById(id); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (hasApi) { try { window.api.save(state); } catch (e) {} return; }
      try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
    }, 250);
  }
  async function loadData() {
    if (hasApi) { try { return await window.api.load(); } catch (e) { return null; } }
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { return null; }
  }

  /* ---------- styles kecil yang dipakai semua tema ---------- */
  const css = document.createElement('style');
  css.textContent = [
    'li .del{margin-left:auto;opacity:.4;cursor:pointer;user-select:none;font-family:Inter,system-ui,sans-serif;font-size:18px;line-height:1;padding:2px 8px;border-radius:4px;flex:0 0 auto;transition:opacity .12s,background .12s}',
    'li:hover .del{opacity:.75}',
    'li .del:hover{opacity:1;background:rgba(190,60,50,.18)}',
    '.pd-empty{border:2px dashed currentColor!important;background:transparent!important;opacity:.55;font-size:14px;justify-content:center;cursor:default!important;padding:10px 12px}',
    '[data-note]:empty::before{content:attr(data-placeholder);opacity:.45}'
  ].join('\n');
  document.head.appendChild(css);

  /* ---------- jam & tanggal ---------- */
  function tick() {
    const d = new Date();
    const hh = el('hh'), mm = el('mm'), ss = el('ss'), dow = el('dow'), full = el('full');
    if (hh) hh.textContent = pad(d.getHours());
    if (mm) mm.textContent = pad(d.getMinutes());
    if (ss) ss.textContent = pad(d.getSeconds()) + (CLOCK_LONG ? ' DETIK' : ' dtk');
    if (dow) dow.textContent = DOW[d.getDay()];
    if (full) {
      const text = d.getDate() + ' ' + MONTH[d.getMonth()] + ' ' + d.getFullYear();
      full.textContent = UPPER ? text.toUpperCase() : text;
    }
    // kedip/pulse diskret 1 Hz: menggantikan CSS animation infinite yang memaksa repaint 60fps
    document.documentElement.classList.toggle('beat', d.getSeconds() % 2 === 1);
  }

  /* ---------- to-do ---------- */
  const todoEl = el('todo');
  function countText(done, total) {
    if (COUNT_MODE === 'slash') return done + '/' + total;
    if (COUNT_MODE === 'spaced') return done + ' / ' + total;
    return done + ' dari ' + total + ' selesai';
  }
  function renderTodos() {
    if (!todoEl) return;
    todoEl.innerHTML = state.todos.map((t, i) => `
      <li data-i="${i}" class="${t.done ? 'done' : ''}">
        <span class="box cb"></span>
        <span class="txt">${esc(t.text)}</span>
        <span class="when">${esc(t.time)}</span>
        <span class="del" title="hapus">×</span>
      </li>`).join('') || `<li class="pd-empty">belum ada tugas</li>`;
    const done = state.todos.filter((t) => t.done).length;
    const badge = el('todocount');
    if (badge) badge.textContent = countText(done, state.todos.length);
    const bar = el('pfill');
    if (bar) bar.style.width = state.todos.length ? (done / state.todos.length * 100) + '%' : '0%';
  }
  if (todoEl) {
    todoEl.addEventListener('click', (e) => {
      const li = e.target.closest('li[data-i]');
      if (!li) return;
      const i = +li.dataset.i;
      if (e.target.closest('.del')) { state.todos.splice(i, 1); renderTodos(); save(); return; }
      state.todos[i].done = !state.todos[i].done;
      renderTodos(); save();
    });
  }
  function addTodo() {
    const input = el('newTodo');
    if (!input) return;
    const v = input.value.trim();
    if (!v) return;
    state.todos.push({ text: v, time: '', done: false });
    input.value = '';
    renderTodos(); save();
  }
  if (el('addTodo')) el('addTodo').onclick = addTodo;
  if (el('newTodo')) el('newTodo').addEventListener('keydown', (e) => { if (e.key === 'Enter') addTodo(); });

  /* ---------- kalender & agenda ---------- */
  let view = new Date(); view.setDate(1);
  let selected = new Date();
  function dayEvents(d) { return state.events[iso(d)] || []; }
  function sameDay(a, b) { return iso(a) === iso(b); }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

  function seedEvents() {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const add = (off, list) => { const d = new Date(t); d.setDate(d.getDate() + off); state.events[iso(d)] = list; };
    add(0, [
      { t: '09.00', n: 'bug fixing web-produktif.id', done: true },
      { t: '13.30', n: 'take video untuk brand' },
      { t: '16.00', n: 'siapkan ide konten 1 minggu' }
    ]);
    add(1, [{ t: '10.00', n: 'meeting brand kit' }, { t: '15.00', n: 'upload video tiktok' }]);
    add(3, [{ t: '19.00', n: 'kelas online desain' }]);
    add(-2, [{ t: '11.00', n: 'review konten minggu lalu', done: true }]);
    save();
  }

  function renderCal() {
    const monthLbl = el('monthLbl'), days = el('days');
    if (!monthLbl || !days) return;
    const label = MONTH[view.getMonth()] + ' ' + view.getFullYear();
    monthLbl.textContent = UPPER ? label.toUpperCase() : label;
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const start = addDays(first, -((first.getDay() + 6) % 7));
    days.innerHTML = '';
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i);
      const cell = document.createElement('div');
      cell.className = 'd';
      if (d.getMonth() !== view.getMonth()) cell.classList.add('other');
      if (sameDay(d, new Date())) cell.classList.add('today');
      if (sameDay(d, selected)) cell.classList.add('sel');
      cell.textContent = d.getDate();
      if (dayEvents(d).length) { const dot = document.createElement('span'); dot.className = 'dot'; cell.appendChild(dot); }
      cell.onclick = () => { selected = d; renderCal(); renderAgenda(); };
      days.appendChild(cell);
    }
  }

  function renderAgenda() {
    const seldate = el('seldate'), al = el('alist');
    if (!seldate || !al) return;
    const dayLabel = DOW_S[selected.getDay()] + ', ' + selected.getDate() + ' ' + MONTH_S[selected.getMonth()];
    seldate.textContent = UPPER ? dayLabel.toUpperCase() : dayLabel;
    const list = dayEvents(selected);
    al.innerHTML = list.length ? list.map((ev, i) => `
      <li data-i="${i}" class="${ev.done ? 'done' : ''}">
        <span class="box chk cb"></span>
        <span class="t">${esc(ev.t)}</span>
        <span class="n">${esc(ev.n)}</span>
        <span class="del" title="hapus">×</span>
      </li>`).join('')
      : `<li class="pd-empty">belum ada agenda untuk tanggal ini</li>`;
    al.querySelectorAll('li[data-i]').forEach((li) => {
      li.onclick = (e) => {
        const i = +li.dataset.i;
        if (e.target.closest('.del')) {
          list.splice(i, 1);
          if (!list.length) delete state.events[iso(selected)];
        } else {
          list[i].done = !list[i].done;
        }
        save(); renderCal(); renderAgenda();
      };
    });
    renderUpcoming();
  }

  function renderUpcoming() {
    const box = el('upnext');
    if (!box) return;
    const base = new Date(selected.getFullYear(), selected.getMonth(), selected.getDate());
    const rows = [];
    Object.keys(state.events).forEach((k) => {
      const d = new Date(k + 'T00:00:00');
      if (d <= base) return;
      state.events[k].forEach((ev) => { if (!ev.done) rows.push({ d, ev }); });
    });
    rows.sort((a, b) => a.d - b.d);
    box.innerHTML = rows.slice(0, 3).map((r) => `
      <li><b>${r.d.getDate()} ${MONTH_S[r.d.getMonth()]}</b><span>${esc(r.ev.n)}</span></li>`).join('')
      || `<li><b>—</b><span>tidak ada agenda berikutnya</span></li>`;
  }

  if (el('prevM')) el('prevM').onclick = () => { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); renderCal(); };
  if (el('nextM')) el('nextM').onclick = () => { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); renderCal(); };
  if (el('todayBtn')) el('todayBtn').onclick = () => { selected = new Date(); view = new Date(); view.setDate(1); renderCal(); renderAgenda(); };
  if (el('addBtn')) el('addBtn').onclick = () => {
    const time = el('newTime'), title = el('newTitle');
    if (!time || !title) return;
    const t = time.value || '09:00';
    const v = title.value.trim();
    if (!v) return;
    const k = iso(selected);
    (state.events[k] = state.events[k] || []).push({ t: t.replace(':', '.'), n: v });
    title.value = '';
    save(); renderCal(); renderAgenda();
  };
  if (el('newTitle')) el('newTitle').addEventListener('keydown', (e) => { if (e.key === 'Enter') el('addBtn').click(); });

  /* ---------- catatan ---------- */
  function renderNotes() {
    document.querySelectorAll('[data-note]').forEach((node) => {
      if (document.activeElement !== node) node.textContent = state.notes[+node.dataset.note] || '';
    });
  }
  document.querySelectorAll('[data-note]').forEach((node) => {
    node.addEventListener('input', () => { state.notes[+node.dataset.note] = node.textContent.trim(); save(); });
    node.addEventListener('blur', () => { state.notes[+node.dataset.note] = node.textContent.trim(); renderNotes(); save(); });
  });

  /* ---------- monitor default (tema A) ---------- */
  const GAUGES = [
    { k: 'CPU', unit: '%', get: (s) => s.cpu },
    { k: 'CPU TEMP', unit: '°C', get: (s) => s.cpuTemp, temp: true },
    { k: 'GPU', unit: '%', get: (s) => s.gpu },
    { k: 'GPU TEMP', unit: '°C', get: (s) => s.gpuTemp, temp: true },
    { k: 'MEMORI', unit: '%', get: (s) => s.mem ? s.mem.pct : null, sub: (s) => s.mem ? (s.mem.used / 1073741824).toFixed(1) + ' / ' + Math.round(s.mem.total / 1073741824) + ' GB' : '' },
    { k: 'DISK', unit: '%', get: (s) => s.disk ? s.disk.pct : null, sub: (s) => s.disk ? Math.round(s.disk.used / 1073741824) + ' / ' + Math.round(s.disk.total / 1073741824) + ' GB' : '' }
  ];
  let gaugesBuilt = false;
  function defaultMonitor(stats) {
    const host = el('gauges');
    if (!host) return;
    if (!gaugesBuilt) {
      host.innerHTML = GAUGES.map((g, i) => `
        <div class="g">
          <div class="gl"><span>${g.k}<i class="sub" id="gsub${i}"></i></span><b id="gv${i}">—</b></div>
          <div class="segs" id="gs${i}">${'<i></i>'.repeat(24)}</div>
        </div>`).join('');
      gaugesBuilt = true;
    }
    GAUGES.forEach((g, i) => {
      const raw = g.get(stats);
      const has = typeof raw === 'number' && Number.isFinite(raw);
      const v = has ? Math.max(0, Math.min(100, Math.round(raw))) : null;
      const segs = el('gs' + i).children;
      const on = v === null ? 0 : Math.round(v / 100 * 24);
      [...segs].forEach((seg, j) => {
        seg.className = '';
        if (j < on) seg.className = v > 85 ? 'crit' : v > 65 ? 'warn' : 'on';
      });
      const val = el('gv' + i);
      val.textContent = has ? v + g.unit : '—';
      val.classList.toggle('hot', !!g.temp && has && v >= 70);
      const sub = el('gsub' + i);
      if (sub) sub.textContent = g.sub && g.sub(stats) ? ' · ' + g.sub(stats) : '';
    });
  }

  /* ---------- statistik simulasi untuk mode browser ---------- */
  const demo = {
    cpu: 38, cpuTemp: 52, gpu: 61, gpuTemp: 64,
    memUsed: 8.6 * 1073741824, memTotal: 16 * 1073741824,
    diskUsed: 712 * 1073741824, diskTotal: 1000 * 1073741824,
    rx: 12.4 * 1048576, tx: 1.8 * 1048576, ping: 24, uptime: 4 * 3600 + 12 * 60
  };
  function drift(v, amount, min, max) { return Math.max(min, Math.min(max, v + (Math.random() * amount * 2 - amount))); }
  function demoStats() {
    demo.cpu = drift(demo.cpu, 4, 8, 94);
    demo.cpuTemp = drift(demo.cpuTemp, 2, 40, 88);
    demo.gpu = drift(demo.gpu, 4, 8, 94);
    demo.gpuTemp = drift(demo.gpuTemp, 2, 40, 88);
    demo.memUsed = drift(demo.memUsed, 0.02 * 1073741824, 2 * 1073741824, demo.memTotal - 1073741824);
    demo.rx = drift(demo.rx, 3 * 1048576, 0, 40 * 1048576);
    demo.tx = drift(demo.tx, 0.4 * 1048576, 0, 8 * 1048576);
    demo.ping = Math.round(drift(demo.ping, 6, 8, 90));
    demo.uptime += 3;
    return {
      cpu: Math.round(demo.cpu), cpuTemp: Math.round(demo.cpuTemp),
      gpu: Math.round(demo.gpu), gpuTemp: Math.round(demo.gpuTemp),
      mem: { used: demo.memUsed, total: demo.memTotal, pct: Math.round(demo.memUsed / demo.memTotal * 100) },
      disk: { used: demo.diskUsed, total: demo.diskTotal, pct: Math.round(demo.diskUsed / demo.diskTotal * 100) },
      net: { rx: demo.rx, tx: demo.tx, ping: demo.ping },
      uptime: demo.uptime,
      host: 'PIXEL-PC',
      gpuName: 'NVIDIA GeForce RTX 4060',
      vram: { used: 1466, total: 8188 }
    };
  }

  /* ---------- status bar ---------- */
  function setUptime(stats) {
    const node = el('up');
    if (!node || !stats || !stats.uptime) return;
    const h = Math.floor(stats.uptime / 3600);
    const m = Math.floor((stats.uptime % 3600) / 60);
    node.textContent = body.dataset.uptime === 'bare' ? h + 'j ' + m + 'm' : 'uptime ' + h + 'j ' + m + 'm';
  }
  function setHost(stats) {
    const node = el('host');
    if (node && stats && stats.host) node.textContent = String(stats.host).toUpperCase();
  }
  function setGpuName(stats) {
    const node = el('gpuname');
    if (!node) return;
    if (!stats || !stats.gpuName) { node.textContent = 'gpu tidak terdeteksi'; return; }
    const totalMB = stats.vram ? stats.vram.total : 0;
    const vram = totalMB
      ? ' · ' + (totalMB >= 1024 ? Math.round(totalMB / 1024) + ' GB' : Math.round(totalMB) + ' MB')
      : '';
    node.textContent = stats.gpuName + vram;
  }

  let polling = false;
  async function poll() {
    if (polling) return;
    polling = true;
    let stats = null;
    if (hasApi) { try { stats = await window.api.stats(); } catch (e) { stats = null; } }
    if (!stats) stats = demoStats();
    try {
      if (window.PixelMonitor && window.PixelMonitor.render) window.PixelMonitor.render(stats);
      else defaultMonitor(stats);
    } catch (e) { console.error('monitor gagal render', e); }
    setUptime(stats); setHost(stats); setGpuName(stats);
    polling = false;
  }

  /* ---------- fit 1920x1080 ke layar apa pun ---------- */
  function fit() {
    const stage = el('stage');
    if (!stage) return;
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = 'translate(-50%,-50%) scale(' + s + ')';
  }

  /* ---------- start ---------- */
  async function start() {
    tick();
    setInterval(tick, 1000);

    const saved = await loadData();
    if (saved) {
      if (Array.isArray(saved.todos)) state.todos = saved.todos;
      if (saved.events && typeof saved.events === 'object') state.events = saved.events;
      if (Array.isArray(saved.notes)) state.notes = saved.notes;
    }
    if (!Object.keys(state.events).length) seedEvents();

    renderTodos(); renderNotes(); renderCal(); renderAgenda();
    if (window.PixelMonitor && window.PixelMonitor.init) {
      try { window.PixelMonitor.init(); } catch (e) { console.error(e); }
    }
    poll();
    setInterval(poll, 2500);

    fit();
    addEventListener('resize', fit);
  }

  window.PixelDesktop = { start, state, iso, esc, demoStats };
})();
