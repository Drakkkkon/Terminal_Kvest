// Настоящая Windows: старая 0.4.0 → обновление → игра в окне WebView2 → перезапуск → удаление. node windows.js <сборка> <снимки>
const { chromium } = require('playwright-core'), { spawnSync, spawn, execSync } = require('child_process'), fs = require('fs'), path = require('path'), assert = require('assert');
const build = path.resolve(process.argv[2]), out = path.resolve(process.argv[3]); fs.mkdirSync(out, { recursive: true });
const local = process.env.LOCALAPPDATA, data = path.join(local, 'TerminalQuest'), home = path.join(local, 'Programs', 'Terminal Quest');
const find = re => fs.readdirSync(build).filter(f => re.test(f)).map(f => path.join(build, f))[0], setup = find(/Setup.*rc1\.exe$/);
const results = [], sleep = ms => new Promise(r => setTimeout(r, ms)), ps = c => execSync('powershell -NoProfile -Command -', { input: c, encoding: 'utf8' }).trim();
const desktop = n => ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object Drawing.Bitmap $b.Width,$b.Height; [Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${path.join(out, n + '.png')}')`);
const step = async (name, f) => {
  const t = Date.now();
  try { const note = await f(); results.push({ name, status: 'PASS', ms: Date.now() - t, note: note || '' }); console.log('PASS', name, note || ''); }
  catch (e) { results.push({ name, status: 'FAIL', note: String(e.message || e).slice(0, 600) }); console.log('FAIL', name, e); }
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));
};
let port = 9222, app, browser, page;
async function start(exe) {
  page = null; const t = Date.now(); app = spawn(exe, [], { env: { ...process.env, TERMINAL_QUEST_TEST_PORT: String(++port) }, detached: true, stdio: 'ignore' }); app.unref();
  let last = '';
  for (let i = 0; i < 120; i++) {
    try { browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: 2000 }); page = browser.contexts()[0].pages().find(p => p.url().includes('terminalquest.example')); if (page && await page.locator('.menu').count()) return Date.now() - t; } catch (e) { last = String(e.message).split('\n')[0]; }
    await sleep(250);
  }
  desktop('fail-start-' + port); const log = path.join(data, 'errors.log');
  throw new Error('окно не открылось за 30 с: ' + last + ' | ' + (page ? page.url() : 'нет страницы') + ' | ' + ps("(Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | Select-Object -First 1).CommandLine").slice(0, 300) + ' | ' + (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').slice(-300) : ''));
}
const alive = () => ps('(Get-Process TerminalQuest -ErrorAction SilentlyContinue | Measure-Object).Count') !== '0';
async function closed() { for (let i = 0; i < 40; i++) { if (!alive()) return; await sleep(250); } throw new Error('процесс не завершился'); }
const key = t => page.locator('#actions').getByRole('button', { name: t }).first().click(), h = () => page.textContent('#view h2');
const type = async t => { await page.fill('#line', t); await page.press('#line', 'Enter'); };
const pic = n => page.screenshot({ path: path.join(out, n + '.png') });
const OLD = '0123456789abcdef0123456789abcdef.tqs';
(async () => {
  console.log(ps('(Get-CimInstance Win32_OperatingSystem).Caption'));
  await step('Старая версия 0.4.0 ставится', () => { const r = spawnSync(path.join(build, 'old.exe'), ['/S'], { timeout: 60000 }); assert.equal(r.status, 0); assert(fs.existsSync(path.join(home, 'TerminalQuest.exe'))); });
  fs.mkdirSync(data, { recursive: true }); fs.copyFileSync('tests/data/old.tqs', path.join(data, OLD));
  await step('Обновление поверх 0.4.0', () => {
    const r = spawnSync(setup, ['/S'], { timeout: 120000 }); assert.equal(r.status, 0); assert(fs.existsSync(path.join(home, 'www', 'app.js')));
    assert.equal(ps("(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\kz.drakkkkon.terminalquest').DisplayVersion"), '1.6.0-rc1');
  });
  const exe = path.join(home, 'TerminalQuest.exe');
  await step('Первый запуск', async () => { const ms = await start(exe); await sleep(1200); desktop('01-window'); await pic('02-menu'); return ms + ' мс'; });
  await step('Квест и прохождение из 0.4.0 перенесены', async () => { await key('Загрузить'); assert((await page.textContent('#view')).includes('Подземное озеро')); assert(fs.existsSync(path.join(data, OLD))); await key('Назад'); });
  await step('Кампания: команды с клавиатуры', async () => {
    await key('Новая игра'); await page.locator('#view button.row').first().click(); await sleep(4500); await pic('03-game');
    for (const t of ['станции', 'тамбур', 'коридор', 'аппаратную']) await type(t);
    await sleep(3000); await page.fill('#line', 'жур'); await pic('04-command'); await type('нырнуть'); await pic('05-warning');
    for (const t of ['вернуться', 'люку', '0440']) await type(t);
    assert.equal(await h(), 'Код принят'); await key('Карта'); await pic('06-map'); await key('Карта');
  });
  await step('F11 и возврат, свёртывание', async () => {
    const size = () => page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]), a = await size();
    await page.locator('#line').focus(); await page.keyboard.press('F11'); await sleep(900); const b = await size(); desktop('07-fullscreen'); assert(b[1] > a[1], a + ' → ' + b);
    await page.keyboard.press('F11'); await sleep(900); assert.deepEqual(await size(), a);
    ps("$p=(Get-Process TerminalQuest)[0]; $s=Add-Type -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool ShowWindow(IntPtr h,int n);' -Name W -PassThru; $s::ShowWindow($p.MainWindowHandle,6); Start-Sleep 1; $s::ShowWindow($p.MainWindowHandle,9)");
    await sleep(500); assert.equal(await h(), 'Код принят'); return a.join('×') + ' → ' + b.join('×');
  });
  await step('Вторая копия не открывается', () => { const r = spawnSync(exe, [], { timeout: 15000 }); assert.equal(r.status, 0); assert.equal(ps('(Get-Process TerminalQuest | Measure-Object).Count'), '1'); });
  await step('Память и процессор в покое', async () => {
    const m = () => JSON.parse(ps("$a=Get-CimInstance Win32_Process; $r=($a | Where-Object Name -eq 'TerminalQuest.exe')[0].ProcessId; $ids=@($r); do { $n=$ids.Count; $ids=@($ids + ($a | Where-Object { $ids -contains $_.ParentProcessId } | ForEach-Object ProcessId) | Select-Object -Unique) } while ($ids.Count -gt $n); $p=Get-Process -Id $ids -ErrorAction SilentlyContinue; @{mb=[int](($p | Measure-Object PrivateMemorySize64 -Sum).Sum/1MB); cpu=($p | Measure-Object CPU -Sum).Sum; n=$p.Count} | ConvertTo-Json"));
    const a = m(); await sleep(10000); const b = m(); return `${b.mb} МБ в ${b.n} процессах, процессор ${((b.cpu - a.cpu) * 10).toFixed(1)} % одного ядра`;
  });
  await step('Убитый процесс не теряет прохождение', async () => {
    ps('Stop-Process -Name TerminalQuest -Force'); await closed(); await sleep(1500); const ms = await start(exe);
    assert((await page.textContent('#view')).includes('Код принят')); await key('Продолжить'); assert.equal(await h(), 'Код принят'); return 'повторный запуск ' + ms + ' мс';
  });
  const home0 = () => page.evaluate(() => { while (appBack()); });
  await step('Мастерская и настройки', async () => { await home0(); await key('Мастерская'); await pic('08-workshop'); await key('Назад'); await key('Настройки'); await page.getByText('Оформление').click(); await sleep(200); await pic('09-settings'); await key('Назад'); });
  await step('Импорт и движок QSP', async () => {
    await page.setInputFiles('#file', { name: 'лес.qsps', mimeType: 'text/plain', buffer: Buffer.from('# start\nusehtml = 0\ngold = 5\n*pl "Монет: <<gold>>"\nact "Взять клад":\n  *pl "Готово"\nend\n--- start ---\n') });
    await page.getByText('Импортировано игр: 1').waitFor(); await page.locator('#modal').getByRole('button', { name: 'ОК' }).click(); await key('ИГРАТЬ');
    await page.getByText('Монет: 5').waitFor({ timeout: 15000 }); await type('клад'); await page.getByText('Готово').waitFor({ timeout: 5000 }); await home0();
  });
  await step('Каталог из интернета', async () => {
    await key('Каталог'); await page.locator('#view button.row').first().click();
    await page.waitForFunction(() => document.querySelectorAll('#view button.row').length > 2 || document.querySelector('#view .err'), null, { timeout: 45000 }); await pic('10-catalog');
    assert.equal(await page.locator('#view .err').count(), 0, await page.textContent('#view')); return 'игр в списке: ' + await page.locator('#view button.row').count();
  });
  await step('Чужие адреса и файлы закрыты', async () => {
    const r = await page.evaluate(async () => {
      const x = {}; for (const u of ['/%2e%2e%5cTerminalQuest.exe', '/..%5c..%5cTerminalQuest.exe', '/__dl/..%5c..%5cwindow.txt']) x[u] = await fetch(u).then(r => r.status, () => 'нет');
      location = 'https://example.com/'; await new Promise(r => setTimeout(r, 800)); x.host = location.host; return x;
    });
    assert.equal(r.host, 'app.terminalquest.example'); assert(Object.entries(r).every(([k, v]) => k === 'host' || v !== 200), JSON.stringify(r));
  });
  await step('«Выход» завершает процесс', async () => { await home0(); await key('Выход'); await closed(); });
  await step('20 запусков подряд', async () => { const t = []; for (let i = 0; i < 20; i++) { t.push(await start(exe)); await key('Выход'); await closed(); await sleep(300); } t.sort((a, b) => a - b); return 'медиана ' + t[10] + ' мс, худший ' + t[19] + ' мс'; });
  await step('Установка в выбранную папку не трогает чужое', () => {
    const to = path.join(process.env.TEMP, 'Игры TQ'); fs.mkdirSync(path.join(to, 'www'), { recursive: true }); fs.writeFileSync(path.join(to, 'www', 'чужое.txt'), '1');
    const r = spawnSync(setup, ['/S', '/D=' + to], { timeout: 120000, windowsVerbatimArguments: true }); assert.equal(r.status, 0); assert(fs.existsSync(path.join(to, 'TerminalQuest.exe'))); assert(fs.existsSync(path.join(to, 'www', 'чужое.txt')));
    spawnSync(setup, ['/S', '/D=' + home], { windowsVerbatimArguments: true, timeout: 120000 });
  });
  await step('Переносная версия хранит данные рядом', async () => {
    const to = path.join(process.env.TEMP, 'tq-portable'); const un = spawnSync('tar', ['-xf', find(/Portable/), '-C', (fs.mkdirSync(to, { recursive: true }), to)], { encoding: 'utf8' }); assert.equal(un.status, 0, un.stderr); await start(path.join(to, 'TerminalQuest.exe'));
    assert((await page.textContent('#actions')).includes('Начать кампанию')); await key('Выход'); await closed(); assert(fs.existsSync(path.join(to, 'data', 'web')));
  });
  await step('Удаление оставляет сохранения', async () => { spawnSync(path.join(home, 'uninstall.exe'), ['/S'], { timeout: 60000 }); for (let i = 0; i < 40 && fs.existsSync(exe); i++) await sleep(500); assert(!fs.existsSync(exe)); assert(fs.existsSync(path.join(data, 'web'))); });
  const log = path.join(data, 'errors.log'); if (fs.existsSync(log)) fs.copyFileSync(log, path.join(out, 'errors.log'));
  const bad = results.filter(r => r.status !== 'PASS').length; console.log(`Итог: ${results.length - bad} из ${results.length}`); process.exit(bad ? 1 : 0);
})();
