/* Карта пройденного: комнаты и ходы строятся сами по сценам любого квеста. */
(function (g) {
  'use strict';
  var W = 220, H = 176, NS = 'http://www.w3.org/2000/svg';
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rand(seed) { var a = seed || 1; return function () { a = Math.imul(a ^ a >>> 15, 2246822519) + 0x6D2B79F5 | 0; var t = a ^ a >>> 13; return (t >>> 0) / 4294967296; }; }
  var DIRS = [[1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 0], [-1, 1], [-1, -1], [2, 0], [0, 2], [0, -2], [2, 1], [2, -1], [-2, 0], [1, 2], [1, -2], [-1, 2], [-1, -2], [-2, 1], [-2, -1]];

  // места не зависят от того, что уже открыто: карта не «прыгает» по ходу игры
  function layout(q) {
    var pos = {}, busy = {}, by = {}, queue = [];
    q.scenes.forEach(function (s) { by[s.id] = s; });
    var put = function (id, x, y, dx, dy) { pos[id] = { x: x, y: y, dx: dx, dy: dy }; busy[x + ',' + y] = 1; queue.push(id); };
    put(q.start, 0, 0, 1, 0);
    for (var n = 0; n < queue.length && n < 5000; n++) {
      var s = by[queue[n]], p = pos[queue[n]]; if (!s) continue;
      s.choices.forEach(function (c) {
        if (!c.to || pos[c.to] || !by[c.to]) return;
        var r = hash(c.to), best = null, score = 1e9;
        for (var ring = 1; !best && ring < 40; ring++) DIRS.forEach(function (d, k) {
          var x = p.x + d[0] * ring, y = p.y + d[1] * ring; if (busy[x + ',' + y]) return;
          var v = Math.abs(d[0]) + Math.abs(d[1]) * 1.1 - (d[0] * p.dx + d[1] * p.dy) * 0.45 + ((r >> (k % 24)) & 3) * 0.12;
          if (v < score) { score = v; best = [x, y, Math.sign(d[0]), Math.sign(d[1])]; }
        });
        put(c.to, best[0], best[1], best[2], best[3]);
      });
    }
    Object.keys(pos).forEach(function (id) {
      var r = rand(hash(id)), p = pos[id]; r();
      p.cx = p.x * W + (r() - .5) * 46; p.cy = p.y * H + (r() - .5) * 40;
      var k = 8 + Math.floor(r() * 3), rx = 66 + r() * 16, ry = 46 + r() * 12, pts = [];
      for (var i = 0; i < k; i++) { var a = (i + .3 * (r() - .5)) / k * 2 * Math.PI, f = .84 + r() * .24; pts.push([Math.round(p.cx + Math.cos(a) * rx * f), Math.round(p.cy + Math.sin(a) * ry * f)]); }
      p.pts = pts;
    });
    return pos;
  }
  var cache = { key: '', pos: null };
  function places(q) {
    var key = q.id + ':' + q.updated + ':' + q.scenes.length + ':' + q.start;
    if (cache.key !== key) cache = { key: key, pos: layout(q) };
    return cache.pos;
  }
  function svg(tag, at, text) { var e = document.createElementNS(NS, tag); Object.keys(at).forEach(function (k) { e.setAttribute(k, at[k]); }); if (text != null) e.textContent = text; return e; }
  function lines(name) {
    var out = [''], w = String(name).split(/\s+/);
    w.forEach(function (x) { var l = out[out.length - 1]; if (l && (l + ' ' + x).length > 14) out.push(x); else out[out.length - 1] = l ? l + ' ' + x : x; });
    if (out.length > 2) { out = out.slice(0, 2); out[1] = out[1].slice(0, 12) + '…'; }
    return out.map(function (l) { return l.length > 16 ? l.slice(0, 15) + '…' : l; });
  }

  /* open: [{ n, to }] — варианты, доступные сейчас; w и h — место на экране; full — вся карта */
  function view(q, run, open, w, h, full) {
    var pos = places(q), by = {}, seen = {}, dim = {}, edges = {}, here = pos[run.at];
    q.scenes.forEach(function (s) { by[s.id] = s; });
    if (!here) return null;
    run.seen.forEach(function (id) { if (pos[id]) seen[id] = 1; });
    seen[run.at] = 1;
    var edge = function (a, b) { if (a !== b) edges[a < b ? a + '|' + b : b + '|' + a] = [a, b]; };
    Object.keys(seen).forEach(function (id) {
      by[id].choices.forEach(function (c) {
        if (!pos[c.to] || c.secret) return;
        if (seen[c.to]) edge(id, c.to);
        // закрытые условием ходы на карте не выдаются
        else if (!c.need && !c.if) { dim[c.to] = 1; edge(id, c.to); }
      });
    });
    open.forEach(function (o) { if (o.to && pos[o.to] && o.to !== run.at) { if (!seen[o.to]) dim[o.to] = 1; edge(run.at, o.to); } });
    (run.path || []).forEach(function (id, i, a) { if (i && pos[id] && pos[a[i - 1]] && seen[id] && seen[a[i - 1]]) edge(a[i - 1], id); });

    var ids = Object.keys(seen).concat(Object.keys(dim)), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    ids.forEach(function (id) { var p = pos[id]; x0 = Math.min(x0, p.cx - 100); x1 = Math.max(x1, p.cx + 100); y0 = Math.min(y0, p.cy - 78); y1 = Math.max(y1, p.cy + 78); });
    var bw = x1 - x0, bh = y1 - y0, vx = x0, vy = y0, vw = bw, vh = bh, k = .82;
    if (full) { w = Math.round(bw * k); h = Math.round(bh * k); }
    else {
      vw = Math.min(Math.max(bw, bh * w / h, 420), Math.max(w / k, 420)); vh = vw * h / w;
      var fit = function (lo, hi, size, at) { return hi - lo <= size ? (lo + hi - size) / 2 : Math.min(hi - size, Math.max(lo, at - size / 2)); };
      vx = fit(x0, x1, vw, here.cx); vy = fit(y0, y1, vh, here.cy);
    }
    var root = svg('svg', { class: 'map', width: w, height: h, viewBox: [vx, vy, vw, vh].map(Math.round).join(' '), role: 'img', 'aria-label': 'Карта. Вы здесь: ' + by[run.at].name + '. Открыто сцен: ' + Object.keys(seen).length });
    root.dataset.x = Math.round((here.cx - vx) * w / vw); root.dataset.y = Math.round((here.cy - vy) * h / vh);
    var defs = svg('defs', {}), pat = svg('pattern', { id: 'scanfill', width: 8, height: 7, patternUnits: 'userSpaceOnUse' });
    pat.append(svg('path', { d: 'M0 3.5H8', class: 'scanline' })); defs.append(pat); root.append(defs);
    var near = function (p) { return p.cx > vx - 160 && p.cx < vx + vw + 160 && p.cy > vy - 140 && p.cy < vy + vh + 140; };
    var d = function (a, b) { return 'M' + Math.round(a.cx) + ' ' + Math.round(a.cy) + 'L' + Math.round(b.cx) + ' ' + Math.round(b.cy); };
    var solid = '', dotted = '';
    Object.keys(edges).forEach(function (k) { var e = edges[k], a = pos[e[0]], b = pos[e[1]]; if (!near(a) && !near(b)) return; if (seen[e[0]] && seen[e[1]]) solid += d(a, b); else dotted += d(a, b); });
    root.append(svg('path', { d: dotted || 'M0 0', class: 'way far' }), svg('path', { d: solid || 'M0 0', class: 'way wall' }), svg('path', { d: solid || 'M0 0', class: 'way floor' }));
    ids.forEach(function (id) {
      var p = pos[id]; if (!near(p)) return;
      root.append(svg('polygon', { points: p.pts.map(function (a) { return a.join(','); }).join(' '), class: 'room ' + (id === run.at ? 'now' : seen[id] ? 'known' : 'far') }));
    });
    var trail = (run.path || []).slice(-40).filter(function (id) { return pos[id]; });
    if (trail.length > 1) root.append(svg('polyline', { points: trail.map(function (id) { return Math.round(pos[id].cx) + ',' + Math.round(pos[id].cy); }).join(' '), class: 'trail' }));
    root.append(svg('circle', { cx: here.cx, cy: here.cy - 12, r: 17, class: 'halo' }), svg('circle', { cx: here.cx, cy: here.cy - 12, r: 7, class: 'dot' }));
    Object.keys(seen).forEach(function (id) {
      var p = pos[id]; if (!near(p)) return;
      lines(by[id].name).forEach(function (l, i) { root.append(svg('text', { x: p.cx, y: p.cy + (id === run.at ? 22 : 2) + i * 18, class: 'name' + (id === run.at ? ' now' : '') }, l)); });
    });
    var used = {};
    open.forEach(function (o) {
      var p = pos[o.to]; if (!p || o.to === run.at) return;
      var t = .5 + (used[o.to] || 0) * .13; used[o.to] = (used[o.to] || 0) + 1;
      var x = here.cx + (p.cx - here.cx) * t, y = here.cy + (p.cy - here.cy) * t;
      root.append(svg('circle', { cx: x, cy: y, r: 15, class: 'door' }), svg('text', { x: x, y: y + 6, class: 'num' }, String(o.n)));
    });
    return root;
  }
  g.QuestMap = { view: view, layout: layout };
})(typeof window !== 'undefined' ? window : globalThis);
