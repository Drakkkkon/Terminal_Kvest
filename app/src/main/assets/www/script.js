/* Скрипты квестов: короткий язык на русском. Никакого eval: каждая строка разбирается вручную. */
(function (g) {
  'use strict';
  var L = 'A-Za-zА-Яа-яЁё_';
  var NAME = '[' + L + '][' + L + '0-9 ]*?';
  var low = function (s) { return String(s).trim().toLowerCase().replace(/\s+/g, ' '); };
  var list = function (s) { return String(s || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean); };

  function has(st, item) { return st.items.some(function (i) { return low(i) === low(item); }); }
  function give(st, item) { if (item && !has(st, item)) st.items.push(item.trim()); }
  function drop(st, item) { st.items = st.items.filter(function (i) { return low(i) !== low(item); }); }

  // выражение: числа, переменные, + - *, скобки, «случайно 1 6»
  function value(src, st) {
    var text = low(src).replace(/случайно (\d+) (\d+)/g, function (m, a, b) { return String(Math.floor(Math.random() * (Math.abs(b - a) + 1)) + Math.min(+a, +b)); });
    var re = new RegExp('\\s*(\\d+|[-+*()]|[' + L + '][' + L + '0-9]*(?: [' + L + '0-9]+)*)\\s*', 'y'), t = [], m;
    while (re.lastIndex < text.length) { m = re.exec(text); if (!m) throw new Error('непонятное выражение «' + src + '»'); t.push(m[1]); }
    var i = 0;
    var atom = function () {
      var x = t[i++];
      if (x === '-') return -atom();
      if (x === '(') { var v = sum(); if (t[i++] !== ')') throw new Error('не закрыта скобка'); return v; }
      if (x === undefined || /^[+*)]$/.test(x)) throw new Error('непонятное выражение «' + src + '»');
      return /^\d+$/.test(x) ? +x : Number(Object.prototype.hasOwnProperty.call(st.vars, x) ? st.vars[x] : 0);
    };
    var mul = function () { var v = atom(); while (t[i] === '*') { i++; v *= atom(); } return v; };
    var sum = function () { var v = mul(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + mul() : v - mul(); return v; };
    var r = sum();
    if (i < t.length) throw new Error('непонятное выражение «' + src + '»');
    return r;
  }

  function test(cond, st) {
    if (!String(cond || '').trim()) return true;
    return low(cond).split(' или ').some(function (part) {
      return part.split(' и ').every(function (a) {
        var m;
        if ((m = a.match(/^есть (.+)$/))) return has(st, m[1]);
        if ((m = a.match(/^нет (.+)$/))) return !has(st, m[1]);
        if ((m = a.match(/^убит (.+)$/))) return !!st.killed[m[1]];
        if ((m = a.match(/^жив (.+)$/))) return !st.killed[m[1]];
        if ((m = a.match(/^(.+?)\s*(>=|<=|!=|==|=|>|<)\s*(.+)$/))) {
          var x = value(m[1], st), y = value(m[3], st);
          return { '>=': x >= y, '<=': x <= y, '!=': x !== y, '==': x === y, '=': x === y, '>': x > y, '<': x < y }[m[2]];
        }
        throw new Error('непонятное условие «' + a + '»');
      });
    });
  }

  // разбор одной команды в { op, ... }
  function parse(line) {
    var s = line.trim(), m;
    if (!s || s.startsWith('//') || s.startsWith(';')) return null;
    if ((m = s.match(/^если\s+([^:]+):\s*(.+)$/i))) return { op: 'if', cond: m[1], then: m[2].split(';').map(parse).filter(Boolean) };
    if ((m = s.match(/^дать\s+(.+)$/i))) return { op: 'give', items: list(m[1]) };
    if ((m = s.match(/^забрать\s+(.+)$/i))) return { op: 'drop', items: list(m[1]) };
    if ((m = s.match(/^сказать\s+(.+)$/i))) return { op: 'say', text: m[1] };
    if ((m = s.match(/^перейти\s+0*(\d+)$/i))) return { op: 'goto', num: +m[1] };
    if (/^победа$/i.test(s)) return { op: 'end', end: 'win' };
    if (/^смерть$/i.test(s)) return { op: 'end', end: 'lose' };
    if ((m = s.match(new RegExp('^(' + NAME + ')\\s*(\\+=|-=|=|\\+|-)\\s*(.+)$')))) return { op: 'set', name: low(m[1]), how: m[2][0], expr: m[3] };
    throw new Error('непонятная команда «' + s + '»');
  }

  var fill = function (text, st) {
    return String(text).replace(/\{([^{}\n]{1,60})\}/g, function (all, n) { var k = low(n); return Object.prototype.hasOwnProperty.call(st.vars, k) ? String(st.vars[k]) : all; });
  };

  // выполняет скрипт; возвращает { goto, end, say[], errors[] }
  function run(src, st) {
    var out = { goto: 0, end: '', say: [], errors: [] };
    var exec = function (c) {
      if (out.goto || out.end) return;
      if (c.op === 'if') { if (test(c.cond, st)) c.then.forEach(exec); }
      else if (c.op === 'give') c.items.forEach(function (i) { give(st, i); });
      else if (c.op === 'drop') c.items.forEach(function (i) { drop(st, i); });
      else if (c.op === 'say') out.say.push(fill(c.text, st));
      else if (c.op === 'goto') out.goto = c.num;
      else if (c.op === 'end') out.end = c.end;
      else {
        var v = value(c.expr, st), old = Number(Object.prototype.hasOwnProperty.call(st.vars, c.name) ? st.vars[c.name] : 0);
        st.vars[c.name] = c.how === '=' ? v : c.how === '+' ? old + v : old - v;
      }
    };
    String(src || '').split('\n').forEach(function (line, i) {
      try { var c = parse(line); if (c) exec(c); } catch (e) { out.errors.push('строка ' + (i + 1) + ': ' + e.message); }
    });
    return out;
  }

  var state = function () { return { items: [], vars: Object.create(null), killed: Object.create(null), dead: Object.create(null) }; };

  // все команды скрипта, включая спрятанные внутри «если»
  function commands(src) {
    var out = [];
    var walk = function (c) { out.push(c); if (c.then) c.then.forEach(walk); };
    String(src || '').split('\n').forEach(function (l) { try { var c = parse(l); if (c) walk(c); } catch (e) { /* ошибки показывает problems */ } });
    return out;
  }
  function problems(src, scenes) {
    var out = [];
    String(src || '').split('\n').forEach(function (line, i) {
      try {
        var check = function (c) {
          if (c.op === 'if') { test(c.cond, state()); c.then.forEach(check); }
          if (c.op === 'set') value(c.expr, state());
          if (c.op === 'goto' && (c.num < 1 || c.num > scenes)) throw new Error('нет сцены ' + c.num);
        };
        var c = parse(line); if (c) check(c);
      } catch (e) { out.push('строка ' + (i + 1) + ': ' + e.message); }
    });
    return out;
  }
  // после удаления сцены номера «перейти N» сдвигаются вместе со сценами
  function renumber(src, removed) {
    return String(src || '').replace(/(перейти\s+)0*(\d+)/gi, function (all, cmd, n) { n = +n; return cmd + (n === removed ? 0 : n > removed ? n - 1 : n); });
  }

  g.Script = { run: run, test: test, fill: fill, state: state, has: has, give: give, list: list, low: low, commands: commands, problems: problems, renumber: renumber };
})(typeof window !== 'undefined' ? window : globalThis);
