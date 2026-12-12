// Переписывает версию в index.html (WEB_V) по package.json: по ней приложение на телефоне понимает, что вышла новая версия.
// Запускается само перед сборкой exe; перед сборкой apk запусти: npm run sync-version
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const f = path.join(root, 'index.html');
const s = fs.readFileSync(f, 'utf8');
const n = s.replace(/const WEB_V='[^']*';/, `const WEB_V='${pkg.version}';`);
if (n !== s) { fs.writeFileSync(f, n, 'utf8'); console.log('Версия в index.html: ' + pkg.version); }
