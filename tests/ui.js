// Проверка интерфейса в браузере: node tests/ui.js <папка для снимков> (нужен playwright)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), assert = require('assert');
(async () => {
  const out = process.argv[2] || '/tmp/shots'; fs.mkdirSync(out, { recursive: true });
  const www = path.join(__dirname, '../app/src/main/assets/www');
  const b = await chromium.launch(), p = await b.newPage({ bypassCSP: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await p.route('https://app.test/**', r => { const f = path.join(www, new URL(r.request().url()).pathname); r.fulfill({ path: f }); });
  await p.goto('https://app.test/index.html'); await p.evaluate(() => document.fonts.ready);
  const shot = n => p.screenshot({ path: `${out}/${n}.png` });
  const click = t => p.getByRole('button', { name: t }).first().click();
  await p.waitForTimeout(300); await shot('1-main');
  await click(/Подземелье/); await shot('2-scenes');
  await click(/Вход в пещеру/); await shot('3-editor'); assert(!(await p.textContent('#view')).includes('[object')); assert.equal(await p.locator('select').count(), 5); await click('СОХРАНИТЬ');
  await click(/ИГРАТЬ/); await p.waitForTimeout(100); await shot('4-play');
  await click(/Зажечь/); await click(/Заглянуть/); assert.equal(await p.getByRole('button', { name: /ключом/ }).count(), 0);
  await click(/Тихо/); await click(/плеск/); await click(/Вернуться/); await click(/Заглянуть/); await click(/ключом/);
  assert((await p.textContent('#view')).includes('ПОБЕДА'));
  await p.evaluate(() => { appBack(); appBack(); });
  await click('НАСТРОЙКИ'); await p.waitForTimeout(200); await shot('5-settings');
  await p.getByText('ОФОРМЛЕНИЕ').click(); await p.waitForTimeout(200); await shot('6-look');
  await click(/Туман/); await shot('7-fog'); await click(/Песок/); await shot('8-sand');
  await p.getByLabel('Шрифт').selectOption('press'); await p.getByLabel('Шрифт').selectOption('fixed');
  await click(/Консоль/);
  await p.getByText('КВЕСТЫ', { exact: true }).click(); await click('СКАЧАТЬ КВЕСТЫ С САЙТОВ'); await shot('9-catalog');
  // сайты подменяются: проверяется путь «список → файл → архив → несколько игр»
  await p.route('https://qsp.org/**', r => {
    const u = r.request().url(), h = { 'access-control-allow-origin': '*' };
    if (u.endsWith('/download')) return r.fulfill({ headers: h, body: require('fs').readFileSync('/tmp/tkz/g.zip') });
    r.fulfill({ headers: h, contentType: 'text/html; charset=utf-8', body: '<a href="https://qsp.org/games/1-les"></a><a href="https://qsp.org/games/1-les">Лес [1.0]</a><a href="https://qsp.org/games/1-les/download">Download</a><a href="https://qsp.org/games?page=2">2</a>' });
  });
  await p.evaluate(() => { const m = document.querySelector('meta[http-equiv]'); m && m.remove(); });
  await click(/> QSP/); await p.waitForTimeout(500); await shot('10-site');
  await click(/Лес/); await shot('11-game'); await click(/Скачать/); await p.waitForTimeout(800); await shot('12-imported');
  assert((await p.textContent('#modal')).includes('Импортировано игр: 2'));
  await click('ОК');
  await p.setInputFiles('#file', { name: 'лес.twee', mimeType: 'text/plain', buffer: Buffer.from(':: Start\n<img src=x onerror=alert(1)>\n[[Дальше->B]]\n:: B\nконец') });
  await p.waitForTimeout(500); assert((await p.textContent('#modal')).includes('Twee')); await shot('8-import');
  await p.reload(); assert((await p.textContent('#view')).includes('лес.квест'));
  const p2 = await b.newPage(); p2.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await p2.route('https://app.test/**', r => { const n = new URL(r.request().url()).pathname; r.fulfill({ path: path.join(www, n), ...(n.endsWith('.wasm') ? { contentType: 'application/wasm' } : {}) }); });
  await p2.goto('https://app.test/index.html');
  for (const f of (process.env.ARCHIVES || '').split(' ').filter(Boolean)) {
    await p2.setInputFiles('#file', f); await p2.waitForFunction(() => /Импортировано|Не удалось/.test(document.querySelector('#modal').textContent), null, { timeout: 20000 });
    console.log(path.basename(f), '→', (await p2.textContent('#modal')).slice(0, 120)); await p2.evaluate(() => appBack());
  }
  // бой, инвентарь, скрипты
  const p4 = await b.newPage({ viewport: { width: 390, height: 844 } }); p4.on('pageerror', e => errors.push(e.message)); p4.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await p4.route('https://app.test/**', r => { const n = new URL(r.request().url()).pathname; r.fulfill({ path: path.join(www, n), ...(n.endsWith('.wasm') ? { contentType: 'application/wasm' } : {}) }); });
  await p4.goto('https://app.test/index.html');
  const c4 = t => p4.getByRole('button', { name: t }).first().click();
  const view = () => p4.textContent('#view'), snap = n => p4.screenshot({ path: path.join(process.argv[2], n + '.png') });
  await c4(/Логово гоблина/); assert((await view()).includes('ошибок нет'), await view());
  await c4(/ИГРАТЬ/); assert((await view()).includes('У тебя 5 монет'));
  await c4(/Идти в пещеру/); await c4(/без оружия/); assert((await view()).includes('Вы погибли'));
  await c4(/СНАЧАЛА/); await c4(/Купить меч/); assert((await view()).includes('У тебя 2 монет'));
  await c4(/Идти в пещеру/); assert.equal(await p4.getByRole('button', { name: /сундук/ }).count(), 0); await snap('20-fight');
  await c4(/Атаковать: меч/); await c4(/ИНВЕНТАРЬ/); assert((await p4.textContent('#modal')).includes('Старый')); await snap('21-inventory'); await c4('Закрыть');
  await c4(/Забрать сундук/); assert((await view()).includes('ПОБЕДА'));
  await p4.evaluate(() => appBack()); await c4(/ПРЕДМЕТЫ И ОРУЖИЕ/); await snap('22-items'); await p4.evaluate(() => appBack());
  await c4(/002 Логово/); await p4.getByText('СКРИПТ СЦЕНЫ').click(); await c4('дать'); await snap('23-editor');
  // оригинальные игры на родных движках
  const home = () => p4.evaluate(() => { for (let i = 0; i < 4; i++) { if (document.querySelector('#title').textContent === 'Терминал Квест' && document.querySelector('#modal').hidden) break; appBack(); } });
  const games = [
    ['лес.qsps', '# start\nusehtml = 0\ngold = 5\n*pl "Монет: <<gold>>"\nact "Взять клад":\n  gold += 10\n  *pl "Теперь <<gold>>"\n  addobj "карта"\nend\n--- start ---\n', 'Монет: 5', /Взять клад/, 'Теперь 15'],
    ['клад.qst', ':start\ngold=5\npln Монет: #gold$\nbtn a,Взять клад\nend\n:a\ngold=gold+10\ninv+ карта\nif gold>10 then pln Теперь #gold$\nend\n', 'Монет: 5', /Взять клад/, 'Теперь 15'],
    ['клад.ink', 'VAR gold = 5\nМонет: {gold}\n* [Взять клад]\n  ~ gold += 10\n  Теперь {gold}\n  -> END\n', 'Монет: 5', /Взять клад/, 'Теперь 15']
  ];
  let n = 24;
  for (const [name, body, first, act, second] of games) {
    await home();
    await p4.setInputFiles('#file', { name, mimeType: 'text/plain', buffer: Buffer.from(body) });
    await p4.getByText('Импортировано игр: 1').waitFor(); await c4('ОК'); await c4(/ИГРАТЬ/);
    await p4.getByText(first).waitFor({ timeout: 15000 }).catch(async e => { throw new Error(name + ': ' + await view()); });
    await c4(act); await p4.getByText(second).waitFor({ timeout: 5000 }).catch(async e => { throw new Error(name + ': ' + await view()); });
    await snap(n++ + '-' + name.split('.')[1]); console.log('OK:', name);
  }
  console.log('OK: бой и движки');
  // картинки: из файла и пальцем, показ в игре, сохранение
  await home(); await c4(/Подземелье/); await c4(/Вход в пещеру/); await p4.getByText('КАРТИНКИ', { exact: true }).click();
  const [chooser] = await Promise.all([p4.waitForEvent('filechooser'), c4('ИЗ ГАЛЕРЕИ')]);
  await chooser.setFiles(process.env.PHOTO);
  await p4.locator('#modal canvas[data-ready]').waitFor(); await p4.getByLabel('НАЗВАНИЕ', { exact: true }).fill('Таверна'); await snap('40-new');
  await p4.locator('#modal').getByRole('button', { name: 'СОХРАНИТЬ' }).click(); await p4.locator('#view canvas.pic[data-ready]').waitFor();
  await p4.getByRole('button', { name: 'НАРИСОВАТЬ' }).nth(1).click();
  const box = await p4.locator('canvas.draw').boundingBox();
  const stroke = async (pts) => { await p4.mouse.move(box.x + pts[0][0] * box.width, box.y + pts[0][1] * box.height); await p4.mouse.down(); for (const q of pts.slice(1)) await p4.mouse.move(box.x + q[0] * box.width, box.y + q[1] * box.height, { steps: 8 }); await p4.mouse.up(); };
  await c4('Толсто'); await stroke([[0.5, 0.35], [0.5, 0.7], [0.3, 0.9]]); await stroke([[0.5, 0.7], [0.7, 0.9]]); await c4('Тёмный'); await stroke([[0.25, 0.55], [0.75, 0.45]]); await stroke([[0.5, 0.22], [0.52, 0.22]]); await snap('41-draw');
  await p4.evaluate(() => appBack()); assert((await p4.textContent('#modal')).includes('без сохранения')); await p4.locator('#modal').getByRole('button', { name: 'Отмена' }).click();
  await c4('ГОТОВО'); await p4.locator('#modal canvas[data-ready]').waitFor(); await c4('Зелёная'); await p4.locator('#modal').getByRole('button', { name: 'СОХРАНИТЬ' }).click();
  await p4.waitForFunction(() => document.querySelectorAll('#view canvas.pic[data-ready]').length === 2);
  await c4('СОХРАНИТЬ'); await c4(/ИГРАТЬ/); await p4.waitForFunction(() => document.querySelectorAll('#view canvas.pic[data-ready]').length === 2); await snap('42-play');
  await p4.waitForTimeout(500); await p4.reload(); await c4(/Подземелье/); await c4(/КАРТИНКИ \(2\)/);
  await p4.waitForFunction(() => document.querySelectorAll('#view canvas.pic[data-ready]').length === 2); await snap('43-library');
  const saved = await p4.evaluate(() => new Promise(res => { const r = indexedDB.open('terminalkvest', 1); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get('data'); g.onsuccess = () => res(g.result.quests.find(q => q.id === 'sample')); }; }));
  const again = await p4.evaluate(q => Model.normalize(JSON.parse(JSON.stringify(q))), saved);
  assert.deepStrictEqual(again.pictures, saved.pictures); assert(again.scenes[0].bg && again.scenes[0].who);
  console.log('Размер квеста с двумя картинками, КБ:', Math.round(JSON.stringify(saved).length / 1000));
  assert.equal(await p4.evaluate(() => Model.normalize({ scenes: [{ bg: 'x' }], pictures: [{ id: 'x', data: 'https://evil/x.png' }] }).pictures.length), 0);
  await c4('Удалить'); await p4.locator('#modal').getByRole('button', { name: 'Удалить' }).click(); assert((await p4.textContent('#view')).includes('Размер квеста'));
  assert.equal(await p4.locator('#view canvas.pic').count(), 1);
  console.log('OK: картинки');
  // обновление: Android подменён, проверяется весь путь окон
  const p3 = await b.newPage({ viewport: { width: 390, height: 844 }, bypassCSP: true }); p3.on('pageerror', e => errors.push(e.message));
  await p3.route('https://app.test/**', r => {
    const n = new URL(r.request().url()).pathname;
    if (n.startsWith('/__dl/')) return r.fulfill({ body: JSON.stringify({ version: '9.0.0', versionCode: 99, url: 'u', sha256: 's', notes: 'Новое' }) });
    r.fulfill({ path: path.join(www, n), ...(n.endsWith('.wasm') ? { contentType: 'application/wasm' } : {}) });
  });
  await p3.addInitScript(() => {
    window.calls = [];
    window.Android = { version: () => '1.2.0', versionCode: () => window.code || 3, colors() {}, release() {},
      download: id => setTimeout(() => appDownloaded(id, '', 'terminalkvest.json'), 50), update: (u, s) => calls.push([u, s]) };
  });
  await p3.goto('https://app.test/index.html'); await p3.getByText('Доступна версия 9.0.0').waitFor();
  await p3.screenshot({ path: path.join(process.argv[2], '13-update.png') });
  await p3.getByRole('button', { name: 'ОБНОВИТЬ' }).click(); assert.deepStrictEqual(await p3.evaluate(() => calls), [['u', 's']]);
  await p3.evaluate(() => appUpdate('permission', '')); await p3.getByRole('button', { name: 'ПРОДОЛЖИТЬ' }).click();
  await p3.getByRole('button', { name: 'ОБНОВИТЬ' }).click(); await p3.evaluate(() => appUpdate('error', 'тест'));
  assert((await p3.textContent('#modal')).includes('Не удалось обновить: тест')); await p3.getByRole('button', { name: 'ОК' }).click();
  await p3.evaluate(() => { window.code = 99; });
  await p3.getByRole('button', { name: 'НАСТРОЙКИ' }).click(); await p3.getByText('ОБНОВЛЕНИЕ', { exact: true }).click();
  await p3.getByRole('button', { name: 'ПРОВЕРИТЬ ОБНОВЛЕНИЕ' }).click(); await p3.getByText('У вас последняя версия').waitFor();
  console.log('OK: обновление');
  assert.deepStrictEqual(errors, []); console.log('OK: интерфейс'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
