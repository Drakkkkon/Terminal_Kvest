// Полный перебор встроенных историй на настоящем движке скриптов: достижимость сцен, концовок, отсутствие тупиков
const path = require('path'), assert = require('assert'), www = path.join(__dirname, '../app/src/main/assets/www');
for (const f of ['script', 'model', 'builtin', 'campaign', 'shorts']) require(`${www}/${f}.js`);
const S = globalThis.Script, M = globalThis.Model;
// правила те же, что в app.js: вход в сцену, условия выборов, переходы из скриптов
function enter(q, g, id, depth) {
  assert(depth < 31, 'зациклены переходы'); const s = q.scenes.find(x => x.id === id); assert(s, 'нет сцены ' + id); g.at = id;
  S.list(s.give).forEach(i => S.give(g, i));
  const r = S.run(s.script, g); assert.deepEqual(r.errors, [], s.name + ': ' + r.errors);
  if (r.end) g.over = r.end; else if (r.goto) enter(q, g, q.scenes[r.goto - 1].id, depth + 1); else if (s.end) g.over = s.end;
}
const clone = g => ({ at: g.at, over: '', items: [...g.items], vars: Object.assign(Object.create(null), g.vars), killed: Object.create(null), dead: Object.create(null) });
const key = g => g.at + '|' + [...g.items].sort() + '|' + JSON.stringify(Object.entries(g.vars).sort());
for (const q of globalThis.Builtin.all()) {
  assert.deepEqual(M.check(q), [], q.name);
  const g = Object.assign(S.state(), { at: '', over: '' }); enter(q, g, q.start, 0);
  const seen = new Map([[key(g), null]]), back = new Map(), queue = [g], scenes = new Set([g.at]), ends = {}; let n = 0; const good = new Set();
  while (queue.length) {
    const st = queue.shift(), k = key(st); n++;
    if (st.over) { const e = q.scenes.find(s => s.id === st.at); ends[(st.over === 'win' ? '+ ' : '- ') + e.name] = true; good.add(k); continue; }
    const s = q.scenes.find(x => x.id === st.at);
    const can = s.choices.filter(c => S.list(c.need).every(i => S.has(st, i)) && S.test(c.if, st));
    assert(can.some(c => !c.secret), q.name + ': тупик в «' + s.name + '» ' + k);
    for (const c of can) {
      const x = clone(st), r = S.run(c.script, x); assert.deepEqual(r.errors, []); if (r.end) x.over = r.end; else enter(q, x, r.goto ? q.scenes[r.goto - 1].id : c.to, 0);
      const kk = key(x); if (!back.has(kk)) back.set(kk, []); back.get(kk).push(k); scenes.add(x.at);
      if (!seen.has(kk)) { seen.set(kk, 1); queue.push(x); }
    }
    assert(n < 200000, 'слишком много состояний');
  }
  // из любого состояния можно дойти до какого-нибудь финала
  const alive = [...good]; while (alive.length) for (const p of back.get(alive.pop()) || []) if (!good.has(p)) { good.add(p); alive.push(p); }
  assert.equal(good.size, seen.size, q.name + ': есть состояния без выхода к финалу');
  assert.equal(scenes.size, q.scenes.length, q.name + ': не открыть ' + q.scenes.filter(s => !scenes.has(s.id)).map(s => s.name));
  assert.equal(Object.keys(ends).length, q.scenes.filter(s => s.end).length);
  console.log(`OK: «${q.name}», сцен ${q.scenes.length}, состояний ${n}, концовок ${Object.keys(ends).length}` + (q.id === 'campaign' ? '\n    ' + Object.keys(ends).join('\n    ') : ''));
}
