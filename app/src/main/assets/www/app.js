(function () {
  'use strict';
  var VERSION = window.Android ? Android.version() : '1.4.0';
  var M = window.Model;
  var $ = function (id) { return document.getElementById(id); };

  var THEMES = {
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
  var FONTS = { fixed: ['Fixedsys', "'Fixedsys',monospace"], press: ['Press Start', "'PressStart',monospace"], pixelify: ['Pixelify', "'Pixelify',monospace"], handjet: ['Handjet', "'Handjet',monospace"], mono: ['Системный', 'monospace'] };
  var SIZES = { s: ['Мелкий', 14], m: ['Обычный', 16], l: ['Крупный', 19], xl: ['Огромный', 23] };
  var STYLES = { normal: ['Обычный', 400, 'normal'], bold: ['Жирный', 700, 'normal'], italic: ['Курсив', 400, 'italic'] };

  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Не удалось сохранить: память заполнена'); } }

  var settings = Object.assign({ theme: 'cmd', font: 'fixed', size: 'm', style: 'normal', scan: false }, load('tk.settings', {}));
  var data = { quests: [], del: {} };
  var route = { name: 'main' }, game = null, syncText = '', syncTimer = null, syncing = null;

  function applySettings() {
    var root = document.documentElement, t = THEMES[settings.theme] || THEMES.cmd;
    VARS.forEach(function (v, i) { root.style.setProperty('--' + v, t.c[i]); });
    root.style.setProperty('--font', (FONTS[settings.font] || FONTS.fixed)[1]);
    var px = (SIZES[settings.size] || SIZES.m)[1];
    root.style.fontSize = (settings.font === 'press' ? Math.round(px * 0.7) : px) + 'px';
    var s = STYLES[settings.style] || STYLES.normal;
    root.style.setProperty('--weight', s[1]); root.style.setProperty('--style', s[2]);
    document.body.classList.toggle('scan', !!settings.scan);
    if (window.Android) Android.colors(t.c[9], t.c[0], isDarkText(t.c[9]), isDarkText(t.c[0]));
  }

  function isDarkText(hex) { var n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140; }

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
    var e = el('div', { id: 'toast', class: 'box', role: 'status', style: 'position:fixed;left:16px;right:16px;top:56px;background:var(--bg);z-index:8;pointer-events:none' }, t);
    document.body.append(e); clearTimeout(toastTimer); toastTimer = setTimeout(function () { e.remove(); }, 2800);
  }
  function closeModal() { $('modal').hidden = true; $('modal').textContent = ''; delete $('modal').dataset.locked; }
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
    if (value) store.put(value, 'orig:' + id); else store.delete('orig:' + id);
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
  function quest() { return data.quests.find(function (q) { return q.id === route.q; }); }

  function scheduleSync() { if (!Cloud.user()) return; clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, 3000); }
  function syncNow() {
    if (!Cloud.user()) return;
    if (syncing) return syncing.then(scheduleSync);
    setSync('Синхронизация…');
    syncing = Cloud.sync(function () { return data; }, function (merged) {
      var changed = JSON.stringify(merged.quests) !== JSON.stringify(data.quests);
      data = merged; data.quests = data.quests.map(M.normalize); persist();
      // не перерисовываем редактор и игру, чтобы не сбить ввод
      if (changed && (route.name === 'main' || route.name === 'scenes')) render();
    }).then(function () { setSync('Синхронизировано в ' + new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })); },
      function (e) { setSync(e.message); }).then(function () { syncing = null; });
    return syncing;
  }
  function setSync(t) { syncText = t; var s = $('sync'); if (s) s.textContent = t; }

  function go(r) { route = r; closeModal(); render(); $('view').scrollTop = 0; }
  function screen(title, body, actions) {
    $('title').textContent = title;
    $('view').replaceChildren.apply($('view'), body.flat(Infinity).filter(Boolean));
    $('actions').replaceChildren.apply($('actions'), (actions || []).filter(Boolean));
  }

  // ---------- главный экран ----------
  function main() {
    var list = data.quests.map(function (q, i) {
      return el('button', { type: 'button', class: 'row', onclick: function () { go({ name: 'scenes', q: q.id }); } },
        el('span', {}, '[' + (i + 1) + '] ' + q.name + '.квест'),
        el('span', { class: 'dim' }, 'сцен: ' + q.scenes.length + (q.updated ? ' · ' + new Date(q.updated).toLocaleDateString('ru-RU') : ' · пример')));
    });
    screen('Терминал Квест', [
      div('', 'Терминал Квест [Версия ' + VERSION + ']', el('br'), 'Редактор текстовых квестов.'),
      el('h2', {}, 'ТЕРМИНАЛ', el('br'), 'КВЕСТ_'),
      grow(),
      prompt_('C:\\Квесты', 'dir'),
      div('stack', list),
      div('dim', 'Найдено квестов: ' + data.quests.length),
      prompt_('C:\\Квесты')
    ], [
      btn('+ КВЕСТ', function () {
        askText('Название квеста', '', function (name) { var q = M.quest(name); data.quests.unshift(q); touch(q); go({ name: 'scenes', q: q.id }); });
      }, 'pri'),
      btn('ИМПОРТ', importDialog),
      btn('НАСТРОЙКИ', function () { go({ name: 'settings' }); })
    ]);
  }

  function importDialog() {
    modal(el('h3', {}, 'Импорт квеста'),
      div('pre', 'Twine: .html, .twee, .tw\nInk: .ink\nURQ: .qst\nQSP: .qsp, .qsps\nАрхивы: .zip, .rar, .7z, .qsz\nChoiceScript: .txt\nТекст: .txt, .md\nТерминал Квест: .json'),
      div('dim', 'Переносятся сцены, тексты и переходы. Скрипты и переменные других движков не выполняются.'),
      div('dim pre', 'Обычный текст:\n# Название сцены\nТекст сцены\n> Выбор -> Другая сцена'),
      btn('ВЫБРАТЬ ФАЙЛ', function () { closeModal(); $('file').value = ''; $('file').click(); }, 'pri'),
      btn('Отмена', closeModal));
  }
  $('file').onchange = function () {
    var f = this.files[0]; if (!f) return;
    f.arrayBuffer().then(function (buf) { importBytes(f.name, new Uint8Array(buf)); });
  };
  function importBytes(name, bytes) {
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
        go(r.games.length === 1 ? { name: 'scenes', q: r.games[0].quest.id } : { name: 'main' });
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
    if (!window.Android) return fetch(url).then(function (r) { if (!r.ok) throw new Error('сервер ответил ' + r.status); return r.arrayBuffer().then(function (b) { return { bytes: new Uint8Array(b), name: decodeURIComponent(r.url.split('?')[0].split('/').pop()) }; }); });
    return new Promise(function (res, rej) { var id = ++seq; waiting[id] = { res: res, rej: rej }; Android.download(id, url); });
  }
  window.appDownloaded = function (id, error, name) {
    var w = waiting[id]; if (!w) return; delete waiting[id];
    if (error) return w.rej(new Error(error));
    fetch('__dl/' + id).then(function (r) { return r.arrayBuffer(); }).then(function (b) { Android.release(id); w.res({ bytes: new Uint8Array(b), name: name }); }, w.rej);
  };
  var text = function (url) { return download(url).then(function (r) { return new TextDecoder().decode(r.bytes); }); };

  var sites = {};   // что уже загружено по каждому сайту
  function source() { return Catalog.sources.find(function (x) { return x.id === route.site; }); }
  function state(id) { return sites[id] = sites[id] || { page: 0, next: '', query: '', platform: null, items: [], more: false, loading: false, error: '', shown: 60, token: 0 }; }
  function catalog() {
    screen('Скачать квесты', [
      prompt_('C:\\Сеть', 'catalog'),
      div('dim', 'Игры скачиваются прямо здесь. Права на них принадлежат авторам.'),
      grow(),
      [['ru', 'РУССКИЕ САЙТЫ'], ['en', 'АНГЛИЙСКИЕ САЙТЫ']].map(function (grp) {
        return div('stack', el('h3', {}, grp[1]), Catalog.sources.filter(function (x) { return x.group === grp[0]; }).map(function (x) {
          return el('button', { type: 'button', class: 'row', onclick: function () { go({ name: 'site', site: x.id }); if (!state(x.id).items.length) loadList(x, false); } },
            el('span', {}, '> ' + x.name), el('span', { class: 'dim' }, x.about));
        }));
      })
    ], [btn('< НАСТРОЙКИ', function () { go({ name: 'settings' }); })]);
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
    ], [btn('< САЙТЫ', function () { go({ name: 'catalog' }); })]);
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
  var UPDATE_URL = 'https://raw.githubusercontent.com/Drakkkkon/maymani/main/updates/terminalkvest.json';
  var updating = false;
  function checkUpdate(manual) {
    if (!window.Android) { if (manual) toast('Обновление работает только в приложении на телефоне'); return; }
    if (manual) modal(div('prompt', 'Проверяю…'), btn('Отмена', closeModal));
    var waitWindow = manual ? $('modal').firstElementChild : null;
    var stillWaiting = function () { return manual ? waitWindow.isConnected && !$('modal').hidden : $('modal').hidden; };
    text(UPDATE_URL + '?t=' + Date.now()).then(function (t) {
      var info = JSON.parse(t);
      if (!stillWaiting()) return;
      if (info.versionCode > Android.versionCode()) return offerUpdate(info);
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
        Android.update(String(info.url), String(info.sha256));
      }, 'pri'),
      btn('Позже', closeModal));
  }
  var offered = null;
  window.appUpdate = function (state, message) {
    updating = false;
    if (state === 'permission') {
      return modal(div('', 'Разрешите «Терминал Квесту» устанавливать обновления в открывшихся настройках, вернитесь и нажмите «Продолжить».'),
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
    screen(q.name + '.квест', [
      prompt_('C:\\Квесты\\' + q.name, 'tree'),
      grow(),
      div('stack', rows),
      q.original ? div('accent', 'Импортированная игра ' + Engines.kinds[q.original] + ': «ИГРАТЬ» запускает оригинал со всеми скриптами. Правки в сценах видны в «МЕНЮ» → «Играть по сценам».') : null,
      btn('ПРЕДМЕТЫ И ОРУЖИЕ (' + q.items.length + ')', function () { go({ name: 'items', q: q.id }); }, 'dash'),
      btn('КАРТИНКИ (' + q.pictures.length + ')', function () { go({ name: 'pictures', q: q.id }); }, 'dash'),
      q.original ? null : problems.length ? div('box err', el('div', { class: 'err' }, 'ПРОВЕРКА:'), problems.slice(0, 12).map(function (p) { return div('err', p); }), problems.length > 12 ? div('err', 'и ещё ' + (problems.length - 12)) : null)
        : q.original ? null : div('accent', 'ПРОВЕРКА: ошибок нет.')
    ], [
      btn('< НАЗАД', function () { go({ name: 'main' }); }),
      btn('+ СЦЕНА', function () { var s = M.scene(q.scenes.length + 1); q.scenes.push(s); touch(q); go({ name: 'editor', q: q.id, s: s.id }); }),
      btn('▶ ИГРАТЬ', function () { playQuest(q); }, 'pri'),
      btn('МЕНЮ', function () { questMenu(q); })
    ]);
  }
  function questMenu(q) {
    modal(el('h3', {}, q.name),
      q.original ? btn('Играть по сценам редактора', function () { closeModal(); startGame(q); }) : null,
      btn('Переименовать', function () { askText('Название квеста', q.name, function (v) { q.name = v; touch(q); render(); }); }),
      btn('Экспорт в файл (.json)', function () { closeModal(); exportFile(q.name + '.json', JSON.stringify({ app: 'terminalkvest', quest: q }, null, 1)); }),
      btn('Экспорт в Twee (Twine)', function () { closeModal(); exportFile(q.name + '.twee', toTwee(q)); }),
      btn('Удалить квест', function () {
        ask('Удалить квест «' + q.name + '»? Вернуть его будет нельзя.', 'Удалить', function () {
          putOriginal(q.id, null); data.quests = data.quests.filter(function (x) { return x !== q; }); data.del[q.id] = Math.max(Date.now(), q.updated + 1); persist(); scheduleSync(); go({ name: 'main' });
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
    if (window.Android) return Android.saveFile(name, content);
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
      prompt_('C:\\' + q.name, 'items'),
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
    ], [btn('< СЦЕНЫ', function () { go({ name: 'scenes', q: q.id }); })]);
  }

  // ---------- картинки ----------
  var SLOTS = { bg: ['МЕСТО (таверна, дорога…)', 'место'], who: ['ПЕРСОНАЖ', 'персонаж'] };
  var picTarget = null, drawing = null;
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
        var fromTop = drawing ? drawing.top : route.name === 'editor' ? $('view').scrollTop : 0;
        drawing = null; touch(q);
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
      div('line', btn('ИЗ ГАЛЕРЕИ', function () { pickPhoto(slot); }), btn('НАРИСОВАТЬ', function () { startDrawing(slot); })));
  }
  function sizeNote(q) {
    var n = JSON.stringify(q).length;
    if (!q.pictures.length) return null;
    return div(n > 500000 ? 'err' : 'dim', 'Размер квеста: ' + Math.round(n / 1000) + ' КБ.' +
      (n > 500000 ? ' Больше 500 КБ: этот квест остаётся только на телефоне и в аккаунт не отправляется. Сделайте копию через «Экспорт в файл».' : ' До 500 КБ квест переносится через аккаунт.'));
  }
  function picturesScreen() {
    var q = quest(); if (!q) return go({ name: 'main' });
    var redraw = function () { var top = $('view').scrollTop; touch(q); render(); $('view').scrollTop = top; };
    var wide = viewWidth() - 40;
    screen('Картинки', [
      prompt_('C:\\' + q.name, 'dir *.pic'),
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
      btn('< СЦЕНЫ', function () { go({ name: 'scenes', q: q.id }); }),
      btn('ИЗ ГАЛЕРЕИ', function () { pickPhoto(''); }, 'pri'),
      btn('НАРИСОВАТЬ', function () { startDrawing(''); }, 'pri')
    ]);
  }

  // рисование пальцем: серые тона потом превращаются в точки разной крупности
  function startDrawing(slot) {
    var t = slotTarget(slot);
    var c = el('canvas', { class: 'draw', width: 560, height: slot === 'who' ? 700 : 420, 'aria-label': 'Холст для рисования' });
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    drawing = { t: t, canvas: c, tone: '#000000', size: 8, undo: [], dirty: false, top: $('view').scrollTop };
    var last = null, finger = null;
    var at = function (e) { var r = c.getBoundingClientRect(); return [(e.clientX - r.left - 2) * c.width / (r.width - 4), (e.clientY - r.top - 2) * c.height / (r.height - 4)]; };
    var line = function (a, b) {
      x.strokeStyle = drawing.tone; x.lineWidth = drawing.size; x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke();
    };
    c.onpointerdown = function (e) {
      if (finger !== null || !drawing) return;
      finger = e.pointerId; c.setPointerCapture(finger);
      drawing.undo.push(x.getImageData(0, 0, c.width, c.height)); if (drawing.undo.length > 15) drawing.undo.shift();
      last = at(e); line(last, [last[0] + 0.1, last[1]]); drawing.dirty = true;
    };
    c.onpointermove = function (e) { if (e.pointerId !== finger || !drawing) return; var p = at(e); line(last, p); last = p; };
    c.onpointerup = c.onpointercancel = function (e) { if (e.pointerId === finger) finger = null; };
    go({ name: 'draw', q: t.q, s: t.s });
  }
  function leaveDrawing() {
    var d = drawing;
    var leave = function () { drawing = null; go(back(d.t)); $('view').scrollTop = d.top; };
    if (d.dirty) ask('Выйти без сохранения рисунка?', 'Выйти', leave); else leave();
  }
  function drawScreen() {
    var d = drawing; if (!d) return go({ name: 'pictures', q: route.q });
    var choose = function (list, key) {
      return div('line', list.map(function (o) {
        var b = btn(o[0], function () { d[key] = o[1]; render(); }, d[key] === o[1] ? 'on' : '');
        b.setAttribute('aria-pressed', d[key] === o[1]); return b;
      }));
    };
    screen('Рисование', [
      d.canvas,
      choose([['Чёрный', '#000000'], ['Тёмный', '#555555'], ['Светлый', '#AAAAAA'], ['Ластик', '#FFFFFF']], 'tone'),
      choose([['Тонко', 8], ['Средне', 22], ['Толсто', 60]], 'size'),
      div('line',
        btn('Отменить штрих', function () { var s = d.undo.pop(); if (s) d.canvas.getContext('2d').putImageData(s, 0, 0); }),
        btn('Залить фон', function () {
          var x = d.canvas.getContext('2d'); d.undo.push(x.getImageData(0, 0, d.canvas.width, d.canvas.height));
          x.fillStyle = d.tone; x.fillRect(0, 0, d.canvas.width, d.canvas.height); d.dirty = true;
        })),
      div('dim', 'Рисуйте тонами серого: в квесте они станут точками.')
    ], [
      btn('× ОТМЕНА', leaveDrawing),
      btn('ГОТОВО', function () {
        if (!d.dirty) return toast('Холст пока пустой');
        newPicture(d.t, Pictures.pack(d.canvas, d.canvas.width, d.canvas.height, false));
      }, 'pri')
    ]);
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
        fold('УСЛОВИЕ И СКРИПТ', c.if || c.script || c.flee,
          field('ПОКАЗЫВАТЬ, ЕСЛИ', el('input', { value: c.if, placeholder: 'золото >= 3 и нет меч', oninput: on(c, 'if') })),
          scriptBox('СКРИПТ ПРИ ВЫБОРЕ', c, q),
          s.enemy ? btn('Можно выбрать, пока враг жив: ' + (c.flee ? 'ДА' : 'НЕТ'), function () { c.flee = !c.flee; redraw(); }) : null),
        btn('Убрать выбор', function () { s.choices.splice(i, 1); redraw(); }, 'danger'));
    });
    screen('Редактор — сцена ' + M.pad(s.num), [
      prompt_('C:\\' + q.name, 'edit ' + M.pad(s.num) + '.txt'),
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
      s.end ? null : [div('dim', 'ВЫБОРЫ ИГРОКА'), choices, btn('+ ДОБАВИТЬ ВЫБОР', function () { s.choices.push({ text: '', to: '', need: '', if: '', script: '', flee: false }); redraw(); }, 'dash')],
      q.start === s.id ? div('accent', 'Это стартовая сцена.') : btn('Сделать стартовой', function () { q.start = s.id; redraw(); }),
      q.scenes.length > 1 ? btn('Удалить сцену', function () {
        ask('Удалить сцену «' + s.name + '»?', 'Удалить', function () {
          q.scenes = q.scenes.filter(function (x) { return x !== s; });
          q.scenes.forEach(function (x) {
            x.script = Script.renumber(x.script, s.num);
            x.choices.forEach(function (c) { if (c.to === s.id) c.to = ''; c.script = Script.renumber(c.script, s.num); });
          });
          if (q.start === s.id) q.start = q.scenes[0].id;
          M.renumber(q); touch(q); go({ name: 'scenes', q: q.id });
        });
      }, 'danger') : null
    ], [
      btn('< СЦЕНЫ', function () { go({ name: 'scenes', q: q.id }); }),
      btn('СОХРАНИТЬ', function () { go({ name: 'scenes', q: q.id }); toast('Сохранено'); }, 'pri')
    ]);
  }

  // ---------- прохождение по сценам ----------
  function startGame(q) {
    game = Script.state(); game.at = ''; game.over = ''; game.say = [];
    enter(q, q.start, 0); go({ name: 'play', q: q.id });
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
    if (depth > 30) { game.say.push('Скрипты зациклили переходы.'); return; }
    Script.list(s.give).forEach(function (i) { Script.give(game, i); });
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
  function inventory(q) {
    modal(el('h3', {}, 'Инвентарь'),
      game.items.length ? game.items.map(function (n) {
        var it = itemInfo(q, n);
        return div('box', div('hi', (it && it.weapon ? '⚔ ' : '· ') + n), it && it.info ? div('dim', it.info) : null);
      }) : div('dim', 'Пусто.'),
      Object.keys(game.vars).filter(function (k) { return k[0] !== '_'; }).map(function (k) { return div('dim', k + ': ' + game.vars[k]); }),
      btn('Закрыть', closeModal));
  }
  function play() {
    var q = quest(); if (!q) return go({ name: 'main' });
    var s = sceneById(q, game.at) || sceneById(q, q.start);
    var fight = !game.over && alive(s);
    var choices = [];
    var redraw = function () { render(); $('view').scrollTop = $('view').scrollHeight; };
    if (fight) {
      game.items.forEach(function (n) { var it = itemInfo(q, n); if (it && it.weapon) choices.push(['⚔ Атаковать: ' + n, function () { attack(q, s, n); redraw(); }]); });
      choices.push(['⚔ Напасть без оружия', function () { attack(q, s, ''); redraw(); }]);
    }
    if (!game.over && !s.end) s.choices.forEach(function (c) {
      if (fight && !c.flee) return;
      if (!Script.list(c.need).every(function (i) { return Script.has(game, i); })) return;
      try { if (!Script.test(c.if, game)) return; } catch (e) { return; }
      choices.push([Script.fill(c.text || 'Далее', game), function () {
        game.say = [];
        if (!perform(q, c.script, 0)) {
          if (sceneById(q, c.to)) enter(q, c.to, 0);
          else if (!c.script.trim()) return toast('Этот выход никуда не ведёт');
        }
        render(); $('view').scrollTop = 0;
      }]);
    });
    screen('Прохождение — ' + q.name, [
      prompt_('C:\\' + q.name, 'start квест.exe'),
      el('h2', {}, s.name),
      [s.bg, s.who].map(function (id, i) { var p = picture(q, id); return p ? Pictures.view(p, viewWidth(), window.innerHeight * (i ? 0.3 : 0.36)) : null; }),
      div('hi pre', Script.fill(s.text, game)),
      fight ? div('box err', 'ВРАГ: ' + s.enemy) : null,
      game.say.map(function (t) { return div('accent', t); }),
      grow(),
      game.over ? div(game.over === 'win' ? 'prompt' : 'err', game.over === 'win' ? '*** ПОБЕДА ***' : '*** КОНЕЦ ИГРЫ ***') : null,
      div('stack', choices.map(function (c, i) { return btn('> ' + (i + 1) + '. ' + c[0], c[1], 'left'); })),
      !game.over && !choices.length ? div('err', 'Выходов нет.') : null,
      game.over ? null : prompt_('Ваш выбор')
    ], [
      btn('× ВЫХОД', function () { go({ name: 'scenes', q: q.id }); }),
      btn('ИНВЕНТАРЬ (' + game.items.length + ')', function () { inventory(q); }),
      btn('↻ СНАЧАЛА', function () { startGame(q); })
    ]);
  }

  // ---------- игра «как в оригинале» ----------
  var live = null;
  function playQuest(q) {
    if (!q.original) return startGame(q);
    getOriginal(q.id).then(function (o) {
      if (!o) return modal(div('', 'Оригинала этой игры нет на этом телефоне. Импортируйте файл ещё раз или играйте по сценам.'),
        btn('Играть по сценам', function () { closeModal(); startGame(q); }, 'pri'), btn('Отмена', closeModal));
      if (o.kind === 'twine') {
        if (!window.Android) return toast('Игры Twine запускаются только в приложении на телефоне');
        return Android.playHtml(q.id, new TextDecoder().decode(o.bytes));
      }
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
      live = { q: q.id, ui: ui, ready: false, error: '', engine: null };
      var mine = live;
      go({ name: 'engine', q: q.id });
      Promise.resolve().then(function () {
        mine.engine = Engines.create(o.kind, o.bytes, o.name, ui);
        return mine.engine.start();
      }).then(function () { mine.ready = true; ui.update(); }, function (e) { mine.error = String(e && e.message || e); ui.update(); });
    });
  }
  // окно, которое ждёт ответа игры
  function locked() { modal.apply(null, arguments); $('modal').dataset.locked = '1'; }
  function stopLive() { if (live && live.engine) live.engine.stop(); live = null; }
  function engineScreen() {
    var q = quest(); if (!q || !live || live.q !== q.id) return go({ name: q ? 'scenes' : 'main', q: route.q });
    var v = live.engine && !live.error && live.ready ? live.engine.view() : { body: [], choices: [], tools: [] };
    var leave = function () { stopLive(); go({ name: 'scenes', q: q.id }); };
    screen(q.name, [
      v.body,
      live.error ? div('err', 'Игра не запустилась: ' + live.error) : null,
      !live.ready && !live.error ? div('prompt', 'Запускаю…') : null,
      grow(),
      div('stack', v.choices.map(function (c, i) { return btn('> ' + (i + 1) + '. ' + c.label, c.run, 'left'); }))
    ], [
      btn('× ВЫХОД', leave),
      v.tools.map(function (t) { return btn(t.label, t.run); }),
      btn('↻ СНАЧАЛА', function () {
        if (!live.ready) return;
        Promise.resolve(live.engine.start()).then(function () { render(); $('view').scrollTop = 0; });
      })
    ].flat());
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
  function settingsScreen() {
    var themes = div('grid', Object.keys(THEMES).map(function (k) {
      var b = btn('', function () { change('theme', k); }, 'theme' + (settings.theme === k ? ' on' : ''));
      b.setAttribute('aria-pressed', settings.theme === k);
      b.append(el('span', { class: 'swatch', 'aria-hidden': 'true' }, [0, 1, 5].map(function (i) { return el('i', { style: 'background:' + THEMES[k].c[i] }); })), el('span', {}, THEMES[k].n));
      return b;
    }));
    screen('Настройки', [
      prompt_('C:\\Настройки', 'config'),
      grow(),
      category('look', 'ОФОРМЛЕНИЕ', themes,
        select('Шрифт', 'font', FONTS), select('Размер', 'size', SIZES), select('Стиль', 'style', STYLES),
        btn('Строки монитора: ' + (settings.scan ? 'ВКЛ' : 'ВЫКЛ'), function () { change('scan', !settings.scan); })),
      category('quests', 'КВЕСТЫ', btn('СКАЧАТЬ КВЕСТЫ С САЙТОВ', function () { go({ name: 'catalog' }); }, 'pri'), btn('ИМПОРТ ИЗ ФАЙЛА', importDialog)),
      category('account', 'АККАУНТ FIREBASE', account()),
      category('update', 'ОБНОВЛЕНИЕ',
        btn('ПРОВЕРИТЬ ОБНОВЛЕНИЕ', function () { checkUpdate(true); }, 'pri'),
        btn('Проверять при запуске: ' + (settings.autoUpdate === false ? 'ВЫКЛ' : 'ВКЛ'), function () { change('autoUpdate', settings.autoUpdate === false); })),
      category('help', 'ПОМОЩЬ',
        div('', '1. «+ КВЕСТ» создаёт квест с первой сценой.'),
        div('', '2. В сцене напишите текст и добавьте выборы. Для каждого укажите, куда он ведёт.'),
        div('', '3. Предмет: сцена может его дать, а выбор требовать. Названия должны совпадать.'),
        div('', 'Оружие и вещи описываются в «ПРЕДМЕТЫ И ОРУЖИЕ». Враг задаётся в сцене. Жизнь одна.'),
        div('', 'Скрипты, по команде в строке: дать меч · забрать ключ · золото = 5 · золото + 1 · сказать Текст · перейти 3 · победа · смерть.'),
        div('', 'Условия: если есть меч и золото >= 3: перейти 2. Ещё: нет X, убит X, или. Случайное число: удача = случайно 1 6.'),
        div('', 'Значение в тексте: {золото}.'),
        div('', 'Картинки: в сцене откройте «КАРТИНКИ», выберите фото из галереи или нарисуйте. Есть два места: для локации и для персонажа.'),
        div('', 'Импортированные QSP, URQ, Ink и Twine (.html) играются как в оригинале, со своими скриптами.'),
        div('', '4. Концовку задайте в поле «Тип сцены».'),
        div('', '5. «ИГРАТЬ» запускает прохождение. Ошибки показаны под списком сцен.'),
        div('', '6. Архивы .zip, .rar, .7z распаковываются сами, все игры из них добавляются в список.'),
        div('', 'Всё сохраняется само.')),
      div('about', 'Терминал Квест · версия ' + VERSION)
    ], [btn('< НАЗАД', function () { go({ name: 'main' }); })]);
  }

  function render() { ({ main: main, scenes: scenes, editor: editor, play: play, items: itemsScreen, pictures: picturesScreen, draw: drawScreen, engine: engineScreen, settings: settingsScreen, catalog: catalog, site: site })[route.name](); }

  // Кнопка «Назад» на телефоне: true — обработали сами
  window.appBack = function () {
    if (!$('modal').hidden) {
      if ($('modal').dataset.locked) { closeModal(); stopLive(); go({ name: 'scenes', q: route.q }); } else closeModal();
      return true;
    }
    if (route.name === 'engine') stopLive();
    if (route.name === 'draw' && drawing) { leaveDrawing(); return true; }
    if (route.name === 'main') return false;
    go(route.name === 'editor' || route.name === 'play' || route.name === 'items' || route.name === 'pictures' || route.name === 'engine' ? { name: 'scenes', q: route.q } : { name: route.name === 'site' ? 'catalog' : route.name === 'catalog' ? 'settings' : 'main' });
    return true;
  };

  applySettings();
  openDb().then(function (stored) {
    data = stored || load('tk.data', null) || { quests: [M.sample()], del: {} };
    if (!settings.demoFight) {
      if (!data.quests.some(function (q) { return q.id === 'demo-fight'; }) && !data.del['demo-fight']) data.quests.push(M.demo());
      settings.demoFight = true; save('tk.settings', settings);
    }
    data.quests.forEach(function (q, i) { data.quests[i] = M.normalize(q); });
    flush(); render(); syncNow();
    if (window.Android && settings.autoUpdate !== false) checkUpdate(false);
  });
})();
