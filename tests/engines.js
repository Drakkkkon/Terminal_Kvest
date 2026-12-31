// Импортированные игры: сохранение хода и остановка зациклившегося QSP. NODE_PATH=... node tests/engines.js
const { chromium } = require('playwright'), path = require('path'), assert = require('assert'), www = path.join(__dirname, '../app/src/main/assets/www');
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }), errors = [];
  await c.route('https://app.test/**', r => { const n = new URL(r.request().url()).pathname; r.fulfill({ path: path.join(www, n), ...(n.endsWith('.wasm') ? { contentType: 'application/wasm' } : {}) }); });
  const open = async () => { const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.goto('https://app.test/index.html'); await p.waitForTimeout(300); return p; };
  let p = await open(); const key = t => p.locator('#actions').getByRole('button', { name: t }).first().click(), ok = t => p.locator('#modal').getByRole('button', { name: t }).click();
  const games = [['лес.qsps', '# start\nusehtml = 0\ngold = 5\ngt "луг"\nend\n--- start ---\n# луг\n*clr\n*pl "Монет: <<gold>>"\nact "Взять клад":\n  gold += 10\n  addobj "карта"\n  gt "луг"\nend\nact "Спросить": $n = $input("Имя?") & *pl "Привет, <<$n>>"\nact "Зациклить":\n:метка\nx += 1\njump "метка"\nend\n--- луг ---\n'],
    ['клад.qst', ':start\ngold=5\n:луг\npln Монет: #gold$\nbtn a,Взять клад\nend\n:a\ngold=gold+10\ninv+ карта\ngoto луг\nend\n'], ['клад.ink', 'VAR gold = 5\n-> луг\n=== луг ===\nМонет: {gold}\n+ [Взять клад]\n  ~ gold += 10\n  -> луг\n']];
  for (const [name, body] of games) {
    await p.evaluate(() => { while (appBack()); }); await p.setInputFiles('#file', { name, mimeType: 'text/plain', buffer: Buffer.from(body) }); await p.getByText('Импортировано игр: 1').waitFor(); await ok('ОК');
    await key('ИГРАТЬ'); await p.getByText('Монет: 5').waitFor({ timeout: 15000 }); await key(/Взять клад/); await p.getByText('Монет: 15').waitFor(); await key(/Взять клад/); await p.getByText('Монет: 25').waitFor(); await p.waitForTimeout(900);
    await p.close(); p = await open(); await key('Продолжить'); await p.getByText('Монет: 25').waitFor({ timeout: 15000 }); await key(/Взять клад/); await p.getByText('Монет: 35').waitFor();
    await key('Заново'); await ok('Начать заново'); await p.getByText('Монет: 5').waitFor({ timeout: 15000 }); console.log('OK: ход сохраняется,', name);
  }
  await p.evaluate(() => { while (appBack()); }); await key('Новая игра'); await p.locator('#view button.row', { hasText: 'лес' }).click(); await ok('Начать заново'); await p.getByText('Монет: 5').waitFor({ timeout: 15000 });
  await key(/Спросить/); await p.waitForTimeout(9500); await p.locator('#modal input').fill('Вера'); await ok('ОК'); await p.getByText('Привет, Вера').waitFor(); console.log('OK: ожидание ответа не считается зависанием');
  await key(/Зациклить/); const t = Date.now(); await p.waitForTimeout(1500); await p.evaluate(() => { document.querySelector('#line').value = 'проверка'; }); assert(Date.now() - t < 2500, 'интерфейс завис');
  await p.getByText('Квест зациклился').waitFor({ timeout: 12000 }); await key('Заново'); await ok('Начать заново'); await p.getByText('Монет: 5').waitFor({ timeout: 15000 }); console.log('OK: бесконечный цикл QSP остановлен, игра начинается заново');
  assert.deepEqual(errors, []); await b.close(); console.log('OK: движки');
})().catch(e => { console.error(e); process.exit(1); });
