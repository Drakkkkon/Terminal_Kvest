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
  const { chromium } = require('playwright'); const b = await chromium.launch(), c = await b.newContext({ bypassCSP: true, viewport: { width: 390, height: 844 } });
  const errors = []; const open = async () => { const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.route('https://app.test/**', r => r.fulfill({ path: path.join(www, new URL(r.request().url()).pathname) })); await p.goto('https://app.test/index.html'); await p.waitForTimeout(300); return p; };
  let p = await open(); const click = t => p.getByRole('button', { name: t }).first().click();
  await click(/Подземелье/); await click(/ИГРАТЬ/); await click(/Зажечь/); await click(/плеск/);
  await p.close(); p = await open(); // процесс закрыт без «Выхода»
  await click(/Подземелье/); await click(/ИГРАТЬ/); assert((await p.textContent('#modal')).includes('Подземное озеро')); await click('ПРОДОЛЖИТЬ');
  assert.equal(await p.textContent('#view h2'), 'Подземное озеро'); assert((await p.textContent('#actions')).includes('ИНВЕНТАРЬ (2)'));
  await click(/СНАЧАЛА/); await click('Отмена'); assert.equal(await p.textContent('#view h2'), 'Подземное озеро');
  await click(/Вернуться/); await click(/Заглянуть/); await click(/ключом/); assert((await p.textContent('#view')).includes('ПОБЕДА'));
  await click(/ВЫХОД/); await click(/ИГРАТЬ/); assert.equal(await p.textContent('#view h2'), 'Вход в пещеру'); console.log('OK: прогресс переживает закрытие, после финала игра начинается заново');
  // виртуальный игрок: 100 прохождений, случайность с фиксированным seed
  const ends = {}; const r = rnd(2026); let resumed = 0, steps = 0;
  for (let n = 0; n < 100; n++) {
    const name = n % 2 ? 'Логово гоблина' : 'Подземелье';
    await p.evaluate(() => { localStorage.removeItem('tk.run.sample'); localStorage.removeItem('tk.run.demo-fight'); localStorage.removeItem('tk.run.sample.bak'); localStorage.removeItem('tk.run.demo-fight.bak'); while (appBack()); });
    await p.evaluate(x => { [...document.querySelectorAll('button.row')].find(e => e.textContent.includes(x)).click(); [...document.querySelectorAll('#actions button')].find(e => e.textContent.includes('ИГРАТЬ')).click(); }, name);
    let end = '';
    for (let i = 0; i < 200 && !end; i++) {
      const over = /ПОБЕДА|КОНЕЦ ИГРЫ/.test(await p.textContent('#view'));
      if (r() < 0.05 && !over) { const was = await p.textContent('#view h2'); await p.evaluate(() => { [...document.querySelectorAll('#actions button')].find(e => e.textContent.includes('ВЫХОД')).click(); [...document.querySelectorAll('#actions button')].find(e => e.textContent.includes('ИГРАТЬ')).click(); [...document.querySelectorAll('#modal button')].find(e => e.textContent === 'ПРОДОЛЖИТЬ').click(); }); assert.equal(await p.textContent('#view h2'), was); resumed++; }
      end = await p.evaluate(x => { const v = document.querySelector('#view'), t = v.textContent; if (t.includes('ПОБЕДА')) return 'победа: ' + v.querySelector('h2').textContent; if (t.includes('КОНЕЦ ИГРЫ')) return 'поражение: ' + v.querySelector('h2').textContent; const bs = [...v.querySelectorAll('button.left')]; if (!bs.length) return 'ТУПИК'; bs[Math.floor(x * bs.length)].click(); return ''; }, r());
      steps++;
    }
    end = name + ', ' + (end || 'НЕ ЗАВЕРШЕНО'); ends[end] = (ends[end] || 0) + 1;
  }
  console.log('Виртуальный игрок: 100 прохождений,', steps, 'шагов, продолжений', resumed, ends);
  assert(!Object.keys(ends).some(x => /ТУПИК|НЕ ЗАВ/.test(x))); assert.equal(Object.keys(ends).length, 4); assert.deepEqual(errors, []);
  await b.close(); console.log('OK: все проверки прогресса');
})().catch(e => { console.error(e); process.exit(1); });
