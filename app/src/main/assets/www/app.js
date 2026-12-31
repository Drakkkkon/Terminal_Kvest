(function () {
  'use strict';
  // оболочка: Android или Windows; в обычном браузере её нет
  var Host = window.Android || window.Desktop || null;
  var VERSION = Host ? Host.version() : '1.6.0';
  var M = window.Model;
  var $ = function (id) { return document.getElementById(id); };

  var THEMES = {
    device: { n: 'Прибор', c: ['#0F3A3D', '#F4E7C6', '#FFF6DF', '#9CC0B6', '#4F8587', '#FFB79C', '#FFD28A', '#9FE0D6', '#FFA08C', '#17494C', '#F4E7C6'] },
    contrast: { n: 'Контрастная', c: ['#000000', '#FFFFFF', '#FFFFFF', '#D0D0D0', '#A0A0A0', '#FFD400', '#FFD400', '#7DE3FF', '#FF9E9E', '#000000', '#FFFFFF'] },
    cmd: { n: 'Консоль Windows', c: ['#0C0C0C', '#CCCCCC', '#F2F2F2', '#8A8A8A', '#767676', '#16C60C', '#F9F1A5', '#61D6D6', '#E74856', '#F2F2F2', '#0C0C0C'] },
    green: { n: 'Зелёный фосфор', c: ['#030A03', '#33FF66', '#B6FFC8', '#1FA847', '#1B7A35', '#7CFF9E', '#D4FF7A', '#6FFFD2', '#FF7A66', '#33FF66', '#030A03'] },
    amber: { n: 'Янтарь', c: ['#0D0800', '#FFB000', '#FFD98A', '#B87F00', '#8A6000', '#FFCC33', '#FFE08A', '#FFC266', '#FF6B4A', '#FFB000', '#0D0800'] },
    blue: { n: 'Синий экран', c: ['#0000AA', '#FFFFFF', '#FFFFFF', '#B4B4F0', '#8080D0', '#FFFF55', '#FFFF55', '#55FFFF', '#FF9C9C', '#AAAAAA', '#0000AA'] },
    ps: { n: 'PowerShell', c: ['#012456', '#EEEDF0', '#FFFFFF', '#9FB3D1', '#5B77A6', '#7CF07C', '#F5F58A', '#7FE0E0', '#FF9A9A', '#EEEDF0', '#012456'] },
    fog: { n: 'Туман', c: ['#2C313A', '#C3CAD5', '#DDE2EA', '#A3ADBC', '#5F6979', '#A9C4A2', '#D8CBA4', '#A5C3CF', '#D9A3A3', '#4A5261', '#E4E8EF'] },
    sand: { n: 'Песок', c: ['#E8E1D3', '#4F493E', '#37322A', '#6A6355', '#A79E8B', '#53663F', '#755B2C', '#3F6468', '#94463C', '#D6CCB8', '#463F33'] },
    light: { n: 'Светлая', c: ['#F2F2F2', '#1A1A1A', '#000000', '#555555', '#777777', '#0E6B0E', '#6B5200', '#00606B', '#B00020', '#0C0C0C', '#F2F2F2'] }
  };
  var VARS = ['bg', 'fg', 'hi', 'dim', 'line', 'accent', 'prompt', 'link', 'err', 'barbg', 'barfg'];
  var FONTS = { plex: ['Plex Mono', "'Plex',monospace"], fixed: ['Fixedsys', "'Fixedsys',monospace"], press: ['Press Start', "'PressStart',monospace"], pixelify: ['Pixelify', "'Pixelify',monospace"], handjet: ['Handjet', "'Handjet',monospace"], mono: ['Системный', 'monospace'] };
  var SIZES = { s: ['Мелкий', 14], m: ['Обычный', 16], l: ['Крупный', 19], xl: ['Огромный', 23] };
  var SPEEDS = { off: ['Сразу', 0], fast: ['Быстро', 140], slow: ['Медленно', 45] };
  var SOUNDS = { off: ['Выключен'], low: ['Тихо'], mid: ['Обычно'], high: ['Громко'] };
  var CASES = { light: ['Светлый'], dark: ['Тёмный'] };
  var STYLES = { normal: ['Обычный', 400, 'normal'], bold: ['Жирный', 700, 'normal'], italic: ['Курсив', 400, 'italic'] };

  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Не удалось сохранить: память заполнена'); } }

  var stored_ = load('tk.settings', {});
  // настройки из версий до 1.6: консольный вид был исходным, а не выбранным, поэтому он сменяется новым
  if (stored_.ui !== 2) { if (stored_.theme === 'cmd') delete stored_.theme; if (stored_.font === 'fixed') delete stored_.font; stored_.ui = 2; }
  var settings = Object.assign({ theme: 'device', font: 'plex', size: 'm', style: 'normal', scan: false, speed: 'fast', blink: true, sound: 'low', shell: 'light' }, stored_);
  var data = { quests: [], del: {} };
  var route = { name: 'main' }, game = null, syncText = '', syncTimer = null, syncing = null;

  function applySettings() {
    var root = document.documentElement, t = THEMES[settings.theme] || THEMES.device;
    VARS.forEach(function (v, i) { root.style.setProperty('--' + v, t.c[i]); });
    root.style.setProperty('--font', (FONTS[settings.font] || FONTS.plex)[1]);
    var px = (SIZES[settings.size] || SIZES.m)[1];
    root.style.fontSize = (settings.font === 'press' ? Math.round(px * 0.7) : px) + 'px';
    var s = STYLES[settings.style] || STYLES.normal;
    root.style.setProperty('--weight', s[1]); root.style.setProperty('--style', s[2]);
    document.body.classList.toggle('scan', !!settings.scan);
    document.body.classList.toggle('noblink', !settings.blink);
    document.body.classList.toggle('case-dark', settings.shell === 'dark');
    Sound.level(settings.sound);
    var shell = settings.shell === 'dark' ? '#23282A' : '#ABA695';
    if (Host) Host.colors(shell, shell, settings.shell !== 'dark', settings.shell !== 'dark');
  }


  // ---------- помощники DOM (текст всегда вставляется как текст) ----------
  function el(tag, props) {
    var e = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (k === 'class') e.className = v;
      else if (k.slice(0, 2) === 'on') e[k] = v;
      else if (k === 'value') e.value = v;
      else if (v !== false && v != null) e.setAttribute(k, v);
    });
    Array.prototype.slice.call(arguments, 2).flat(Infinity).forEach(function (c) { if (c != null && c !== false) e.append(c); });
    if (tag === 'select' && props && props.value != null) e.value = props.value;
    return e;
  }
  var div = function (cls) { return el.apply(null, ['div', { class: cls }].concat(Array.prototype.slice.call(arguments, 1))); };
  var grow = function () { return div('grow'); };
  var btn = function (text, fn, cls) { return el('button', { type: 'button', class: cls || '', onclick: fn }, text); };
  var field = function (label, input) { return el('label', {}, el('span', {}, label), input); };
  var prompt_ = function (path, cmd) { return div('prompt', path + '> ' + (cmd || ''), cmd ? null : el('span', { class: 'cursor' }, '█')); };

  var toastTimer;
  function toast(t) {
    var old = $('toast'); if (old) old.remove();
    var e = el('div', { id: 'toast', role: 'status' }, t);
    document.body.append(e); clearTimeout(toastTimer); toastTimer = setTimeout(function () { e.remove(); }, 2800);
  }
  var afterModal = null;
  function closeModal() {
    $('modal').hidden = true; $('modal').textContent = ''; delete $('modal').dataset.locked;
    var f = afterModal; afterModal = null; if (f) f();
  }
  function modal() {
    var m = $('modal'); m.textContent = ''; delete m.dataset.locked;
    m.append(div.apply(null, ['win'].concat(Array.prototype.slice.call(arguments)))); m.hidden = false;
  }
  function ask(text, yes, fn) { modal(div('pre', text), btn(yes, function () { closeModal(); fn(); }, 'pri'), btn('Отмена', closeModal)); }
  function askText(title, value, fn) {
    var i = el('input', { value: value, maxlength: 200 });
    var ok = function () { var v = i.value.trim(); if (v) { closeModal(); fn(v); } };
    i.onkeydown = function (e) { if (e.key === 'Enter') ok(); };
    modal(field(title, i), btn('ОК', ok, 'pri'), btn('Отмена', closeModal)); i.focus();
  }

  // ---------- данные ----------
  var db = null, saveTimer = null, saving = false;
  function openDb() {
    return new Promise(function (res) {
      try {
        var r = indexedDB.open('terminalkvest', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
        r.onsuccess = function () { db = r.result; var g = db.transaction('kv').objectStore('kv').get('data'); g.onsuccess = function () { res(g.result || null); }; g.onerror = function () { res(null); }; };
        r.onerror = function () { res(null); };
      } catch (e) { res(null); }
    });
  }
  function flush() {
    clearTimeout(saveTimer); saveTimer = null;
    if (!db) return save('tk.data', data);
    var t = db.transaction('kv', 'readwrite');
    t.objectStore('kv').put(data, 'data');
    t.oncomplete = function () { localStorage.removeItem('tk.data'); };
    t.onabort = function () { toast('Не удалось сохранить: память заполнена'); };
  }
  function persist() { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 250); }
  // оригиналы импортированных игр лежат отдельно и в облако не отправляются
  function putOriginal(id, value) {
    if (!db) return;
    var store = db.transaction('kv', 'readwrite').objectStore('kv');
    if (value) store.put(value, 'orig:' + id); else { store.delete('orig:' + id); store.delete('run:' + id); markLive(id, 0); }
  }
  // прохождение игры на родном движке; в localStorage только отметка для меню
  function markLive(id, t) { var all = load('tk.live', {}); if (t) all[id] = t; else delete all[id]; save('tk.live', all); }
  function putLive(id, value) {
    if (!db) return;
    var t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(value, 'run:' + id); t.oncomplete = function () { markLive(id, Date.now()); };
  }
  function getLive(id) {
    return new Promise(function (res) {
      if (!db || !load('tk.live', {})[id]) return res(null);
      var r = db.transaction('kv').objectStore('kv').get('run:' + id);
      r.onsuccess = function () { res(r.result || null); }; r.onerror = function () { res(null); };
    });
  }
  var liveTimer = null;
  function keepLive() {
    clearTimeout(liveTimer); var mine = live;
    liveTimer = setTimeout(function () { if (live !== mine || !mine.ready || mine.error) return; mine.engine.save().then(function (d) { if (d && live === mine) putLive(mine.q, d); }, function () {}); }, 300);
  }
  function getOriginal(id) {
    return new Promise(function (res) {
      if (!db) return res(null);
      var r = db.transaction('kv').objectStore('kv').get('orig:' + id);
      r.onsuccess = function () { res(r.result || null); }; r.onerror = function () { res(null); };
    });
  }
  document.addEventListener('visibilitychange', function () { if (saveTimer) flush(); });
  function touch(q) { q.updated = Date.now(); persist(); scheduleSync(); }
  function byId(id) { return data.quests.find(function (q) { return q.id === id; }) || Builtin.find(id); }
  function quest() { return byId(route.q); }
  function everything() { return Builtin.all().concat(data.quests); }

  function scheduleSync() { if (!Cloud.user()) return; clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, 3000); }
  function syncNow() {
    if (!Cloud.user()) return;
    if (syncing) return syncing.then(scheduleSync);
    setSync('Синхронизация…');
    syncing = Cloud.sync(function () { return data; }, function (merged) {
      var before = quest(), was = JSON.stringify(data.quests);
      // свои квесты остаются теми же объектами: их держит открытый редактор, иначе правки теряются
      data.quests = merged.quests; data.del = merged.del; persist();
      var changed = JSON.stringify(data.quests) !== was;
      if (/^(main|workshop|library|saves)$/.test(route.name)) { if (changed) render(); }
      // открытый квест заменён более свежим из облака (или удалён): перерисовать, чтобы правки шли в него
      else if (before && quest() !== before && route.name !== 'play' && route.name !== 'engine') { var top = $('view').scrollTop; render(); $('view').scrollTop = top; }
    }).then(function () { setSync('Синхронизировано в ' + new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })); },
      function (e) { setSync(e.message); }).then(function () { syncing = null; });
    return syncing;
  }
  function setSync(t) { syncText = t; var s = $('sync'); if (s) s.textContent = t; }

  function go(r) { finishText(); if (route.name !== r.name) panel = ''; route = r; closeModal(); render(); $('view').scrollTop = 0; }
  // keys — клавиши под экраном; choices — варианты ответа, с ними появляется командная строка
  function screen(title, body, keys, choices, info) {
    $('title').textContent = title; $('info').textContent = info || '';
    document.body.dataset.screen = route.name;
    $('view').classList.toggle('board', route.name === 'board');
    $('view').replaceChildren.apply($('view'), body.flat(Infinity).filter(Boolean));
    var tools = (keys || []).flat().filter(Boolean), rows = [];
    if (choices && choices.length) { var keysBox = div('choices', choices.filter(function (c) { return !c.secret; }).map(choiceKey)), n = keysBox.childNodes.length; keysBox.dataset.n = n; keysBox.style.setProperty('--n', n < 5 ? n : n < 7 ? 3 : 4); if (n) rows.push(keysBox); }
    if (tools.length) rows.push(tools[0].classList.contains('menu') ? tools[0] : div('tools', tools));
    $('actions').replaceChildren.apply($('actions'), rows);
    $('alarm').hidden = !alarm || !choices; $('alarm').lastChild.textContent = choices ? alarm : '';
    $('cmd').hidden = !choices; current = choices || [];
    if (!choices) { $('line').value = ''; document.body.classList.remove('typing'); } else match();
  }
  function choiceKey(c, i) {
    var b = el('button', { type: 'button', class: c.old ? 'old' : '', onclick: function () { Sound.play('key'); choose(c); } },
      el('span', { class: 'n', 'aria-hidden': 'true' }, String(i + 1)), el('span', { class: 't' }, c.label), c.note ? el('span', { class: 's' }, c.note) : null);
    c.node = b; return b;
  }

  // ---------- главное меню ----------
  function art(name, cls) { return el('div', { class: 'art ' + (cls || ''), 'aria-hidden': 'true', style: '--img:url(art/' + name + '.png)' }); }
  function runs() {
    var marks = load('tk.live', {});
    return everything().map(function (q) { return { q: q, run: q.original && marks[q.id] ? { live: true, saved: marks[q.id] } : Progress.load(localStorage, q) }; }).filter(function (x) { return x.run; })
      .sort(function (a, b) { return b.run.saved - a.run.saved; });
  }
  function when(t) {
    var d = new Date(t), now = new Date(), hm = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === now.toDateString() ? 'сегодня в ' + hm : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) + ', ' + hm;
  }
  function main() {
    var last = runs()[0];
    var menu = div('menu',
      last ? btn('Продолжить', function () { resume(last); }, 'pri') : btn('Начать кампанию', function () { startGame(Builtin.find('campaign')); }, 'pri'),
      btn('Новая игра', function () { go({ name: 'library' }); }),
      btn('Загрузить', function () { go({ name: 'saves' }); }),
      btn('Каталог', function () { go({ name: 'catalog' }); }),
      btn('Мастерская', function () { go({ name: 'workshop' }); }),
      btn('Настройки', function () { go({ name: 'settings' }); }),
      Host && Host.quit ? div('pair', btn('Об игре', function () { go({ name: 'about' }); }), btn('Выход', function () { Host.quit(); })) : btn('Об игре', function () { go({ name: 'about' }); }));
    screen('Terminal Quest', [
      div('hero', art('lake'),
        el('h2', { class: 'logo' }, 'Terminal', el('br'), 'Quest'),
        div('last', last ? [div('dim', 'Последняя игра'), div('', last.q.name + (last.run.live ? '' : ': «' + sceneById(last.q, last.run.at).name + '»')), div('', 'Сохранено ' + when(last.run.saved) + ' ', el('span', { class: 'cursor' }, '█'))]
            : [div('dim', 'Кампания «Двенадцатая смена»'), div('', 'Полярная станция ждёт смену. ', el('span', { class: 'cursor' }, '█'))]))
    ], [menu]);
  }
  function endings(q) {
    var all = q.scenes.filter(function (s) { return s.end; }).length, got = (load('tk.ends', {})[q.id] || []).filter(function (id) { return sceneById(q, id); }).length;
    return all && got ? 'концовок: ' + got + ' из ' + all : '';
  }
  function library() {
    var row = function (q) {
      var run = Progress.load(localStorage, q), info = [q.about || 'сцен: ' + q.scenes.length, run ? 'начато' : '', endings(q)].filter(Boolean).join(', ').replace('., ', '. ').replace(/\. ([а-я])/, function (a, c) { return '. ' + c.toUpperCase(); });
      return el('button', { type: 'button', class: 'row', onclick: function () { playQuest(q); } }, el('h3', {}, q.name), el('span', { class: 'dim' }, info));
    };
    screen('Новая игра', [
      div('stack col', row(Builtin.find('campaign'))),
      div('stack col', div('dim', 'Короткие истории'), Builtin.all().filter(function (q) { return q.id !== 'campaign'; }).map(row)),
      data.quests.length ? div('stack col', div('dim', 'Из мастерской и каталога'), data.quests.map(row)) : null
    ], [btn('Назад', function () { go({ name: 'main' }); }), btn('Каталог', function () { go({ name: 'catalog' }); }), btn('Открыть файл', importDialog)]);
  }
  function saves() {
    var list = runs();
    screen('Загрузить', [
      list.length ? div('stack col', list.map(function (x) {
        return el('button', { type: 'button', class: 'row', onclick: function () { resume(x); } }, el('h3', {}, x.q.name),
          x.run.live ? null : el('span', {}, sceneById(x.q, x.run.at).name), el('span', { class: 'dim' }, 'Сохранено ' + when(x.run.saved) + (x.run.live ? '' : ', открыто сцен: ' + x.run.seen.length + ' из ' + x.q.scenes.length)));
      })) : div('dim', 'Начатых игр пока нет. Игра сохраняется сама после каждого шага.'),
      div('dim col', 'Копия в файле хранит квесты и прохождения. Её можно открыть на другом телефоне или компьютере.')
    ], [btn('Назад', function () { go({ name: 'main' }); }), btn('Сохранить копию', exportAll), btn('Открыть копию', importDialog)]);
  }
  function exportAll() {
    var out = {}; runs().forEach(function (x) { if (!x.run.live) out[x.q.id] = x.run; });
    exportFile('Terminal Quest ' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify({ app: 'terminalkvest', copy: 1, quests: data.quests, runs: out, ends: load('tk.ends', {}) }));
  }
  // копия добавляется к тому, что есть: более новое не затирается
  function restoreAll(copy) {
    var quests = 0, games = 0;
    (Array.isArray(copy.quests) ? copy.quests : []).slice(0, 2000).forEach(function (raw) {
      var q; try { q = M.normalize(raw); } catch (e) { return; }
      if (Builtin.find(q.id)) return;
      var i = data.quests.findIndex(function (x) { return x.id === q.id; });
      if (i < 0) data.quests.push(q); else if (q.updated > data.quests[i].updated) data.quests[i] = q; else return;
      delete data.del[q.id]; quests++;
    });
    everything().forEach(function (q) {
      var run = copy.runs && Object.prototype.hasOwnProperty.call(copy.runs, q.id) ? Progress.clean(copy.runs[q.id], q) : null, old = Progress.load(localStorage, q);
      if (run && (!old || run.saved > old.saved) && Progress.save(localStorage, q.id, run)) games++;
    });
    var ends = load('tk.ends', {});
    Object.keys(copy.ends || {}).slice(0, 5000).forEach(function (id) { var q = byId(id); if (q && Array.isArray(copy.ends[id])) ends[id] = Array.from(new Set((ends[id] || []).concat(copy.ends[id].filter(function (x) { return typeof x === 'string' && sceneById(q, x); })))); });
    save('tk.ends', ends); persist(); scheduleSync(); go({ name: 'saves' });
    modal(el('h3', {}, 'Копия открыта'), div('', 'Добавлено или обновлено квестов: ' + quests + ', прохождений: ' + games + '.'), btn('Готово', closeModal, 'pri'));
  }
  function about() {
    screen('Об игре', [
      div('stack col', el('h2', {}, 'Terminal Quest'), div('', 'Версия ' + VERSION), div('', 'Текстовые квесты с командной строкой, каталогом и мастерской для своих историй.'),
        div('dim', 'Команды набираются только внутри игры. На устройстве они ничего не запускают.'), window.OLD_WEBVIEW ? div('box err', OLD_WEBVIEW) : null),
      div('stack col', el('h3', {}, 'Сторонние части'),
        ['Шрифты IBM Plex Mono, Handjet, Pixelify Sans, Press Start 2P: SIL Open Font License', 'Шрифт Fixedsys Excelsior: общественное достояние', 'Движок QSP и конвертеры: MIT', 'inkjs: MIT', '7-Zip (7z-wasm): LGPL и условия unRAR', 'Картинки и звуки созданы для игры'].map(function (t) { return div('dim', t); }))
    ], [btn('Назад', function () { go({ name: 'main' }); })]);
  }

  // библиотека Windows 0.2–0.4 забирается один раз, сами файлы остаются на диске
  function takeOld(files) {
    files.forEach(function (f) {
      try {
        var raw = atob(f.data), bytes = new Uint8Array(raw.length); for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        var old = WinSave.open(f.name, bytes), own = { 'cave.tqs': 'sample', 'goblin.tqs': 'demo-fight' }[f.name.toLowerCase()];
        if (!old) return;
        if (own) {
          var q = byId(own), at = q && q.scenes[+old.at.slice(1)]; if (!old.at || !at || Progress.load(localStorage, q)) return;
          return Progress.save(localStorage, own, { at: at.id, items: own === 'sample' ? ['факел'].concat(old.key ? ['ключ'] : []) : old.sword ? ['меч'] : [], vars: own === 'sample' ? {} : { 'монеты': old.sword ? 2 : 5, '_был': 1 }, seen: [at.id], saved: Date.now() });
        }
        data.quests.push(old.quest); if (old.at) Progress.save(localStorage, old.quest.id, { at: old.at, seen: [old.at], saved: Date.now() });
      } catch (e) { /* нечитаемый файл остаётся на диске как был */ }
    });
    settings.oldWin = true; save('tk.settings', settings);
  }

  // ---------- мастерская ----------
  function workshop() {
    screen('Мастерская', [
      data.quests.length ? div('stack col', data.quests.map(function (q) {
        return el('button', { type: 'button', class: 'row', onclick: function () { go({ name: 'scenes', q: q.id }); } }, el('h3', {}, q.name),
          el('span', { class: 'dim' }, 'сцен: ' + q.scenes.length + (q.updated ? ', изменён ' + new Date(q.updated).toLocaleDateString('ru-RU') : ', пример')));
      })) : div('dim', 'Здесь появятся ваши квесты. Создайте первый или откройте файл.')
    ], [
      btn('Назад', function () { go({ name: 'main' }); }), btn('Открыть файл', importDialog),
      btn('Новый квест', function () {
        askText('Название квеста', '', function (name) { var q = M.quest(name); data.quests.unshift(q); touch(q); go({ name: 'scenes', q: q.id }); });
      }, 'pri')
    ]);
  }

  function importDialog() {
    modal(el('h3', {}, 'Открыть файл'),
      div('pre', 'Terminal Quest: .json, старые .tqs и .tqw\nTwine: .html, .twee, .tw\nInk: .ink\nURQ: .qst\nQSP: .qsp, .qsps\nАрхивы: .zip, .rar, .7z, .qsz\nChoiceScript: .txt\nТекст: .txt, .md'),
      div('dim', 'Переносятся сцены, тексты и переходы. Скрипты и переменные других движков не выполняются.'),
      div('dim pre', 'Обычный текст:\n# Название сцены\nТекст сцены\n> Выбор -> Другая сцена'),
      btn('ВЫБРАТЬ ФАЙЛ', function () { closeModal(); $('file').value = ''; $('file').click(); }, 'pri'),
      btn('Отмена', closeModal));
  }
  $('file').onchange = function () {
    var f = this.files[0]; if (!f) return;
    // размер проверяется до чтения файла в память
    var big = Importers.tooLarge(f.size);
    if (big) return modal(div('err', 'Не удалось импортировать: ' + big), btn('ОК', closeModal));
    f.arrayBuffer().then(function (buf) { importBytes(f.name, new Uint8Array(buf)); });
  };
  function importBytes(name, bytes) {
    try {
      if (/\.json$/i.test(name)) { var copy = JSON.parse(new TextDecoder().decode(bytes)); if (copy && copy.copy === 1) return restoreAll(copy); }
      var old = WinSave.open(name, bytes);
      if (old) {
        data.quests.unshift(old.quest); persist(); scheduleSync();
        if (old.at) Progress.save(localStorage, old.quest.id, { at: old.at, seen: [old.at], saved: Date.now() });
        go({ name: 'scenes', q: old.quest.id });
        return modal(el('h3', {}, 'Квест из Windows открыт'), div('', old.at ? 'Прохождение тоже перенесено: «ИГРАТЬ» предложит продолжить.' : 'Квест добавлен в мастерскую.'), btn('Готово', closeModal, 'pri'));
      }
    } catch (e) { if (/\.tq[sw]$/i.test(name)) return modal(div('err', 'Не удалось открыть: ' + e.message), btn('ОК', closeModal)); }
    modal(div('', 'Распаковываю и импортирую «' + name + '»…'));
    // даём окну отрисоваться до тяжёлой распаковки
    setTimeout(function () {
      Importers.open(name, bytes).then(function (r) {
        var warnings = new Set();
        r.games.forEach(function (g, i) {
          var q = g.quest; q.id = M.uid(); q.updated = Date.now() - i;
          data.quests.splice(i, 0, q); if (g.original) putOriginal(q.id, g.original); g.warnings.forEach(function (w) { warnings.add(w); });
        });
        persist(); scheduleSync();
        go(r.games.length === 1 ? { name: 'scenes', q: r.games[0].quest.id } : { name: 'workshop' });
        modal(el('h3', {}, 'Импортировано игр: ' + r.games.length),
          r.games.map(function (g) { return div('', '«' + g.quest.name + '» · ' + g.format + ', сцен: ' + g.quest.scenes.length); }),
          warnings.size ? div('box err', Array.from(warnings).map(function (w) { return div('', w); })) : null,
          r.errors.length ? div('box dim', el('div', {}, 'Не открылись:'), r.errors.slice(0, 8).map(function (w) { return div('', w); })) : null,
          btn('ОК', closeModal, 'pri'));
      }).catch(function (e) { modal(div('err', 'Не удалось импортировать: ' + e.message), btn('ОК', closeModal)); });
    }, 50);
  }

  // ---------- каталог: списки и скачивание внутри приложения ----------
  var waiting = {}, seq = 0;
  // скачивает через Android (без ограничений браузера); возвращает { bytes, name }
  function download(url) {
    if (!Host) return fetch(url).then(function (r) { if (!r.ok) throw new Error('сервер ответил ' + r.status); return r.arrayBuffer().then(function (b) { return { bytes: new Uint8Array(b), name: decodeURIComponent(r.url.split('?')[0].split('/').pop()) }; }); });
    return new Promise(function (res, rej) { var id = ++seq; waiting[id] = { res: res, rej: rej }; Host.download(id, url); });
  }
  window.appDownloaded = function (id, error, name) {
    var w = waiting[id]; if (!w) return; delete waiting[id];
    if (error) return w.rej(new Error(error));
    fetch('__dl/' + id).then(function (r) { return r.arrayBuffer(); }).then(function (b) { Host.release(id); w.res({ bytes: new Uint8Array(b), name: name }); }, w.rej);
  };
  var text = function (url) { return download(url).then(function (r) { return new TextDecoder().decode(r.bytes); }); };

  var sites = {};   // что уже загружено по каждому сайту
  function source() { return Catalog.sources.find(function (x) { return x.id === route.site; }); }
  function state(id) { return sites[id] = sites[id] || { page: 0, next: '', query: '', platform: null, items: [], more: false, loading: false, error: '', shown: 60, token: 0 }; }
  function catalog() {
    screen('Каталог', [
            div('dim', 'Игры скачиваются прямо здесь. Права на них принадлежат авторам.'), window.OLD_WEBVIEW ? div('box err', OLD_WEBVIEW) : null,
      grow(),
      [['ru', 'На русском'], ['en', 'На английском']].map(function (grp) {
        return div('stack col', div('dim', grp[1]), Catalog.sources.filter(function (x) { return x.group === grp[0]; }).map(function (x) {
          return el('button', { type: 'button', class: 'row', onclick: function () { go({ name: 'site', site: x.id }); if (!state(x.id).items.length) loadList(x, false); } },
            el('h3', {}, x.name), el('span', { class: 'dim' }, x.about));
        }));
      })
    ], [btn('Назад', function () { go({ name: 'main' }); })]);
  }
  function loadList(src, more) {
    var st = state(src.id), token = ++st.token;
    if (more) st.page++; else { st.page = 0; st.next = ''; st.items = []; st.shown = 60; }
    st.loading = true; st.error = ''; redrawSite(src);
    var url = src.list(st);
    text(url).then(function (t) {
      if (token !== st.token) return;
      var r = src.parse(t, url, st);
      st.items = st.items.concat(r.items.filter(function (x) { return x.title && x.url; })); st.more = r.more; st.next = r.next || '';
    }).catch(function (e) { if (token === st.token) { st.error = 'Не удалось загрузить список: ' + e.message; if (more) st.page--; } })
      .then(function () { if (token !== st.token) return; st.loading = false; redrawSite(src); });
  }
  function redrawSite(src) { if (route.name === 'site' && route.site === src.id) { var top = $('view').scrollTop; render(); $('view').scrollTop = top; } }
  function site() {
    var src = source(), st = state(src.id);
    var q = st.query.toLowerCase();
    var items = src.local && q ? st.items.filter(function (x) { return (x.title + ' ' + (x.info || '')).toLowerCase().indexOf(q) >= 0; }) : st.items;
    var shown = items.slice(0, st.shown);
    var search = null;
    if (src.search) {
      var input = el('input', { type: 'search', value: st.query, placeholder: 'Поиск по названию', 'aria-label': 'Поиск по названию' });
      var run = function () { st.query = input.value.trim(); input.blur(); if (src.local) { st.shown = 60; redrawSite(src); } else loadList(src, false); };
      input.onkeydown = function (e) { if (e.key === 'Enter') run(); };
      search = div('line', input, btn('НАЙТИ', run));
    }
    screen(src.name, [
      grow(),
      div('stack', shown.map(function (x) {
        return el('button', { type: 'button', class: 'row', onclick: function () { gameDialog(src, x); } },
          el('span', {}, x.title), x.info ? el('span', { class: 'dim' }, x.info) : null);
      })),
      st.loading ? div('prompt', 'Загрузка…') : null,
      st.error ? div('err', st.error) : null,
      st.error ? btn('Повторить', function () { loadList(src, st.items.length > 0); }) : null,
      !st.loading && !st.error && !items.length ? div('dim', 'Ничего не найдено.') : null,
      !st.loading && (items.length > st.shown || st.more) ? btn('ПОКАЗАТЬ ЕЩЁ', function () { if (items.length > st.shown) { st.shown += 60; redrawSite(src); } else { st.shown += 100; loadList(src, true); } }, 'dash') : null,
      src.platforms ? div('line', src.platforms.map(function (p, i) {
        var on = (st.platform == null ? i === 0 : st.platform === p[1]);
        return btn(p[0], function () { st.platform = p[1]; loadList(src, false); }, on ? 'on' : '');
      })) : null,
      search
    ], [btn('Назад', function () { go({ name: 'catalog' }); })]);
  }
  function gameDialog(src, item) {
    var status = div('prompt', 'Ищу файлы…'), box = div('stack');
    var win = [el('h3', {}, item.title), item.info ? div('dim', item.info) : null, status, box, btn('Закрыть', closeModal)];
    modal.apply(null, win);
    var show = function (files) {
      if (!status.isConnected) return;
      status.textContent = files.length ? '' : 'Скачиваемого файла в подходящем формате у этой игры нет.';
      box.replaceChildren.apply(box, files.slice(0, 8).map(function (f) {
        return btn('⇓ ' + (f.label || 'Скачать'), function () {
          var wait = div('prompt', 'Скачиваю…'), cancelled = false;
          modal(el('h3', {}, item.title), wait, btn('Отмена', function () { cancelled = true; closeModal(); }));
          download(f.url).then(function (r) { if (!cancelled && wait.isConnected) importBytes(r.name || item.title, r.bytes); })
            .catch(function (e) { if (wait.isConnected) modal(div('err', 'Не удалось скачать: ' + e.message), btn('ОК', closeModal)); });
        }, 'pri');
      }));
    };
    if (src.direct) return show(src.direct(item));
    text(item.url).then(function (t) { show(src.files(t, item.url)); }).catch(function (e) { status.textContent = 'Ошибка: ' + e.message; });
  }

  // ---------- обновление приложения через облако ----------
  var UPDATE_URL = 'https://raw.githubusercontent.com/Drakkkkon/maymani/main/updates/' + (window.Desktop ? 'terminalquest-windows' : 'terminalkvest') + '.json';
  var updating = false;
  function checkUpdate(manual) {
    if (!Host) { if (manual) toast('Обновление работает только в приложении'); return; }
    if (manual) modal(div('prompt', 'Проверяю…'), btn('Отмена', closeModal));
    var waitWindow = manual ? $('modal').firstElementChild : null;
    var stillWaiting = function () { return manual ? waitWindow.isConnected && !$('modal').hidden : $('modal').hidden; };
    text(UPDATE_URL + '?t=' + Date.now()).then(function (t) {
      var info = JSON.parse(t);
      if (!stillWaiting()) return;
      if (info.versionCode > Host.versionCode()) return offerUpdate(info);
      if (manual) modal(div('', 'У вас последняя версия: ' + VERSION), btn('ОК', closeModal));
    }).catch(function (e) {
      if (manual && stillWaiting()) modal(div('err', 'Не удалось проверить: ' + e.message), btn('ОК', closeModal));
    });
  }
  function offerUpdate(info) {
    modal(el('h3', {}, 'Доступна версия ' + info.version), info.notes ? div('', String(info.notes)) : null,
      div('dim', 'Ваши квесты и настройки сохранятся.'),
      btn('ОБНОВИТЬ', function () {
        if (updating) return;
        updating = true; offered = info;
        modal(div('prompt', 'Скачиваю обновление…'), btn('Скрыть', closeModal));
        Host.update(String(info.url), String(info.sha256));
      }, 'pri'),
      btn('Позже', closeModal));
  }
  var offered = null;
  window.appUpdate = function (state, message) {
    updating = false;
    if (state === 'permission') {
      return modal(div('', 'Разрешите игре устанавливать обновления в открывшихся настройках, вернитесь и нажмите «Продолжить».'),
        btn('ПРОДОЛЖИТЬ', function () { offerUpdate(offered); }, 'pri'), btn('Позже', closeModal));
    }
    if (state === 'error') return modal(div('err', 'Не удалось обновить: ' + message), btn('ОК', closeModal));
    modal(div('', 'Подтвердите установку в окне системы.'), btn('Закрыть', closeModal));
  };

  // ---------- сцены ----------
  function scenes() {
    var q = quest(); if (!q) return go({ name: 'main' });
    var problems = M.check(q);
    var rows = q.scenes.map(function (s) {
      var info = [];
      if (s.id === q.start) info.push('СТАРТ');
      if (s.end) info.push('КОНЕЦ: ' + (s.end === 'win' ? 'победа' : 'поражение')); else info.push('выходов: ' + s.choices.length);
      if (s.give) info.push('даёт: ' + s.give);
      var cls = s.end === 'lose' ? 'err' : s.end === 'win' ? 'prompt' : s.id === q.start ? 'accent' : '';
      return el('button', { type: 'button', class: 'row', onclick: function () { go({ name: 'editor', q: q.id, s: s.id }); } },
        el('span', { class: cls }, el('span', { class: 'link' }, M.pad(s.num) + ' '), s.name),
        el('span', { class: 'dim' }, info.join(' · ')));
    });
    screen(q.name, [
            div('stack', rows),
      q.original ? div('accent', 'Импортированная игра ' + Engines.kinds[q.original] + ': «ИГРАТЬ» запускает оригинал со всеми скриптами. Правки в сценах видны в «МЕНЮ» → «Играть по сценам».') : null,
      btn('ПРЕДМЕТЫ И ОРУЖИЕ (' + q.items.length + ')', function () { go({ name: 'items', q: q.id }); }, 'dash'),
      btn('КАРТИНКИ (' + q.pictures.length + ')', function () { go({ name: 'pictures', q: q.id }); }, 'dash'),
      q.original ? null : problems.length ? div('box err', el('div', { class: 'err' }, 'ПРОВЕРКА:'), problems.slice(0, 12).map(function (p) { return div('err', p); }), problems.length > 12 ? div('err', 'и ещё ' + (problems.length - 12)) : null)
        : q.original ? null : div('accent', 'ПРОВЕРКА: ошибок нет.')
    ], [
      btn('Назад', function () { go({ name: 'workshop' }); }),
      btn('+ СЦЕНА', function () { var s = M.scene(q.scenes.length + 1); q.scenes.push(s); touch(q); go({ name: 'editor', q: q.id, s: s.id }); }),
      btn('ЛОГИКА', function () { go({ name: 'board', q: q.id }); }),
      btn('ИГРАТЬ', function () { playQuest(q, 'scenes'); }, 'pri'),
      btn('МЕНЮ', function () { questMenu(q); })
    ]);
  }
  function questMenu(q) {
    modal(el('h3', {}, q.name),
      q.original ? btn('Играть по сценам редактора', function () { closeModal(); openGame(q, 'scenes'); }) : null,
      btn('Переименовать', function () { askText('Название квеста', q.name, function (v) { q.name = v; touch(q); render(); }); }),
      btn('Экспорт в файл (.json)', function () { closeModal(); exportFile(q.name + '.json', JSON.stringify({ app: 'terminalkvest', quest: q }, null, 1)); }),
      btn('Экспорт в Twee (Twine)', function () { closeModal(); exportFile(q.name + '.twee', toTwee(q)); }),
      btn('Удалить квест', function () {
        ask('Удалить квест «' + q.name + '»? Вернуть его будет нельзя.', 'Удалить', function () {
          putOriginal(q.id, null); Progress.clear(localStorage, q.id); data.quests = data.quests.filter(function (x) { return x !== q; }); data.del[q.id] = Math.max(Date.now(), q.updated + 1); persist(); scheduleSync(); go({ name: 'workshop' });
        });
      }, 'danger'),
      btn('Закрыть', closeModal));
  }
  // В Twee переносятся только сцены, тексты и переходы: без скриптов, предметов и врагов
  function toTwee(q) {
    var names = {};
    q.scenes.forEach(function (s) { names[s.id] = M.pad(s.num) + ' ' + s.name.replace(/[\[\]{}|<>\\\n-]/g, ' '); });
    return ':: StoryTitle\n' + q.name + '\n\n:: StoryData\n' + JSON.stringify({ start: names[q.start] }) + '\n\n' + q.scenes.map(function (s) {
      return ':: ' + names[s.id] + '\n' + s.text.replace(/^::/gm, ' ::') + '\n' + (s.end ? '' : s.choices.filter(function (c) { return names[c.to]; }).map(function (c) {
        return '[[' + (c.text || 'Далее').replace(/[\[\]|<>]|->/g, ' ') + '->' + names[c.to] + ']]';
      }).join('\n'));
    }).join('\n\n') + '\n';
  }
  function exportFile(name, content) {
    name = name.replace(/[\\\/:*?"<>|]/g, '_');
    if (Host) return Host.saveFile(name, content);
    var a = el('a', { href: URL.createObjectURL(new Blob([content])), download: name }); a.click();
  }

  // ---------- редактор ----------
  var TEMPLATES = [['дать', 'дать меч'], ['забрать', 'забрать меч'], ['счётчик', 'золото + 1'], ['если', 'если есть меч: сказать Ты вооружён'], ['сказать', 'сказать Дверь скрипнула.'], ['перейти', 'перейти 1'], ['победа', 'победа'], ['смерть', 'смерть']];
  function scriptBox(label, obj, q) {
    var area = el('textarea', { value: obj.script, class: 'code', spellcheck: 'false', placeholder: 'По одной команде в строке', oninput: function () { obj.script = this.value; touch(q); } });
    var chips = div('chips', TEMPLATES.map(function (t) {
      return btn(t[0], function () { area.value = (area.value.replace(/\n+$/, '') + '\n' + t[1]).replace(/^\n/, ''); obj.script = area.value; touch(q); });
    }));
    return div('stack', field(label, area), chips);
  }
  function fold(title, open) {
    var d = el('details', { class: 'cat' }, el('summary', {}, title), div.apply(null, ['stack'].concat(Array.prototype.slice.call(arguments, 2))));
    d.open = !!open;
    return d;
  }
  function itemsScreen() {
    var q = quest(); if (!q) return go({ name: 'main' });
    var redraw = function () { var top = $('view').scrollTop; touch(q); render(); $('view').scrollTop = top; };
    screen('Предметы и оружие', [
      div('dim', 'Опишите вещи квеста. Чтобы игрок получил вещь, впишите её название в сцене в поле «Даёт» или командой «дать».'),
      grow(),
      q.items.map(function (it, i) {
        return div('box',
          field('НАЗВАНИЕ', el('input', { value: it.name, maxlength: 100, oninput: function () { it.name = this.value; touch(q); } })),
          field('ЧТО ЭТО', el('select', { value: it.weapon ? '1' : '', onchange: function () { it.weapon = !!this.value; touch(q); } },
            el('option', { value: '' }, 'Предмет'), el('option', { value: '1' }, 'Оружие'))),
          field('ОПИСАНИЕ', el('input', { value: it.info, maxlength: 1000, oninput: function () { it.info = this.value; touch(q); } })),
          btn('Убрать', function () { q.items.splice(i, 1); redraw(); }, 'danger'));
      }),
      btn('+ ПРЕДМЕТ', function () { q.items.push({ name: '', weapon: false, info: '' }); redraw(); }, 'dash'),
      btn('+ ОРУЖИЕ', function () { q.items.push({ name: '', weapon: true, info: '' }); redraw(); }, 'dash')
    ], [btn('Сцены', function () { go({ name: 'scenes', q: q.id }); })]);
  }

  // ---------- картинки ----------
  var SLOTS = { bg: ['МЕСТО (таверна, дорога…)', 'место'], who: ['ПЕРСОНАЖ', 'персонаж'] };
  var picTarget = null;
  function picture(q, id) { return id ? q.pictures.find(function (p) { return p.id === id; }) : null; }
  function viewWidth() { return Math.max(200, $('view').clientWidth - 32); }
  // куда вернуться и куда поставить новую картинку
  function target() { return { q: route.q, s: route.name === 'editor' ? route.s : '', slot: '' }; }
  function back(t) { return t.s ? { name: 'editor', q: t.q, s: t.s } : { name: 'pictures', q: t.q }; }
  function slotTarget(slot) { var t = target(); t.slot = slot || ''; return t; }
  function pickPhoto(slot) { picTarget = slotTarget(slot); $('pic').value = ''; $('pic').click(); }
  $('pic').onchange = function () {
    var f = this.files[0], t = picTarget; if (!f || !t) return;
    modal(div('prompt', 'Превращаю в точки…'));
    Pictures.fromFile(f).then(function (d) { newPicture(t, d); },
      function (e) { modal(div('err', e.message), btn('ОК', closeModal)); });
  };
  // окно «как назвать и в каком стиле», с живым примером
  function newPicture(t, dataUrl) {
    var style = settings.picStyle === 'green' ? 'green' : 'paper';
    var name = el('input', { maxlength: 100, placeholder: t.slot === 'who' ? 'Трактирщик' : 'Таверна', value: '' });
    var box = div('stack'), styles = div('line');
    var show = function () {
      box.replaceChildren(Pictures.view({ name: 'Пример', style: style, data: dataUrl }, Math.min(300, window.innerWidth - 64), window.innerHeight * 0.35));
      styles.replaceChildren.apply(styles, Object.keys(Pictures.STYLES).map(function (k) {
        var b = btn(Pictures.STYLES[k].n, function () { style = k; show(); }, style === k ? 'on' : '');
        b.setAttribute('aria-pressed', style === k); return b;
      }));
    };
    modal(el('h3', {}, 'Новая картинка'), box, styles, field('НАЗВАНИЕ', name),
      btn('СОХРАНИТЬ', function () {
        var q = data.quests.find(function (x) { return x.id === t.q; });
        if (!q) return closeModal();
        if (q.pictures.length >= 100) return toast('В квесте уже 100 картинок');
        var p = { id: M.uid(), name: name.value.trim() || (t.slot === 'who' ? 'Персонаж ' : 'Картинка ') + (q.pictures.length + 1), style: style, data: dataUrl };
        q.pictures.push(p);
        var s = q.scenes.find(function (x) { return x.id === t.s; });
        if (s && t.slot) s[t.slot] = p.id;
        settings.picStyle = style; save('tk.settings', settings);
        var fromTop = route.name === 'editor' ? $('view').scrollTop : 0;
        touch(q);
        var top = fromTop;
        go(back(t)); $('view').scrollTop = top; toast('Картинка сохранена в квесте');
      }, 'pri'),
      btn('Отмена', closeModal));
    show();
  }
  function pictureSlot(q, s, slot, redraw) {
    var p = picture(q, s[slot]);
    return div('box',
      field(SLOTS[slot][0], el('select', { value: s[slot], 'aria-label': 'Картинка: ' + SLOTS[slot][1], onchange: function () { s[slot] = this.value; redraw(); } },
        el('option', { value: '' }, '— без картинки —'), q.pictures.map(function (x) { return el('option', { value: x.id }, x.name); }))),
      p ? Pictures.view(p, viewWidth() - 40, 220) : null,
      btn('ИЗ ГАЛЕРЕИ', function () { pickPhoto(slot); }));
  }
  function sizeNote(q) {
    var n = JSON.stringify(q).length;
    if (!q.pictures.length) return null;
    return div(n > 500000 ? 'err' : 'dim', 'Размер квеста: ' + Math.round(n / 1000) + ' КБ.' +
      (n > 500000 ? ' Больше 500 КБ: изменения этого квеста в аккаунт не отправляются, там остаётся прежняя версия. Сделайте копию через «Экспорт в файл».' : ' До 500 КБ квест переносится через аккаунт.'));
  }
  function picturesScreen() {
    var q = quest(); if (!q) return go({ name: 'main' });
    var redraw = function () { var top = $('view').scrollTop; touch(q); render(); $('view').scrollTop = top; };
    var wide = viewWidth() - 40;
    screen('Картинки', [
      div('dim', 'Картинки хранятся внутри квеста. Поставить их в сцену можно в редакторе, в разделе «КАРТИНКИ».'),
      grow(),
      q.pictures.map(function (p, i) {
        var used = q.scenes.filter(function (s) { return s.bg === p.id || s.who === p.id; }).length;
        return div('box',
          Pictures.view(p, wide, 220),
          field('НАЗВАНИЕ', el('input', { value: p.name, maxlength: 100, oninput: function () { p.name = this.value; touch(q); } })),
          div('dim', used ? 'Стоит в сценах: ' + used : 'Пока не стоит ни в одной сцене'),
          div('line',
            btn('Стиль: ' + Pictures.STYLES[p.style].n, function () { p.style = p.style === 'paper' ? 'green' : 'paper'; redraw(); }),
            btn('Удалить', function () {
              ask('Удалить картинку «' + p.name + '»? Она пропадёт из всех сцен.', 'Удалить', function () {
                q.pictures.splice(i, 1);
                q.scenes.forEach(function (s) { if (s.bg === p.id) s.bg = ''; if (s.who === p.id) s.who = ''; });
                redraw();
              });
            }, 'danger')));
      }),
      sizeNote(q)
    ], [
      btn('Сцены', function () { go({ name: 'scenes', q: q.id }); }),
      btn('ИЗ ГАЛЕРЕИ', function () { pickPhoto(''); }, 'pri')
    ]);
  }

  // удаление сцены: номера в «перейти N» сдвигаются вместе со сценами
  function removeScene(q, s) {
    q.scenes = q.scenes.filter(function (x) { return x !== s; });
    q.scenes.forEach(function (x) {
      x.script = Script.renumber(x.script, s.num);
      x.choices.forEach(function (c) { if (c.to === s.id) c.to = ''; c.script = Script.renumber(c.script, s.num); });
    });
    if (q.start === s.id) q.start = q.scenes[0].id;
    M.renumber(q); touch(q);
  }

  // ---------- доска логики ----------
  var helpSeen = false;
  function boardScreen() {
    var q = quest(); if (!q) return go({ name: 'main' });
    var b = Board.view(q, {
      M: M, Script: Script, el: el, div: div, btn: btn, field: field, fold: fold, scriptBox: scriptBox,
      modal: modal, closeModal: closeModal, ask: ask, toast: toast, touch: touch, removeScene: removeScene,
      afterModal: function (f) { afterModal = f; },
      openEditor: function (id) { go({ name: 'editor', q: q.id, s: id }); },
      back: function () { go({ name: 'scenes', q: q.id }); },
      seenHelp: function () { return helpSeen || settings.boardHelp; },
      markHelp: function () { helpSeen = true; settings.boardHelp = true; save('tk.settings', settings); }
    });
    screen('Логика — ' + q.name, [b.node], b.actions);
  }

  function editor() {
    var q = quest(), s = q && q.scenes.find(function (x) { return x.id === route.s; });
    if (!s) return go({ name: 'scenes', q: route.q });
    var on = function (obj, key) { return function () { obj[key] = this.value; touch(q); }; };
    var redraw = function () { var top = $('view').scrollTop; touch(q); render(); $('view').scrollTop = top; };
    var options = function () {
      return [el('option', { value: '' }, '— не выбрано —')].concat(q.scenes.map(function (x) { return el('option', { value: x.id }, M.pad(x.num) + ' ' + x.name); }),
        el('option', { value: '+' }, '+ новая сцена'));
    };
    var choices = s.choices.map(function (c, i) {
      return div('box',
        field('ВЫБОР ' + (i + 1), el('input', { value: c.text, oninput: on(c, 'text'), placeholder: 'Что делает игрок' })),
        field('ВЕДЁТ В СЦЕНУ', el('select', { value: c.to, onchange: function () {
          if (this.value === '+') { var n = M.scene(q.scenes.length + 1); q.scenes.push(n); c.to = n.id; } else c.to = this.value;
          redraw();
        } }, options())),
        field('НУЖЕН ПРЕДМЕТ (необязательно)', el('input', { value: c.need, oninput: on(c, 'need') })),
        fold('УСЛОВИЕ И СКРИПТ', c.if || c.script || c.flee || c.secret,
          btn(c.secret ? 'Тайный вариант: игрок набирает его сам' : 'Обычный вариант: видна клавиша', function () { c.secret = !c.secret; redraw(); }),
          field('ПОКАЗЫВАТЬ, ЕСЛИ', el('input', { value: c.if, placeholder: 'золото >= 3 и нет меч', oninput: on(c, 'if') })),
          scriptBox('СКРИПТ ПРИ ВЫБОРЕ', c, q),
          s.enemy ? btn('Можно выбрать, пока враг жив: ' + (c.flee ? 'ДА' : 'НЕТ'), function () { c.flee = !c.flee; redraw(); }) : null),
        btn('Убрать выбор', function () { s.choices.splice(i, 1); redraw(); }, 'danger'));
    });
    screen('Редактор — сцена ' + M.pad(s.num), [
      field('НАЗВАНИЕ СЦЕНЫ', el('input', { value: s.name, maxlength: 200, oninput: on(s, 'name') })),
      field('ТЕКСТ', el('textarea', { value: s.text, oninput: on(s, 'text') })),
      fold('КАРТИНКИ', s.bg || s.who, pictureSlot(q, s, 'bg', redraw), pictureSlot(q, s, 'who', redraw)),
      field('ТИП СЦЕНЫ', el('select', { value: s.end, onchange: function () { s.end = this.value; redraw(); } },
        el('option', { value: '' }, 'Обычная'), el('option', { value: 'win' }, 'Конец: победа'), el('option', { value: 'lose' }, 'Конец: поражение'))),
      field('ДАЁТ ПРЕДМЕТЫ (через запятую)', el('input', { value: s.give, maxlength: 500, oninput: on(s, 'give') })),
      fold('ВРАГ', s.enemy,
        field('ИМЯ ВРАГА (пусто, если врага нет)', el('input', { value: s.enemy, maxlength: 100, oninput: on(s, 'enemy'), onchange: redraw })),
        field('ЧЕМ ПОБЕДИТЬ (через запятую)', el('input', { value: s.weakness, placeholder: 'пусто: любое оружие', oninput: on(s, 'weakness') })),
        div('dim', 'Жизнь одна: верное оружие убивает врага, неверное или пустые руки губят героя.')),
      fold('СКРИПТ СЦЕНЫ', s.script, scriptBox('ВЫПОЛНЯЕТСЯ ПРИ ВХОДЕ', s, q)),
      s.end ? null : [div('dim', 'ВЫБОРЫ ИГРОКА'), choices, btn('+ ДОБАВИТЬ ВЫБОР', function () { s.choices.push({ text: '', to: '', need: '', if: '', script: '', flee: false, secret: false }); redraw(); }, 'dash')],
      q.start === s.id ? div('accent', 'Это стартовая сцена.') : btn('Сделать стартовой', function () { q.start = s.id; redraw(); }),
      q.scenes.length > 1 ? btn('Удалить сцену', function () {
        ask('Удалить сцену «' + s.name + '»?', 'Удалить', function () { removeScene(q, s); go({ name: 'scenes', q: q.id }); });
      }, 'danger') : null
    ], [
      btn('Сцены', function () { go({ name: 'scenes', q: q.id }); }),
      btn('СОХРАНИТЬ', function () { go({ name: 'scenes', q: q.id }); toast('Сохранено'); }, 'pri')
    ]);
  }

  // ---------- прохождение ----------
  var panel = '', current = [], alarm = '', typed = '', past = [], pastAt = 0;
  function startGame(q, from) {
    game = Script.state(); game.at = ''; game.over = ''; game.say = []; game.seen = []; game.path = []; game.log = []; alarm = ''; panel = ''; typed = '';
    enter(q, q.start, 0); go({ name: 'play', q: q.id, from: from || '' });
  }
  function resume(x, from) { if (x.run.live) return playQuest(x.q, from, true); game = x.run; alarm = ''; panel = ''; typed = ''; go({ name: 'play', q: x.q.id, from: from || '' }); }
  // есть сохранённое прохождение: игрок сам решает, продолжить или начать заново
  function openGame(q, from) {
    var run = Progress.load(localStorage, q);
    if (!run) return startGame(q, from);
    modal(el('h3', {}, q.name), div('', 'Вы остановились здесь: «' + sceneById(q, run.at).name + '».'),
      btn('Продолжить', function () { resume({ q: q, run: run }, from); }, 'pri'),
      btn('Начать заново', function () { closeModal(); startGame(q, from); }), btn('Отмена', closeModal));
  }
  var saveFailed = false;
  function keepGame(q) {
    if (game.over) return Progress.clear(localStorage, q.id);
    game.saved = Date.now();
    var ok = Progress.save(localStorage, q.id, game);
    if (!ok && !saveFailed) toast('Прогресс не сохраняется: память заполнена');
    saveFailed = !ok;
  }
  function note(t) { game.log.push(t); if (game.log.length > 300) game.log = game.log.slice(-300); }

  // ---------- командная строка ----------
  function choose(c) { $('line').value = ''; alarm = ''; if (c.note !== undefined || c.label) typed = c.label; c.run(); }
  function match() {
    var v = $('line').value, r = v.trim() ? Command.find(v, current) : {}, tip = Command.complete(v, current);
    current.forEach(function (c, i) { if (c.node) c.node.classList.toggle('match', r.run === i || (r.many || []).indexOf(i) >= 0); });
    $('hint').hidden = !tip; $('hint').textContent = tip;
  }
  function warn(t) { alarm = t; Sound.play('error'); $('alarm').hidden = false; $('alarm').lastChild.textContent = t; match(); }
  var HELP = 'Наберите ответ своими словами или его номер. Ещё есть команды: вещи, карта, журнал, осмотреться, заново, выход. Клавиша Tab дополняет слово, стрелка вверх возвращает прошлый ввод.';
  function submit() {
    var v = $('line').value, r = Command.find(v, current);
    if (r.empty) return;
    past = past.filter(function (h) { return h !== v; }).concat(v).slice(-50); pastAt = 0;
    $('line').value = ''; Sound.play('key');
    if (r.run != null) return choose(current[r.run]);
    if (r.many) return warn('Подходит несколько ответов: ' + r.many.map(function (i) { return '«' + current[i].label + '»'; }).join(', ') + '.');
    if (r.system === 'help') { alarm = ''; panel = 'help'; return render(); }
    if (r.system === 'items' || r.system === 'map' || r.system === 'log') { if (route.name === 'play') { show(r.system); return; } return warn('В этой игре вещи и действия показаны на клавишах.'); }
    if (r.system === 'look') { panel = ''; alarm = ''; return render(); }
    if (r.system === 'again') { var again = document.querySelector('[data-key=again]'); return again && again.click(); }
    if (r.system === 'exit') return window.appBack();
    var word = v.trim().slice(0, 40);
    warn('«' + word + '» здесь не сработает.' + (r.hint ? ' Может быть, «' + r.hint + '»?' : current.some(function (c) { return !c.secret; }) ? ' Попробуйте слова с клавиш или «помощь».' : ''));
  }
  $('cmd').onsubmit = function (e) { e.preventDefault(); submit(); };
  $('line').oninput = match;
  $('line').onfocus = function () { document.body.classList.add('typing'); };
  $('line').onblur = function () { document.body.classList.remove('typing'); };
  $('hint').onclick = function () { $('line').value = this.textContent; match(); $('line').focus(); };
  $('line').onkeydown = function (e) {
    if (e.key === 'Tab' && !$('hint').hidden) { e.preventDefault(); this.value = $('hint').textContent; match(); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (!past.length) return; e.preventDefault();
      pastAt = Math.max(0, Math.min(past.length, pastAt + (e.key === 'ArrowUp' ? 1 : -1)));
      this.value = pastAt ? past[past.length - pastAt] : ''; match();
    }
  };
  // на компьютере можно сразу печатать, не целясь мышью в строку
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if ($('line').value) { $('line').value = ''; match(); } else window.appBack(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || !$('modal').hidden || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.nodeName)) return;
    if (!$('cmd').hidden && e.key.length === 1 && e.key !== ' ') { finishText(); $('line').focus(); }
    if (route.name === 'main' && e.key === 'Enter' && document.activeElement === document.body) { var b = document.querySelector('.menu .pri'); if (b) { e.preventDefault(); b.click(); } }
  });

  // ---------- появление текста ----------
  var typing = null, shownText = '';
  function finishText() { if (typing) { cancelAnimationFrame(typing.id); typing.a.textContent = typing.text; typing.b.textContent = ''; typing = null; } }
  function story(text, key) {
    var a = el('span', {}), b = el('span', { class: 'later', 'aria-hidden': 'true' }), box = div('story pre', a, b);
    var speed = (SPEEDS[settings.speed] || SPEEDS.fast)[1];
    if (!speed || key === shownText || matchMedia('(prefers-reduced-motion: reduce)').matches) { a.textContent = text; shownText = key; return box; }
    shownText = key; b.textContent = text; box.onclick = finishText;
    var t = typing = { id: 0, a: a, b: b, text: text }, start = 0;
    var step = function (now) {
      if (typing !== t) return;
      start = start || now; var n = Math.floor((now - start) * speed / 1000);
      if (n >= text.length) return finishText();
      a.textContent = text.slice(0, n); b.textContent = text.slice(n); t.id = requestAnimationFrame(step);
    };
    t.id = requestAnimationFrame(step);
    return box;
  }

  function sceneById(q, id) { return q.scenes.find(function (x) { return x.id === id; }); }
  function perform(q, src, depth) {
    var r = Script.run(src, game);
    game.say = game.say.concat(r.say, r.errors.map(function (e) { return 'Ошибка скрипта, ' + e; }));
    if (r.end) { game.over = r.end; return true; }
    if (r.goto) {
      var next = q.scenes[r.goto - 1];
      if (next) enter(q, next.id, depth + 1);
      return true;
    }
    return false;
  }
  function enter(q, id, depth) {
    var s = sceneById(q, id); if (!s) return;
    game.at = id;
    if (game.seen.indexOf(id) < 0) game.seen.push(id);
    game.path.push(id); if (game.path.length > 200) game.path = game.path.slice(-200);
    note(s.name);
    if (depth > 30) { game.say.push('Скрипты зациклили переходы.'); return; }
    Script.list(s.give).forEach(function (i) { if (!Script.has(game, i)) { game.say.push('Получено: ' + i + '.'); game.got = true; } Script.give(game, i); });
    if (!perform(q, s.script, depth) && s.end && !alive(s)) game.over = s.end;
  }
  function alive(s) { return !!s.enemy && !game.dead[s.id]; }
  function itemInfo(q, name) { return q.items.find(function (i) { return Script.low(i.name) === Script.low(name); }); }
  function attack(q, s, weapon) {
    var works = Script.list(s.weakness).map(Script.low);
    var hit = weapon ? (!works.length || works.indexOf(Script.low(weapon)) >= 0) : works.indexOf('руки') >= 0;
    game.say = [];
    if (hit) {
      game.dead[s.id] = true; game.killed[Script.low(s.enemy)] = true;
      game.say.push('Враг повержен: ' + s.enemy + '.');
      if (s.end) game.over = s.end;
    } else {
      game.say.push((weapon ? 'Оружие «' + weapon + '» не берёт врага' : 'Голыми руками не победить врага') + ' «' + s.enemy + '». Вы погибли.');
      game.over = 'lose';
    }
  }
  function show(name) { finishText(); panel = panel === name ? '' : name; alarm = ''; render(); $('view').scrollTop = name === 'log' ? $('view').scrollHeight : 0; }
  function leaveGame() { finishText(); go(route.from ? { name: route.from, q: route.q } : { name: 'main' }); }
  function play() {
    var q = quest(); if (!q || !game) return go({ name: 'main' });
    var s = sceneById(q, game.at) || sceneById(q, q.start), wide = window.innerWidth >= 900;
    var fight = !game.over && alive(s), choices = [];
    keepGame(q);
    if (game.over) {
      var ends = load('tk.ends', {}); ends[q.id] = ends[q.id] || [];
      if (s.end && ends[q.id].indexOf(s.id) < 0) { ends[q.id].push(s.id); save('tk.ends', ends); }
    }
    var move = function (label, fn) { return function () { finishText(); panel = ''; note('> ' + label); game.say = []; game.got = false; fn(); game.say.forEach(note); Sound.play(game.over || (game.got ? 'item' : 'scene')); render(); $('view').scrollTop = 0; }; };
    if (fight) {
      game.items.forEach(function (n) { var it = itemInfo(q, n); if (it && it.weapon) choices.push({ label: 'Атаковать: ' + n, note: '', run: move('Атаковать: ' + n, function () { attack(q, s, n); }) }); });
      choices.push({ label: 'Напасть без оружия', note: '', run: move('Напасть без оружия', function () { attack(q, s, ''); }) });
    }
    if (!game.over && !s.end) s.choices.forEach(function (c) {
      if (fight && !c.flee) return;
      if (!Script.list(c.need).every(function (i) { return Script.has(game, i); })) return;
      try { if (!Script.test(c.if, game)) return; } catch (e) { return; }
      var label = Script.fill(c.text || 'Далее', game), been = !!c.to && game.seen.indexOf(c.to) >= 0;
      choices.push({ label: label, secret: c.secret, to: c.to, old: been, note: c.to ? (been ? 'Уже были' : 'Новый путь') : '', run: function () {
        if (!sceneById(q, c.to) && !c.script.trim()) return toast('Этот выход никуда не ведёт');
        move(label, function () { if (!perform(q, c.script, 0) && sceneById(q, c.to)) enter(q, c.to, 0); })();
      } });
    });
    choices.sort(function (a, b) { return !!a.secret - !!b.secret; });
    var doors = choices.filter(function (c) { return !c.secret; }).map(function (c, i) { return { n: i + 1, to: c.to }; });
    var box = $('view'), room = box.clientWidth - (window.innerWidth >= 700 ? 80 : 40);
    var body = [], side = null, info = Object.keys(game.vars).filter(function (k) { return k[0] !== '_'; }).map(function (k) { return k + ': ' + game.vars[k]; }).join('   ');
    if (panel === 'map') {
      document.body.dataset.screen = 'play';
      body.push(div('mapbox', QuestMap.view(q, game, doors, 0, 0, true)), div('dim', 'Пунктиром показаны ходы, которые вы ещё не проверили.'));
    } else if (panel === 'items') {
      body.push(el('h2', {}, 'Вещи'), game.items.length ? div('stack col', game.items.map(function (n) { var it = itemInfo(q, n); return div('box', el('h3', {}, n[0].toUpperCase() + n.slice(1) + (it && it.weapon ? ' (оружие)' : '')), it && it.info ? div('dim', Script.fill(it.info, game)) : null); })) : div('dim', 'Карманы пусты.'));
    } else if (panel === 'log') {
      body.push(el('h2', {}, 'Журнал'), div('log', game.log.map(function (t, i, a) { var move = t.indexOf('> ') === 0; return div(move ? 'dim' : a[i - 1] && a[i - 1].indexOf('> ') === 0 || !i ? 'hi' : 'accent', t); })));
    } else if (panel === 'help') {
      body.push(el('h2', {}, 'Помощь'), div('story', HELP), s.choices.some(function (c) { return c.secret; }) ? div('accent', 'В этой сцене можно набрать кое-что, чего нет на клавишах.') : null);
    } else {
      var pics = [s.bg, s.who].map(function (id, i) { var p = picture(q, id); return p ? Pictures.view(p, wide ? room * .42 : room, window.innerHeight * (wide ? .34 : i ? .22 : .28)) : null; }).filter(Boolean);
      side = div('side', s.art ? art(s.art) : null, pics);
      var end = game.over && s.end;
      body.push(div('play', side, div('words',
        typed && wide ? div('past', '> ' + typed.toLowerCase()) : null,
        el('h2', {}, s.name), story(Script.fill(s.text, game), q.id + s.id + game.path.length),
        game.say.map(function (t) { return div('accent', t); }),
        fight ? el('div', { class: 'alarm' }, 'Враг: ' + s.enemy) : null,
        game.over ? div('final ' + game.over, el('h3', {}, game.over === 'win' ? 'Финал' : 'Игра окончена'), div('dim', 'Открыто сцен: ' + game.seen.length + ' из ' + q.scenes.length + (end ? ', ' + endings(q) : ''))) : null,
        !game.over && !choices.length ? div('err', 'Выходов нет.') : null)));
    }
    var tool = function (label, name) { return el('button', { type: 'button', class: panel === name ? 'on' : '', 'aria-pressed': String(panel === name), onclick: function () { Sound.play('key'); show(name); } }, label); };
    var again = el('button', { type: 'button', class: game.over ? 'pri' : 'spare', 'data-key': 'again', onclick: function () { if (game.over) return startGame(q, route.from); ask('Начать заново? Текущее прохождение будет стёрто.', 'Начать заново', function () { startGame(q, route.from); }); } }, 'Заново');
    screen(q.name, body, [tool('Вещи: ' + game.items.length, 'items'), tool('Карта', 'map'), tool('Журнал', 'log'), again, btn('Меню', leaveGame)], choices, info);
    if (panel === 'map') { var m = document.querySelector('.mapbox'), v = m.firstChild; m.scrollLeft = +v.dataset.x - m.clientWidth / 2; m.scrollTop = +v.dataset.y - m.clientHeight / 2; }
    else if (side) fitSide(q, side, doors, wide, choices.length);
  }
  // картинка и карта делят место, которое осталось от клавиш
  function fitSide(q, side, doors, wide, count) {
    var h = $('view').clientHeight - 38, pic = side.querySelector('.art'), own = side.querySelector('canvas');
    if (!wide) {
      var tall = h > 700 && window.innerWidth >= 600, words = side.nextSibling;
      if (pic) pic.style.height = Math.max(84, Math.min(tall ? 380 : 210, Math.round(h * (tall ? .36 : count > 3 ? .3 : .42)))) + 'px';
      // на маленьком экране с множеством ответов важнее текст
      if (pic && h < 210) side.hidden = true;
      var rest = h - side.offsetHeight - words.offsetHeight - 40;
      if (tall && rest > 200) side.parentNode.append(QuestMap.view(q, game, doors, side.clientWidth, Math.min(420, rest), false) || '');
      return;
    }
    if (pic) pic.style.height = Math.max(120, Math.min(340, Math.round(h < 330 ? h : h * .54))) + 'px';
    var left = h - (pic ? pic.offsetHeight + 14 : 0) - (own ? own.offsetHeight + 14 : 0);
    if (left > 110) side.append(QuestMap.view(q, game, doors, side.clientWidth, Math.min(460, left), false) || '');
  }

  // ---------- игра «как в оригинале» ----------
  var live = null;
  function playQuest(q, from, go_) {
    if (!q.original) return openGame(q, from);
    getOriginal(q.id).then(function (o) {
      if (!o) return modal(div('', 'Оригинала этой игры нет на этом устройстве. Импортируйте файл ещё раз или играйте по сценам.'),
        btn('Играть по сценам', function () { closeModal(); openGame(q, from); }, 'pri'), btn('Отмена', closeModal));
      if (o.kind === 'twine') {
        if (!Host) return toast('Игры Twine запускаются только в приложении');
        return Host.playHtml(q.id, new TextDecoder().decode(o.bytes));
      }
      if (go_ == null && load('tk.live', {})[q.id]) return modal(el('h3', {}, q.name), div('', 'Эта игра уже начата.'), btn('Продолжить', function () { closeModal(); playQuest(q, from, true); }, 'pri'), btn('Начать заново', function () { closeModal(); playQuest(q, from, false); }), btn('Отмена', closeModal));
      stopLive();
      var ui = {
        update: function () { if (live && live.ui === ui && route.name === 'engine') { var top = $('view').scrollTop; render(); $('view').scrollTop = top; } },
        msg: function (content, done) { locked(content, btn('ОК', function () { closeModal(); done(); }, 'pri')); },
        input: function (title, done) {
          var i = el('input', { maxlength: 1000 });
          var ok = function () { closeModal(); done(i.value); };
          i.onkeydown = function (e) { if (e.key === 'Enter') ok(); };
          locked(field(String(title || 'Введите'), i), btn('ОК', ok, 'pri')); i.focus();
        },
        menu: function (items, select, title) {
          locked(el('h3', {}, title || 'Выберите'), items.map(function (t, n) { return btn(t, function () { closeModal(); select(n); }, 'left'); }),
            btn('Закрыть', function () { closeModal(); select(-1); }));
        }
      };
      live = { q: q.id, from: from, ui: ui, ready: false, error: '', engine: null };
      var mine = live;
      go({ name: 'engine', q: q.id });
      Promise.resolve().then(function () {
        mine.engine = Engines.create(o.kind, o.bytes, o.name, ui);
        return go_ ? getLive(q.id) : null;
      }).then(function (saved) { return mine.engine.start(!saved, saved); }).then(function () { mine.ready = true; ui.update(); }, function (e) { mine.error = String(e && e.message || e); ui.update(); });
    });
  }
  // окно, которое ждёт ответа игры
  function locked() { modal.apply(null, arguments); $('modal').dataset.locked = '1'; }
  function stopLive() { if (live && live.engine) live.engine.stop(); live = null; }
  function engineScreen() {
    var q = quest(); if (!q || !live || live.q !== q.id) return go({ name: q ? 'scenes' : 'main', q: route.q });
    if (live.ready) keepLive();
    var v = live.engine && !live.error && live.ready ? live.engine.view() : { body: [], choices: [], tools: [] };
    var leave = function () { var from = live.from; stopLive(); go(from ? { name: from, q: q.id } : { name: 'main' }); };
    var choices = v.choices.map(function (c) { return { label: c.label, note: '', run: function () { Sound.play('scene'); c.run(); $('view').scrollTop = 0; } }; });
    screen(q.name, [
      panel === 'help' ? div('story', HELP) : v.body,
      live.error ? div('err', 'Игра не запустилась: ' + live.error) : null,
      !live.ready && !live.error ? div('prompt', 'Запускаю…') : null
    ], [
      v.tools.map(function (t) { return btn(t.label, t.run); }),
      el('button', { type: 'button', 'data-key': 'again', onclick: function () {
        if (!live.ready) return;
        ask('Начать эту игру заново?', 'Начать заново', function () { Promise.resolve(live.engine.start(true)).then(function () { render(); $('view').scrollTop = 0; }, function (e) { live.error = String(e && e.message || e); render(); }); });
      } }, 'Заново'),
      btn('Меню', leave)
    ].flat(), choices);
  }

  // ---------- настройки ----------
  var openCat = '';
  function change(key, value) { var top = $('view').scrollTop; settings[key] = value; save('tk.settings', settings); applySettings(); render(); $('view').scrollTop = top; }
  function select(label, key, map) {
    return el('label', { class: 'inline' }, el('span', {}, label), el('select', { value: settings[key], onchange: function () { change(key, this.value); } },
      Object.keys(map).map(function (k) { return el('option', { value: k }, map[k][0]); })));
  }
  function category(id, title) {
    var d = el('details', { class: 'cat' }, el('summary', {}, title), div.apply(null, ['stack'].concat(Array.prototype.slice.call(arguments, 2))));
    d.open = openCat === id;
    d.addEventListener('toggle', function () {
      if (d.open) { openCat = id; document.querySelectorAll('details.cat').forEach(function (o) { if (o !== d) o.open = false; }); d.scrollIntoView({ block: 'nearest' }); }
      else if (openCat === id) openCat = '';
    });
    return d;
  }
  function account() {
    var u = Cloud.user();
    if (u) return div('box', div('', 'Вы вошли: ', el('span', { class: 'accent' }, u.email)),
      el('div', { id: 'sync', class: 'dim' }, syncText),
      btn('Синхронизировать сейчас', syncNow),
      btn('Выйти', function () { ask('Выйти из аккаунта? Квесты останутся на телефоне и при следующем входе добавятся в тот аккаунт, в который вы войдёте.', 'Выйти', function () { Cloud.logout(); syncText = ''; render(); }); }));
    var mail = el('input', { type: 'email', autocomplete: 'email' }), pass = el('input', { type: 'password', autocomplete: 'current-password' });
    var msg = el('div', { class: 'err', role: 'status' });
    var busy = false;
    var run = function (kind) {
      if (busy) return; busy = true; msg.textContent = 'Подождите…';
      Cloud[kind](mail.value.trim(), pass.value).then(function () {
        if (kind === 'reset') { msg.textContent = 'Письмо для сброса пароля отправлено.'; return; }
        render(); syncNow();
      }).catch(function (e) { msg.textContent = e.message; }).then(function () { busy = false; });
    };
    return div('box', div('dim', 'Общий аккаунт для моих сайтов и программ. Квесты переносятся между устройствами.'),
      field('ПОЧТА', mail), field('ПАРОЛЬ', pass), msg,
      btn('Войти', function () { run('login'); }, 'pri'),
      btn('Создать аккаунт', function () { run('register'); }),
      btn('Забыли пароль?', function () { run('reset'); }));
  }
  function toggle(label, key) { return btn(label + ': ' + (settings[key] ? 'да' : 'нет'), function () { change(key, !settings[key]); }); }
  function settingsScreen() {
    var themes = div('grid', Object.keys(THEMES).map(function (k) {
      var b = btn('', function () { change('theme', k); }, 'theme' + (settings.theme === k ? ' on' : ''));
      b.setAttribute('aria-pressed', settings.theme === k);
      b.append(el('span', { class: 'swatch', 'aria-hidden': 'true' }, [0, 1, 5].map(function (i) { return el('i', { style: 'background:' + THEMES[k].c[i] }); })), el('span', {}, THEMES[k].n));
      return b;
    }));
    screen('Настройки', [
      category('text', 'Текст и звук',
        select('Размер текста', 'size', SIZES), select('Появление текста', 'speed', SPEEDS), select('Звук', 'sound', SOUNDS), toggle('Мигание курсора', 'blink')),
      category('look', 'Оформление', select('Корпус', 'shell', CASES), themes,
        select('Шрифт', 'font', FONTS), select('Начертание', 'style', STYLES), toggle('Строки развёртки', 'scan')),
      category('copy', 'Сохранения', div('dim', 'Копия хранит квесты и прохождения. Ею же можно перенести игру между телефоном и компьютером.'), btn('Сохранить копию в файл', exportAll), btn('Открыть копию или старый файл Windows', importDialog)),
      category('account', 'Общий аккаунт', account()),
      category('update', 'Обновление',
        btn('Проверить обновление', function () { checkUpdate(true); }, 'pri'),
        btn('Проверять при запуске: ' + (settings.autoUpdate === false ? 'нет' : 'да'), function () { change('autoUpdate', settings.autoUpdate === false); })),
      category('play', 'Как играть', div('', HELP), div('', 'Игра сохраняется сама после каждого шага.')),
      category('help', 'Как создать квест',
        div('', '1. «Новый квест» в мастерской создаёт квест с первой сценой.'),
        div('', '2. В сцене напишите текст и добавьте выборы. Для каждого укажите, куда он ведёт.'),
        div('', '3. Предмет: сцена может его дать, а выбор требовать. Названия должны совпадать.'),
        div('', 'Оружие и вещи описываются в «ПРЕДМЕТЫ И ОРУЖИЕ». Враг задаётся в сцене. Жизнь одна.'),
        div('', 'Скрипты, по команде в строке: дать меч · забрать ключ · золото = 5 · золото + 1 · сказать Текст · перейти 3 · победа · смерть.'),
        div('', 'Условия: если есть меч и золото >= 3: перейти 2. Ещё: нет X, убит X, или. Случайное число: удача = случайно 1 6.'),
        div('', 'Значение в тексте: {золото}.'),
        div('', 'Картинки: в сцене откройте «КАРТИНКИ», выберите фото из галереи. Есть два места: для локации и для персонажа.'),
        div('', 'Импортированные QSP, URQ, Ink и Twine (.html) играются как в оригинале, со своими скриптами.'),
        div('', '4. Концовку задайте в поле «Тип сцены».'),
        div('', '5. «ИГРАТЬ» запускает прохождение. Ошибки показаны под списком сцен.'),
        div('', '6. Архивы .zip, .rar, .7z распаковываются сами, все игры из них добавляются в список.'),
        div('', 'Всё сохраняется само.')),
      div('about', 'Terminal Quest, версия ' + VERSION)
    ].map(function (n) { n.classList.add('col'); return n; }), [btn('Назад', function () { go({ name: 'main' }); })]);
  }

  function render() { Pictures.forget($('view')); ({ main: main, library: library, saves: saves, about: about, workshop: workshop, scenes: scenes, editor: editor, play: play, items: itemsScreen, pictures: picturesScreen, board: boardScreen, engine: engineScreen, settings: settingsScreen, catalog: catalog, site: site })[route.name](); }

  // Кнопка «Назад» на телефоне: true — обработали сами
  window.appBack = function () {
    if (!$('modal').hidden) {
      if ($('modal').dataset.locked) { closeModal(); stopLive(); go({ name: 'main' }); } else closeModal();
      return true;
    }
    if (route.name === 'main') return false;
    if ((route.name === 'play' || route.name === 'engine') && (panel || alarm)) { panel = ''; alarm = ''; render(); return true; }
    if (route.name === 'play') { leaveGame(); return true; }
    if (route.name === 'engine') { var from = live && live.from; stopLive(); go(from ? { name: from, q: route.q } : { name: 'main' }); return true; }
    go(/^(editor|items|pictures|board)$/.test(route.name) ? { name: 'scenes', q: route.q } : { name: route.name === 'site' ? 'catalog' : route.name === 'scenes' ? 'workshop' : 'main' });
    return true;
  };
  var sized = 0;
  window.addEventListener('resize', function () { clearTimeout(sized); sized = setTimeout(function () { if (route.name === 'play' && !document.body.classList.contains('typing')) { finishText(); render(); } }, 150); });

  applySettings();
  openDb().then(function (stored) {
    data = stored || load('tk.data', null) || { quests: [M.sample()], del: {} };
    if (!settings.demoFight) {
      if (!data.quests.some(function (q) { return q.id === 'demo-fight'; }) && !data.del['demo-fight']) data.quests.push(M.demo());
      settings.demoFight = true; save('tk.settings', settings);
    }
    // испорченный квест не должен оставлять пустой экран: откладываем его, не удаляя
    data.broken = data.broken || [];
    data.quests = data.quests.map(function (q) { try { return M.normalize(q); } catch (e) { data.broken.push(q); return null; } }).filter(Boolean);
    var cave = byId('sample'); if (cave && !cave.updated) { var lake = sceneById(cave, 'c'); if (lake) lake.art = 'lake'; }
    if (Host && Host.old && !settings.oldWin) takeOld(Host.old());
    flush(); render(); syncNow();
    if (Host && settings.autoUpdate !== false) checkUpdate(false);
  });
})();
