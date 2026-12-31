/* Старые файлы Windows 0.2–0.4: .tqw (три квеста подряд) и .tqs (квест с прохождением). Это снимок структур C, числа по 4 байта. */
(function (g) {
  'use strict';
  var CHOICE = 196, SCENE = 1332, BOOK = 12088, SAVE = 12120;
  function book(b, at) {
    var v = new DataView(b.buffer, b.byteOffset, b.length);
    var str = function (p, n) { var e = p; while (e < p + n && b[e]) e++; return new TextDecoder('utf-8').decode(b.subarray(p, e)); };
    var n = v.getInt32(at + 96, true), scenes = [];
    if (n < 1 || n > 9) throw new Error('файл повреждён');
    for (var i = 0; i < n; i++) {
      var p = at + 100 + i * SCENE, end = v.getInt32(p + 736, true), k = v.getInt32(p + 740, true), choices = [];
      if (k < 0 || k > 3 || end < 0 || end > 2) throw new Error('файл повреждён');
      for (var j = 0; j < k; j++) { var c = p + 744 + j * CHOICE, to = v.getInt32(c + 192, true); if (to < 0 || to >= n) throw new Error('файл повреждён'); choices.push({ text: str(c, 192), to: 's' + to }); }
      scenes.push({ id: 's' + i, name: str(p, 96), text: str(p + 96, 640), end: end === 1 ? 'win' : end === 2 ? 'lose' : '', choices: choices });
    }
    return g.Model.normalize({ id: g.Model.uid(), name: str(at, 96) || 'Квест из Windows', updated: Date.now(), start: 's0', scenes: scenes });
  }
  // null, если это не такой файл; иначе { quest, at }, где at — сцена, на которой остановились
  function open(name, bytes) {
    if (/\.tqw$/i.test(name) && bytes.length === BOOK * 3) return { quest: book(bytes, BOOK * 2), at: '' };
    if (/\.tqs$/i.test(name) && bytes.length === SAVE) {
      var q = book(bytes, 0), v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
      var scene = v.getInt32(BOOK, true), dead = v.getInt32(BOOK + 12, true), won = v.getInt32(BOOK + 16, true), started = v.getInt32(BOOK + 28, true);
      return { quest: q, at: started && !dead && !won && q.scenes[scene] && !q.scenes[scene].end ? q.scenes[scene].id : '', key: v.getInt32(BOOK + 4, true) === 1, sword: v.getInt32(BOOK + 8, true) === 1 };
    }
    if (/\.tq[sw]$/i.test(name)) throw new Error('это не сохранение Terminal Quest 0.2–0.4 или файл повреждён');
    return null;
  }
  g.WinSave = { open: open };
})(typeof window !== 'undefined' ? window : globalThis);
