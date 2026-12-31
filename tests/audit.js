// Проверки найденных ошибок: node tests/audit.js (нужен playwright). Настоящая база не используется.
const { chromium } = require('playwright'), path = require('path'), assert = require('assert'), { execSync } = require('child_process'), fs = require('fs'), zlib = require('zlib');
const www = path.join(__dirname, '../app/src/main/assets/www');
// одноцветный PNG любых размеров, 1 бит на точку
function png(w, h) {
  const crc = b => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 1;
  return 'data:image/png;base64,' + Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.alloc((Math.ceil(w / 8) + 1) * h))), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}
(async () => {
  const b = await chromium.launch();
  let cloud = null;
  const errors = [];
  const open = async signedIn => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.route('**/*', r => {
      const u = new URL(r.request().url()), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'ETag', ETag: 'x' };
      if (u.host === 'app.test') return r.fulfill({ path: path.join(www, u.pathname), ...(u.pathname.endsWith('.wasm') ? { contentType: 'application/wasm' } : {}) });
      if (r.request().method() === 'OPTIONS') return r.fulfill({ headers: h });
      if (u.host === 'securetoken.googleapis.com') return r.fulfill({ headers: h, json: { refresh_token: 'r', id_token: 't', expires_in: '3600' } });
      if (u.host.endsWith('firebaseio.com')) { if (r.request().method() === 'PUT') cloud = r.request().postDataJSON(); return r.fulfill({ headers: h, body: JSON.stringify(cloud), contentType: 'application/json' }); }
      r.abort();
    });
    if (signedIn) await p.addInitScript(() => localStorage.setItem('tk.user', JSON.stringify({ uid: 'fake', email: 'test@example.com', refresh: 'fake' })));
    await p.goto('https://app.test/index.html'); await p.getByRole('button', { name: 'Мастерская' }).waitFor();
    return p;
  };
  const cloudQuests = () => JSON.parse(cloud.json).quests;
  // 1. правки при синхронизации
  let p = await open(true);
  const scene = async () => { await p.getByRole('button', { name: 'Мастерская' }).click(); await p.getByRole('button', { name: /Подземелье/ }).click(); await p.getByRole('button', { name: /Вход в пещеру/ }).click(); };
  await p.waitForTimeout(800); await scene();
  const area = () => p.getByLabel('ТЕКСТ', { exact: true });
  for (const word of ['ПЕРВАЯ', 'ВТОРАЯ', 'ТРЕТЬЯ']) { await area().fill(word); await p.waitForTimeout(4200); }
  assert.equal(cloudQuests().find(q => q.id === 'sample').scenes[0].text, 'ТРЕТЬЯ');
  // более свежая версия с другого устройства при открытом редакторе, затем правка поверх неё
  const other = cloudQuests(); const s = other.find(q => q.id === 'sample'); s.updated = Date.now() + 1000; s.scenes[0].text = 'С ДРУГОГО'; cloud = { json: JSON.stringify({ quests: other, del: {} }) };
  await area().fill('МОЯ'); await p.evaluate(() => 0); await p.waitForTimeout(5000);
  const now = await area().inputValue(); await area().fill(now + ' ПЛЮС'); await p.waitForTimeout(4200); await p.reload(); await p.getByRole('button', { name: 'Мастерская' }).waitFor(); await scene();
  assert.equal(await area().inputValue(), now + ' ПЛЮС');
  console.log('OK 1: правки сохраняются');
  // 8. старая версия без картинок и квест больше 500 КБ
  const r8 = await p.evaluate(async small => {
    const make = (t, pics) => Model.normalize({ id: 'q', updated: t, scenes: [{ id: 's', bg: 'a' }], pictures: pics });
    const mine = make(1, [{ id: 'a', data: small }]), old = make(2, []); Object.defineProperty(old, 'legacy', { value: true, configurable: true });
    const m = Cloud.merge({ quests: [mine] }, { quests: [old] }).quests[0];
    return [m.updated, m.pictures.length, m.scenes[0].bg];
  }, png(10, 10));
  assert.deepStrictEqual(r8, [2, 1, 'a']);
  cloud = { json: JSON.stringify({ quests: [{ id: 'big', name: 'Большой', updated: 1, scenes: [{ id: 's', text: 'старая копия' }] }], del: {} }) };
  await p.evaluate(() => new Promise((res, rej) => { const q = Model.normalize({ id: 'big', updated: 5, scenes: Array.from({ length: 4 }, () => ({ text: 'я'.repeat(150000) })) }); Cloud.sync(() => ({ quests: [q], del: {} }), () => {}).then(res, rej); }));
  assert.equal(cloudQuests().find(q => q.id === 'big').scenes[0].text, 'старая копия');
  console.log('OK 8: картинки и большие квесты');
  // 2. архивы
  p = await open(false);
  const zip = await p.evaluate(async () => {
    const data = new Uint8Array(await new Response(new Blob([new Uint8Array(14 * 1048576).fill(32)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    const u16 = n => [n & 255, n >> 8 & 255], u32 = n => [...u16(n & 65535), ...u16(n >>> 16)], parts = [], cd = []; let off = 0;
    for (let i = 0; i < 40; i++) {
      const name = new TextEncoder().encode('f' + i + '.txt');
      const lh = new Uint8Array([0x50, 0x4b, 3, 4, 20, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(data.length), ...u32(1), ...u16(name.length), 0, 0, ...name]);
      cd.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, 20, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(data.length), ...u32(1), ...u16(name.length), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(off), ...name]));
      parts.push(lh, data); off += lh.length + data.length;
    }
    const size = cd.reduce((a, c) => a + c.length, 0);
    const z = new Uint8Array(await new Blob([...parts, ...cd, new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(40), ...u16(40), ...u32(size), ...u32(off), 0, 0])]).arrayBuffer());
    try { await Importers.open('bomb.zip', z); return 'принят'; } catch (e) { return e.message; }
  });
  assert.equal(zip, 'Архив слишком большой после распаковки');
  fs.mkdirSync('/tmp/auditz', { recursive: true });
  execSync("cd /tmp/auditz && rm -f * && for i in 1 2 3 4 5 6; do head -c 12000000 /dev/zero > f$i.txt; done && python3 -m py7zr c big.7z f*.txt && printf '# a\\nтекст\\n' > ok.txt && python3 -m py7zr c ok.7z ok.txt");
  const seven = async name => p.evaluate(async a => { try { const r = await Importers.open(a[0], new Uint8Array(a[1])); return 'игр ' + r.games.length; } catch (e) { return e.message; } }, [name, Array.from(fs.readFileSync('/tmp/auditz/' + name))]);
  assert.equal(await seven('big.7z'), 'Архив слишком большой после распаковки'); assert.equal(await seven('ok.7z'), 'игр 1');
  console.log('OK 2: архивы');
  // оглавление не прочиталось — распаковки нет; RAR собран вручную (без сжатия)
  const vint = n => { const o = []; do { o.push(n % 128 + (n >= 128 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return o; };
  const crc32 = b => { let c = 0xffffffff; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; } return (c ^ 0xffffffff) >>> 0; };
  const le = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24];
  const head = body => { const h = [...vint(body.length), ...body]; return [...le(crc32(h)), ...h]; };
  const rar = unknown => { const data = [...Buffer.from('# a\nтекст\n')], name = [...Buffer.from('ok.txt')];
    return [0x52, 0x61, 0x72, 0x21, 0x1a, 7, 1, 0, ...head([1, 0, 0]), ...head([2, 2, ...vint(data.length), unknown ? 12 : 4, ...vint(unknown ? 0 : data.length), 0, ...le(crc32(data)), 0, 1, name.length, ...name]), ...data, ...head([5, 0, 0])]; };
  const tryOpen = (n, a) => p.evaluate(([n, a]) => Importers.open(n, new Uint8Array(a)).then(r => 'игр ' + r.games.length, e => e.message), [n, a]);
  assert.equal(await tryOpen('ok.rar', rar(false)), 'игр 1');
  assert.equal(await tryOpen('unknown.rar', rar(true)), 'Не удалось проверить архив, поэтому он не распакован');
  const ok7 = Array.from(fs.readFileSync('/tmp/auditz/ok.7z'));
  assert.equal(await tryOpen('cut.7z', ok7.slice(0, -20)), 'Не удалось проверить архив, поэтому он не распакован');
  console.log('OK 2б: без оглавления не распаковывается');
  // большой файл не читается в память
  fs.writeFileSync('/tmp/auditz/huge.zip', Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(41 * 1048576)]));
  await p.evaluate(() => { const o = Blob.prototype.arrayBuffer; window.read = 0; Blob.prototype.arrayBuffer = function () { window.read += this.size; return o.call(this); }; });
  await p.getByRole('button', { name: 'Мастерская' }).click(); await p.getByRole('button', { name: 'Открыть файл' }).click();
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'ВЫБРАТЬ ФАЙЛ' }).click()]);
  await chooser.setFiles('/tmp/auditz/huge.zip'); await p.getByText('Файл больше 40 МБ').waitFor();
  assert.equal(await p.evaluate(() => window.read), 0); await p.getByRole('button', { name: 'ОК' }).click();
  console.log('OK 2в: большой файл не читается');
  // 3, 5, 6
  const sizes = await p.evaluate(list => list.map(d => Model.normalize({ scenes: [{}], pictures: [{ id: 'a', data: d }] }).pictures.length), [png(12000, 12000), png(1201, 10), png(560, 700), 'data:image/png;base64,AAAA']);
  assert.deepStrictEqual(sizes, [0, 0, 1, 0]);
  console.log('OK 3: размеры картинок');
  assert((await p.evaluate(() => { const g = new Urq.Game(':a\ns="xxxxxxxxxx"\n:b\ns=s+s\nt="#s$#s$"\npln #s$\nn=n+1\nif n<200 then goto b\nend\n'); g.start(); return Math.max(String(g.vars().get('s')).length, String(g.vars().get('t')).length, g.text.length / 10); })) <= 20000);
  console.log('OK 5: URQ');
  assert.equal(await p.evaluate(() => Importers.open('bad.qsp', new Uint8Array([1, 2, 3, 4])).then(() => 'принят', () => 'отклонён')), 'отклонён');
  console.log('OK 6: мусор .qsp');
  // 4. сто картинок
  const photo = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 560; c.height = 420; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 560, 420); g.addColorStop(0, '#000'); g.addColorStop(1, '#fff'); x.fillStyle = g; x.fillRect(0, 0, 560, 420); return c.toDataURL('image/jpeg', 0.7); });
  await p.evaluate(photo => new Promise(res => { const q = Model.quest('Сто'); q.pictures = Array.from({ length: 100 }, (_, i) => ({ id: 'p' + i, name: 'К' + i, style: 'paper', data: photo })); const r = indexedDB.open('terminalkvest', 1); r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); t.objectStore('kv').put({ quests: [Model.normalize(q)], del: {} }, 'data'); t.oncomplete = res; }; }), photo);
  await p.reload(); await p.getByRole('button', { name: 'Мастерская' }).click(); await p.getByRole('button', { name: /Сто/ }).click();
  const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const start = Date.now(); await p.getByRole('button', { name: /КАРТИНКИ \(100\)/ }).click(); await p.locator('canvas.pic[data-ready]').first().waitFor();
  console.log('100 картинок, первая видна через мс:', Date.now() - start);
  await p.waitForTimeout(2500); assert((await p.locator('canvas.pic[data-ready]').count()) < 10);
  await p.evaluate(() => { document.querySelector('#view').scrollTop = 1e7; }); await p.locator('canvas.pic').nth(99).and(p.locator('[data-ready]')).waitFor();
  await p.waitForTimeout(500); assert.equal(await p.locator('canvas.pic').first().getAttribute('data-ready'), null);
  console.log('OK 4: список картинок');
  assert.deepStrictEqual(errors, []); console.log('OK: все проверки'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
