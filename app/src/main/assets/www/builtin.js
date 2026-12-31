/* Встроенные истории: разбор простой разметки. Они обновляются вместе с приложением и не попадают в аккаунт.
   #id Название            — сцена
   @art имя | @give вещь | @do команда скрипта | @win | @lose | @enemy имя : оружие
   > Текст выбора -> id    — выбор; дальше в скобках: [нужно вещь] [если условие] [делать команда; команда] [бегство]
   ? Текст -> id           — тайный выбор: кнопки нет, игрок набирает его сам
   «перейти #id» в командах заменяется номером сцены */
(function (g) {
  'use strict';
  var list = [];
  function parse(id, name, about, src, items) {
    var scenes = [], nums = {}, cur = null;
    src.split('\n').forEach(function (l) {
      var m;
      if ((m = l.match(/^#(\w+)\s+(.+)$/))) { cur = { id: m[1], name: m[2], text: [], script: [], choices: [], end: '', give: '', art: '' }; scenes.push(cur); nums[m[1]] = scenes.length; return; }
      if (!cur) return;
      if ((m = l.match(/^@(\w+)\s*(.*)$/))) {
        if (m[1] === 'art') cur.art = m[2]; else if (m[1] === 'give') cur.give = m[2]; else if (m[1] === 'do') cur.script.push(m[2]);
        else if (m[1] === 'win' || m[1] === 'lose') cur.end = m[1];
        else if (m[1] === 'enemy') { cur.enemy = m[2].split(':')[0].trim(); cur.weakness = (m[2].split(':')[1] || '').trim(); }
        else throw new Error(id + ': непонятная строка ' + l);
        return;
      }
      if ((m = l.match(/^([>?])\s*(.+?)\s*->\s*(\w+)\s*(.*)$/))) {
        var c = { text: m[2], to: m[3], secret: m[1] === '?', need: '', if: '', script: '', flee: false };
        m[4].replace(/\[(нужно|если|делать|бегство)\s*([^\]]*)\]/g, function (a, k, v) { if (k === 'нужно') c.need = v; if (k === 'если') c.if = v; if (k === 'делать') c.script = v.split(';').map(function (x) { return x.trim(); }).join('\n'); if (k === 'бегство') c.flee = true; return ''; });
        cur.choices.push(c); return;
      }
      cur.text.push(l);
    });
    var link = function (s) { return s.replace(/#(\w+)/g, function (a, k) { if (!nums[k]) throw new Error(id + ': нет сцены ' + k); return nums[k]; }); };
    scenes.forEach(function (s) { s.text = s.text.join('\n').trim(); s.script = link(s.script.join('\n')); s.choices.forEach(function (c) { if (!nums[c.to]) throw new Error(id + ': нет сцены ' + c.to); c.script = link(c.script); }); });
    var q = g.Model.normalize({ id: id, name: name, updated: 0, start: scenes[0].id, scenes: scenes, items: items || [] });
    q.scenes.forEach(function (s, i) { s.art = scenes[i].art; });
    q.about = about; q.builtin = true;
    return q;
  }
  // короткие истории из каталога Windows 0.4.0: одиннадцать строк
  function short(id, about, art, src) {
    var l = src.trim().split('\n'), a = +l[9], b = +l[10], to = function (i, good, next) { return i === good ? next : 'bad'; };
    var q = parse(id, l[0], about, '#a Начало\n' + (art ? '@art ' + art + '\n' : '') + l[1] + '\n> ' + l[2] + ' -> ' + to(0, a, 'b') + '\n> ' + l[3] + ' -> ' + to(1, a, 'b') + '\n#b Решение\n' + l[4] + '\n> ' + l[5] + ' -> ' + to(0, b, 'good') + '\n> ' + l[6] + ' -> ' + to(1, b, 'good') + '\n#good Развязка\n@win\n' + l[7] + '\n#bad Финал\n@lose\n' + l[8]);
    return q;
  }
  g.Builtin = { parse: parse, short: short, add: function (q) { list.push(q); }, all: function () { return list; }, find: function (id) { return list.find(function (q) { return q.id === id; }); } };
})(typeof window !== 'undefined' ? window : globalThis);
