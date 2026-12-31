// Прогресс прохождения и виртуальный игрок: NODE_PATH=... node tests/progress.js (нужен playwright)
const assert = require('assert'), path = require('path');
const www = path.join(__dirname, '../app/src/main/assets/www');
require(www + '/script.js'); require(www + '/model.js'); require(www + '/progress.js');
const P = globalThis.Progress, M = globalThis.Model;
const rnd = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const store = () => { const m = new Map(); return { m, full: false, getItem: k => m.has(k) ? m.get(k) : null, setItem(k, v) { if (this.full) throw new Error('QuotaExceeded'); m.set(k, v); }, removeItem: k => m.delete(k) }; };
const q = M.sample(), k = P.key(q.id), run = (at, items) => ({ at, over: '', items, say: ['Дверь скрипнула.'], vars: { золото: 7 }, killed: { гоблин: true }, dead: { b: true }, seen: ['a', at], saved: 1 });

{ const s = store(), r = rnd(1); for (let i = 0; i < 100; i++) { const at = q.scenes[Math.floor(r() * q.scenes.length)].id, items = ['факел', 'ключ №' + i]; assert(P.save(s, q.id, run(at, items))); const g = P.load(s, q); assert.equal(g.at, at); assert.deepEqual(g.items, items); assert.equal(g.vars['золото'], 7); assert(g.killed['гоблин'] && g.dead.b); } console.log('OK: 100 циклов записи и чтения'); }
{ const s = store(); P.save(s, q.id, run('a', [])); P.save(s, q.id, run('b', ['факел'])); const good = s.m.get(k); let n = 0;
  for (let i = 0; i < good.length; i++) { s.m.set(k, good.slice(0, i)); const g = P.load(s, q); assert.equal(g && g.at, 'a', 'обрыв на ' + i); n++; }
  const r = rnd(2); for (let i = 0; i < 500; i++) { const at = Math.floor(r() * good.length), c = String.fromCharCode(33 + Math.floor(r() * 90)); if (good[at] === c) continue; s.m.set(k, good.slice(0, at) + c + good.slice(at + 1)); const g = P.load(s, q); assert(g && ['a', 'b'].includes(g.at)); }
  console.log('OK: обрыв записи в каждой из ' + n + ' позиций и порча, берётся прошлая копия'); }
{ const s = store(); P.save(s, q.id, run('b', [])); s.full = true; assert.equal(P.save(s, q.id, run('c', [])), false); assert.equal(P.load(s, q).at, 'b'); console.log('OK: нет места, прошлая запись цела'); }
{ const s = store(); s.m.set(k, JSON.stringify({ v: 99, sum: '0', body: '{}' })); assert.equal(P.load(s, q), null); P.save(s, q.id, run('нет-такой', [])); assert.equal(P.load(s, q), null); s.m.set(k, P.pack({ at: 'a', items: [1, {}, 'факел'], vars: { x: 'y', n: 3 }, killed: 5 })); const g = P.load(s, q); assert.deepEqual(g.items, ['факел']); assert.deepEqual(Object.keys(g.vars), ['n']); console.log('OK: чужая версия, удалённая сцена, мусор в полях'); }

(async () => {
  const { chromium } = require('playwright'), fs = require('fs'); const b = await chromium.launch();
  const errors = []; const context = () => b.newContext({ bypassCSP: true, acceptDownloads: true, reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const open = async c => { const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.route('https://app.test/**', r => r.fulfill({ path: path.join(www, new URL(r.request().url()).pathname) })); await p.goto('https://app.test/index.html'); await p.waitForTimeout(300); return p; };
  let c = await context(), p = await open(c); const click = t => p.getByRole('button', { name: t }).first().click();
  const h = () => p.textContent('#view h2'), type = async t => { await p.fill('#line', t); await p.press('#line', 'Enter'); };
  const alarm = () => p.locator('#alarm:not([hidden])').count();

  // закрытие приложения посреди игры
  await click('Новая игра'); await click(/Подземелье/); await click(/Зажечь/); await click(/плеск/);
  await p.close(); p = await open(c); assert((await p.textContent('#view')).includes('Подземное озеро')); await click('Продолжить');
  assert.equal(await h(), 'Подземное озеро'); assert((await p.textContent('#actions')).includes('Вещи: 2'));
  await type('заново'); await click('Отмена'); assert.equal(await h(), 'Подземное озеро');
  await type('вернуться'); await type('храпят'); await type('открыть дверь'); assert((await p.textContent('#view')).includes('Финал'));
  await click('Меню'); assert(!(await p.textContent('#actions')).includes('Продолжить')); console.log('OK: прогресс переживает закрытие, после финала сохранение убирается');

  // командная строка: тайный код кампании, подсказки, история, служебные команды
  await click('Начать кампанию'); await type('ИДТИ   к станции!!!'); assert.equal(await h(), 'Двор станции'); await type('тамбур'); await type('1'); assert.equal(await h(), 'Коридор');
  await type('люку'); assert.equal(await h(), 'Люк'); await type('0441'); assert.equal(await alarm(), 1); assert.equal(await h(), 'Люк'); await type('0440'); assert.equal(await h(), 'Код принят');
  await p.fill('#line', 'спу'); assert.equal(await p.textContent('#hint'), 'спуститься'); assert.equal(await p.locator('.choices .match').count(), 1); await p.press('#line', 'Tab'); assert.equal(await p.inputValue('#line'), 'спуститься');
  await p.fill('#line', ''); await p.press('#line', 'ArrowUp'); assert.equal(await p.inputValue('#line'), '0440'); await p.fill('#line', '');
  await type('журнал'); assert((await p.textContent('#view')).includes('> 0440')); await type('карта'); assert.equal(await p.locator('.mapbox svg').count(), 1); await type('вещи'); assert((await p.textContent('#view')).includes('Карманы пусты')); await type('осмотреться'); assert.equal(await h(), 'Код принят');
  console.log('OK: командная строка');

  // 1000 случайных вводов: ничего не падает, сцена меняется только по правилам
  const r = rnd(77), junk = ['rm -rf /', 'format c:', '<img src=x onerror=alert(1)>', '../../etc/passwd', 'ё'.repeat(5000), '🙂❄️', '٣', '0', '-1', '99', '1e9', 'null', 'constructor', '__proto__', "';DROP TABLE--", '\u202eтекст', 'ПОМОЩЬ', 'карта', 'вещи', 'журнал', ' ', 'пойти в коридор', 'спуститься', 'выйти', 'фонарь', '1', '2', '3', '4'];
  const abc = 'абвгдежзиклмнопрстуфхцчшщыьэюя 0123456789<>"\'&%$#';
  const bad = await p.evaluate(({ junk, abc, seeds }) => {
    const out = [], line = document.querySelector('#line'), form = document.querySelector('#cmd'); window.alert = () => out.push('alert');
    for (const [a, n, len] of seeds) {
      const v = a < .6 ? junk[Math.floor(n * junk.length)] : Array.from({ length: Math.floor(len * 40) }, (_, i) => abc[Math.floor(((n * 7919 + i * 104729 * len) % 1 + 1) % 1 * abc.length)]).join('');
      line.value = v; line.dispatchEvent(new Event('input')); form.dispatchEvent(new Event('submit', { cancelable: true }));
      if (!document.querySelector('#modal').hidden) appBack();
      if (document.body.dataset.screen !== 'play') { out.push('экран ' + document.body.dataset.screen + ' после ' + v); break; }
      if (document.querySelector('#view img')) out.push('разметка из ввода: ' + v);
      if (document.querySelector('.final')) document.querySelector('[data-key=again]').click();
    }
    return out;
  }, { junk, abc, seeds: Array.from({ length: 1000 }, () => [r(), r(), r()]) });
  assert.deepEqual(bad, []); console.log('OK: 1000 случайных команд');

  // виртуальный игрок: 100 прохождений кампании и коротких квестов набором номеров и слов
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(300);
  const ends = {}; let steps = 0, resumed = 0; const names = ['Двенадцатая смена', 'Двенадцатая смена', 'Логово гоблина', 'Подземелье', 'Маяк'];
  for (let n = 0; n < 100; n++) {
    const seeds = Array.from({ length: 1500 }, r), res = await p.evaluate(({ name, seeds }) => {
      while (appBack()); const key = t => [...document.querySelectorAll('#actions button')].find(e => e.textContent.trim() === t);
      key('Новая игра').click(); [...document.querySelectorAll('#view button.row')].find(e => e.querySelector('h3').textContent === name).click();
      let steps = 0, resumed = 0;
      for (let i = 0; i < seeds.length; i += 2) {
        if (document.querySelector('.final')) return { end: document.querySelector('.final h3').textContent + ': ' + document.querySelector('#view h2').textContent, steps, resumed };
        const at = document.querySelector('#view h2').textContent;
        if (seeds[i] < .04) { key('Меню').click(); key('Продолжить').click(); if (document.querySelector('#view h2').textContent !== at) return { end: 'НЕ ТА СЦЕНА ' + at }; resumed++; continue; }
        const keys = [...document.querySelectorAll('.choices button')]; if (!keys.length) return { end: 'ТУПИК ' + at };
        const k = Math.floor(seeds[i + 1] * keys.length), line = document.querySelector('#line');
        if (seeds[i] < .35) keys[k].click(); else { line.value = seeds[i] < .6 ? String(k + 1) : keys[k].querySelector('.t').textContent; if (at === 'Люк' && seeds[i] > .5) line.value = '0440'; document.querySelector('#cmd').dispatchEvent(new Event('submit', { cancelable: true })); }
        steps++;
      }
      return { end: 'НЕ ЗАВЕРШЕНО' };
    }, { name: names[n % 5], seeds });
    const e = names[n % 5] + ', ' + res.end; ends[e] = (ends[e] || 0) + 1; steps += res.steps || 0; resumed += res.resumed || 0;
  }
  console.log('Виртуальный игрок: 100 прохождений,', steps, 'шагов, продолжений', resumed, ends);
  assert(!Object.keys(ends).some(x => /ТУПИК|НЕ /.test(x)));

  // копия: телефон → «другое устройство»; старые файлы Windows 0.4
  await p.evaluate(() => { while (appBack()); }); await click(/Новая игра/); await click(/Двенадцатая/); if (await p.locator('#modal:not([hidden])').count()) await click('Начать заново'); await type('станции'); await p.evaluate(() => { while (appBack()); });
  await click('Загрузить'); const [dl] = await Promise.all([p.waitForEvent('download'), click('Сохранить копию')]); const file = '/tmp/tq-copy.json'; await dl.saveAs(file);
  const c2 = await context(), one = p; p = await open(c2); await p.setInputFiles('#file', file); await p.getByText('Копия открыта').waitFor(); await click('Готово'); await click(/Двенадцатая смена/); assert.equal(await h(), 'Двор станции');
  await p.evaluate(() => { while (appBack()); }); await p.setInputFiles('#file', path.join(__dirname, 'data/old.tqs')); await p.getByText('Квест из Windows открыт').waitFor(); await click('Готово'); await click('ИГРАТЬ'); await p.locator('#modal').getByRole('button', { name: 'Продолжить' }).click(); assert.equal(await h(), 'Подземное озеро');
  await p.evaluate(() => { while (appBack()); }); await p.setInputFiles('#file', path.join(__dirname, 'data/old.tqw')); await p.getByText('Квест добавлен').waitFor(); assert.equal(await p.textContent('#title'), 'Логово гоблина'); await click('Готово');
  await p.setInputFiles('#file', { name: 'x.tqs', mimeType: 'x', buffer: Buffer.alloc(500) }); await p.getByText('Не удалось открыть').waitFor(); console.log('OK: копия сохранений и старые файлы Windows');

  // размеры экранов: ничего не вылезает, клавиши не мельче 44 пикселей
  for (const [w, hh] of [[320, 568], [360, 640], [390, 844], [412, 915], [600, 960], [800, 1280], [1280, 800], [1366, 768], [1920, 1080], [2560, 1440], [844, 390], [905, 609], [1100, 700]]) for (const size of ['m', 'xl']) {
    await p.setViewportSize({ width: w, height: hh }); await p.evaluate(s => { const v = JSON.parse(localStorage.getItem('tk.settings') || '{}'); v.size = s; localStorage.setItem('tk.settings', JSON.stringify(v)); }, size); await p.reload(); await p.waitForTimeout(250);
    const check = async where => { const out = await p.evaluate(() => { const o = [], W = innerWidth, H = innerHeight; if (document.documentElement.scrollWidth > W + 1) o.push('горизонтальная прокрутка'); const v = document.querySelector('#view'); if (v.scrollWidth > v.clientWidth + 1) o.push('экран шире места'); if (v.clientHeight < H * .12) o.push('тексту осталось ' + v.clientHeight); for (const e of document.querySelectorAll('#actions button')) { const r = e.getBoundingClientRect(); if (!r.width) continue; if (r.right > W + 1) o.push('за краем: ' + e.textContent); if (r.height < 44) o.push('низкая: ' + e.textContent); if (e.scrollWidth > e.clientWidth + 1) o.push('обрезана: ' + e.textContent); } for (const e of document.querySelectorAll('#actions button')) { const t = e.querySelector('.t') || e, px = parseFloat(getComputedStyle(t).fontSize) * .6, pad = t === e ? parseFloat(getComputedStyle(e).paddingLeft) * 2 : 0, long = Math.max(...t.textContent.split(/[\s-]+/).map(w => w.length)); if (e.offsetWidth && long * px > t.clientWidth - pad + 1) o.push('слово рвётся: ' + t.textContent); } const a = document.querySelector('#actions').getBoundingClientRect(); if (a.bottom > H + 1 && H > 500) o.push('клавиши ниже экрана на ' + Math.round(a.bottom - H)); return o; }); if (out.length) console.log(`  ${w}×${hh} ${size} ${where}:`, out.join('; ')); return out.length; };
    let n = await check('меню'); await p.evaluate(() => { [...document.querySelectorAll('.menu button')].find(b => b.textContent === 'Новая игра').click(); document.querySelector('#view button.row').click(); const m = document.querySelector('#modal'); if (!m.hidden) [...m.querySelectorAll('button')].find(b => b.textContent === 'Начать заново').click(); const go = t => [...document.querySelectorAll('.choices button')].find(b => b.textContent.includes(t)).click(); go('Идти к станции'); go('тамбур'); go('коридор'); });
    n += await check('игра'); await p.evaluate(() => { [...document.querySelectorAll('.choices button')].find(b => b.textContent.includes('аппаратную')).click(); }); n += await check('четыре ответа'); assert.equal(n, 0, 'вёрстка');
  }
  console.log('OK: 13 размеров экрана, 2 размера текста');
  assert.deepEqual(errors, []); await b.close(); console.log('OK: все проверки игры');
})().catch(e => { console.error(e); process.exit(1); });
