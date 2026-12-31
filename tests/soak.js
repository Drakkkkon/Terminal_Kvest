// Длительный прогон: node tests/soak.js <минуты>. Виртуальный игрок ходит без пауз, раз в минуту меряется память после сборки мусора.
const { chromium } = require('playwright'), path = require('path'), www = path.join(__dirname, '../app/src/main/assets/www'), minutes = +process.argv[2] || 5;
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }), p = await c.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.route('https://app.test/**', r => r.fulfill({ path: path.join(www, new URL(r.request().url()).pathname) })); await p.goto('https://app.test/index.html'); await p.waitForTimeout(400);
  const cdp = await c.newCDPSession(p); await cdp.send('Performance.enable'); let steps = 0, worst = 0; const rows = [];
  const measure = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value])); return { heap: +(m.JSHeapUsedSize / 1e6).toFixed(1), nodes: m.Nodes, listeners: m.JSEventListeners }; };
  for (let m = 0; m <= minutes; m++) {
    const x = await measure(); rows.push({ minute: m, steps, ...x }); console.log(`мин ${m}: шагов ${steps}, память ${x.heap} МБ, узлов ${x.nodes}, обработчиков ${x.listeners}`); if (m === minutes) break;
    const end = Date.now() + 60000;
    while (Date.now() < end) { const r = await p.evaluate(() => { let n = 0, worst = 0; for (let i = 0; i < 60; i++) { const t = performance.now(); if (document.body.dataset.screen !== 'play') document.querySelector('.menu .pri').click(); else if (document.querySelector('.final')) document.querySelector('[data-key=again]').click(); else { const k = document.querySelectorAll('.choices button'), q = Math.random(); if (q < .05) document.querySelectorAll('.tools button')[Math.floor(Math.random() * 3)].click(); else if (q < .07) { while (appBack()); } else k[Math.floor(Math.random() * k.length)].click(); } n++; document.body.offsetHeight; worst = Math.max(worst, performance.now() - t); } return { n, worst }; }); steps += r.n; worst = Math.max(worst, r.worst); await p.waitForTimeout(15); }
  }
  const a = rows[1], z = rows[rows.length - 1]; console.log(`ИТОГ: ${steps} шагов за ${minutes} мин, память ${a.heap} → ${z.heap} МБ, узлов ${a.nodes} → ${z.nodes}, самый долгий шаг ${worst.toFixed(0)} мс, ошибок ${errors.length}`);
  await b.close(); process.exit(errors.length || z.heap > a.heap * 1.5 + 5 ? 1 : 0);
})();
