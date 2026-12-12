// Быстрые проверки без телефона и сети: npm test. Запускаются и в GitHub Actions (check.yml) при каждом изменении.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
let fails = 0;
global.elog = () => {}; // в приложении её даёт js/errlog.js
const t = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); } };
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

t('скрипты в index.html и js/*.js без синтаксических ошибок', () => {
  const m = [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)];
  assert(m.length > 0);
  m.forEach((x) => new Function(x[1]));
  fs.readdirSync(path.join(root, 'js')).filter((f) => f.endsWith('.js')).forEach((f) => new Function(fs.readFileSync(path.join(root, 'js', f), 'utf8')));
});
t('каждый js/*.js подключён в index.html и попадает в сборки (apk, exe)', () => {
  const files = fs.readdirSync(path.join(root, 'js')).filter((f) => f.endsWith('.js'));
  files.forEach((f) => assert(html.includes('src="js/' + f + '"'), f + ': нет <script src> в index.html'));
  [...html.matchAll(/<script[^>]*\bsrc="(js\/[^"]+)"/g)].forEach((m) => assert(fs.existsSync(path.join(root, m[1])), m[1] + ' не найден'));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert(pkg.build.files.some((x) => x.startsWith('js/')), 'package.json: папка js не входит в exe');
  const wf = path.join(root, '.github', 'workflows');
  fs.readdirSync(wf).forEach((f) => { const s = fs.readFileSync(path.join(wf, f), 'utf8'); if (s.includes('cp index.html www/')) assert(s.includes('cp -r js www/'), f + ': не копирует js в www'); });
  assert(fs.readFileSync(path.join(root, 'apk.build.bat'), 'utf8').includes('www\\js'), 'apk.build.bat: не копирует js');
});

t('Java-шаблоны: скобки сходятся, нет конфликтов имён с Player', () => {
  for (const n of ['PlaybackService', 'AlkPlayerPlugin', 'AlkWidget']) {
    const s = fs.readFileSync(path.join(root, 'scripts/native', n + '.java.tpl'), 'utf8');
    const strip = s.replace(/"(\\.|[^"\\])*"/g, '""').replace(/\/\/.*$/gm, '');
    for (const [a, b] of [['{', '}'], ['(', ')'], ['[', ']']]) assert.strictEqual(strip.split(a).length, strip.split(b).length, n + ': ' + a + b);
    assert(!/static\s+void\s+(next|previous|hasNext|hasPrevious)\s*\(/.test(s), n + ': имя совпадает с методом Player');
    assert(s.includes('__PKG__'));
  }
});

t('android-perms.js разбирается и знает про оба шаблона', () => {
  const s = fs.readFileSync(path.join(root, 'scripts/android-perms.js'), 'utf8');
  new Function('require', '__dirname', 'process', s.replace(/process\.exit\(0\)/g, 'return'));
  assert(s.includes('PlaybackService') && s.includes('AlkPlayerPlugin'));
});

// ---- прослойка audio (нативный плеер) на заглушках
function loadShim() {
  const a = html.indexOf('const NP=(()=>'), b = html.indexOf('})();', html.indexOf('const audio=(()=>')) + 5;
  const calls = []; let handler;
  class El { constructor() { this.l = {}; this.paused = true; this.volume = 1; } addEventListener(t, f) { (this.l[t] = this.l[t] || []).push(f); } removeEventListener(t, f) { this.l[t] = (this.l[t] || []).filter((x) => x !== f); } play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } removeAttribute() {} load() {} set src(v) { this._s = v; } get src() { return this._s || ''; } }
  const NPm = new Proxy({}, { get: (_, k) => k === 'addListener' ? (n, f) => { handler = f; } : (o) => { calls.push(k + (o ? JSON.stringify(o).slice(0, 120) : '')); return Promise.resolve({}); } });
  const win = { Capacitor: { isNativePlatform: () => true, registerPlugin: () => NPm } };
  const f = new Function('window', 'navigator', 'document', 'Audio', 'cur', 'key', html.slice(a, b) + ';return {audio,NP}');
  const { audio } = f(win, { userAgent: 'Android' }, { querySelector: (q) => ({ click: () => calls.push('click ' + q) }) }, El, { title: 'T', artist: 'A', src: 'x' }, () => 'k');
  return { audio, calls, ev: (e) => handler(e) };
}
t('прослойка audio: play, once-слушатели, seek, конец трека', () => {
  const { audio, calls, ev } = loadShim(); const log = [];
  ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata'].forEach((x) => audio.addEventListener(x, () => log.push(x)));
  audio.addEventListener('loadedmetadata', () => { log.push('once'); audio.currentTime = 42; }, { once: true });
  audio.src = 'https://x/a.mp3'; audio.play();
  assert.strictEqual(audio.native, true);
  ev({ t: 'ready', pos: 0, dur: 200000 }); ev({ t: 'ready', pos: 0, dur: 200000 });
  ev({ t: 'tick', pos: 5000, dur: 200000 });
  assert.strictEqual(audio.currentTime, 5); assert.strictEqual(audio.duration, 200);
  ev({ t: 'ended', pos: 200000, dur: 200000 });
  assert.strictEqual(log.filter((x) => x === 'once').length, 1);
  assert(calls.some((c) => c.startsWith('seek{"ms":42000')), 'нет seek');
  assert(log.includes('ended'));
  audio.src = 'blob:abc'; assert.strictEqual(audio.native, false);
});
t('прослойка audio: автопереход плеера сообщает странице', () => {
  const { audio, ev } = loadShim(); let got = '';
  audio.onItem = (id) => { got = id; };
  audio.src = 'https://x/a.mp3'; audio.play();
  ev({ t: 'item', id: 'next-track', url: 'https://x/b.mp3', dur: 180000, pos: 0 });
  assert.strictEqual(got, 'next-track'); assert.strictEqual(audio.src, 'https://x/b.mp3');
});


// ---- тексты песен, журнал ошибок, проверка обновлений (песочница vm, без сети и браузера)
const vm = require('vm');
const readJs = (f) => fs.readFileSync(path.join(root, 'js', f), 'utf8');
function lySandbox(getJSONImpl, over = {}) {
  const store = {}; let tmr = [];
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { if (ls.fail > 0) { ls.fail--; throw new Error('quota'); } store[k] = String(v); }, removeItem: (k) => { delete store[k]; }, fail: 0 };
  const ctx = vm.createContext({ localStorage: ls, console, setInterval: (f) => tmr.push(f), requestAnimationFrame: () => 0, setTimeout, navigator: { onLine: true }, document: { hidden: false },
    enc: encodeURIComponent, esc: (x) => x, key: (x) => x.src + '|' + x.title + '|' + x.artist, getJSON: getJSONImpl, elog: () => {}, toast: () => {}, curDur: () => 0, $: () => ({}), Promise,
    cur: null, FO: false, playing: false, lines: [], lyI: -1, CFG: {}, L: { fav: [] }, arNames: (t) => [t.artist], spMeta: async () => null, ytFind: async () => '', ytm: async () => ({}), deep: () => [], ...over });
  vm.runInContext('const LY={};', ctx);
  vm.runInContext(readJs('lyrics.js'), ctx);
  const get = (n) => vm.runInContext(n, ctx);
  return { ctx, ls, store, get };
}
const lrcA = '[00:10.00] one\n[00:20.00] two\n[00:30.00] three';
t('тексты: разбор названий ремиксов и slowed', () => {
  const { get } = lySandbox(async () => []);
  const b = get('lyBaseTitle');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(b({ title: 'Song Name (Slowed + Reverb)', artist: 'Dj X' }))), { title: 'Song Name', artist: 'Dj X', remix: true });
  assert.strictEqual(b({ title: 'Artist - Title (Dj Y Remix)', artist: 'Dj Y' }).title, 'Title');
  assert.strictEqual(b({ title: 'Artist - Title (Dj Y Remix)', artist: 'Dj Y' }).artist, 'Artist');
  assert.strictEqual(b({ title: 'Title - Sped Up Version', artist: 'A' }).title, 'Title');
  assert.strictEqual(b({ title: 'Plain Song', artist: 'A' }).remix, false);
});
t('тексты: lrcFix сортирует метки и убирает служебные строки', () => {
  const { get } = lySandbox(async () => []);
  const r = get('lrcFix')('[00:20.00] b\n[00:10.00] a\n[00:05.00] Written by: X\n[00:30.00]\nмусор');
  const ls = r.split('\n').filter((x) => x.replace(/\[[^\]]*\]/, '').trim()); assert.strictEqual(ls.length, 2); assert(r.startsWith('[00:10.00] a') && !r.includes('Written'));
});
t('тексты: ремикс находит текст оригинала, обычный трек ищется как раньше', async () => {
  const calls = [];
  const gj = async (u) => {
    calls.push(u);
    if (u.includes('/get?')) throw new Error('404');
    if (u.includes('/search?')) return decodeURIComponent(u).includes('Night Drive') ? [{ id: 1, trackName: 'Night Drive', artistName: 'Real Artist', duration: 200, syncedLyrics: lrcA, plainLyrics: '' }] : [];
    return [];
  };
  const { get } = lySandbox(gj);
  const d = await get('lyFetch')({ src: 'ytm', title: 'Night Drive (Dj Foo Remix)', artist: 'Real Artist', dur: 240 });
  assert(d.synced.includes('one'), 'текст оригинала не найден'); assert.strictEqual(d.from, 'оригинал');
  assert.strictEqual(d.ref, 0, 'у обычного ремикса таймкоды не растягиваются');
  const d2 = await get('lyFetch')({ src: 'ytm', title: 'Night Drive (slowed)', artist: 'Real Artist', dur: 260 });
  assert.strictEqual(d2.ref, 200, 'у slowed таймкоды растягиваются по длине оригинала');
});
t('тексты: кэш на диске, вытеснение старых, нехватка места', () => {
  const { ls, store, get, ctx } = lySandbox(async () => []);
  const st = get('lyStore');
  for (let i = 0; i < 260; i++) st('k' + i, { synced: '[00:01.00] x' + i, plain: '' });
  const saved = JSON.parse(store.lyc);
  assert.strictEqual(Object.keys(saved).length, 250); assert(!('k0' in saved) && 'k259' in saved);
  st('empty', { synced: '', plain: '' }); assert(!('empty' in JSON.parse(store.lyc)), 'пустой результат не кэшируется');
  ls.fail = 2; st('kq', { plain: 'a long enough text' }); assert('kq' in JSON.parse(store.lyc), 'после ошибки места запись должна пройти');
  const ctx2 = lySandbox(async () => [], {}); // новая «сессия» читает кэш заново
  ctx2.store.lyc = store.lyc;
  vm.runInContext('Object.assign(LY,JSON.parse(localStorage.getItem("lyc")||"{}"))', ctx2.ctx);
  assert(ctx2.get('LY.k259'));
});
t('журнал ошибок: повторы считаются, текст содержит версию и записи', () => {
  const store = {}; const win = { addEventListener() {} };
  vm.runInContext(readJs('errlog.js'), vm.createContext({ window: win, localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; }, removeItem() {} }, navigator: { userAgent: 'UA', onLine: true }, setTimeout: (f) => f(), clearTimeout() {}, JSON, Date, String, Map }));
  win.elog('a.js:1', new Error('boom')); win.elog('a.js:1', new Error('boom')); win.elog('b.js:2', 'x');
  const txt = win.elogText(); assert(txt.includes('a.js:1') && txt.includes('x2') && txt.includes('b.js:2') && txt.includes('записей: 2'));
  win.elogClear(); assert(win.elogText().includes('записей: 0'));
});
// проверка обновлений: берём функции прямо из index.html
function updSandbox(manifest, headRes, over = {}) {
  const a = html.indexOf('const verCmp='), b = html.indexOf('</script>', a);
  const log = { confirm: 0, opened: '', post: null, toast: '' };
  const ctx = vm.createContext({ window: { native: null, open: (u) => { log.opened = u; } }, navigator: { userAgent: 'Android' }, WEB_V: '2.0.1', UPD_BASE: 'https://r2.dev', betaActive: () => false,
    store: { get: () => ({}), set: (k, v) => { log.post = [k, v]; } }, toast: (m) => { log.toast = m; }, confirm: () => { log.confirm++; return over.accept !== false; },
    fetch: async (u, o) => (o && o.method === 'HEAD' ? headRes(u) : { ok: true, json: async () => manifest }), Date, String, Number, Math, JSON });
  vm.runInContext(html.slice(a, b), ctx);
  return { ctx, log, run: (m) => vm.runInContext('webUpdate(' + !!m + ')', ctx) };
}
const mf = { version: '2.1.0', apkVersion: '2.1.0', apk: 'https://r2.dev/a.apk', apkSize: 5000000, notes: 'x' };
t('обновление: сравнение версий', () => {
  const { ctx } = updSandbox(mf, async () => ({ ok: true, headers: { get: () => '5000000' } }));
  const c = (x, y) => vm.runInContext(`verCmp('${x}','${y}')`, ctx);
  assert(c('2.1.0', '2.0.1') > 0 && c('2.0.1', '2.0.1') === 0 && c('2.0.1', '2.0.10') < 0 && c('3.0', '2.9.9') > 0);
});
t('обновление: файл на месте, предлагает, качает только после «ОК»', async () => {
  const s = updSandbox(mf, async () => ({ ok: true, headers: { get: () => '5000000' } }));
  await s.run(false); assert.strictEqual(s.log.confirm, 1); assert.strictEqual(s.log.opened, mf.apk);
  const n = updSandbox(mf, async () => ({ ok: true, headers: { get: () => '5000000' } }), { accept: false });
  await n.run(false); assert.strictEqual(n.log.opened, ''); assert(n.log.post && n.log.post[0] === 'updpost', 'отказ запоминается');
});
t('обновление: нет файла, пустой файл или не тот размер — не предлагает', async () => {
  for (const res of [{ ok: false, headers: { get: () => '0' } }, { ok: true, headers: { get: () => '100' } }, { ok: true, headers: { get: () => '4999999' } }]) {
    const s = updSandbox(mf, async () => res); await s.run(false);
    assert.strictEqual(s.log.confirm, 0, 'не должно быть окна'); assert.strictEqual(s.log.opened, '');
  }
  const same = updSandbox({ ...mf, apkVersion: '2.0.1', version: '2.0.1' }, async () => ({ ok: true, headers: { get: () => '5000000' } }));
  await same.run(false); assert.strictEqual(same.log.confirm, 0);
  const off = updSandbox(mf, async () => { throw new Error('CORS'); }); await off.run(false);
  assert.strictEqual(off.log.confirm, 1, 'ошибка сети при проверке файла не блокирует обновление');
});

// ---- сервер
t('сервер: чужие маршруты пропускаются, без токена 401, ytAudio выбирает mp4-звук', async () => {
  const ex = await import(path.join(root, '..', 'server', 'extra.js'));
  assert.strictEqual(await ex.handleExtra({ method: 'GET', headers: new Headers() }, {}, new URL('https://x/other')), null);
  const r = await ex.handleExtra({ method: 'GET', headers: new Headers() }, {}, new URL('https://x/yt/stream?id=aaaaaaaaaaa'));
  assert.strictEqual(r.status, 401);
  global.fetch = async () => ({ json: async () => ({ streamingData: { adaptiveFormats: [
    { url: 'u-webm', mimeType: 'audio/webm; codecs="opus"', bitrate: 160000 },
    { url: 'u-video', mimeType: 'video/mp4', bitrate: 900000 },
    { url: 'u-m4a', mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 128000 }] } }) });
  const a = await ex.ytAudio('bbbbbbbbbbb');
  assert.strictEqual(a.url, 'u-m4a'); assert.strictEqual(a.mime, 'audio/mp4');
});

setTimeout(() => { console.log(fails ? '\nпровалено: ' + fails : '\nвсё прошло'); process.exit(fails ? 1 : 0); }, 300);
