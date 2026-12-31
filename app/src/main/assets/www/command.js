/* Командная строка игры: сопоставляет набранное с вариантами сцены. Ничего системного не запускает. */
(function (g) {
  'use strict';
  var STOP = { 'в': 1, 'во': 1, 'на': 1, 'и': 1, 'к': 1, 'ко': 1, 'с': 1, 'со': 1, 'из': 1, 'по': 1, 'за': 1, 'у': 1, 'о': 1, 'а': 1, 'я': 1, 'the': 1, 'a': 1, 'to': 1 };
  var SYSTEM = { help: ['помощь', 'справка', 'help', '?'], items: ['вещи', 'инвентарь'], map: ['карта'], log: ['журнал'], again: ['заново', 'сначала'], exit: ['выход', 'меню'], look: ['осмотреться', 'сцена'] };

  function norm(s) {
    return String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}?]+/gu, ' ').trim().slice(0, 200);
  }
  function words(s) { return norm(s).split(' ').filter(function (w) { return w && !STOP[w]; }); }
  // слова считаются одним, если отличаются только окончанием
  function same(a, b) {
    if (a === b) return true;
    var n = 0, m = Math.min(a.length, b.length);
    while (n < m && a[n] === b[n]) n++;
    return n >= 3 && (n === a.length || n >= Math.max(a.length, b.length) - 3);
  }
  function distance(a, b) {
    var p = [], i, j;
    for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) {
      var d = p[0]; p[0] = i;
      for (j = 1; j <= b.length; j++) { var t = p[j]; p[j] = Math.min(p[j] + 1, p[j - 1] + 1, d + (a[i - 1] === b[j - 1] ? 0 : 1)); d = t; }
    }
    return p[b.length];
  }
  function system(q) {
    var keys = Object.keys(SYSTEM);
    for (var i = 0; i < keys.length; i++) if (SYSTEM[keys[i]].indexOf(q) >= 0) return keys[i];
    return '';
  }

  /* choices: [{ label, secret }]. Ответ: { run: номер } | { system } | { many: [номера] } | { none: true, hint } */
  function find(line, choices) {
    var q = norm(line), shown = choices.map(function (c, i) { return { c: c, i: i, n: norm(c.label) }; });
    if (!q) return String(line || '').trim() ? { none: true, hint: '' } : { empty: true };
    var hit = shown.filter(function (x) { return x.n === q; });
    // тайные варианты требуют точного набора и ничем себя не выдают
    if (hit.length === 1) return { run: hit[0].i };
    var open = shown.filter(function (x) { return !x.c.secret; });
    if (/^\d{1,2}$/.test(q)) { var k = +q - 1; return open[k] ? { run: open[k].i } : { none: true }; }
    var sys = system(q); if (sys) return { system: sys };
    var w = words(line);
    var good = w.length ? open.filter(function (x) { var l = x.n.split(' '); return w.every(function (a) { return l.some(function (b) { return same(a, b); }); }); }) : [];
    if (good.length === 1) return { run: good[0].i };
    if (good.length) return { many: good.map(function (x) { return x.i; }) };
    var best = null, top = 3;
    open.forEach(function (x) { x.n.split(' ').forEach(function (b) { if (b.length > 3) w.forEach(function (a) { var d = distance(a, b); if (d < top) { top = d; best = b; } }); }); });
    return { none: true, hint: best || '' };
  }
  // дополнение по Tab и подсказка рядом со строкой
  function complete(line, choices) {
    var q = norm(line); if (!q || /^\d+$/.test(q)) return '';
    var all = choices.filter(function (c) { return !c.secret; }).map(function (c) { return c.label; }).concat(['помощь', 'вещи', 'карта', 'журнал', 'заново', 'выход']);
    for (var i = 0; i < all.length; i++) if (norm(all[i]).indexOf(q) === 0 && norm(all[i]) !== q) return all[i].toLowerCase();
    return '';
  }
  g.Command = { norm: norm, find: find, complete: complete };
})(typeof window !== 'undefined' ? window : globalThis);
