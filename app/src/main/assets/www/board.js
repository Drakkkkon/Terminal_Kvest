/* Доска логики: карточки сцен, стрелки выборов, заметки. Как доска в Miro, но в стиле консоли. */
(function (g) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var COLW = 248, ROW = 200, W = 176, H = 96, NW = 168, NH = 104, GRID = 8, KMIN = 0.3, KMAX = 2;
  var saved = {};   // положение и масштаб доски у каждого квеста, пока приложение открыто

  function svgEl(tag, attrs, text) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }
  var snap = function (v) { return Math.round(v / GRID) * GRID; };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var clip = function (t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  var has = function (v) { return typeof v === 'number' && isFinite(v); };

  // точка на границе прямоугольника (центр cx,cy) в сторону точки tx,ty
  function edgePoint(cx, cy, w, h, tx, ty) {
    var dx = tx - cx, dy = ty - cy;
    if (!dx && !dy) return { x: cx, y: cy };
    var k = Math.min(dx ? w / 2 / Math.abs(dx) : Infinity, dy ? h / 2 / Math.abs(dy) : Infinity);
    return { x: cx + dx * k, y: cy + dy * k };
  }

  function view(q, ctx) {
    var M = ctx.M, S = ctx.Script, el = ctx.el, div = ctx.div, btn = ctx.btn, field = ctx.field;
    q.notes = q.notes || [];
    var st = saved[q.id] || (saved[q.id] = { x: 40, y: 40, k: 1, items: true, fresh: true });
    var sel = null, pending = null, cards = {}, edgeList = [], problems = {}, raf = 0;

    var byId = function (id) { return q.scenes.find(function (s) { return s.id === id; }); };
    var noteById = function (id) { return q.notes.find(function (n) { return n.id === id; }); };

    // ---------- связи между сценами ----------
    function scriptsOf(s) { return [s.script].concat(s.end ? [] : s.choices.map(function (c) { return c.script; })); }
    function gotos(s) {
      var out = [];
      scriptsOf(s).forEach(function (src) {
        if (!src) return;
        S.commands(src).forEach(function (c) { if (c.op === 'goto' && q.scenes[c.num - 1]) out.push(q.scenes[c.num - 1].id); });
      });
      return out;
    }
    function links(s) { return (s.end ? [] : s.choices.map(function (c) { return c.to; }).filter(byId)).concat(gotos(s)); }
    function analyze() {
      var seen = {}, queue = [q.start];
      while (queue.length) { var id = queue.pop(), s = byId(id); if (!s || seen[id]) continue; seen[id] = 1; links(s).forEach(function (t) { queue.push(t); }); }
      problems = {};
      q.scenes.forEach(function (s) {
        var jumps = scriptsOf(s).some(function (src) { return S.commands(src).some(function (c) { return c.op === 'goto' || c.op === 'end'; }); });
        if (!seen[s.id]) problems[s.id] = 'НЕДОСТИЖИМА';
        else if (!s.end && !s.choices.length && !jumps) problems[s.id] = 'ТУПИК';
      });
    }

    // ---------- расстановка ----------
    function autoLayout() {
      var depth = {}, queue = [q.start], top = 0;
      depth[q.start] = 0;
      while (queue.length) {
        var id = queue.shift(), s = byId(id); if (!s) continue;
        links(s).forEach(function (t) { if (depth[t] == null) { depth[t] = depth[id] + 1; queue.push(t); top = Math.max(top, depth[t]); } });
      }
      var cols = {};
      q.scenes.forEach(function (s) { var d = depth[s.id] == null ? top + 1 : depth[s.id]; (cols[d] = cols[d] || []).push(s); });
      Object.keys(cols).forEach(function (d) { cols[d].forEach(function (s, i) { s.x = i * COLW; s.y = d * ROW; }); });
    }
    function free(x, y, self) {
      for (var i = 0; i < 300; i++) {
        var busy = q.scenes.some(function (o) { return o !== self && has(o.x) && Math.abs(o.x - x) < W + 24 && Math.abs(o.y - y) < H + 24; }) ||
          q.notes.some(function (n) { return n !== self && Math.abs(n.x - x) < W + 24 && Math.abs(n.y - y) < H + 24; });
        if (!busy) break;
        x += W + 48;
      }
      return { x: x, y: y };
    }
    function place(s) {
      var parent = q.scenes.find(function (o) { return o !== s && has(o.x) && links(o).indexOf(s.id) >= 0; });
      var p;
      if (parent) p = free(parent.x, parent.y + ROW, s);
      else {
        var placed = q.scenes.filter(function (o) { return o !== s && has(o.x); });
        p = free(Math.min.apply(null, [0].concat(placed.map(function (o) { return o.x; }))), Math.max.apply(null, [-ROW].concat(placed.map(function (o) { return o.y; }))) + ROW, s);
      }
      s.x = p.x; s.y = p.y;
    }
    function ensureCoords() {
      var missing = q.scenes.filter(function (s) { return !has(s.x) || !has(s.y); });
      if (!missing.length) return;
      if (missing.length === q.scenes.length) autoLayout(); else missing.forEach(place);
      ctx.touch(q);
    }

    // ---------- каркас ----------
    var wrap = div('bdw'), root = div('bd'), world = div('bd-world');
    var lo = svgEl('svg', { class: 'bd-svg' }), hi = svgEl('svg', { class: 'bd-svg' });
    world.append(lo, hi);
    var info = div('bd-info'), zoomText = el('span', { class: 'dim' }, '');
    var hud = div('bd-hud',
      btn('+', function () { zoomAt(root.clientWidth / 2, root.clientHeight / 2, st.k * 1.25); }),
      btn('−', function () { zoomAt(root.clientWidth / 2, root.clientHeight / 2, st.k / 1.25); }),
      btn('▣', function () { fit(); }), zoomText);
    hud.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-label', { '+': 'Приблизить', '−': 'Отдалить', '▣': 'Вписать всё в экран' }[b.textContent]); });
    var panel = div('bd-panel'); panel.hidden = true;
    root.append(world, info);
    wrap.append(root, hud, panel);

    function applyView() {
      world.style.transform = 'translate(' + st.x + 'px,' + st.y + 'px) scale(' + st.k + ')';
      root.style.backgroundPosition = st.x + 'px ' + st.y + 'px';
      root.style.backgroundSize = 24 * st.k + 'px ' + 24 * st.k + 'px';
      zoomText.textContent = Math.round(st.k * 100) + '%';
    }
    function zoomAt(px, py, nk) {
      nk = clamp(nk, KMIN, KMAX);
      var wx = (px - st.x) / st.k, wy = (py - st.y) / st.k;
      st.k = nk; st.x = px - wx * nk; st.y = py - wy * nk; applyView();
    }
    function bounds() {
      var all = q.scenes.map(function (s) { return [s.x, s.y, W, H]; }).concat(q.notes.map(function (n) { return [n.x, n.y, NW, NH]; }));
      if (!all.length) return { x: 0, y: 0, w: W, h: H };
      var x0 = Math.min.apply(null, all.map(function (r) { return r[0]; })), y0 = Math.min.apply(null, all.map(function (r) { return r[1]; }));
      var x1 = Math.max.apply(null, all.map(function (r) { return r[0] + r[2]; })), y1 = Math.max.apply(null, all.map(function (r) { return r[1] + r[3]; }));
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    function fit(first) {
      var b = bounds(), rw = root.clientWidth || 360, rh = root.clientHeight || 500;
      var k = clamp(Math.min((rw - 40) / b.w, (rh - 40) / b.h, 1.2), KMIN, KMAX);
      if (first && k < 0.5) {   // слишком мелко: показываем начало квеста крупнее
        var s = byId(q.start) || q.scenes[0]; k = 0.8; b = { x: s.x, y: s.y, w: W, h: H };
      }
      st.k = k; st.x = (rw - b.w * k) / 2 - b.x * k; st.y = (rh - b.h * k) / 2 - b.y * k; applyView();
    }
    function local(e) { var r = root.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function toWorld(p) { return { x: (p.x - st.x) / st.k, y: (p.y - st.y) / st.k }; }
    function centerWorld() { return toWorld({ x: root.clientWidth / 2, y: root.clientHeight / 2 }); }

    // ---------- карточки ----------
    function drawCard(s) {
      var tags = [];
      if (q.start === s.id) tags.push(['СТАРТ', 'accent']);
      if (s.end === 'win') tags.push(['ПОБЕДА', 'prompt']);
      if (s.end === 'lose') tags.push(['СМЕРТЬ', 'err']);
      if (s.enemy) tags.push(['⚔' + clip(s.enemy, 8), 'err']);
      if (s.give) tags.push(['+' + clip(s.give, 10), 'link']);
      if (problems[s.id]) tags.push([problems[s.id], 'err']);
      var unlinked = s.end ? 0 : s.choices.filter(function (c) { return !byId(c.to) && !c.script.trim(); }).length;
      if (unlinked) tags.push(['?×' + unlinked, 'err']);
      var cls = 'bd-card' + (s.end === 'win' ? ' win' : s.end === 'lose' ? ' lose' : q.start === s.id ? ' start' : '') + (problems[s.id] ? ' bad' : '') +
        (sel && sel.obj === s ? ' sel' : '') + (pending === s ? ' src' : '');
      var d = el('div', { class: cls, 'data-card': s.id, style: 'left:' + s.x + 'px;top:' + s.y + 'px' },
        el('div', { class: 'bd-hd' }, M.pad(s.num) + ' ' + s.name),
        el('div', { class: 'bd-tx' }, clip(s.text, 84) || '(пусто)'),
        el('div', { class: 'bd-ft' }, tags.map(function (t) { return el('span', { class: t[1] }, t[0] + ' '); })),
        s.end ? null : el('div', { class: 'bd-h', 'data-handle': s.id, 'aria-hidden': 'true' }, '►'));
      if (cards[s.id]) cards[s.id].replaceWith(d); else world.insertBefore(d, hi);
      cards[s.id] = d;
    }
    function drawNote(n) {
      var d = el('div', { class: 'bd-note' + (sel && sel.obj === n ? ' sel' : ''), 'data-note': n.id, style: 'left:' + n.x + 'px;top:' + n.y + 'px' },
        el('div', { class: 'bd-hd' }, '# заметка'), el('div', { class: 'bd-tx' }, clip(n.text, 150) || '(пусто)'));
      if (cards[n.id]) cards[n.id].replaceWith(d); else world.insertBefore(d, hi);
      cards[n.id] = d;
    }
    function drawAll() {
      Object.keys(cards).forEach(function (k) { cards[k].remove(); }); cards = {};
      analyze();
      q.scenes.forEach(drawCard); q.notes.forEach(drawNote);
      drawEdges(); drawInfo();
    }
    function drawInfo() {
      var exits = q.scenes.reduce(function (n, s) { return n + (s.end ? 0 : s.choices.length); }, 0);
      info.textContent = pending ? 'Куда ведёт выбор? Нажмите карточку или пустое место.' : 'сцен: ' + q.scenes.length + ' · выходов: ' + exits + ' · заметок: ' + q.notes.length;
      info.className = 'bd-info' + (pending ? ' prompt' : '');
    }

    // ---------- стрелки ----------
    function collectEdges() {
      var out = [], givers = {};
      q.scenes.forEach(function (s) {
        if (!s.end) s.choices.forEach(function (c) { if (byId(c.to)) out.push({ kind: 'choice', from: s.id, to: c.to, s: s, c: c }); });
        var seen = {};
        gotos(s).forEach(function (t) { if (!seen[t]) { seen[t] = 1; out.push({ kind: 'go', from: s.id, to: t }); } });
        S.list(s.give).forEach(function (i) { (givers[S.low(i)] = givers[S.low(i)] || []).push(s.id); });
        scriptsOf(s).forEach(function (src) { S.commands(src).forEach(function (c) { if (c.op === 'give') c.items.forEach(function (i) { (givers[S.low(i)] = givers[S.low(i)] || []).push(s.id); }); }); });
      });
      if (st.items) {
        var done = {};
        q.scenes.forEach(function (s) {
          if (s.end) return;
          s.choices.forEach(function (c) {
            S.list(c.need).forEach(function (i) {
              (givers[S.low(i)] || []).forEach(function (from) {
                var key = from + '>' + s.id + '>' + S.low(i);
                if (from === s.id || done[key]) return;
                done[key] = 1; out.push({ kind: 'item', from: from, to: s.id, label: '▸' + clip(i, 12) });
              });
            });
          });
        });
      }
      return out;
    }
    function labelOf(e) {
      if (e.label) return e.label;
      if (e.kind === 'go') return 'перейти';
      var c = e.c, t = clip(c.text || 'Далее', 13);
      if (c.need) t += ' [' + clip(c.need, 8) + ']';
      if (c.if) t += ' ?';
      if (c.script.trim()) t += ' {}';
      if (c.flee) t += ' ↩';
      return t;
    }
    function drawEdges() {
      raf = 0;
      lo.replaceChildren(); hi.replaceChildren();
      edgeList = collectEdges();
      var count = {}, seen = {};
      edgeList.forEach(function (e) { var k = e.from + '>' + e.to; count[k] = (count[k] || 0) + 1; });
      var labels = [];
      edgeList.forEach(function (e, n) {
        var a = byId(e.from), b = byId(e.to); if (!a || !b) return;
        var k = e.from + '>' + e.to, i = seen[k] = (seen[k] || 0) + 1, total = count[k];
        var cls = 'e ' + e.kind + (e.kind === 'choice' && e.c.need ? ' need' : '');
        var d, mid, tip, back;
        if (a === b) {
          var up = 46 + (i - 1) * 16;
          d = 'M' + (a.x + W * 0.7) + ',' + a.y + ' C' + (a.x + W * 0.7) + ',' + (a.y - up) + ' ' + (a.x + W * 0.3) + ',' + (a.y - up) + ' ' + (a.x + W * 0.3) + ',' + a.y;
          mid = { x: a.x + W / 2, y: a.y - up * 0.75 }; tip = { x: a.x + W * 0.3, y: a.y }; back = { x: a.x + W * 0.3, y: a.y - up * 0.4 };
        } else {
          var ca = { x: a.x + W / 2, y: a.y + H / 2 }, cb = { x: b.x + W / 2, y: b.y + H / 2 };
          var dx = cb.x - ca.x, dy = cb.y - ca.y, len = Math.hypot(dx, dy) || 1;
          var bend = (i - 1 - (total - 1) / 2) * 44 + (count[e.to + '>' + e.from] ? 24 : 0);
          var c = { x: (ca.x + cb.x) / 2 - dy / len * bend, y: (ca.y + cb.y) / 2 + dx / len * bend };
          var p1 = edgePoint(ca.x, ca.y, W, H, c.x, c.y), p2 = edgePoint(cb.x, cb.y, W, H, c.x, c.y);
          d = 'M' + p1.x + ',' + p1.y + ' Q' + c.x + ',' + c.y + ' ' + p2.x + ',' + p2.y;
          mid = { x: p1.x / 4 + c.x / 2 + p2.x / 4, y: p1.y / 4 + c.y / 2 + p2.y / 4 }; tip = p2; back = c;
        }
        var ux = tip.x - back.x, uy = tip.y - back.y, ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
        lo.append(svgEl('path', { class: cls, d: d }),
          svgEl('polygon', { class: 'ah ' + e.kind + (e.kind === 'choice' && e.c.need ? ' need' : ''), points: tip.x + ',' + tip.y + ' ' + (tip.x - ux * 11 - uy * 5) + ',' + (tip.y - uy * 11 + ux * 5) + ' ' + (tip.x - ux * 11 + uy * 5) + ',' + (tip.y - uy * 11 - ux * 5) }));
        if (e.kind === 'item' && !e.label) return;
        var gEl = svgEl('g', { class: 'lb ' + e.kind + (e.kind === 'choice' && e.c.need ? ' need' : ''), 'data-e': n });
        var hit = svgEl('path', { class: 'hit', d: d });
        var rect = svgEl('rect', {}), text = svgEl('text', { x: mid.x, y: mid.y, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, labelOf(e));
        gEl.append(hit, rect, text); hi.append(gEl); labels.push([rect, text, mid]);
      });
      labels.forEach(function (l) {
        var w = 0, h = 0;
        try { var bb = l[1].getBBox(); w = bb.width; h = bb.height; } catch (e) { /* не отрисовано */ }
        if (!w) { w = l[1].textContent.length * 9; h = 16; }
        l[0].setAttribute('x', l[2].x - w / 2 - 4); l[0].setAttribute('y', l[2].y - h / 2 - 2); l[0].setAttribute('width', w + 8); l[0].setAttribute('height', h + 4);
      });
    }
    function redrawEdges() { if (!raf) raf = requestAnimationFrame(drawEdges); }

    // ---------- выбор и нижняя панель ----------
    function select(obj, kind) {
      var old = sel; sel = obj ? { obj: obj, kind: kind } : null;
      if (old && old.obj !== obj) { if (old.kind === 'scene') drawCard(old.obj); else drawNote(old.obj); }
      if (sel) { if (kind === 'scene') drawCard(obj); else drawNote(obj); }
      drawPanel(); if (sel) reveal(obj, kind === 'scene' ? H : NH);
    }
    function reveal(o, h) {
      var room = root.clientHeight - panel.offsetHeight - 12, bottom = st.y + (o.y + h) * st.k, topEdge = st.y + o.y * st.k;
      if (bottom > room) st.y -= Math.min(bottom - room, topEdge - 8);
      applyView();
    }
    function drawPanel() {
      panel.replaceChildren();
      if (!sel) { panel.hidden = true; return; }
      panel.hidden = false;
      var o = sel.obj;
      var close = btn('×', function () { select(null); }, 'x'); close.setAttribute('aria-label', 'Закрыть');
      if (sel.kind === 'note') {
        panel.append(div('bd-row', el('h3', {}, 'Заметка'), close),
          field('ТЕКСТ', el('textarea', { value: o.text, maxlength: 1000, oninput: function () { o.text = this.value; ctx.touch(q); drawNote(o); } })),
          btn('Удалить заметку', function () { q.notes = q.notes.filter(function (x) { return x !== o; }); ctx.touch(q); select(null); cards[o.id] && cards[o.id].remove(); delete cards[o.id]; drawInfo(); }, 'danger'));
        return;
      }
      var s = o, upd = function (key) { return function () { s[key] = this.value; ctx.touch(q); drawCard(s); redrawEdges(); }; };
      var exits = s.end ? div('dim', 'У концовки нет выходов.') : div('stack',
        s.choices.map(function (c, i) {
          var t = byId(c.to);
          return btn('► ' + (t ? M.pad(t.num) + ' ' + clip(t.name, 18) : '???') + ' · ' + (clip(c.text, 26) || 'без текста'), function () { choiceModal(s, c); }, 'row');
        }),
        btn('+ ВЫХОД (или потяните ► на карточке)', function () { pending = s; drawCard(s); drawInfo(); select(null); }, 'dash'));
      panel.append(div('bd-row', el('h3', {}, 'Сцена ' + M.pad(s.num)), close),
        field('НАЗВАНИЕ', el('input', { value: s.name, maxlength: 200, oninput: upd('name') })),
        field('ТЕКСТ', el('textarea', { value: s.text, oninput: upd('text') })),
        field('ТИП СЦЕНЫ', el('select', { value: s.end, onchange: function () { s.end = this.value; ctx.touch(q); drawAll(); drawPanel(); } },
          el('option', { value: '' }, 'Обычная'), el('option', { value: 'win' }, 'Конец: победа'), el('option', { value: 'lose' }, 'Конец: поражение'))),
        field('ДАЁТ ПРЕДМЕТЫ (через запятую)', el('input', { value: s.give, maxlength: 500, oninput: function () { s.give = this.value; ctx.touch(q); drawCard(s); drawEdges(); } })),
        el('div', { class: 'dim' }, 'ВЫХОДЫ ИЗ СЦЕНЫ'), exits,
        ctx.fold('ВРАГ', s.enemy,
          field('ИМЯ ВРАГА (пусто, если врага нет)', el('input', { value: s.enemy, maxlength: 100, oninput: upd('enemy') })),
          field('ЧЕМ ПОБЕДИТЬ (через запятую)', el('input', { value: s.weakness, placeholder: 'пусто: любое оружие', oninput: function () { s.weakness = this.value; ctx.touch(q); } }))),
        ctx.fold('СКРИПТ СЦЕНЫ', s.script, ctx.scriptBox('ВЫПОЛНЯЕТСЯ ПРИ ВХОДЕ', s, q)),
        div('line',
          btn('ПОЛНЫЙ РЕДАКТОР', function () { ctx.openEditor(s.id); }),
          q.start === s.id ? div('accent', 'Это старт.') : btn('СДЕЛАТЬ СТАРТОМ', function () { q.start = s.id; ctx.touch(q); drawAll(); drawPanel(); })),
        q.scenes.length > 1 ? btn('Удалить сцену', function () {
          ctx.ask('Удалить сцену «' + s.name + '»?', 'Удалить', function () { ctx.removeScene(q, s); sel = null; pending = null; drawAll(); drawPanel(); });
        }, 'danger') : null);
    }

    // ---------- правка выбора ----------
    function choiceModal(s, c) {
      var sceneOptions = function () {
        return [el('option', { value: '' }, '— не выбрано —')].concat(q.scenes.map(function (x) { return el('option', { value: x.id }, M.pad(x.num) + ' ' + x.name); }), el('option', { value: '+' }, '+ новая сцена'));
      };
      var flee = s.enemy ? btn('Можно выбрать, пока враг жив: ' + (c.flee ? 'ДА' : 'НЕТ'), function () { c.flee = !c.flee; ctx.touch(q); choiceModal(s, c); }) : null;
      ctx.afterModal(function () { if (root.isConnected) { drawAll(); if (sel && sel.kind === 'scene') drawPanel(); } });
      ctx.modal(el('h3', {}, M.pad(s.num) + ' ' + s.name + ' → выбор'),
        field('ТЕКСТ ВЫБОРА', el('input', { value: c.text, placeholder: 'Что делает игрок', oninput: function () { c.text = this.value; ctx.touch(q); redrawEdges(); } })),
        field('ВЕДЁТ В СЦЕНУ', el('select', { value: c.to, onchange: function () {
          if (this.value === '+') { var n = newScene(s.x, s.y + ROW); c.to = n.id; ctx.touch(q); choiceModal(s, c); return; }
          c.to = this.value; ctx.touch(q); redrawEdges();
        } }, sceneOptions())),
        field('НУЖЕН ПРЕДМЕТ (необязательно)', el('input', { value: c.need, oninput: function () { c.need = this.value; ctx.touch(q); redrawEdges(); } })),
        field('ПОКАЗЫВАТЬ, ЕСЛИ', el('input', { value: c.if, placeholder: 'золото >= 3 и нет меч', oninput: function () { c.if = this.value; ctx.touch(q); redrawEdges(); } })),
        ctx.scriptBox('СКРИПТ ПРИ ВЫБОРЕ', c, q), flee,
        btn('Убрать выбор', function () { s.choices.splice(s.choices.indexOf(c), 1); ctx.touch(q); ctx.closeModal(); }, 'danger'),
        btn('ГОТОВО', ctx.closeModal, 'pri'));
    }

    // ---------- создание ----------
    function newScene(x, y) {
      var n = M.scene(q.scenes.length + 1), p = free(snap(x), snap(y), n);
      n.x = p.x; n.y = p.y; q.scenes.push(n); ctx.touch(q); drawCard(n); drawInfo(); return n;
    }
    function addChoice(from, to) {
      if (from.end) return ctx.toast('У концовки нет выходов');
      var c = { text: '', to: to.id, need: '', if: '', script: '', flee: false };
      from.choices.push(c); ctx.touch(q); drawAll(); choiceModal(from, c);
    }
    function sceneAt(w) {
      for (var i = q.scenes.length - 1; i >= 0; i--) { var s = q.scenes[i]; if (w.x >= s.x && w.x <= s.x + W && w.y >= s.y && w.y <= s.y + H) return s; }
      return null;
    }
    function linkTo(from, w) {
      var to = sceneAt(w) || newScene(w.x - W / 2, w.y - H / 2);
      addChoice(from, to);
    }

    // ---------- жесты ----------
    var pts = {}, g0 = null, mark = null, line = null;
    var dist = function (a, b) { return Math.hypot(a.x - b.x, a.y - b.y); };
    var two = function () { return Object.keys(pts).map(function (k) { return pts[k]; }); };
    function clearTemp() { if (line) { line.remove(); line = null; } if (mark) { mark.classList.remove('tgt'); mark = null; } }
    function tapEmpty(p) {
      if (pending) { var from = pending; pending = null; drawCard(from); var w = toWorld(p); return linkTo(from, w); }
      select(null);
    }
    function tapCard(obj, kind) {
      if (pending && kind === 'scene') { var from = pending; pending = null; drawCard(from); return addChoice(from, obj); }
      if (pending) { var f = pending; pending = null; drawCard(f); drawInfo(); }
      select(obj, kind);
    }
    function tapEdge(e) {
      if (e.kind === 'choice') return choiceModal(e.s, e.c);
      if (e.kind === 'go') { ctx.toast('Переход «перейти N» в скрипте сцены. Правьте скрипт в панели сцены.'); return select(byId(e.from), 'scene'); }
      ctx.toast('Предмет нужен для выбора в этой сцене; даётся в сцене, откуда идёт стрелка.');
    }

    root.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.bd-panel,.bd-hud')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { root.setPointerCapture(e.pointerId); } catch (x) { /* не критично */ }
      var p = local(e); pts[e.pointerId] = p;
      var all = two();
      if (all.length === 2) { g0 = { mode: 'pinch', d: dist(all[0], all[1]) || 1, mx: (all[0].x + all[1].x) / 2, my: (all[0].y + all[1].y) / 2, k: st.k, x: st.x, y: st.y }; clearTemp(); return; }
      if (all.length > 2) return;
      var t = e.target, h = t.closest('[data-handle]'), ed = t.closest('[data-e]'), c = t.closest('[data-card],[data-note]');
      g0 = { id: e.pointerId, sx: p.x, sy: p.y, moved: false, mode: 'pan', vx: st.x, vy: st.y };
      if (h) { g0.mode = 'link'; g0.from = byId(h.getAttribute('data-handle')); }
      else if (ed) { g0.mode = 'edge'; g0.edge = edgeList[+ed.getAttribute('data-e')]; }
      else if (c) {
        var isCard = c.hasAttribute('data-card'), obj = isCard ? byId(c.getAttribute('data-card')) : noteById(c.getAttribute('data-note')), w = toWorld(p);
        if (obj) { g0.mode = 'drag'; g0.obj = obj; g0.kind = isCard ? 'scene' : 'note'; g0.ox = w.x - obj.x; g0.oy = w.y - obj.y; g0.el = c; }
      }
    });
    root.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return;
      var p = pts[e.pointerId] = local(e);
      if (!g0) return;
      if (g0.mode === 'pinch') {
        var a = two(); if (a.length < 2) return;
        var nk = clamp(g0.k * dist(a[0], a[1]) / g0.d, KMIN, KMAX), mx = (a[0].x + a[1].x) / 2, my = (a[0].y + a[1].y) / 2;
        var wx = (g0.mx - g0.x) / g0.k, wy = (g0.my - g0.y) / g0.k;
        st.k = nk; st.x = mx - wx * nk; st.y = my - wy * nk; applyView(); return;
      }
      if (e.pointerId !== g0.id) return;
      if (!g0.moved && Math.hypot(p.x - g0.sx, p.y - g0.sy) > 8) {
        g0.moved = true;
        if (g0.mode === 'edge') { g0.mode = 'pan'; g0.vx = st.x; g0.vy = st.y; g0.sx = p.x; g0.sy = p.y; }
      }
      if (!g0.moved) return;
      var w = toWorld(p);
      if (g0.mode === 'pan') { st.x = g0.vx + p.x - g0.sx; st.y = g0.vy + p.y - g0.sy; applyView(); }
      else if (g0.mode === 'drag') {
        g0.obj.x = w.x - g0.ox; g0.obj.y = w.y - g0.oy;
        g0.el.style.left = g0.obj.x + 'px'; g0.el.style.top = g0.obj.y + 'px'; redrawEdges();
      } else if (g0.mode === 'link') {
        var f = g0.from;
        if (!line) { line = svgEl('line', { class: 'e go temp' }); hi.append(line); }
        line.setAttribute('x1', f.x + W); line.setAttribute('y1', f.y + H / 2); line.setAttribute('x2', w.x); line.setAttribute('y2', w.y);
        var over = sceneAt(w), node = over && cards[over.id];
        if (node !== mark) { if (mark) mark.classList.remove('tgt'); mark = node || null; if (mark) mark.classList.add('tgt'); }
      }
    });
    function release(e) {
      delete pts[e.pointerId];
      if (!g0) return;
      if (g0.mode === 'pinch') { if (Object.keys(pts).length < 2) g0 = null; return; }
      if (e.pointerId !== g0.id) return;
      var m = g0, p = local(e); g0 = null; clearTemp();
      if (e.type === 'pointercancel') { if (m.mode === 'drag' && m.moved) { drawAll(); } return; }
      if (m.mode === 'drag') {
        if (m.moved) { m.obj.x = snap(m.obj.x); m.obj.y = snap(m.obj.y); m.el.style.left = m.obj.x + 'px'; m.el.style.top = m.obj.y + 'px'; ctx.touch(q); drawEdges(); if (sel && sel.obj === m.obj) reveal(m.obj, m.kind === 'scene' ? H : NH); }
        else tapCard(m.obj, m.kind);
      } else if (m.mode === 'pan') { if (!m.moved) tapEmpty(p); }
      else if (m.mode === 'edge') { if (!m.moved) tapEdge(m.edge); }
      else if (m.mode === 'link') {
        if (m.moved) linkTo(m.from, toWorld(p));
        else { pending = m.from; select(null); drawCard(m.from); drawInfo(); }
      }
    }
    root.addEventListener('pointerup', release);
    root.addEventListener('pointercancel', release);
    // фокус на поле или прокрутка страницей не должны сдвигать доску мимо нашего положения
    root.addEventListener('scroll', function () { root.scrollLeft = 0; root.scrollTop = 0; });
    root.addEventListener('wheel', function (e) {
      if (e.target.closest('.bd-panel')) return;
      e.preventDefault(); var p = local(e); zoomAt(p.x, p.y, st.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12));
    }, { passive: false });

    // ---------- меню ----------
    function menu() {
      ctx.modal(el('h3', {}, 'Доска логики'),
        btn('Вписать всё в экран', function () { ctx.closeModal(); fit(); }),
        btn('Предметы на схеме: ' + (st.items ? 'ВКЛ' : 'ВЫКЛ'), function () { st.items = !st.items; ctx.closeModal(); drawEdges(); }),
        btn('Расставить карточки заново', function () {
          ctx.ask('Карточки сцен встанут по порядку: сверху старт, ниже то, куда он ведёт. Заметки не сдвинутся.', 'Расставить', function () { autoLayout(); ctx.touch(q); drawAll(); fit(); });
        }),
        btn('Как пользоваться', help),
        btn('Закрыть', ctx.closeModal));
    }
    function help() {
      ctx.modal(el('h3', {}, 'Как пользоваться'),
        div('pre', 'Карточка = сцена. Стрелка = выбор игрока.\n\n• Тяните карточку, чтобы переставить её.\n• Тяните пустое место: двигаете доску. Двумя пальцами: масштаб.\n• Нажмите карточку: внизу откроется правка сцены.\n• Потяните ► с края карточки на другую карточку: появится выбор. Если отпустить на пустом месте, там родится новая сцена.\n• Нажмите подпись на стрелке: текст выбора, нужный предмет, условие, скрипт.\n• Сплошная стрелка: выбор. Пунктир: переход скриптом. Точки: предмет едет от сцены, где его дают, к сцене, где он нужен.\n• [ключ] на стрелке: нужен предмет. «?»: есть условие. «{}»: есть скрипт.\n• Красная пунктирная рамка: в сцену не попасть или из неё некуда идти.'),
        btn('ПОНЯТНО', ctx.closeModal, 'pri'));
    }

    // ---------- запуск ----------
    ensureCoords();
    drawAll(); applyView();
    requestAnimationFrame(function () {
      if (!root.isConnected) return;
      if (st.fresh) { st.fresh = false; fit(true); if (!ctx.seenHelp()) { ctx.markHelp(); help(); } } else applyView();
    });

    return {
      node: wrap,
      actions: [
        btn('< СЦЕНЫ', function () { ctx.back(); }),
        btn('+ СЦЕНА', function () { var c = centerWorld(), n = newScene(c.x - W / 2, c.y - H / 2); select(n, 'scene'); }, 'pri'),
        btn('+ ЗАМЕТКА', function () {
          var c = centerWorld(), p = free(snap(c.x - NW / 2), snap(c.y - NH / 2)), n = { id: M.uid(), x: p.x, y: p.y, text: '' };
          q.notes.push(n); ctx.touch(q); drawNote(n); drawInfo(); select(n, 'note');
        }),
        btn('МЕНЮ', menu)
      ]
    };
  }

  g.Board = { view: view };
})(typeof window !== 'undefined' ? window : globalThis);
