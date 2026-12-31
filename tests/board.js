// Проверка доски логики: node tests/board.js <папка для снимков> (нужен playwright)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), assert = require('assert');
(async () => {
  const out = process.argv[2] || '/tmp/board'; fs.mkdirSync(out, { recursive: true });
  const www = path.join(__dirname, '../app/src/main/assets/www');
  const b = await chromium.launch(), p = await b.newPage({ bypassCSP: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
  const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await p.route('https://app.test/**', r => r.fulfill({ path: path.join(www, new URL(r.request().url()).pathname) }));
  await p.goto('https://app.test/index.html'); await p.evaluate(() => document.fonts.ready);
  const shot = n => p.screenshot({ path: `${out}/${n}.png` });
  const click = t => p.getByRole('button', { name: t }).first().click();
  await p.waitForTimeout(300);
  await click('Мастерская'); await click(/Подземелье/); await click('ЛОГИКА'); await p.waitForTimeout(400);
  assert.equal(await p.locator('.bd-card').count(), 6);
  assert((await p.textContent('#modal')).includes('Как пользоваться')); await shot('1-help'); await click('ПОНЯТНО');
  await p.getByLabel('Вписать всё в экран').click(); await shot('2-board');
  // выбор карточки открывает панель
  await p.locator('.bd-card', { hasText: 'Тёмный коридор' }).click({ position: { x: 40, y: 6 } });
  assert(await p.locator('.bd-panel').isVisible()); await shot('3-panel');
  await p.locator('.bd-panel input').first().fill('Сырой коридор');
  assert((await p.locator('.bd-card.sel .bd-hd').textContent()).includes('Сырой коридор'));
  await p.locator('.bd-panel button[aria-label="Закрыть"]').click();
  // перетаскивание карточки
  const card = p.locator('.bd-card', { hasText: 'Обвал' }), before = await card.boundingBox();
  await p.mouse.move(before.x + 50, before.y + 40); await p.mouse.down(); await p.mouse.move(before.x + 50, before.y + 140, { steps: 6 }); await p.mouse.up();
  const after = await card.boundingBox(); assert(after.y > before.y + 60, 'карточка не сдвинулась');
  // стрелка: тап по подписи
  await p.locator('.bd-svg .lb').first().click({ force: true }); assert((await p.textContent('#modal')).includes('ТЕКСТ ВЫБОРА')); await shot('4-choice'); await click('ГОТОВО');
  // новый выбор: тянем ► на пустое место, рождается сцена
  const h = await p.locator('.bd-card', { hasText: 'Сокровищница' }).boundingBox();
  const start = p.locator('.bd-card', { hasText: 'Вход в пещеру' }); const hb = await start.locator('.bd-h').boundingBox();
  await p.mouse.move(hb.x + 15, hb.y + 15); await p.mouse.down(); await p.mouse.move(hb.x + 15, hb.y - 200, { steps: 8 }); await p.mouse.up();
  assert((await p.textContent('#modal')).includes('ТЕКСТ ВЫБОРА')); await p.getByLabel('ТЕКСТ ВЫБОРА').fill('Сюрприз'); await click('ГОТОВО');
  assert.equal(await p.locator('.bd-card').count(), 7); await shot('5-linked');
  // заметка
  await click('+ ЗАМЕТКА'); await p.locator('.bd-panel textarea').fill('Проверить ключ'); assert.equal(await p.locator('.bd-note').count(), 1);
  await shot('6-note');
  // данные сохраняются и переживают перезагрузку
  await p.waitForTimeout(500); await p.reload(); await p.waitForTimeout(300); await click('Мастерская');
  await click(/Подземелье/); await click('ЛОГИКА'); await p.waitForTimeout(300);
  assert.equal(await p.locator('.bd-card').count(), 7); assert.equal(await p.locator('.bd-note').count(), 1);
  assert(await p.locator('.bd-card', { hasText: 'Сырой коридор' }).count());
  // масштаб и меню
  await p.getByLabel('Приблизить').click(); await click('МЕНЮ'); await shot('7-menu'); await p.locator('#modal').getByRole('button', { name: 'Закрыть' }).click();
  // проверка квеста не ломается
  // удаление сцены с доски
  await p.locator('.bd-card', { hasText: 'Новая сцена' }).first().click({ position: { x: 40, y: 6 } });
    await p.getByRole('button', { name: 'Удалить сцену' }).click(); await p.locator('#modal').getByRole('button', { name: 'Удалить', exact: true }).click(); assert.equal(await p.locator('.bd-card').count(), 6);
  await click('Сцены'); assert((await p.textContent('#title')).includes('Подземелье'));
  assert.deepEqual(errors, []); console.log('доска: всё в порядке, снимки в', out); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
