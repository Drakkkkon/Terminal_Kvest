/* Проигрыватель URQ: исполняет исходный текст квеста со всеми переменными и условиями. */
(function (g) {
  'use strict';
  var low = function (s) { return String(s).trim().toLowerCase(); };

  function load(source) {
    var text = String(source).replace(/\r\n?/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n[ \t]*_/g, '');
    var lines = text.split('\n').map(function (l) { return l.replace(/^\s+/, ''); }), labels = new Map();
    lines.forEach(function (l, i) { if (l[0] === ':') { var n = low(l.slice(1).replace(/;.*$/, '')); if (!labels.has(n)) labels.set(n, i); } });
    return { lines: lines, labels: labels };
  }

  var MAX_STRING = 20000, MAX_TEXT = 200000;
  var cut = function (v) { return typeof v === 'string' && v.length > MAX_STRING ? v.slice(0, MAX_STRING) : v; };

  function Game(source) {
    var q = load(source), vars, inv, stack, pc, steps, queue, self = this;

    var get = function (name) {
      var k = low(name);
      if (k === 'rnd') return Math.random();
      var m = k.match(/^rnd(\d+)$/); if (m) return Math.floor(Math.random() * +m[1]) + 1;
      if (inv.has(k)) return inv.get(k).n;
      if (k.indexOf('inv_') === 0 && inv.has(k.slice(4))) return inv.get(k.slice(4)).n;
      return vars.has(k) ? vars.get(k) : 0;
    };
    var set = function (name, v) {
      var k = low(name);
      v = cut(v);
      if (k.indexOf('inv_') === 0) { if (v > 0) inv.set(k.slice(4), { name: name.trim().slice(4), n: v }); else inv.delete(k.slice(4)); }
      else vars.set(k, v);
    };

    // выражения: числа, "строки", переменные (в том числе из нескольких слов), арифметика, сравнения, and/or/not
    function evaluate(src) {
      var re = /\s*("[^"]*"|'[^']*'|\d+(?:\.\d+)?|<>|>=|<=|==|!=|[-+*\/()=<>]|[^\s"'+\-*\/()=<>!]+)/y, t = [], m;
      while ((m = re.exec(src))) t.push(m[1]);
      var i = 0, word = function (x) { return /^(and|or|not)$/i.test(x); };
      var isName = function (x) { return x !== undefined && !word(x) && !/^(<>|>=|<=|==|!=|[-+*\/()=<>])$/.test(x) && !/^["']|^\d/.test(x); };
      var atom = function () {
        var x = t[i++];
        if (x === undefined) return 0;
        if (x === '(') { var v = or(); i++; return v; }
        if (x === '-') return -atom();
        if (/^["']/.test(x)) return x.slice(1, -1);
        if (/^\d/.test(x) && !isName(t[i])) return +x;
        var name = x; while (isName(t[i])) name += ' ' + t[i++];
        return get(name);
      };
      var mul = function () { var v = atom(); while (t[i] === '*' || t[i] === '/') { var op = t[i++], b = atom(); v = op === '*' ? v * b : (b ? v / b : 0); } return v; };
      var add = function () { var v = mul(); while (t[i] === '+' || t[i] === '-') { var op = t[i++], b = mul(); v = cut(op === '+' ? v + b : v - b); } return v; };
      var cmp = function () {
        var v = add();
        while (/^(<>|>=|<=|==|!=|=|<|>)$/.test(t[i] || '')) {
          var op = t[i++], b = add(), a = v;
          if (typeof a === 'string' || typeof b === 'string') { a = low(a); b = low(b); }
          v = +({ '=': a == b, '==': a == b, '<>': a != b, '!=': a != b, '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b })[op];
        }
        return v;
      };
      var not = function () { if (/^not$/i.test(t[i] || '')) { i++; return +!not(); } return cmp(); };
      var and = function () { var v = not(); while (/^and$/i.test(t[i] || '')) { i++; var b = not(); v = +(!!v && !!b); } return v; };
      var or = function () { var v = and(); while (/^or$/i.test(t[i] || '')) { i++; var b = and(); v = +(!!v || !!b); } return v; };
      return or();
    }
    // подстановки #выражение$ внутри текста
    function subst(s) {
      for (var n = 0; n < 20 && s.indexOf('#') >= 0; n++) {
        var next = s.replace(/#([^#$]*)\$/, function (all, e) {
          if (e === '') return ' ';
          if (e === '/') return '\n';
          var v = e[0] === '%' ? get(e.slice(1)) : evaluate(e);
          return String(typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
        });
        if (next === s) break;
        s = cut(next);
      }
      return s;
    }

    function jump(label) {
      var i = q.labels.get(low(label));
      if (i === undefined) return false;
      var k = 'count_' + low(label); vars.set(k, (vars.get(k) || 0) + 1);
      vars.set('previous_loc', vars.get('current_loc') || ''); vars.set('current_loc', low(label));
      pc = i + 1; queue = [];
      return true;
    }

    // делит строку по «&», не трогая условие if целиком
    function split(line) {
      var out = [], depth = 0, cur = '';
      for (var i = 0; i < line.length; i++) {
        var c = line[i];
        if (!cur.trim() && /^(if\s)/i.test(line.slice(i))) { out.push(line.slice(i)); return out; }
        if (!cur.trim() && /^(pln|p|print|println|btn)(\s|$)/i.test(line.slice(i))) {
          var amp = line.indexOf('&', i); if (amp < 0) { out.push(line.slice(i)); return out; }
        }
        if (c === '#') depth++; if (c === '$' && depth) depth--;
        if (c === '&' && !depth) { out.push(cur); cur = ''; } else cur += c;
      }
      out.push(cur);
      return out;
    }

    function command(raw) {
      var s = raw.replace(/^\s+/, ''), m;
      if (!s || s[0] === ';' || s[0] === ':') return;
      if ((m = s.match(/^if\s+([\s\S]*?)\s+then(?:\s+|$)([\s\S]*)$/i))) {
        var parts = m[2].split(/(?:^|\s+)else(?:\s+|$)/i);
        var branch = evaluate(subst(m[1])) ? parts[0] : parts.slice(1).join(' else ');
        if (branch && branch.trim()) queue = split(branch).concat(queue);
        return;
      }
      s = subst(s);
      m = s.match(/^(\S+)\s?([\s\S]*)$/);
      var op = m[1].toLowerCase(), arg = m[2];
      if (op === 'pln' || op === 'println') self.text += arg + '\n';
      else if (op === 'p' || op === 'print') self.text += arg;
      else if (op === 'cls') self.text = '';
      else if (op === 'btn') { var c = arg.indexOf(','); if (c >= 0) self.buttons.push({ label: arg.slice(c + 1).trim(), to: arg.slice(0, c).trim() }); }
      else if (op === 'goto') { jump(arg); }
      else if (op === 'proc') { var back = { pc: pc, queue: queue }; if (jump(arg)) stack.push(back); }
      else if (op === 'end') { var r = stack.pop(); if (r) { pc = r.pc; queue = r.queue; } else self.stopped = true; }
      else if (op === 'inv+' || op === 'inv-') {
        var a = arg.match(/^\s*([^,]+),\s*(.+)$/), count = a ? Number(evaluate(a[1])) : 1, name = (a ? a[2] : arg).trim(), k = low(name);
        var old = inv.has(k) ? inv.get(k).n : 0, now = op === 'inv+' ? old + count : old - count;
        if (now > 0) inv.set(k, { name: name, n: now }); else inv.delete(k);
      }
      else if (op === 'invkill') { if (arg.trim()) inv.delete(low(arg)); else inv.clear(); }
      else if (op === 'perkill') { vars.clear(); inv.clear(); }
      else if (op === 'forget_btns') self.buttons = [];
      else if (op === 'anykey') self.wait = { type: 'key', name: arg.trim() };
      else if (op === 'input') self.wait = { type: 'input', name: arg.trim() };
      else if (op === 'instr') { var e = arg.match(/^([^=]+)=([\s\S]*)$/); if (e) set(e[1], e[2]); }
      else if (/^(pause|music|play|image|save|tokens|voice|quit)$/.test(op)) { if (op === 'quit') self.stopped = true; }
      else {
        var as = s.match(/^([^=<>]+)=([\s\S]+)$/);
        if (as) set(as[1], evaluate(as[2]));
      }
    }

    function go() {
      var deadline = Date.now() + 1500;
      while (!self.stopped && !self.wait) {
        if (++steps > 20000 || (!(steps % 16) && Date.now() > deadline)) { self.error = 'Квест зациклился.'; self.stopped = true; break; }
        if (queue.length) {
          command(queue.shift());
          if (self.text.length > MAX_TEXT) self.text = self.text.slice(-MAX_TEXT);
          if (self.buttons.length > 200) self.buttons.length = 200;
          continue;
        }
        if (pc >= q.lines.length) { self.stopped = true; break; }
        queue = split(q.lines[pc++]);
      }
    }
    function turn(fn) { self.text = ''; self.buttons = []; self.stopped = false; self.wait = null; self.error = ''; steps = 0; stack = []; fn(); go(); }

    this.start = function () { vars = new Map(); inv = new Map(); turn(function () { pc = 0; queue = []; var first = q.labels.keys().next(); if (!first.done) vars.set('current_loc', first.value); }); };
    this.press = function (i) { var b = self.buttons[i]; if (b) turn(function () { if (!jump(b.to)) { self.error = 'Нет метки «' + b.to + '»'; pc = q.lines.length; queue = []; } }); };
    this.answer = function (v) {
      var w = self.wait; if (!w) return; self.wait = null; steps = 0;
      if (w.name) set(w.name, w.type === 'input' && /^-?\d+(\.\d+)?$/.test(String(v).trim()) ? +v : String(v || ''));
      go();
    };
    this.inventory = function () { return Array.from(inv.values()).map(function (x) { return { name: x.name, n: x.n, usable: q.labels.has('use_' + low(x.name)) }; }); };
    this.use = function (name) { if (q.labels.has('use_' + low(name))) turn(function () { jump('use_' + name); }); };
    this.vars = function () { return vars; };
    // состояние между ходами: переменные, вещи, текст, кнопки и место в квесте
    this.save = function () { return self.error ? null : JSON.stringify({ vars: Array.from(vars), inv: Array.from(inv), pc: pc, queue: queue, stack: stack, text: self.text, buttons: self.buttons, stopped: self.stopped, wait: self.wait }); };
    this.load = function (s) {
      try {
        var o = JSON.parse(s); if (!(o.pc >= 0 && o.pc <= q.lines.length) || !Array.isArray(o.buttons)) return false;
        vars = new Map(o.vars); inv = new Map(o.inv); pc = o.pc; queue = o.queue; stack = o.stack; steps = 0;
        self.text = String(o.text); self.buttons = o.buttons.map(function (b) { return { label: String(b.label), to: String(b.to) }; }); self.stopped = !!o.stopped; self.wait = o.wait || null; self.error = '';
        return true;
      } catch (e) { return false; }
    };
  }
  g.Urq = { Game: Game };
})(typeof window !== 'undefined' ? window : globalThis);
