/* Движок QSP в отдельном потоке: зациклившийся квест можно остановить, интерфейс при этом не зависает. */
import { initQspEngine } from './wasm-engine.modern.js';
var api = null, waits = {}, seq = 0;
var send = function (m) { postMessage(m); };
var html = function () { try { return !!api.readVariable('USEHTML'); } catch (e) { return false; } };
var hold = function (type, data) { return function () { var a = Array.prototype.slice.call(arguments), done = a.pop(), id = ++seq; waits[id] = done; send({ ask: type, id: id, data: data ? data(a) : a, html: html() }); }; };
var ACT = {
  init: async function (m) {
    api = await initQspEngine(m.wasm);
    ['main_changed', 'stats_changed', 'actions_changed', 'objects_changed'].forEach(function (e) { api.on(e, function (v) { send({ event: e, value: v, html: html() }); }); });
    api.on('error', function (e) { send({ event: 'error', value: { description: e.description, location: e.location, line: e.line } }); });
    api.on('msg', hold('msg')); api.on('input', hold('input')); api.on('menu', hold('menu', function (a) { return [a[0].map(function (i) { return i.name; })]; })); api.on('wait', hold('wait'));
    api.on('timer', function (ms) { send({ event: 'timer', value: ms }); });
    api.on('version', function (t, done) { done(''); }); api.on('is_play', function (f, done) { done(false); });
    api.on('play_file', function (f, v, done) { done(); }); ['close_file', 'save_game', 'load_save'].forEach(function (e) { api.on(e, function (f, done) { done(); }); });
    api.on('open_game', function (p, n, done) { done(); });
    var data = m.compiled ? m.game : await import('./converters.js').then(function (c) { return c.writeQsp(c.readQsps(m.source)); });
    await api.openGame(data, true);
    if (m.save) await api.loadSave(m.save); else await api.restartGame();
  },
  restart: function () { return api.restartGame(); },
  action: async function (m) { await api.selectAction(m.i); await api.execSelectedAction(); },
  object: function (m) { return api.selectObject(m.i); },
  code: function (m) { return api.execCode(m.code); },
  tick: function () { return api.execCounter(); },
  save: async function () { return api.saveGame(); }
};
onmessage = async function (e) {
  var m = e.data;
  if (m.answer) { var done = waits[m.answer]; delete waits[m.answer]; if (done) done(m.value); return; }
  try { send({ done: m.n, value: await ACT[m.do](m) }); } catch (x) { send({ done: m.n, error: String(x && x.message || x) }); }
};
