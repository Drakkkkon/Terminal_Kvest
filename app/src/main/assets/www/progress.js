/* Прогресс прохождения: запись с контрольной суммой и прошлой копией. Хранилище передаётся снаружи (localStorage или подделка в тестах). */
(function (g) {
  'use strict';
  var FORMAT = 1;
  var key = function (id) { return 'tk.run.' + id; };
  var plain = function (o) { return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; };

  // FNV-1a: ловит обрыв записи и случайную порчу, защитой от подделки не служит
  function sum(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16);
  }
  function pack(run) { var body = JSON.stringify(run); return JSON.stringify({ v: FORMAT, sum: sum(body), body: body }); }
  function unpack(text) {
    try {
      var box = JSON.parse(text);
      if (!box || box.v !== FORMAT || typeof box.body !== 'string' || sum(box.body) !== box.sum) return null;
      return JSON.parse(box.body);
    } catch (e) { return null; }
  }

  // состояние приводится к правильной форме; если сцены больше нет в квесте, продолжать нечего
  function clean(run, q) {
    if (!run || !q.scenes.some(function (s) { return s.id === run.at; })) return null;
    var out = { at: run.at, over: '', items: [], say: [], vars: Object.create(null), killed: Object.create(null), dead: Object.create(null), seen: [], path: [], log: [], saved: Number(run.saved) || 0 };
    var strings = function (a, n, max) { return (Array.isArray(a) ? a : []).filter(function (x) { return typeof x === 'string'; }).slice(-n).map(function (x) { return x.slice(0, max); }); };
    out.items = strings(run.items, 1000, 500); out.say = strings(run.say, 50, 5000); out.seen = strings(run.seen, 5000, 40); out.path = strings(run.path, 200, 40); out.log = strings(run.log, 300, 5000);
    if (out.seen.indexOf(out.at) < 0) out.seen.push(out.at);
    if (out.path[out.path.length - 1] !== out.at) out.path.push(out.at);
    Object.keys(plain(run.vars)).forEach(function (k) { if (typeof run.vars[k] === 'number' && isFinite(run.vars[k])) out.vars[k] = run.vars[k]; });
    ['killed', 'dead'].forEach(function (f) { Object.keys(plain(run[f])).forEach(function (k) { if (run[f][k]) out[f][k] = true; }); });
    return out;
  }

  // false, если места нет: прошлая запись при этом остаётся целой
  function save(store, id, run) {
    try {
      var old = store.getItem(key(id));
      if (old && unpack(old)) store.setItem(key(id) + '.bak', old);
      store.setItem(key(id), pack(run));
      return true;
    } catch (e) { return false; }
  }
  function load(store, q) {
    var names = [key(q.id), key(q.id) + '.bak'];
    for (var i = 0; i < names.length; i++) {
      var run = null;
      try { run = clean(unpack(store.getItem(names[i])), q); } catch (e) { /* хранилище недоступно */ }
      if (run) return run;
    }
    return null;
  }
  function clear(store, id) { try { store.removeItem(key(id)); store.removeItem(key(id) + '.bak'); } catch (e) { /* нечего удалять */ } }

  g.Progress = { FORMAT: FORMAT, key: key, pack: pack, unpack: unpack, clean: clean, save: save, load: load, clear: clear };
})(typeof window !== 'undefined' ? window : globalThis);
