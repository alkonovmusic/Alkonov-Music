// Собирает apk для телефона автоматически и кладёт его в папку apk/ (оттуда его берёт publish.js).
// Запускается из «ВСЁ.bat» после сборки exe. Вручную: npm run build-apk
// Что делает по порядку:
//   1. sync-version: подставляет версию из package.json в index.html (WEB_V).
//   2. Если рядом лежит apk.build.bat, запускает его. Это твоя команда сборки, любая: она должна положить готовый .apk в папку apk/.
//   3. Иначе, если есть проект Capacitor (папка android и capacitor.config.*): npx cap sync android, затем gradlew assembleRelease,
//      и самый свежий app-release*.apk копируется в apk/ (подписанный: ключ настраивается в android/app/build.gradle).
//   4. Иначе ничего не собирает и говорит об этом: в этом случае apk нужно собрать вручную и положить в apk/.
// Ошибка сборки apk не останавливает выкладку для ПК: publish.js сам предупредит, что apk старый.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const root = path.join(__dirname, '..');
const run = (cmd, cwd) => execSync(cmd, { stdio: 'inherit', cwd: cwd || root });

try {
  run('node scripts/sync-version.js');
  const apkDir = path.join(root, 'apk');
  fs.mkdirSync(apkDir, { recursive: true });
  const started = Date.now();
  const custom = path.join(root, 'apk.build.bat');
  const android = path.join(root, 'android');
  const hasCap = fs.existsSync(android) && fs.readdirSync(root).some(f => /^capacitor\.config\./.test(f));

  if (fs.existsSync(custom)) {
    console.log('Собираю apk командой из apk.build.bat …');
    run(`"${custom}" --auto`);
  } else if (hasCap) {
    console.log('Собираю apk через Capacitor …');
    run('npx cap sync android');
    const gradle = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
    run(`${gradle} assembleRelease`, android);
    const out = path.join(android, 'app', 'build', 'outputs', 'apk', 'release');
    const list = fs.existsSync(out) ? fs.readdirSync(out).filter(f => /\.apk$/i.test(f)) : [];
    const signed = list.filter(f => !/unsigned/i.test(f));
    if (!list.length) throw new Error('gradle не создал apk');
    if (!signed.length) throw new Error('apk получился неподписанным (' + list[0] + '): настрой подпись релиза в android/app/build.gradle, иначе телефон его не установит');
    fs.copyFileSync(path.join(out, signed[0]), path.join(apkDir, signed[0]));
    console.log('apk положен в apk/: ' + signed[0]);
  } else {
    console.log('Автоматической сборки apk не настроено: нет ни apk.build.bat, ни проекта Capacitor.');
    console.log('Версия в index.html обновлена. Собери apk вручную и положи его в папку apk/ (см. README).');
    process.exit(0);
  }
  const fresh = fs.readdirSync(apkDir).filter(f => /\.apk$/i.test(f) && fs.statSync(path.join(apkDir, f)).mtimeMs >= started - 1000);
  if (!fresh.length) throw new Error('после сборки в папке apk/ нет нового apk: команда сборки должна положить его туда');
  console.log('Готово: ' + fresh[0]);
} catch (e) {
  console.error('\nАпк собрать не получилось: ' + (e.message || e));
  console.error('Выкладка для ПК продолжится, телефон останется на прошлой версии.');
  process.exit(1);
}
