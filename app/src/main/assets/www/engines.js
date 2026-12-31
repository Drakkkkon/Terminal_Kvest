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

  var LIMIT = 8000;   // столько миллисекунд ход может считаться без ответа
  function qsp(bytes, name, ui) {
    var worker = null, dead = false, timer = null, busy = 0, interval = 500, asked = 0, n = 0, calls = {}, html = false;
    var v = { main: '', stats: '', actions: [], objects: [], error: '' };
    // пока игра ждёт ответа игрока, часы стоят
    var watch = function (c) { clearTimeout(c.clock); if (!asked) c.clock = setTimeout(function () { hang(); }, c.limit); };
    var hang = function () { kill('Квест зациклился и остановлен. Нажмите «Заново».'); ui.update(); };
    var kill = function (why) {
      if (worker) worker.terminate(); worker = null; clearTimeout(timer); asked = 0; busy = 0; var all = calls; calls = {};
      Object.keys(all).forEach(function (k) { clearTimeout(all[k].clock); all[k].rej(new Error(why)); });
      if (why) { v.error = why; v.actions = []; }
    };
    var call = function (what, more, limit) {
      return new Promise(function (res, rej) {
        if (!worker) return rej(new Error('игра остановлена'));
        var id = ++n, c = calls[id] = { res: res, rej: rej, limit: limit || LIMIT }; busy++; watch(c);
        worker.postMessage(Object.assign({ do: what, n: id }, more));
      });
    };
    var ask = function (type, data, answer) {
      asked++; Object.keys(calls).forEach(function (k) { clearTimeout(calls[k].clock); });
      var back = function (x) { asked--; if (!worker) return; answer(x); Object.keys(calls).forEach(function (k) { watch(calls[k]); }); };
      if (type === 'msg') ui.msg(rich(String(data[0]), html, function () {}), back);
      else if (type === 'input') ui.input(data[0], back);
      else if (type === 'menu') ui.menu(data[0], back);
      else setTimeout(back, Math.min(data[0], 5000));
    };
    var hear = function (e) {
      var m = e.data;
      if (m.html != null) html = m.html;
      if (m.ask) return ask(m.ask, m.data, function (x) { worker.postMessage({ answer: m.id, value: x }); });
      if (m.event === 'timer') { interval = m.value; return tick(); }
      if (m.event) {
        if (m.event === 'error') v.error = 'Ошибка игры: ' + m.value.description + ' (локация «' + m.value.location + '», строка ' + m.value.line + ')';
        else v[m.event.split('_')[0]] = m.value;
        return ui.update();
      }
      var c = calls[m.done]; if (!c) return; delete calls[m.done]; clearTimeout(c.clock); busy--;
      if (m.error) c.rej(new Error(m.error)); else c.res(m.value);
    };
    var safe = function (p) { p.catch(function (e) { if (worker) { v.error = e.message; ui.update(); } }); };
    var tick = function () {
      clearTimeout(timer); if (dead || !worker) return;
      timer = setTimeout(function () { if (!busy && !document.hidden) call('tick').catch(function () {}); tick(); }, Math.max(200, interval));
    };
    return {
      start: function (fresh, saved) {
        if (g.OLD_WEBVIEW) return Promise.reject(new Error(g.OLD_WEBVIEW));
        kill(''); v = { main: '', stats: '', actions: [], objects: [], error: '' };
        var compiled = /^QSPGAME/.test(new TextDecoder('utf-16le').decode(bytes.subarray(0, 14)));
        return fetch('qsp/qsp-engine.wasm').then(function (r) { return r.arrayBuffer(); }).then(function (wasm) {
          worker = new Worker('qsp/worker.js', { type: 'module' }); worker.onmessage = hear;
          worker.onerror = function (e) { kill('Движок QSP не загрузился: ' + (e.message || 'нет поддержки')); ui.update(); };
          return call('init', { wasm: wasm, compiled: compiled, game: compiled ? bytes.slice().buffer : null, source: compiled ? '' : g.Importers.decode(bytes), save: saved || null }, 20000);
        }).then(tick);
      },
      save: function () { return busy || asked || !worker || v.error ? Promise.resolve(null) : call('save'); },
      view: function () {
        var exec = function (code) { safe(call('code', { code: code })); };
        return {
          body: [v.main ? rich(v.main, html, exec) : null, v.stats ? node('box dim') : null].map(function (e, i) { if (i === 1 && e) e.appendChild(rich(v.stats, html, exec)); return e; }).concat(v.error ? [node('err', v.error)] : []),
          choices: v.actions.map(function (a, i) { return { label: rich(a.name, html, exec).textContent, run: function () { v.error = ''; safe(call('action', { i: i })); } }; }),
          tools: v.objects.length ? [{ label: 'Вещи: ' + v.objects.length, run: function () {
            ui.menu(v.objects.map(function (o) { return rich(o.title || o.name, html, exec).textContent; }), function (i) { if (i >= 0) safe(call('object', { i: i })); }, 'Вещи');
          } }] : []
        };
      },
      stop: function () { dead = true; kill(''); }
    };
  }

  function urq(bytes, name, ui) {
    var game = new g.Urq.Game(g.Importers.decodeQuest(name, bytes));
    return {
      start: function (fresh, saved) { if (fresh || !saved || !game.load(saved)) game.start(); return Promise.resolve(); },
      save: function () { return Promise.resolve(game.save()); },
      view: function () {
        var body = [node('hi pre', game.text.replace(/\n+$/, ''))];
        if (game.error) body.push(node('err', game.error));
        var choices = game.buttons.map(function (b, i) { return { label: b.label, run: function () { game.press(i); ui.update(); } }; });
        var w = game.wait;
        if (w && w.type === 'key') choices = [{ label: 'Дальше', run: function () { game.answer(''); ui.update(); } }];
        if (w && w.type === 'input') choices = [{ label: 'Ввести ответ', run: function () { ui.input('Ваш ответ', function (t) { game.answer(t); ui.update(); }); } }];
        if (!choices.length) body.push(node('prompt', '*** КОНЕЦ ***'));
        var inv = game.inventory();
        return { body: body, choices: choices, tools: inv.length ? [{ label: 'Вещи: ' + inv.length, run: function () {
          ui.menu(inv.map(function (x) { return x.name + (x.n > 1 ? ' × ' + x.n : '') + (x.usable ? ' · использовать' : ''); }), function (i) { if (i >= 0 && inv[i].usable) { game.use(inv[i].name); ui.update(); } }, 'Вещи');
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
      start: function (fresh, saved) {
        if (story) { if (stuck) create(); else story.ResetState(); advance(); return Promise.resolve(); }
        load = load || new Promise(function (res, rej) {
          if (g.inkjs) return res();
          var s = document.createElement('script'); s.src = 'ink.js'; s.onload = res; s.onerror = function () { load = null; rej(new Error('Движок Ink не загрузился')); }; document.head.appendChild(s);
        });
        return load.then(function () {
          source = g.Importers.decode(bytes);
          create();
          if (!fresh && saved) try { var was = JSON.parse(saved); story.state.LoadJson(was.state); log = String(was.log); return; } catch (e) { create(); }
          advance();
        });
      },
      save: function () { return Promise.resolve(story && !stuck && !error ? JSON.stringify({ state: story.state.ToJson(), log: log }) : null); },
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
