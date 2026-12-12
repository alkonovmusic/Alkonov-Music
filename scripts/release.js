// Одна команда на весь выпуск: npm run release
//   1. поднимает версию (bump), 2. собирает exe для ПК, 3. собирает apk для телефона,
//   4. складывает всё в dist/release-<версия>/ вместе с SHA-256 и zip-архивом, 5. выкладывает на R2 (спрашивает «Выложить?»).
// Флаги: --beta (выложить только в бета-канал), --no-bump, --no-dist (exe уже собран), --no-apk, --no-publish, --yes (не спрашивать)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { spawnSync } = require('child_process');
const root = path.join(__dirname, '..');
const args = process.argv.slice(2), has = f => args.includes(f);
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const run = (script, extra = [], soft = false) => {
  console.log('\n=== npm run ' + script + ' ' + extra.join(' ') + ' ===');
  const r = spawnSync(npm, ['run', script, ...(extra.length ? ['--', ...extra] : [])], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0 && !soft) { console.error('Шаг «' + script + '» не удался, выпуск остановлен.'); process.exit(r.status || 1); }
  return r.status === 0;
};
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const pkg = () => JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

if (!has('--no-bump')) run('bump');
const v = pkg().version;
const platform = process.platform === 'win32' ? 'dist:win' : process.platform === 'darwin' ? 'dist:mac' : 'dist:linux';
if (!has('--no-dist')) run(platform);
const apkOk = has('--no-apk') ? false : run('build-apk', [], true);
if (!apkOk && !has('--no-apk')) console.warn('apk не собрался: телефон останется на прошлой версии.');

// папка выпуска: exe + apk + контрольные суммы + zip
const out = path.join(root, 'dist', 'release-' + v);
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const dist = path.join(root, 'dist');
const take = (dir, re) => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => re.test(f)).map(f => path.join(dir, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] : null;
const files = [take(dist, new RegExp('AlkonovMusic-' + v.replace(/\./g, '\\.') + '.*\\.(exe|dmg|AppImage)$')), take(path.join(root, 'apk'), /\.apk$/)].filter(Boolean);
const sums = files.map(f => { fs.copyFileSync(f, path.join(out, path.basename(f))); return sha(f) + '  ' + path.basename(f); });
fs.writeFileSync(path.join(out, 'SHA256SUMS.txt'), sums.join('\n') + '\n');
console.log('\nВыпуск ' + v + ' собран в ' + out + ':\n' + sums.join('\n'));
if (process.platform === 'win32') spawnSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Force -Path '${out}\\*' -DestinationPath '${out}.zip'`], { stdio: 'inherit' });
else spawnSync('zip', ['-qr', out + '.zip', '.'], { cwd: out, stdio: 'inherit' });

if (has('--no-publish')) { console.log('Выкладка пропущена (--no-publish).'); process.exit(0); }
process.exit(spawnSync(npm, ['run', 'publish', ...(has('--beta') || has('--yes') ? ['--', ...(has('--beta') ? ['--beta'] : []), ...(has('--yes') ? ['--yes'] : [])] : [])], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' }).status || 0);
