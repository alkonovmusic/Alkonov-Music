const { app, BrowserWindow, Menu, Tray, nativeImage, shell, ipcMain, session, net, dialog, globalShortcut } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
// Сохраняем данные (избранное, плейлисты, настройки) в той же папке, что и в версии «Один плеер»
app.setPath('userData', path.join(app.getPath('appData'), 'Один плеер'));
const sock = require('net');

// Видеоускорение включено. Выключается в Настройки → Вид (создаёт файл gpu-off.txt)
if (fs.existsSync(path.join(app.getPath('userData'), 'gpu-off.txt'))) app.disableHardwareAcceleration();

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
let win;

// Запросы к платформам идут из главного процесса: без CORS и через настройки прокси
ipcMain.handle('http', async (_e, url, o = {}) => {
  const r = await net.fetch(url, {
    method: o.method || 'GET',
    headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', ...(o.headers || {}) },
    body: o.body,
    redirect: 'follow',
    signal: AbortSignal.timeout(o.timeout || 15000)
  });
  return { status: r.status, text: await r.text() };
});
ipcMain.handle('proxy', (_e, rules) =>
  session.defaultSession.setProxy(rules ? { proxyRules: rules } : { mode: 'system' }));
ipcMain.handle('top', (_e, on, opacity) => {
  if (!win) return;
  win.setAlwaysOnTop(!!on, 'floating');
  try { win.setOpacity(opacity || 1); } catch {}
});

// Discord RPC: прямое общение с локальным Discord через IPC (без сторонних библиотек)
let rpc = null, rpcReady = false, rpcId = '';
const frame = (op, obj) => {
  const b = Buffer.from(JSON.stringify(obj)), h = Buffer.alloc(8);
  h.writeInt32LE(op, 0); h.writeInt32LE(b.length, 4);
  return Buffer.concat([h, b]);
};
function rpcClose() { try { rpc && rpc.destroy(); } catch {} rpc = null; rpcReady = false; }
function rpcOpen(id) {
  return new Promise(res => {
    if (rpc && rpcReady && rpcId === id) return res(true);
    rpcClose(); rpcId = id;
    const base = process.platform === 'win32'
      ? '\\\\?\\pipe\\discord-ipc-'
      : (process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || '/tmp') + '/discord-ipc-';
    let n = 0;
    const next = () => {
      if (n > 9) return res(false);
      const s = sock.connect(base + n++);
      s.once('error', next);
      s.once('connect', () => {
        s.removeListener('error', next);
        rpc = s;
        s.on('error', rpcClose);
        s.on('close', () => { rpc = null; rpcReady = false; });
        s.on('data', d => { if (!rpcReady && /READY/.test(d.toString('utf8', 8))) { rpcReady = true; res(true); } });
        s.write(frame(0, { v: 1, client_id: id }));
        setTimeout(() => res(rpcReady), 4000);
      });
    };
    next();
  });
}
ipcMain.handle('rpc', async (_e, id, activity) => {
  if (!id || !activity) { rpcClose(); return false; }
  if (!(await rpcOpen(id))) return false;
  rpc.write(frame(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity }, nonce: String(Date.now()) }));
  return true;
});

// Обновления: плеер читает update.json на Cloudflare R2, сам скачивает новый exe, заменяет себя и перезапускается
const UPDATE = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'update.config.json'), 'utf8')); } catch { return null; } })();
const cmpVer = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
};
let updating = false, autoUpd = true, quitting = false, askOpen = false;
const postponed = {}; // версия -> до какого времени не напоминать (кнопка «Напомнить позже»)
const REMIND_MS = 3 * 3600e3; // и интервал повторной проверки, и пауза после «Напомнить позже»
const toRenderer = (ch, ...a) => { if (win && !win.isDestroyed()) win.webContents.send(ch, ...a); };

async function installUpdate(m) {
  const target = process.env.PORTABLE_EXECUTABLE_FILE; // путь к exe, который запустил пользователь
  // Не Windows-portable (запуск из исходников, macOS, Linux): просто открываем ссылку
  if (process.platform !== 'win32' || !target) { shell.openExternal(m.url); return; }
  updating = true;
  try {
    const r = await net.fetch(m.url);
    if (!r.ok) throw new Error('сервер ответил ' + r.status);
    const total = Number(r.headers.get('content-length')) || 0;
    const tmp = path.join(app.getPath('temp'), `alkonov-update-${m.version}.exe`);
    const out = fs.createWriteStream(tmp);
    const reader = r.body.getReader();
    let got = 0, lastPct = -10;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.length;
      if (!out.write(Buffer.from(value))) await new Promise(res => out.once('drain', res));
      if (total) {
        const pct = Math.floor(got / total * 100);
        if (win && !win.isDestroyed()) win.setProgressBar(got / total);
        if (pct - lastPct >= 10) { lastPct = pct; toRenderer('upd-progress', pct); }
      }
    }
    await new Promise((res, rej) => out.end(e => e ? rej(e) : res()));
    if (got < 1e6 || (total && got !== total)) throw new Error('файл скачался не полностью');
    if (win && !win.isDestroyed()) win.setProgressBar(-1);
    toRenderer('upd-progress', 100);

    // Скрипт ждёт, пока старый exe закроется, заменяет его новым и запускает
    const esc = x => x.replace(/%/g, '%%');
    const bat = path.join(app.getPath('temp'), 'alkonov-update.bat');
    fs.writeFileSync(bat, [
      '@echo off', 'chcp 65001 >nul',
      `set "SRC=${esc(tmp)}"`, `set "DST=${esc(target)}"`, 'set /a n=0',
      ':retry', 'ping -n 2 127.0.0.1 >nul',
      'move /y "%SRC%" "%DST%" >nul 2>&1',
      'if errorlevel 1 (', '  set /a n+=1', '  if %n% lss 60 goto retry', '  start "" "%SRC%"', '  goto end', ')',
      'start "" "%DST%"', ':end', '(goto) 2>nul & del "%~f0"', ''
    ].join('\r\n'), 'utf8');
    spawn('cmd.exe', ['/c', bat], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    quitting = true;
    app.quit();
  } catch (e) {
    updating = false;
    if (win && !win.isDestroyed()) win.setProgressBar(-1);
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Скачать вручную', 'Закрыть'], defaultId: 0, cancelId: 1,
      title: 'Обновление', message: 'Не получилось обновиться автоматически.', detail: String(e.message || e)
    });
    if (response === 0) shell.openExternal(m.url);
  }
}

// manual=true: вызвано кнопкой в настройках. Возвращает 'new' | 'none' | 'error' | 'off'
let betaOn = false; // бета-канал включает рендерер (только Infinity)
ipcMain.handle('beta', (_e, on) => { betaOn = !!on; });
async function checkUpdates(manual) {
  if (updating) return 'new';
  if (!UPDATE || !UPDATE.base || UPDATE.base.includes('REPLACE')) return 'off';
  const base = UPDATE.base.replace(/\/$/, '');
  try {
    let r = betaOn ? await net.fetch(base + '/update-beta.json?t=' + Date.now(), { signal: AbortSignal.timeout(10000) }).catch(() => null) : null;
    if (!r || !r.ok) r = await net.fetch(base + '/update.json?t=' + Date.now(), { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return 'error';
    const m = await r.json();
    if (!m.version || !m.url) return 'error';
    if (cmpVer(m.version, app.getVersion()) <= 0) return 'none';
    if (!String(m.url).startsWith(base + '/')) return 'error'; // скачиваем только со своего хранилища
    if (!manual && (postponed[m.version] || 0) > Date.now()) return 'new'; // «Напомнить позже» ещё действует
    if (askOpen) return 'new'; // окно уже на экране
    const auto = process.platform === 'win32' && !!process.env.PORTABLE_EXECUTABLE_FILE;
    askOpen = true;
    let response;
    try {
      ({ response } = await dialog.showMessageBox(win, {
        type: 'info', buttons: [auto ? 'Обновить' : 'Скачать', 'Напомнить позже'], defaultId: 0, cancelId: 1,
        title: 'Доступно обновление',
        message: `Вышла версия ${m.version} (у вас ${app.getVersion()}).`,
        detail: (m.notes ? 'Что нового:\n' + m.notes + '\n\n' : '') + (auto ? 'Приложение само скачает новую версию, заменит файл и перезапустится.' : 'Скачай новый файл и запусти его вместо старого.')
      }));
    } finally { askOpen = false; }
    if (response === 0) installUpdate(m);
    else postponed[m.version] = Date.now() + REMIND_MS;
    return 'new';
  } catch { return manual ? 'error' : 'none'; /* нет связи — молча пропускаем */ }
}
ipcMain.handle('update-check', () => checkUpdates(true));

// Глобальные клавиши (работают поверх других окон). map: { действие: 'Ctrl+Alt+Right' }. Возвращает действия, клавиши которых заняты
ipcMain.handle('hotkeys', (_e, map = {}) => {
  globalShortcut.unregisterAll();
  const failed = [];
  for (const [id, acc] of Object.entries(map || {})) {
    if (typeof id !== 'string' || typeof acc !== 'string' || acc.length > 60) continue;
    try { if (!globalShortcut.register(acc, () => toRenderer('hotkey', id))) failed.push(id); } catch { failed.push(id); }
  }
  return failed;
});
app.on('will-quit', () => globalShortcut.unregisterAll());

// Трей: закрытие окна прячет его, музыка продолжает играть
let tray = null, trayOn = false, trayInfo = { title: '', playing: false };
const showWin = () => { if (!win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); };
const sendCmd = c => toRenderer('mini-cmd', c);
function trayMenu() {
  return Menu.buildFromTemplate([
    { label: trayInfo.title || 'Alkonov music', enabled: false },
    { type: 'separator' },
    { label: trayInfo.playing ? 'Пауза' : 'Играть', click: () => sendCmd('play') },
    { label: 'Следующий трек', click: () => sendCmd('next') },
    { label: 'Предыдущий трек', click: () => sendCmd('prev') },
    { type: 'separator' },
    { label: 'Открыть плеер', click: showWin },
    { label: 'Выход', click: () => { quitting = true; app.quit(); } }
  ]);
}
function setTray(on) {
  trayOn = !!on;
  if (trayOn && !tray) {
    let img = nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png'));
    if (!img.isEmpty()) img = img.resize({ width: 16, height: 16 });
    tray = new Tray(img);
    tray.setToolTip('Alkonov music');
    tray.setContextMenu(trayMenu());
    tray.on('click', showWin);
  } else if (!trayOn && tray) {
    tray.destroy(); tray = null;
    if (win && !win.isDestroyed() && !win.isVisible()) showWin();
  }
}
ipcMain.handle('cfg', (_e, c = {}) => { setTray(c.tray); autoUpd = c.autoupd !== false; });
ipcMain.handle('app-version', () => app.getVersion());

// Мини-плеер: отдельное маленькое окно поверх других программ
let mini = null;
ipcMain.handle('mini-open', (_e, on) => {
  if (!on) { if (mini && !mini.isDestroyed()) mini.close(); mini = null; return; }
  if (mini && !mini.isDestroyed()) { mini.focus(); return; }
  autoMini = false;
  openMini();
});
function openMini() {
  mini = new BrowserWindow({
    width: 380, height: 76, frame: false, transparent: true, resizable: false,
    alwaysOnTop: true, skipTaskbar: true, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  mini.setAlwaysOnTop(true, 'floating');
  mini.loadFile('mini.html');
  mini.on('closed', () => { mini = null; });
  mini.webContents.on('did-finish-load', () => { ovlApply(); if (lastMini) mini.webContents.send('mini-state', lastMini); });
}
let lastMini = null;
ipcMain.on('mini-state', (_e, st) => {
  lastMini = st;
  if (mini && !mini.isDestroyed()) mini.webContents.send('mini-state', st);
  if (tray && st) {
    const title = [st.artist, st.title].filter(Boolean).join(' — ');
    if (title !== trayInfo.title || !!st.playing !== trayInfo.playing) {
      trayInfo = { title, playing: !!st.playing };
      tray.setToolTip(title || 'Alkonov music');
      tray.setContextMenu(trayMenu());
    }
  }
});
ipcMain.on('mini-cmd', (_e, c) => {
  if (win && !win.isDestroyed()) win.webContents.send('mini-cmd', c);
});

// Оверлей: настройки окна мини-плеера
let ovl = { mode: 'off', auto: false, round: true, pos: 1, op: 90, sc: 100, w: 340, h: 76 }, autoMini = false;
function ovlApply() {
  if (!mini || mini.isDestroyed()) return;
  const { screen } = require('electron');
  const a = screen.getPrimaryDisplay().workArea, k = ovl.sc / 100;
  const card = ovl.mode === 'card', full = ovl.mode === 'full', stick = ovl.mode === 'stick';
  const w = full ? a.width : Math.round((card ? 220 : ovl.w) * k), h = full ? a.height : Math.round((card ? 270 : ovl.h) * k);
  const m = stick ? 0 : 12;
  const x = full ? a.x : a.x + [m, Math.round((a.width - w) / 2), a.width - w - m][ovl.pos % 3];
  const y = full ? a.y : a.y + [m, Math.round((a.height - h) / 2), a.height - h - m][Math.floor(ovl.pos / 3)];
  mini.setBounds({ x, y, width: w, height: h });
  mini.setOpacity(Math.max(0.3, ovl.op / 100));
  const size = full ? '100%' : (100 / k) + '%'; // zoom не должен обрезать плашку: компенсируем размер body
  mini.webContents.executeJavaScript(`document.body.className=${JSON.stringify(`m-${ovl.mode}${ovl.round ? '' : ' sq'}`)};document.body.style.zoom=${full ? 1 : k};document.body.style.width=${JSON.stringify(size)};document.body.style.height=${JSON.stringify(size)}`).catch(() => {});
}
function ovlAuto(hidden) {
  if (!ovl.auto || ovl.mode === 'off') return;
  if (hidden && !mini) { autoMini = true; openMini(); }
  else if (!hidden && autoMini) { autoMini = false; if (mini && !mini.isDestroyed()) mini.close(); mini = null; }
}
ipcMain.handle('ovl', (_e, c = {}) => { Object.assign(ovl, c); ovlApply(); });

// Видеоускорение: файл-флаг читается при запуске
const gpuFlag = () => path.join(app.getPath('userData'), 'gpu-off.txt');
ipcMain.handle('gpu', (_e, on) => {
  if (on === false) fs.writeFileSync(gpuFlag(), '');
  if (on === true) fs.rmSync(gpuFlag(), { force: true });
  return !fs.existsSync(gpuFlag());
});
ipcMain.handle('relaunch', () => { quitting = true; app.relaunch(); app.quit(); });

// Кнопки окна
ipcMain.handle('winbtn', (_e, style) => {
  try { win.setTitleBarOverlay(style === 'mac' ? { color: '#070708', symbolColor: '#070708', height: 1 } : { color: '#070708', symbolColor: '#ffffff', height: 56 }); } catch {}
});
ipcMain.handle('winact', (_e, a) => {
  if (a === 'min') win.minimize(); else if (a === 'max') win.isMaximized() ? win.unmaximize() : win.maximize(); else if (a === 'close') win.close();
});

// Вход в Spotify (PKCE) для импорта лайков
ipcMain.handle('sp-auth', (_e, clientId) => new Promise((resolve, reject) => {
  const crypto = require('crypto');
  const redirect = 'http://127.0.0.1:8888/callback';
  const verifier = crypto.randomBytes(48).toString('base64url'), state = crypto.randomBytes(12).toString('hex');
  const w = new BrowserWindow({ width: 480, height: 720, parent: win, autoHideMenuBar: true, webPreferences: { partition: 'spotify-auth' } });
  let done = false;
  const onNav = async (ev, url) => {
    if (!url.startsWith(redirect)) return;
    ev.preventDefault(); done = true;
    try {
      const q = new URL(url).searchParams;
      if (q.get('state') !== state || !q.get('code')) throw new Error('Spotify не дал доступ');
      const r = await net.fetch('https://accounts.spotify.com/api/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirect, client_id: clientId, code_verifier: verifier }).toString()
      });
      const j = await r.json();
      if (!j.access_token) throw new Error(j.error_description || 'нет токена');
      resolve(j.access_token);
    } catch (e) { reject(e); }
    w.destroy();
  };
  w.webContents.on('will-redirect', onNav);
  w.webContents.on('will-navigate', onNav);
  w.on('closed', () => { if (!done) reject(new Error('окно входа закрыто')); });
  w.loadURL('https://accounts.spotify.com/authorize?' + new URLSearchParams({
    client_id: clientId, response_type: 'code', redirect_uri: redirect, scope: 'user-library-read', state,
    code_challenge_method: 'S256', code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url')
  }));
}));

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#070708',
    icon: path.join(__dirname, 'build', 'icon.png'),
    title: 'Alkonov music',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#070708', symbolColor: '#ffffff', height: 56 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      // Личное приложение: отключаем CORS, чтобы запросы к музыкальным API работали напрямую
      webSecurity: false,
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false // музыка и плавные переходы работают, даже когда окно спрятано
    }
  });
  win.on('minimize', () => ovlAuto(true));
  win.on('hide', () => ovlAuto(true));
  win.on('restore', () => ovlAuto(false));
  win.on('show', () => ovlAuto(false));
  win.on('close', e => { if (trayOn && !quitting) { e.preventDefault(); win.hide(); } });
  // Встроенный плеер YouTube из file:// требует Referer, иначе отвечает ошибкой 153
  // Для music.youtube.com (поиск, чарты, страницы исполнителей) нужны Origin и Referer самого сайта
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['*://*.youtube.com/*', '*://*.youtube-nocookie.com/*'] },
    (d, cb) => {
      const music = /^https?:\/\/music\.youtube\.com\//.test(d.url);
      d.requestHeaders['Referer'] = music ? 'https://music.youtube.com/' : 'https://www.youtube.com/';
      if (music) d.requestHeaders['Origin'] = 'https://music.youtube.com';
      cb({ requestHeaders: d.requestHeaders });
    }
  );
  Menu.setApplicationMenu(null);
  win.loadFile('index.html');
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

// Одна копия приложения: повторный запуск просто выводит окно вперёд
// Ссылки alkonov://u/username открывают профиль в приложении
const PROTO = 'alkonov';
if (process.defaultApp) { if (process.argv.length >= 2) app.setAsDefaultProtocolClient(PROTO, process.execPath, [path.resolve(process.argv[1])]); }
else app.setAsDefaultProtocolClient(PROTO);
let pendingLink = null;
const linkFrom = (argv) => (argv || []).find((x) => typeof x === 'string' && x.toLowerCase().startsWith(PROTO + '://'));
function sendLink(url) {
  if (!url || !/^alkonov:\/\/u\/[A-Za-z0-9_]{3,20}\/?$/.test(url)) return; // принимаем только нужный вид
  if (win && !win.isDestroyed() && win.webContents && !win.webContents.isLoading()) win.webContents.send('deeplink', url);
  else pendingLink = url;
}
app.on('open-url', (e, url) => { e.preventDefault(); sendLink(url); }); // macOS
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  pendingLink = linkFrom(process.argv) || null;
  app.on('second-instance', (_e, argv) => { showWin(); sendLink(linkFrom(argv)); });
  ipcMain.handle('deeplink-ready', () => { const l = pendingLink; pendingLink = null; return l; });
  app.on('before-quit', () => { quitting = true; });
  app.whenReady().then(() => {
    createWindow();
    if (app.isPackaged) {
      setTimeout(() => { if (autoUpd) checkUpdates(false); }, 5000);
      setInterval(() => { if (autoUpd && !updating) checkUpdates(false); }, REMIND_MS); // приложение может работать днями: проверяем ещё и по таймеру
    }
  });
}
app.on('window-all-closed', () => app.quit());
