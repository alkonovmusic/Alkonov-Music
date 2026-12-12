// Включает оплату Infinity, оставляя профили, coins и магазин в Firebase. Запуск: ОПЛАТА.bat
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { spawnSync } = require('child_process');
const root = path.join(__dirname, '..', '..');
const server = path.join(root, 'server');
const indexFile = path.join(root, 'music-app', 'index.html');
const win = process.platform === 'win32';
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((res) => rl.question(q, (a) => res(a.trim())));
function wrangler(args, input) {
  const r = spawnSync(win ? 'npx.cmd' : 'npx', ['--yes', 'wrangler', ...args], { cwd: server, input, encoding: 'utf8', shell: win });
  const out = (r.stdout || '') + (r.stderr || '');
  process.stdout.write(out);
  if (r.status !== 0) throw new Error('wrangler ' + args.join(' ') + ' не выполнился');
  return out;
}
async function secret(name, hint) {
  const v = await ask(`${name} (${hint}), Enter если уже сохранён: `);
  if (v) wrangler(['secret', 'put', name], v + '\n');
}
async function main() {
  const tomlFile = path.join(server, 'wrangler.toml');
  let toml = fs.readFileSync(tomlFile, 'utf8');
  for (const [k, hint, empty] of [['APP_URL', 'сайт, куда вернуть после оплаты', 'example.com'], ['SUPA_URL', 'https://xxxx.supabase.co', 'YOUR-PROJECT']]) {
    if (!toml.match(new RegExp(`^${k} = "[^"]*${empty.replace('.', '\\.')}`, 'm'))) continue;
    const v = await ask(`${k} (${hint}): `);
    if (v) toml = toml.replace(new RegExp(`^${k} = "[^"]*"`, 'm'), `${k} = "${v}"`);
  }
  fs.writeFileSync(tomlFile, toml);
  const url = (wrangler(['deploy']).match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i) || [])[0] || (await ask('Адрес Worker: ')).replace(/\/+$/, '');
  const file = await ask('Путь к JSON-файлу сервисного аккаунта Firebase, Enter если уже сохранён: ');
  if (file) wrangler(['secret', 'put', 'FB_SERVICE_ACCOUNT'], JSON.stringify(JSON.parse(fs.readFileSync(file.replace(/^"|"$/g, ''), 'utf8'))) + '\n');
  await secret('STRIPE_SECRET', 'sk_test_... для проверки, потом sk_live_...');
  await secret('STRIPE_PRICE_ID', 'price_... цены £4.99 в месяц');
  console.log(`\nStripe > Developers > Webhooks > Add endpoint: ${url}/webhook\nСобытия: checkout.session.completed, invoice.paid, customer.subscription.created / updated / deleted`);
  await secret('STRIPE_WEBHOOK_SECRET', 'whsec_...');
  await secret('SUPA_KEY', 'service_role key Supabase, нужен для файлов Infinity');
  if ((await ask('Показать кнопку оплаты в приложении? Бесплатные пользователи получат лимиты (да/нет): ')).toLowerCase() === 'да') {
    const html = fs.readFileSync(indexFile, 'utf8');
    if (!/const PREM_API='[^']*';/.test(html)) throw new Error('не нашёл PREM_API в index.html');
    fs.writeFileSync(indexFile, html.replace(/const PREM_API='[^']*';/, `const PREM_API='${url}';`));
    console.log('Готово. Теперь собери приложение.');
  }
}
main().catch((e) => { console.error('Ошибка: ' + e.message); process.exitCode = 1; }).finally(() => rl.close());
