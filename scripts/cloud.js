// Облачная сборка: apk для Android и ipa для iPhone собираются на серверах GitHub.
// Запускается из ВСЁ.bat: node scripts/cloud.js android ios
// Делает сам: ставит gh и git (если нет), входит в GitHub (один раз), создаёт приватный репозиторий (один раз),
// коммитит и отправляет текущую версию, запускает сборку, ждёт и кладёт готовые файлы: apk в apk/, ipa в dist/mobile/.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const win = process.platform === 'win32';
const WF = { android: 'android.yml', ios: 'ios.yml', native: 'android-native.yml' };
const ART = { android: 'apk', ios: 'ios', native: 'apk-native' };
const targets = process.argv.slice(2).filter(a => WF[a]);
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

function run(cmd, args, { quiet = false } = {}) {
  // shell не используем: git/gh/winget — обычные .exe, а при shell на Windows аргументы склеиваются через пробел
  // и 'build 2.0.1' распадается на два аргумента (ломался коммит).
  const r = spawnSync(cmd, args, { cwd: root, encoding: 'utf8', shell: false, stdio: quiet ? 'pipe' : 'inherit' });
  return { ok: r.status === 0, out: ((r.stdout || '') + '').trim() };
}
const fail = msg => { console.error('\nОблачная сборка: ' + msg); process.exit(2); };

function ensureTool(name, wingetId) {
  if (run(name, ['--version'], { quiet: true }).ok) return;
  console.log(`Ставлю ${name} (один раз)...`);
  run('winget', ['install', '-e', '--id', wingetId, '--accept-source-agreements', '--accept-package-agreements']);
  if (!run(name, ['--version'], { quiet: true }).ok) fail(`${name} установлен, но пока не виден. Закрой окно и запусти ВСЁ.bat ещё раз.`);
}

async function main() {
  if (!targets.length) { console.log('Облачные сборки не запрошены'); return; }
  ensureTool('git', 'Git.Git');
  ensureTool('gh', 'GitHub.cli');

  if (!run('gh', ['auth', 'status'], { quiet: true }).ok) {
    console.log('Вход в GitHub: откроется браузер, войди один раз.');
    if (!run('gh', ['auth', 'login', '-h', 'github.com', '-p', 'https', '-w']).ok) fail('вход в GitHub не удался');
  }
  run('gh', ['auth', 'setup-git'], { quiet: true });

  if (!fs.existsSync(path.join(root, '.git'))) run('git', ['init', '-b', 'main'], { quiet: true });
  if (!run('git', ['remote', 'get-url', 'origin'], { quiet: true }).ok) {
    // 1) репозиторий с таким именем уже есть на аккаунте: подключаем его как origin
    const login = run('gh', ['api', 'user', '-q', '.login'], { quiet: true }).out;
    const slug = login ? `${login}/${pkg.name}` : pkg.name;
    const exists = run('gh', ['repo', 'view', slug, '--json', 'url', '-q', '.url'], { quiet: true });
    if (exists.ok && exists.out) {
      console.log(`Репозиторий уже есть на GitHub, подключаю: ${exists.out}`);
      if (!run('git', ['remote', 'add', 'origin', exists.out + '.git'], { quiet: true }).ok) fail('не удалось добавить origin');
      // папка новая (без своих коммитов), а в репозитории уже есть история: ложимся поверх неё, файлы не трогаем
      const hasLocalCommits = run('git', ['rev-parse', '--verify', 'HEAD'], { quiet: true }).ok;
      if (!hasLocalCommits && run('git', ['fetch', 'origin'], { quiet: true }).ok) {
        const remoteBranch = ['main', 'master'].find(b => run('git', ['rev-parse', '--verify', 'origin/' + b], { quiet: true }).ok);
        if (remoteBranch) {
          run('git', ['reset', '--mixed', 'origin/' + remoteBranch], { quiet: true });
          if (remoteBranch !== 'main') run('git', ['branch', '-M', remoteBranch], { quiet: true });
        }
      }
    } else {
      // 2) репозитория нет: создаём
      console.log(`Создаю приватный репозиторий на GitHub: ${pkg.name}`);
      if (!run('gh', ['repo', 'create', pkg.name, '--private', '--source', '.', '--remote', 'origin']).ok)
        fail('не удалось создать репозиторий. Создай его вручную и добавь как origin: git remote add origin <url>');
    }
  }

  // git add: ошибка здесь не должна пропадать молча (например, заблокированный файл)
  if (!run('git', ['add', '-A']).ok) fail('git add не смог добавить файлы. Закрой Android Studio / Gradle и запусти снова');
  if (!run('git', ['diff', '--cached', '--quiet'], { quiet: true }).ok) {
    if (!run('git', ['config', 'user.name'], { quiet: true }).ok) run('git', ['config', 'user.name', 'Alkonov build'], { quiet: true });
    if (!run('git', ['config', 'user.email'], { quiet: true }).ok) run('git', ['config', 'user.email', 'build@alkonov.local'], { quiet: true });
    // без quiet: текст ошибки git (index.lock, hook, identity) виден в окне
    if (!run('git', ['commit', '-m', `build ${pkg.version}`]).ok) fail('коммит не удался. Текст ошибки git выше. Если написано про index.lock: удали файл .git/index.lock и запусти снова');
    console.log(`Закоммитил версию ${pkg.version}`);
  }
  const branch = run('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { quiet: true }).out || 'main';
  if (!run('git', ['push', '-u', 'origin', 'HEAD']).ok) fail('не удалось отправить код на GitHub (если в репозитории чужая история, удали репозиторий на GitHub или выполни в папке: git remote remove origin, и запусти снова)');

  // GitHub запускает workflow_dispatch только из workflow основной ветки репозитория.
  // Если основная ветка другая, сборка не запустится (HTTP 422), поэтому проверяем заранее.
  const defBranch = run('gh', ['repo', 'view', '--json', 'defaultBranchRef', '-q', '.defaultBranchRef.name'], { quiet: true }).out;
  if (defBranch && defBranch !== branch) fail(`основная ветка репозитория на GitHub — "${defBranch}", а код ушёл в "${branch}". Открой на GitHub: Settings → General → Default branch, выбери "${branch}", и запусти ВСЁ.bat снова`);

  const latestRun = wf => {
    const r = run('gh', ['run', 'list', '--workflow', wf, '--branch', branch, '--limit', '1', '--json', 'databaseId'], { quiet: true });
    try { return JSON.parse(r.out)[0].databaseId; } catch { return null; }
  };

  const failed = [];
  for (const t of targets) {
    console.log(`\n=== Облачная сборка ${t}, версия ${pkg.version}`);
    const prev = latestRun(WF[t]);
    if (!run('gh', ['workflow', 'run', WF[t], '--ref', branch]).ok) { console.warn(`Не запустился ${WF[t]}`); failed.push(t); continue; }
    let id = null;
    for (let i = 0; i < 24 && !id; i++) { await sleep(5000); const cur = latestRun(WF[t]); if (cur && cur !== prev) id = cur; }
    if (!id) { console.warn('Не нашёл запущенную сборку на GitHub'); failed.push(t); continue; }
    console.log(`Сборка идёт на GitHub: https://github.com/${run('gh', ['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner'], { quiet: true }).out}/actions/runs/${id}`);
    if (!run('gh', ['run', 'watch', String(id), '--exit-status', '--interval', '20']).ok) { console.warn(`${t}: сборка не удалась, открой ссылку выше и посмотри лог`); failed.push(t); continue; }

    const dir = path.join(root, 'dist', 'cloud-' + t);
    fs.mkdirSync(dir, { recursive: true });
    if (!run('gh', ['run', 'download', String(id), '-n', ART[t], '-D', dir]).ok) { console.warn(`${t}: не скачался артефакт`); failed.push(t); continue; }

    if (t === 'native') {
      // отдельная папка: publish.js берёт свежий apk из apk/, альфа туда попасть не должна
      const out = path.join(root, 'apk-native');
      fs.mkdirSync(out, { recursive: true });
      for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.apk'))) fs.copyFileSync(path.join(dir, f), path.join(out, f));
      console.log('Kotlin-apk готов: apk-native/');
    } else if (t === 'android') {
      fs.mkdirSync(path.join(root, 'apk'), { recursive: true });
      for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.apk'))) fs.copyFileSync(path.join(dir, f), path.join(root, 'apk', f));
      console.log('Apk готов: apk/');
    } else {
      const mobile = path.join(root, 'dist', 'mobile');
      fs.mkdirSync(mobile, { recursive: true });
      for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.ipa'))) fs.copyFileSync(path.join(dir, f), path.join(mobile, f));
      console.log('Ipa готов: dist/mobile/');
    }
  }
  if (failed.length) { console.warn('\nНе собрались: ' + failed.join(', ')); process.exit(1); }
  console.log('\nВсе облачные сборки готовы.');
}

main().catch(e => fail(e.message));
