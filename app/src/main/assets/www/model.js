/* Модель квеста: создание, проверка, очистка чужих данных */
(function (g) {
  'use strict';
  var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  var str = function (v, max) { return String(v == null ? '' : v).slice(0, max || 200000); };

  function scene(num, name, text) { return { id: uid(), num: num, name: name || 'Новая сцена', text: text || '', end: '', give: '', script: '', enemy: '', weakness: '', bg: '', who: '', choices: [] }; }
  function quest(name) {
    var s = scene(1, 'Начало', '');
    return { id: uid(), name: name || 'Новый квест', updated: Date.now(), start: s.id, scenes: [s], items: [], pictures: [], notes: [], original: '' };
  }

  // ширина и высота PNG или JPEG из самого файла; null, если это не они
  function imageSize(url) {
    var m = /^data:image\/(?:jpeg|png);base64,([A-Za-z0-9+\/]+=*)$/.exec(url), b;
    if (!m) return null;
    try { b = atob(m[1]); } catch (e) { return null; }
    var n = function (i) { return b.charCodeAt(i); };
    var u16 = function (i) { return n(i) * 256 + n(i + 1); };
    if (b.slice(0, 8) === '\x89PNG\r\n\x1a\n' && b.slice(12, 16) === 'IHDR') return { w: u16(16) * 65536 + u16(18), h: u16(20) * 65536 + u16(22) };
    if (n(0) !== 0xFF || n(1) !== 0xD8) return null;
    for (var i = 2; i + 9 < b.length;) {
      if (n(i) !== 0xFF) return null;
      var code = n(i + 1);
      if (code === 0xFF) { i++; continue; }
      if (code >= 0xC0 && code <= 0xCF && code !== 0xC4 && code !== 0xC8 && code !== 0xCC) return { w: u16(i + 7), h: u16(i + 5) };
      i += 2 + u16(i + 2);
    }
    return null;
  }
  function safePicture(url) {
    if (typeof url !== 'string' || url.length > 400000) return false;
    var s = imageSize(url);
    return !!s && s.w > 0 && s.h > 0 && s.w <= 1200 && s.h <= 1200;
  }

  var coord = function (v) { return typeof v === 'number' && isFinite(v) ? Math.max(-50000, Math.min(50000, Math.round(v))) : null; };

  // Любые данные извне (файл, облако) приводим к правильной форме
  function normalize(q) {
    if (!q || !Array.isArray(q.scenes) || !q.scenes.length) throw new Error('В файле нет сцен');
    var ids = new Map(), used = new Set();
    var scenes = q.scenes.map(function (s, i) {
      s = s || {};
      var id = /^[\w-]{1,40}$/.test(s.id) && !used.has(s.id) ? s.id : uid();
      used.add(id);
      ids.set(String(s.id), id);
      var out = { id: id, num: i + 1, name: str(s.name, 200) || 'Сцена ' + (i + 1), text: str(s.text), end: s.end === 'win' || s.end === 'lose' ? s.end : '', give: str(s.give, 500).trim(), script: str(s.script, 5000), enemy: str(s.enemy, 100).trim(), weakness: str(s.weakness, 300).trim(), choices: Array.isArray(s.choices) ? s.choices : [] };
      // место карточки на доске логики
      if (coord(s.x) != null && coord(s.y) != null) { out.x = coord(s.x); out.y = coord(s.y); }
      return out;
    });
    scenes.forEach(function (s) {
      s.choices = s.choices.map(function (c) { c = c || {}; return { text: str(c.text, 500), to: ids.get(String(c.to)) || '', need: str(c.need, 500).trim(), if: str(c.if, 500).trim(), script: str(c.script, 5000), flee: !!c.flee, secret: !!c.secret }; });
    });
    var pictures = [], have = new Set();
    (Array.isArray(q.pictures) ? q.pictures : []).slice(0, 100).forEach(function (p) {
      p = p || {};
      // только встроенные картинки: никаких ссылок наружу из чужих файлов
      if (!/^[\w-]{1,40}$/.test(p.id) || have.has(p.id) || !safePicture(p.data)) return;
      have.add(p.id);
      pictures.push({ id: p.id, name: str(p.name, 100) || 'Картинка', style: p.style === 'green' ? 'green' : 'paper', data: p.data });
    });
    scenes.forEach(function (s, i) {
      var raw = q.scenes[i] || {};
      s.bg = have.has(raw.bg) ? raw.bg : ''; s.who = have.has(raw.who) ? raw.who : '';
    });
    var items = (Array.isArray(q.items) ? q.items : []).slice(0, 500).map(function (i) { i = i || {}; return { name: str(i.name, 100), weapon: !!i.weapon, info: str(i.info, 1000) }; });
    var notes = [], noteIds = new Set();
    (Array.isArray(q.notes) ? q.notes : []).slice(0, 200).forEach(function (n) {
      n = n || {};
      var id = /^[\w-]{1,40}$/.test(n.id) && !noteIds.has(n.id) ? n.id : uid();
      noteIds.add(id);
      notes.push({ id: id, x: coord(n.x) || 0, y: coord(n.y) || 0, text: str(n.text, 1000) });
    });
    var original = /^(qsp|urq|ink|twine)$/.test(q.original) ? q.original : '';
    return {
      items: items,
      pictures: pictures,
      notes: notes,
      original: original,
      id: /^[\w-]{1,40}$/.test(q.id) && q.id !== '__proto__' ? q.id : uid(),
      name: str(q.name, 200) || 'Квест без названия',
      updated: Number(q.updated) || 0,
      start: ids.get(String(q.start)) || scenes[0].id,
      scenes: scenes
    };
  }

  function check(q) {
    var S = g.Script, out = [], byId = {}, seen = {}, queue = [q.start];
    q.scenes.forEach(function (s) { byId[s.id] = s; });
    var n = function (s) { return pad(s.num); };
    var scripts = function (s) { return [s.script].concat(s.choices.map(function (c) { return c.script; })); };
    var does = function (src, ops) { return S.commands(src).some(function (c) { return ops.indexOf(c.op) >= 0; }); };
    while (queue.length) {
      var id = queue.pop(), s = byId[id];
      if (!s || seen[id]) continue;
      seen[id] = 1;
      if (!s.end) s.choices.forEach(function (c) { queue.push(c.to); });
      scripts(s).forEach(function (src) { S.commands(src).forEach(function (c) { if (c.op === 'goto' && q.scenes[c.num - 1]) queue.push(q.scenes[c.num - 1].id); }); });
    }
    var items = {};
    q.scenes.forEach(function (s) {
      S.list(s.give).forEach(function (i) { items[S.low(i)] = 1; });
      scripts(s).forEach(function (src) { S.commands(src).forEach(function (c) { if (c.op === 'give') c.items.forEach(function (i) { items[S.low(i)] = 1; }); }); });
    });
    var endsByScript = false;
    q.scenes.forEach(function (s) {
      var jumps = does(s.script, ['goto', 'end']);
      if (!s.end && !s.choices.length && !jumps) out.push('Сцена ' + n(s) + ': тупик (нет выборов и это не концовка).');
      if (!s.end) s.choices.forEach(function (c) {
        if (c.to ? !byId[c.to] : !c.script.trim()) out.push('Сцена ' + n(s) + ': выход «' + (c.text || 'без текста') + '» ведёт в никуда.');
        S.list(c.need).forEach(function (i) { if (!items[S.low(i)]) out.push('Сцена ' + n(s) + ': нужен предмет «' + i + '», но его нигде не получить.'); });
        try { S.test(c.if, S.state()); } catch (e) { out.push('Сцена ' + n(s) + ', условие выбора: ' + e.message); }
      });
      scripts(s).forEach(function (src) {
        S.problems(src, q.scenes.length).forEach(function (p) { out.push('Сцена ' + n(s) + ', скрипт, ' + p); });
        if (seen[s.id] && does(src, ['end'])) endsByScript = true;
      });
      if (s.enemy) {
        var weapons = (q.items || []).filter(function (i) { return i.weapon; }).map(function (i) { return S.low(i.name); });
        var works = S.list(s.weakness).map(S.low).filter(function (w) { return w !== 'руки'; });
        var ok = S.list(s.weakness).map(S.low).indexOf('руки') >= 0 || (works.length ? works.some(function (w) { return weapons.indexOf(w) >= 0 && items[w]; }) : weapons.some(function (w) { return items[w]; }));
        if (!ok) out.push('Сцена ' + n(s) + ': врага «' + s.enemy + '» нечем победить (добавьте оружие в «Предметы» и дайте его игроку).');
      }
      if (!seen[s.id]) out.push('Сцена ' + n(s) + ': в неё нельзя попасть.');
    });
    if (!endsByScript && !q.scenes.some(function (s) { return s.end && seen[s.id]; })) out.push('Нет достижимой концовки.');
    return out;
  }
  function pad(n) { return ('00' + n).slice(-3); }
  function renumber(q) { q.scenes.forEach(function (s, i) { s.num = i + 1; }); }

  function sample() {
    var S = [
      ['a', 'Вход в пещеру', 'Ты стоишь у входа в пещеру. Из темноты тянет холодом. На камне нацарапано: «Не буди стража».', '', 'факел', [['Зажечь факел и войти', 'b'], ['Обойти скалу', 'c']]],
      ['b', 'Тёмный коридор', 'Факел выхватывает из темноты мокрые стены. Впереди слышен плеск воды, а справа кто-то храпит.', '', '', [['Идти на плеск', 'c'], ['Заглянуть туда, где храпят', 'd'], ['Бежать вперёд не глядя', 'e']]],
      ['c', 'Подземное озеро', 'Чёрная вода неподвижна. На берегу что-то блестит: это старый ключ.', '', 'ключ', [['Вернуться в коридор', 'b'], ['Переплыть озеро', 'e']]],
      ['d', 'Комната стража', 'Страж спит, привалившись к окованной двери.', '', '', [['Открыть дверь ключом', 'f', 'ключ'], ['Тихо уйти', 'b']]],
      ['e', 'Обвал', 'Своды дрожат, камни перекрывают путь. Приключение окончено.', 'lose', '', []],
      ['f', 'Сокровищница', 'Горы монет мерцают в свете факела. Ты победил!', 'win', '', []]
    ];
    return normalize({ id: 'sample', name: 'Подземелье', updated: 0, start: 'a', scenes: S.map(function (r) {
      return { id: r[0], name: r[1], text: r[2], end: r[3], give: r[4], choices: r[5].map(function (c) { return { text: c[0], to: c[1], need: c[2] || '' }; }) };
    }) });
  }
  function demo() {
    return normalize({ id: 'demo-fight', name: 'Логово гоблина', updated: 0, start: 'a',
      items: [{ name: 'меч', weapon: true, info: 'Старый, но острый.' }, { name: 'зелье', weapon: false, info: 'Пахнет мятой.' }],
      scenes: [
        { id: 'a', name: 'Лагерь', text: 'У тебя {монеты} монет. Тропа ведёт в пещеру.', script: 'если _был = 0: монеты = 5; _был = 1', choices: [
          { text: 'Купить меч за 3 монеты', to: '', if: 'монеты >= 3 и нет меч', script: 'монеты - 3\nдать меч\nсказать Меч твой.' },
          { text: 'Идти в пещеру', to: 'b' }] },
        { id: 'b', name: 'Логово', text: 'Гоблин скалит зубы и преграждает путь.', enemy: 'гоблин', weakness: 'меч', choices: [
          { text: 'Убежать назад', to: 'a', flee: true }, { text: 'Забрать сундук', to: 'c' }] },
        { id: 'c', name: 'Сундук', text: 'В сундуке золото. Ты победил!', end: 'win', script: 'монеты + 100' }
      ] });
  }
  g.Model = { imageSize: imageSize, demo: demo, uid: uid, scene: scene, quest: quest, normalize: normalize, check: check, pad: pad, renumber: renumber, sample: sample };
})(typeof window !== 'undefined' ? window : globalThis);
