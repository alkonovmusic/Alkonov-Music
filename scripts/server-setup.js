// Настройка серверной части подписки Infinity: база D1, Worker, секреты и адреса в приложении.
// Запускается из ВСЁ.bat server. Повторный запуск безопасен: уже сделанное пропускается.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..', '..');
const server = path.join(root, 'server');
const tomlFile = path.join(server, 'wrangler.toml');
const indexFile = path.join(root, 'music-app', 'index.html');
const win = process.platform === 'win32';
const npx = win ? 'npx.cmd' : 'npx';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = q => new Promise(res => rl.question(q, a => res(a.trim())));

function wrangler(args, { input, quiet } = {}) {
  const r = spawnSync(npx, ['--yes', 'wrangler', ...args], { cwd: server, input, encoding: 'utf8', shell: win });
  const out = (r.stdout || '') + (r.stderr || '');
  if (!quiet) process.stdout.write(out);
  return { ok: r.status === 0, out };
}

async function main() {
  let text = fs.readFileSync(tomlFile, 'utf8');
  const get = k => (text.match(new RegExp('^' + k + '\\s*=\\s*"([^"]*)"', 'm')) || [])[1] || '';
  const set = (k, v) => { text = text.replace(new RegExp('^' + k + '\\s*=\\s*"[^"]*"', 'm'), `${k} = "${v}"`); };

  console.log('== Адреса в wrangler.toml');
  const fields = [
    ['APP_URL', 'адрес сайта, куда вернётся покупатель после оплаты', /example\.com/],
    ['FB_DB_URL', 'адрес Firebase (https://....firebaseio.com), если не нужен, оставь пустым', /YOUR-PROJECT/],
    ['SUPA_URL', 'адрес проекта Supabase (https://xxxx.supabase.co)', /YOUR-PROJECT/]
  ];
  for (const [k, hint, placeholder] of fields) {
    if (!placeholder.test(get(k))) continue;
    const v = await ask(`${k} (${hint}): `);
    if (v) set(k, v); else console.warn(`  ${k} оставлен пустым`);
  }
  fs.writeFileSync(tomlFile, text);

  console.log('\n== База D1');
  if (!/database_id\s*=/.test(text)) {
    const r = wrangler(['d1', 'create', 'alkonov']);
    const m = r.out.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    if (!m) throw new Error('не нашёл database_id. Если база alkonov уже есть, впиши её database_id в server/wrangler.toml вручную');
    text += `\n[[d1_databases]]\nbinding = "DB"\ndatabase_name = "alkonov"\ndatabase_id = "${m[0]}"\n`;
    fs.writeFileSync(tomlFile, text);
    console.log('  база создана');
  } else {
    console.log('  уже есть, пропускаю');
  }
  if (!wrangler(['d1', 'execute', 'alkonov', '--remote', '--file=schema.sql']).ok) throw new Error('схема базы не применилась');

  console.log('\n== Worker');
  const deploy = wrangler(['deploy']);
  if (!deploy.ok) throw new Error('deploy не удался, см. текст выше');
  let url = (deploy.out.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i) || [])[0];
  if (!url) url = await ask('Адрес Worker (https://...workers.dev): ');
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(url)) throw new Error('адрес Worker не похож на https://...workers.dev');
  url = url.replace(/\/+$/, '');

  console.log('\n== Секреты');
  const listed = wrangler(['secret', 'list', '--format', 'json'], { quiet: true }).out;
  let have = [];
  try { have = JSON.parse(listed.slice(listed.indexOf('['))).map(s => s.name); } catch { /* не разобрали, спросим заново */ }
  const put = (name, value) => {
    if (!wrangler(['secret', 'put', name], { input: value + '\n', quiet: true }).ok) throw new Error('не сохранился секрет ' + name);
    console.log('  ' + name + ': сохранён');
  };
  if (!have.includes('AUTH_SECRET')) put('AUTH_SECRET', crypto.randomBytes(32).toString('hex'));
  else console.log('  AUTH_SECRET: уже есть');

  const stripeHints = [
    ['STRIPE_SECRET', 'Stripe: Developers > API keys > Secret key (sk_test_... или sk_live_...)'],
    ['STRIPE_PRICE_ID', 'Stripe: id цены Infinity (price_...)'],
    ['SUPA_KEY', 'Supabase: Settings > API > service_role key']
  ];
  for (const [name, hint] of stripeHints) {
    if (have.includes(name)) { console.log('  ' + name + ': уже есть'); continue; }
    const v = await ask(`${name} (${hint}), Enter чтобы пропустить: `);
    if (v) put(name, v); else console.warn('  ' + name + ' пропущен, подписка работать не будет');
  }
  if (!have.includes('STRIPE_WEBHOOK_SECRET')) {
    console.log(`\nStripe: Developers > Webhooks > Add endpoint, адрес: ${url}/webhook`);
    console.log('События и подробности: SETUP.md. После создания скопируй Signing secret (whsec_...).');
    const v = await ask('STRIPE_WEBHOOK_SECRET (whsec_..., Enter чтобы пропустить): ');
    if (v) put('STRIPE_WEBHOOK_SECRET', v); else console.warn('  STRIPE_WEBHOOK_SECRET пропущен');
  } else {
    console.log('  STRIPE_WEBHOOK_SECRET: уже есть');
  }
  if (!wrangler(['deploy']).ok) throw new Error('финальный deploy не удался');

  console.log('\n== Приложение');
  let html = fs.readFileSync(indexFile, 'utf8');
  const before = html;
  html = html.replace(/const API_URL='[^']*';/, `const API_URL='${url}';`);
  const on = (await ask('Включить подписку Infinity в приложении сейчас? Включённая подписка ограничивает бесплатных пользователей (да/нет): ')).toLowerCase();
  if (on === 'да' || on === 'yes' || on === 'y') html = html.replace(/const PREM_API='[^']*';/, `const PREM_API='${url}';`);
  else console.log('  PREM_API оставлен пустым: ограничения не включены. Включишь потом этим же батником');
  if (html === before) console.warn('  не нашёл строки API_URL в index.html, адрес не записан');
  fs.writeFileSync(indexFile, html);

  console.log(`\nГотово. Worker: ${url}`);
  console.log('Дальше: Supabase (bucket alkonov) и вебхук Stripe по шагам из SETUP.md. Потом ВСЁ.bat.');
}

main()
  .catch(e => { console.error('\nОшибка: ' + e.message); process.exitCode = 1; })
  .finally(() => rl.close());
