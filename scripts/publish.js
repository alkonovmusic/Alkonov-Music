// Публикация версии на Cloudflare R2: exe для ПК, apk для телефона и update.json
// Запуск: npm run publish
//   APK берётся сам: из папки apk/ (потом android/ и dist/), берётся самый свежий *.apk.
//   Можно указать вручную: npm run publish -- --apk путь/к/app-release.apk
//   Если apk не найден, в update.json остаётся ссылка на прошлый apk (телефон не «теряет» обновление).
//   Перед загрузкой скрипт спрашивает «Выложить для всех?». Пропустить вопрос: npm run publish -- --yes
//   Код выхода 3 значит «ты ответил нет», 1 значит ошибка.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const readline = require('readline');
const zlib = require('zlib');

const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'update.config.json'), 'utf8'));
const BUCKET = process.env.R2_BUCKET || 'alkonovmusic';
const base = cfg.base.replace(/\/$/, '');
if (cfg.base.includes('REPLACE')) { console.error('Сначала впиши адрес R2 в update.config.json'); process.exit(1); }

const args = process.argv.slice(2);
const apkIdx = args.indexOf('--apk');
const BETA = args.includes('--beta'); // бета-канал: пишет update-beta.json, стабильный update.json и страницу скачивания не трогает

// Версия приложения внутри apk (WEB_V в его index.html). apk это zip: читаем без сторонних библиотек.
function apkInnerVersion(file) {
  try {
    const b = fs.readFileSync(file);
    let e = b.length - 22;
    while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
    if (e < 0) return null;
    let off = b.readUInt32LE(e + 16);
    const count = b.readUInt16LE(e + 10);
    for (let i = 0; i < count && b.readUInt32LE(off) === 0x02014b50; i++) {
      const method = b.readUInt16LE(off + 10), csize = b.readUInt32LE(off + 20);
      const n = b.readUInt16LE(off + 28), x = b.readUInt16LE(off + 30), c = b.readUInt16LE(off + 32), lh = b.readUInt32LE(off + 42);
      const name = b.slice(off + 46, off + 46 + n).toString('utf8');
      off += 46 + n + x + c;
      if (!/(^|\/)index\.html$/.test(name)) continue;
      const start = lh + 30 + b.readUInt16LE(lh + 26) + b.readUInt16LE(lh + 28);
      const raw = b.slice(start, start + csize);
      const html = (method === 8 ? zlib.inflateRawSync(raw) : raw).toString('utf8');
      const m = html.match(/const WEB_V='([^']*)';/);
      if (m) return m[1];
    }
  } catch { /* не получилось прочитать: вернём null */ }
  return null;
}

const cmpVer = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
};

function findApk() {
  if (apkIdx >= 0) return args[apkIdx + 1];
  if (process.env.APK) return process.env.APK;
  for (const d of ['apk', 'android', 'dist']) {
    const dir = path.join(root, d);
    if (!fs.existsSync(dir)) continue;
    const list = fs.readdirSync(dir).filter(f => /\.apk$/i.test(f))
      .map(f => ({ f: path.join(dir, f), t: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.t - a.t);
    if (list.length) return list[0].f;
  }
  return null;
}

const exeName = `AlkonovMusic-${pkg.version}-win.exe`;
const exePath = path.join(root, 'dist', exeName);
if (!fs.existsSync(exePath)) { console.error('Не найден ' + exePath + '. Сначала собери exe (ВСЁ.bat).'); process.exit(1); }

// Подпись exe: на Windows спрашиваем у PowerShell, на других системах не проверяем
function signStatus(file) {
  if (process.platform !== 'win32') return { ok: null, text: 'не проверялась (не Windows)' };
  try {
    const q = `$s=Get-AuthenticodeSignature -LiteralPath '${file.replace(/'/g, "''")}'; $s.Status.ToString()+'|'+$s.SignerCertificate.Subject`;
    const out = execSync(`powershell -NoProfile -Command "${q}"`, { encoding: 'utf8' }).trim().split('|');
    if (out[0] === 'Valid') return { ok: true, text: 'подписан (' + (out[1] || '').replace(/^CN=([^,]+).*$/, '$1') + ')' };
    if (out[0] === 'NotSigned') return { ok: false, text: 'НЕ ПОДПИСАН: Windows покажет «неизвестный издатель»' };
    return { ok: false, text: 'подпись не прошла проверку: ' + out[0] };
  } catch { return { ok: null, text: 'не удалось проверить' }; }
}

function ask(q) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(res => rl.question(q, a => { rl.close(); res(a.trim().toLowerCase()); }));
}

// wrangler стоит в зависимостях проекта: берём его из node_modules, без npx (npx каждый раз проверял и качал его заново)
const wranglerBin = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'wrangler.cmd' : 'wrangler');
function put(file, key, type) {
  const cmd = fs.existsSync(wranglerBin) ? `"${wranglerBin}"` : 'npx wrangler';
  console.log('Загружаю ' + key + ' …');
  execSync(`${cmd} r2 object put ${BUCKET}/${key} --file "${file}" --content-type "${type}" --remote`, { stdio: 'inherit', cwd: root });
}

(async () => {
  // Что уже лежит на R2: оттуда берём прошлый apk, если нового нет
  let prev = {};
  try {
    if (typeof fetch === 'function') {
      const r = await fetch(base + '/update.json?t=' + Date.now(), { signal: AbortSignal.timeout(10000) });
      if (r.ok) prev = await r.json();
    }
  } catch { /* первый выпуск или нет связи: ничего страшного */ }

  // Подтверждение: после этого шага файлы уходят всем пользователям
  const apkFound = findApk();
  const sig = signStatus(exePath);
  console.log('');
  console.log('========== Проверь перед выкладкой ==========');
  console.log('Сейчас у пользователей:  ' + (prev.version || 'неизвестно (первый выпуск или нет связи)'));
  console.log('Будет выложено:          ' + pkg.version);
  console.log('exe:                     ' + exeName + ', ' + (fs.statSync(exePath).size / 1048576).toFixed(1) + ' МБ, собран ' + fs.statSync(exePath).mtime.toLocaleString('ru-RU'));
  console.log('Подпись exe:             ' + sig.text);
  const apkVer = apkFound && fs.existsSync(apkFound) ? apkInnerVersion(apkFound) : null;
  if (!apkFound || !fs.existsSync(apkFound)) console.log('apk для телефона:        нового нет, телефон останется на прошлой версии');
  else if (apkVer === pkg.version) console.log('apk для телефона:        ' + path.basename(apkFound) + ', внутри версия ' + apkVer + ': телефон обновится вместе с ПК');
  else if (apkVer) console.log('apk для телефона:        ВНИМАНИЕ: ' + path.basename(apkFound) + ' собран из версии ' + apkVer + ', а выкладывается ' + pkg.version + '. Телефон получит старую сборку. Пересобери apk после npm run sync-version');
  else console.log('apk для телефона:        ' + path.basename(apkFound) + ' (версию внутри определить не удалось)');
  if (prev.version && cmpVer(pkg.version, prev.version) <= 0) console.log('ВНИМАНИЕ: номер версии не выше выложенной, пользователи не получат обновление. Подними version в package.json.');
  console.log('Приложение у всех само предложит обновиться.');
  console.log('=============================================');
  if (!args.includes('--yes')) {
    if (!process.stdin.isTTY) { console.error('Нет окна для вопроса. Запусти из консоли или добавь --yes.'); process.exit(3); }
    const a = await ask('Выложить версию ' + pkg.version + ' для всех? (y = да, n = нет): ');
    if (!['д', 'да', 'y', 'yes'].includes(a)) { console.log('Отменено. Ничего не выложено, собранный exe остался в папке dist.'); process.exit(3); }
  }

  put(exePath, exeName, 'application/octet-stream');

  let apkUrl = null, apkVersion = null, apkSize = null;
  const apk = apkFound;
  if (apk && fs.existsSync(apk)) {
    const realVer = apkVer || pkg.version; // версия, которая реально внутри apk
    const apkKey = `alkonov-music-${realVer}.apk`;
    const when = fs.statSync(apk).mtime.toLocaleString('ru-RU');
    console.log(`APK для телефона: ${path.basename(apk)} (изменён ${when})`);
    if (fs.statSync(apk).mtimeMs < fs.statSync(exePath).mtimeMs - 6 * 3600e3) {
      console.warn('ВНИМАНИЕ: apk заметно старше собранного exe. Если ты не пересобрал приложение для телефона, он уйдёт под новым номером версии.');
    }
    put(apk, apkKey, 'application/vnd.android.package-archive');
    apkUrl = `${base}/${apkKey}`;
    apkVersion = realVer;
    apkSize = fs.statSync(apk).size; // телефон сверит размер скачиваемого файла и не предложит обновление, пока файла нет
  } else if (prev.apk) {
    apkUrl = prev.apk;
    apkVersion = prev.apkVersion || prev.version || null;
    apkSize = prev.apkSize || null;
    console.warn(`APK не найден: оставляю ссылку на прошлую версию для телефона (${apkVersion || 'неизвестно'}). Положи новый apk в папку apk/ и запусти ВСЁ.bat.`);
  } else {
    console.warn('APK не найден: публикуется только версия для ПК. Положи apk в папку apk/, чтобы выкладывать и для телефона.');
  }

  // Список изменений для окна обновления: пункты из раздела README «Что нового в X.Y» текущей версии
  function releaseNotes() {
    try {
      const mm = pkg.version.split('.').slice(0, 2).join('.');
      const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
      const sec = readme.match(new RegExp('## Что нового в ' + mm.replace('.', '\\.') + '[^\\n]*\\n([\\s\\S]*?)(?=\\n## |$)'));
      const items = sec ? sec[1].split('\n').filter(l => l.trim().startsWith('- ')).map(l => l.trim().slice(2).replace(/\*\*/g, '').replace(/`/g, '').split(/(?<=[.!?])\s/)[0]) : [];
      if (items.length) return items.slice(0, 8).map(x => '• ' + x).join('\n').slice(0, 900);
    } catch { /* без списка тоже работает */ }
    return 'Версия ' + pkg.version;
  }
  const manifest = {
    version: pkg.version,
    url: `${base}/${exeName}`,
    apk: apkUrl,
    apkVersion,
    apkSize,
    publishedAt: new Date().toISOString(), // момент выкладки: сайт покажет дату и время
    notes: releaseNotes()
  };
  const mName = BETA ? 'update-beta.json' : 'update.json';
  const tmp = path.join(root, 'dist', mName);
  fs.writeFileSync(tmp, JSON.stringify(manifest, null, 2), 'utf8');
  put(tmp, mName, 'application/json');
  if (BETA) { console.log('Бета ' + pkg.version + ' выложена: ' + base + '/update-beta.json (видна только тем, у кого включены бета-версии в Infinity)'); process.exit(0); }

  // Страница для скачивания: версия, ссылки (ПК и телефон) и список изменений подставляются из package.json и README.md
  const esc = x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function changes() {
    const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
    const m = readme.match(/## Что нового в [^\n]*\n([\s\S]*?)(?=\n## |$)/);
    if (!m) return '<li>Улучшения и исправления</li>';
    return m[1].split('\n').filter(l => l.trim().startsWith('- '))
      .map(l => '<li>' + esc(l.trim().slice(2).replace(/\*\*/g, '').replace(/`/g, '')) + '</li>').join('');
  }
  const iconPath = path.join(root, 'build', 'icon.png');
  const icon = fs.existsSync(iconPath) ? 'data:image/png;base64,' + fs.readFileSync(iconPath).toString('base64') : '';
  const date = new Date().toLocaleString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const apkLabel = 'Скачать для Android' + (apkVersion && apkVersion !== pkg.version ? ` (версия ${apkVersion})` : '');
  const page = fs.readFileSync(path.join(root, 'site', 'download.html'), 'utf8')
    .replace(/{{VERSION}}/g, pkg.version)
    .replace(/{{EXE_URL}}/g, manifest.url)
    .replace(/{{APK_BUTTON}}/g, apkUrl ? `<a class="btn sec" href="${apkUrl}">${apkLabel}</a>` : '')
    .replace(/{{DATE}}/g, date)
    .replace(/{{ICON}}/g, icon)
    .replace(/{{CHANGES}}/g, changes());
  const pageFile = path.join(root, 'dist', 'download.html');
  fs.writeFileSync(pageFile, page, 'utf8');
  put(pageFile, 'download.html', 'text/html; charset=utf-8');

  console.log('Готово. Версия ' + pkg.version + ' опубликована: ' + base + '/update.json');
  console.log('ПК: ' + manifest.url);
  console.log('Телефон: ' + (apkUrl || 'не выложен'));
  console.log('Страница для скачивания: ' + base + '/download.html');
})().catch(e => { console.error(e.message || e); process.exit(1); });
