// Поднимает номер версии перед сборкой: 1.12.0 → 1.13.0 (следующая минорная).
// Запускается из «ВСЁ.bat», поэтому exe, apk и страница скачивания получают один и тот же номер.
// Если раздела «Что нового в X.Y» в README.md ещё нет, добавляет заготовку, чтобы у пользователей был текст обновления.
// Без поднятия (например, для повторной сборки той же версии): NO_BUMP=1 npm run bump
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pkgFile = path.join(root, 'package.json');
const readmeFile = path.join(root, 'README.md');

const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
if (process.env.NO_BUMP) {
  console.log('Версия остаётся ' + pkg.version);
  process.exit(0);
}
const [major, minor] = pkg.version.split('.').map(Number);
const next = `${major}.${minor + 1}.0`;
pkg.version = next;
fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

const mm = next.split('.').slice(0, 2).join('.');
let readme = fs.readFileSync(readmeFile, 'utf8');
if (!new RegExp('## Что нового в ' + mm.replace('.', '\\.') + '(\\s|$)').test(readme)) {
  const stub = `## Что нового в ${mm}\n- Улучшения и исправления\n\n`;
  const at = readme.search(/## Что нового в /);
  readme = at >= 0 ? readme.slice(0, at) + stub + readme.slice(at) : readme + '\n' + stub;
  fs.writeFileSync(readmeFile, readme, 'utf8');
  console.log('В README добавлена заготовка «Что нового в ' + mm + '»: впиши свои изменения до выкладки');
}
console.log('Версия поднята: ' + next);
