/* Запуск импортированных игр «как в оригинале»: QSP (родной движок), URQ и Ink.
   Игрок получает вид { body: [узлы], choices: [{label, run}], tools: [{label, run}] }. */
(function (g) {
  'use strict';
  var node = function (cls, text) { var e = document.createElement('div'); e.className = cls; if (text != null) e.textContent = text; return e; };

  // HTML из игры пересобирается из разрешённых тегов без атрибутов: ничего исполняемого не остаётся
  var TAGS = /^(B|I|U|S|EM|STRONG|BR|P|DIV|SPAN|CENTER|HR|H1|H2|H3|H4|UL|OL|LI|TABLE|TBODY|TR|TD|TH|SMALL|BIG|SUB|SUP|FONT|PRE)$/;
  function rich(source, html, exec) {
    var box = node('hi pre');
    if (!html) { box.textContent = source; return box; }
    var walk = function (from, to) {
      from.childNodes.forEach(function (n) {
        if (n.nodeType === 3) return to.appendChild(document.createTextNode(n.nodeValue));
        if (n.nodeType !== 1 || /^(SCRIPT|STYLE|IFRAME|OBJECT)$/.test(n.nodeName)) return;
        var href = n.getAttribute('href') || '', e;
        if (n.nodeName === 'A' && /^exec:/i.test(href)) {
          e = document.createElement('button'); e.type = 'button'; e.className = 'inlink';
          e.onclick = function () { exec(href.slice(5)); };
        } else if (TAGS.test(n.nodeName)) e = document.createElement(n.nodeName);
        else return walk(n, to);
        walk(n, e); to.appendChild(e);
      });
    };
    walk(new DOMParser().parseFromString(source.replace(/\r?\n/g, '<br>'), 'text/html').body, box);
    return box;
  }

  function qsp(bytes, name, ui) {
    var api, dead = false, timer = null, busy = false, interval = 500;
    var v = { main: '', stats: '', actions: [], objects: [], error: '' };
    var isHtml = function () { try { return !!api.readVariable('USEHTML'); } catch (e) { return false; } };
    var safe = function (p) { if (p && p.catch) p.catch(function (e) { v.error = String(e && e.message || e); ui.update(); }); };
    var tick = function () {
      clearTimeout(timer);
      if (dead) return;
      timer = setTimeout(function () {
        if (!busy) { busy = true; Promise.resolve(api.execCounter()).catch(function () {}).then(function () { busy = false; }); }
        tick();
      }, Math.max(200, interval));
    };
    var self = {
      start: function () {
        if (g.OLD_WEBVIEW) return Promise.reject(new Error(g.OLD_WEBVIEW));
        if (api) { safe(api.restartGame()); return Promise.resolve(); }
        var compiled = /^QSPGAME/.test(new TextDecoder('utf-16le').decode(bytes.subarray(0, 14)));
        return Promise.all([import('./qsp/wasm-engine.modern.js'), compiled ? null : import('./qsp/converters.js'),
          fetch('qsp/qsp-engine.wasm').then(function (r) { return r.arrayBuffer(); })]).then(function (r) {
          var data = compiled ? bytes.slice().buffer : r[1].writeQsp(r[1].readQsps(g.Importers.decode(bytes)));
          return r[0].initQspEngine(r[2]).then(function (a) {
            api = a;
            api.on('main_changed', function (t) { v.main = t; ui.update(); });
            api.on('stats_changed', function (t) { v.stats = t; ui.update(); });
            api.on('actions_changed', function (x) { v.actions = x; ui.update(); });
            api.on('objects_changed', function (x) { v.objects = x; ui.update(); });
            api.on('error', function (e) { v.error = 'Ошибка игры: ' + e.description + ' (локация «' + e.location + '», строка ' + e.line + ')'; ui.update(); });
            api.on('msg', function (t, done) { ui.msg(rich(t, isHtml(), function () {}), done); });
            api.on('input', function (t, done) { ui.input(t, done); });
            api.on('menu', function (items, select) { ui.menu(items.map(function (i) { return i.name; }), select); });
            api.on('wait', function (ms, done) { setTimeout(done, Math.min(ms, 5000)); });
            api.on('timer', function (ms) { interval = ms; tick(); });
            api.on('version', function (t, done) { done(''); });
            api.on('is_play', function (f, done) { done(false); });
            api.on('play_file', function (f, vol, done) { done(); });
            api.on('close_file', function (f, done) { done(); });
            api.on('open_game', function (p, isNew, done) { done(); });
            api.on('save_game', function (p, done) { done(); });
            api.on('load_save', function (p, done) { done(); });
            return api.openGame(data, true).then(function () { return api.restartGame(); }).then(tick);
          });
        });
      },
      view: function () {
        var html = api && isHtml();
        var exec = function (code) { safe(api.execCode(code)); };
        return {
          body: [v.main ? rich(v.main, html, exec) : null, v.stats ? node('box dim') : null].map(function (e, i) { if (i === 1 && e) e.appendChild(rich(v.stats, html, exec)); return e; }).concat(v.error ? [node('err', v.error)] : []),
          choices: v.actions.map(function (a, i) { return { label: rich(a.name, html, exec).textContent, run: function () { v.error = ''; safe(api.selectAction(i).then(function () { return api.execSelectedAction(); })); } }; }),
          tools: v.objects.length ? [{ label: 'ИНВЕНТАРЬ (' + v.objects.length + ')', run: function () {
            ui.menu(v.objects.map(function (o) { return rich(o.title || o.name, html, exec).textContent; }), function (i) { if (i >= 0) safe(api.selectObject(i)); }, 'Инвентарь');
          } }] : []
        };
      },
      stop: function () { dead = true; clearTimeout(timer); try { if (api) api.dispose(); } catch (e) { /* движок уже закрыт */ } }
    };
    return self;
  }

  function urq(bytes, name, ui) {
    var game = new g.Urq.Game(g.Importers.decodeQuest(name, bytes));
    return {
      start: function () { game.start(); return Promise.resolve(); },
      view: function () {
        var body = [node('hi pre', game.text.replace(/\n+$/, ''))];
        if (game.error) body.push(node('err', game.error));
        var choices = game.buttons.map(function (b, i) { return { label: b.label, run: function () { game.press(i); ui.update(); } }; });
        var w = game.wait;
        if (w && w.type === 'key') choices = [{ label: 'Дальше', run: function () { game.answer(''); ui.update(); } }];
        if (w && w.type === 'input') choices = [{ label: 'Ввести ответ', run: function () { ui.input('Ваш ответ', function (t) { game.answer(t); ui.update(); }); } }];
        if (!choices.length) body.push(node('prompt', '*** КОНЕЦ ***'));
        var inv = game.inventory();
        return { body: body, choices: choices, tools: inv.length ? [{ label: 'ИНВЕНТАРЬ (' + inv.length + ')', run: function () {
          ui.menu(inv.map(function (x) { return x.name + (x.n > 1 ? ' × ' + x.n : '') + (x.usable ? ' · использовать' : ''); }), function (i) { if (i >= 0 && inv[i].usable) { game.use(inv[i].name); ui.update(); } }, 'Инвентарь');
        } }] : [] };
      },
      stop: function () {}
    };
  }

  function ink(bytes, name, ui) {
    var story, log = '', error = '', load;
    var stuck = false, source;
    // шаг ограничен по времени: бесконечный переход в чужой игре не подвесит приложение
    var advance = function () {
      log = ''; error = '';
      try {
        var end = Date.now() + 2000;
        for (var n = 0; story.canContinue && n < 500; n++) {
          story.ContinueAsync(Math.max(1, end - Date.now()));
          if (!story.asyncContinueComplete) { stuck = true; error = 'Квест зациклился.'; return; }
          log += story.currentText;
          if (Date.now() > end) break;
        }
      } catch (e) { error = e.message; }
    };
    var create = function () {
      story = /^\s*\{\s*"inkVersion"/.test(source) ? new g.inkjs.Story(source) : new g.inkjs.Compiler(source).Compile();
      story.allowExternalFunctionFallbacks = true;
      story.onError = function (m) { error = m; };
      stuck = false;
    };
    return {
      start: function () {
        if (story) { if (stuck) create(); else story.ResetState(); advance(); return Promise.resolve(); }
        load = load || new Promise(function (res, rej) {
          if (g.inkjs) return res();
          var s = document.createElement('script'); s.src = 'ink.js'; s.onload = res; s.onerror = function () { load = null; rej(new Error('Движок Ink не загрузился')); }; document.head.appendChild(s);
        });
        return load.then(function () {
          source = g.Importers.decode(bytes);
          create();
          advance();
        });
      },
      view: function () {
        var body = [node('hi pre', log.replace(/\n+$/, ''))];
        if (error) body.push(node('err', error));
        var choices = story && !stuck ? story.currentChoices.map(function (c, i) { return { label: c.text, run: function () { try { story.ChooseChoiceIndex(i); advance(); } catch (e) { error = e.message; } ui.update(); } }; }) : [];
        if (story && !choices.length) body.push(node('prompt', '*** КОНЕЦ ***'));
        return { body: body, choices: choices, tools: [] };
      },
      stop: function () {}
    };
  }

  var KINDS = { qsp: 'QSP', urq: 'URQ', ink: 'Ink', twine: 'Twine' };
  g.Engines = { kinds: KINDS, create: function (kind, bytes, name, ui) { return ({ qsp: qsp, urq: urq, ink: ink })[kind](bytes, name, ui); } };
})(window);
