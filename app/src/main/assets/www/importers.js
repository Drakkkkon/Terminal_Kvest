/* Импорт чужих форматов. Переносятся сцены, тексты и переходы; скрипты и переменные других движков не выполняются. */
(function (g) {
  'use strict';

  function decode(bytes) {
    if (bytes[0] === 0xFF && bytes[1] === 0xFE) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 0xFE && bytes[1] === 0xFF) return new TextDecoder('utf-16be').decode(bytes);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (e) { return new TextDecoder('windows-1251').decode(bytes); }
  }

  // Общий сборщик: сцены по именам, переходы по именам
  function Builder() {
    var list = [], map = new Map();
    return {
      list: list,
      add: function (key, title) {
        var k = String(key).trim().toLowerCase();
        if (map.has(k)) return map.get(k);
        var s = { id: 's' + (list.length + 1), key: k, name: String(title || key).trim(), lines: [], end: '', give: '', choices: [] };
        map.set(k, s); list.push(s); return s;
      },
      build: function (name, startKey, warnings) {
        var missing = new Set();
        var scenes = list.map(function (s) {
          var choices = s.choices.map(function (c) {
            var t = map.get(String(c.to).trim().toLowerCase());
            if (!t && c.to !== '') missing.add(c.to);
            return { text: c.text, to: t ? t.id : '', need: c.need || '' };
          });
          return { id: s.id, name: s.name, text: s.lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(), end: s.end || (choices.length ? '' : 'win'), give: s.give, choices: choices };
        });
        if (missing.size) warnings.push('Не найдены сцены для переходов: ' + Array.from(missing).slice(0, 5).join(', '));
        if (!scenes.length) throw new Error('Не найдено ни одной сцены');
        var start = map.get(String(startKey || '').toLowerCase());
        return { quest: g.Model.normalize({ name: name, updated: Date.now(), start: start ? start.id : scenes[0].id, scenes: scenes }), warnings: warnings };
      }
    };
  }

  /* ---------- Twine: Twee 3 и HTML (опубликованный квест или архив) ---------- */
  function twineLinks(scene, body, warn) {
    var rest = body.replace(/\[\[([\s\S]*?)\]\]/g, function (_, inner) {
      inner = inner.split('][')[0];
      var text, to, i;
      if ((i = inner.lastIndexOf('->')) >= 0) { text = inner.slice(0, i); to = inner.slice(i + 2); }
      else if ((i = inner.indexOf('<-')) >= 0) { to = inner.slice(0, i); text = inner.slice(i + 2); }
      else if ((i = inner.indexOf('|')) >= 0) { text = inner.slice(0, i); to = inner.slice(i + 1); }
      else { text = to = inner; }
      scene.choices.push({ text: text.trim(), to: to.trim() });
      return '';
    });
    if (/<<[\s\S]*?>>|\([a-z-]+:/i.test(rest)) { warn.add('Макросы и переменные Twine не переносятся'); rest = rest.replace(/<<[\s\S]*?>>/g, ''); }
    rest.split('\n').forEach(function (l) { scene.lines.push(l.replace(/\s+$/, '')); });
  }

  function twee(text, name) {
    var b = Builder(), warn = new Set(), start = '', title = name;
    var parts = text.replace(/\r/g, '').split(/^::(?!:)/m).slice(1);
    parts.forEach(function (p) {
      var nl = p.indexOf('\n'), head = (nl < 0 ? p : p.slice(0, nl)), body = nl < 0 ? '' : p.slice(nl + 1);
      var tags = (head.match(/\s\[([^\]]*)\]/) || [])[1] || '';
      var pn = head.replace(/\s*\{[\s\S]*\}\s*$/, '').replace(/\s+\[[^\]]*\]\s*$/, '').replace(/\\([\[\]{}\\])/g, '$1').trim();
      if (pn === 'StoryTitle') { title = body.trim() || name; return; }
      if (pn === 'StoryData') { try { start = JSON.parse(body).start || ''; } catch (e) {} return; }
      if (/^(StoryInit|StoryCaption|StoryMenu|StoryAuthor|StorySubtitle|PassageHeader|PassageFooter)$/.test(pn) || /\b(script|stylesheet)\b/.test(tags)) return;
      twineLinks(b.add(pn), body, warn);
    });
    return b.build(title, start || 'Start', Array.from(warn));
  }

  function unescapeHtml(s) {
    var m = { lt: '<', gt: '>', quot: '"', amp: '&', apos: "'" };
    return s.replace(/&(#x?[0-9a-f]+|lt|gt|quot|amp|apos);/gi, function (_, e) {
      if (e[0] !== '#') return m[e.toLowerCase()];
      var n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n <= 0x10FFFF ? String.fromCodePoint(n) : '';
    });
  }
  function attr(tag, n) { var m = tag.match(new RegExp('\\s' + n + '="([^"]*)"')); return m ? unescapeHtml(m[1]) : ''; }

  // Разбор без вставки в документ, чтобы чужой HTML ничего не выполнял
  function twineHtml(text, name) {
    var story = (text.match(/<tw-storydata\b[^>]*>/) || [])[0];
    if (!story) throw new Error('Это не квест Twine');
    var b = Builder(), warn = new Set(), startPid = attr(story, 'startnode'), start = '';
    var re = /(<tw-passagedata\b(?:"[^"]*"|[^>])*>)([\s\S]*?)<\/tw-passagedata>/g, m;
    while ((m = re.exec(text))) {
      var pn = attr(m[1], 'name');
      if (attr(m[1], 'pid') === startPid) start = pn;
      twineLinks(b.add(pn), unescapeHtml(m[2]), warn);
    }
    return b.build(attr(story, 'name') || name, start, Array.from(warn));
  }

  /* ---------- Ink (.ink): узлы ===, стежки =, выборы * и +, переходы -> ---------- */
  function ink(text, name) {
    var b = Builder(), warn = new Set(), knot = '', cur = b.add('__start', 'Начало'), pending = null, firstKnot = '';
    var target = function (t) { t = t.trim(); if (t === 'END' || t === 'DONE') { b.add('__end', 'Конец').end = 'win'; return '__end'; } return t; };
    var full = function (t) { return t.indexOf('__') === 0 || t.indexOf('.') >= 0 ? t : t; };
    var stitches = [];
    text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\r/g, '').split('\n').forEach(function (raw) {
      var l = raw.replace(/\/\/.*$/, '').trim(), m;
      if (!l) { if (!pending) cur.lines.push(''); return; }
      if (/^(VAR|CONST|LIST|INCLUDE|EXTERNAL|~)/.test(l) || /^\{/.test(l)) { warn.add('Переменные и условия Ink не переносятся'); return; }
      if ((m = l.match(/^={2,}\s*(?:function\s+)?([\p{L}\p{N}_]+)/u))) { knot = m[1]; if (!firstKnot) firstKnot = knot; cur = b.add(knot); pending = null; return; }
      if ((m = l.match(/^=\s*([\p{L}\p{N}_]+)/u))) {
        var key = knot + '.' + m[1];
        if (!cur.lines.join('').trim() && !cur.choices.length) cur.choices.push({ text: 'Далее', to: key });
        cur = b.add(key, m[1]); stitches.push({ short: m[1], knot: knot, key: key }); pending = null; return;
      }
      if ((m = l.match(/^[*+](?:\s*[*+])*\s*(.*)$/))) {
        var body = m[1].replace(/^\([^)]*\)\s*/, ''), to = '';
        if (/^\{/.test(body)) { warn.add('Условия у выборов Ink не переносятся'); body = body.replace(/^(\{[^}]*\}\s*)+/, ''); }
        var d = body.indexOf('->'); if (d >= 0) { to = target(body.slice(d + 2)); body = body.slice(0, d); }
        var label = body.replace(/\[([^\]]*)\].*$/, '$1').trim() || 'Далее';
        var reply = /\[/.test(body) ? (body.replace(/\[[^\]]*\]/, '')).trim() : '';
        pending = { choice: { text: label, to: to }, reply: reply };
        cur.choices.push(pending.choice); return;
      }
      if ((m = l.match(/^(.*?)->\s*([^\s]*)\s*$/))) {
        var t = target(m[2]);
        if (pending) {
          if (m[1].trim()) pending.reply = (pending.reply + '\n' + m[1].trim()).trim();
          if (!pending.choice.to) {
            if (pending.reply) { var mid = b.add('__r' + b.list.length, pending.choice.text); mid.lines.push(pending.reply); mid.choices.push({ text: 'Далее', to: t }); pending.choice.to = mid.key; }
            else pending.choice.to = t;
          }
          pending = null;
        } else { if (m[1].trim()) cur.lines.push(m[1].trim()); if (t) cur.choices.push({ text: 'Далее', to: t }); }
        return;
      }
      if (/^-/.test(l)) { warn.add('Сборки «-» в Ink перенесены неполно'); pending = null; l = l.replace(/^-+\s*/, ''); }
      if (pending) pending.reply = (pending.reply + '\n' + l).trim(); else cur.lines.push(l);
    });
    // короткие имена стежков внутри узла
    b.list.forEach(function (s) {
      var k = s.key.split('.')[0];
      s.choices.forEach(function (c) {
        var hit = stitches.find(function (x) { return x.knot.toLowerCase() === k && x.short.toLowerCase() === String(c.to).toLowerCase(); });
        if (hit) c.to = hit.key;
      });
    });
    var intro = b.list[0], start = '__start';
    if (!intro.lines.join('').trim() && intro.choices.length <= 1) {
      start = intro.choices.length ? intro.choices[0].to : firstKnot;
      b.list.shift();
    }
    return b.build(name, start, Array.from(warn));
  }

  /* ---------- URQ (.qst): метки :имя, p/pln, btn, goto, inv+, end ---------- */
  function urq(text, name) {
    var b = Builder(), warn = new Set(), cur = null, fall = false, n = 0;
    var src = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\r/g, '').replace(/\n[ \t]+_/g, '');
    src.split('\n').forEach(function (raw) {
      var l = raw.replace(/^\s+/, '').replace(/;.*$/, '');
      if (!l.trim()) return;
      if (l[0] === ':') {
        var next = b.add(l.slice(1));
        if (cur && fall && !cur.choices.length) cur.choices.push({ text: 'Далее', to: next.key });
        cur = next; fall = true; return;
      }
      if (!cur) { cur = b.add('__start', 'Начало'); fall = true; }
      l.split('&').forEach(function (cmd) {
        var m = cmd.trim().match(/^([^\s+\-=]+)([+\-=]?)\s*(.*)$/); if (!m) return;
        var c = m[1].toLowerCase(), op = m[2], arg = m[3];
        if (c === 'pln' || c === 'println') { cur.lines.push((n ? cur.lines.pop() : '') + arg); n = 0; }
        else if (c === 'p' || c === 'print') { var prev = n ? cur.lines.pop() : ''; cur.lines.push(prev + cmd.replace(/^\s*\S+\s?/, '')); n = 1; }
        else if (c === 'btn') { var i = arg.indexOf(','); if (i >= 0) cur.choices.push({ to: arg.slice(0, i).trim(), text: arg.slice(i + 1).trim() }); }
        else if (c === 'goto') { cur.choices.push({ to: arg.trim(), text: 'Далее' }); fall = false; n = 0; }
        else if (c === 'inv' && op === '+') { cur.give = arg.replace(/^\d+\s*,\s*/, '').trim(); }
        else if (c === 'end') { fall = false; n = 0; }
        else warn.add('Условия, переменные и часть команд URQ не переносятся');
      });
    });
    return b.build(name, b.list.length ? b.list[0].key : '', Array.from(warn));
  }

  /* ---------- QSP, текстовый исходник (.qsps / .txt) ---------- */
  function qsps(text, name) {
    var b = Builder(), warn = new Set(), cur = null, act = null, start = '';
    var q = "(?:'((?:[^']|'')*)'|\"((?:[^\"]|\"\")*)\")";
    var val = function (m, i) { return m[i] != null ? m[i].replace(/''/g, "'") : (m[i + 1] || '').replace(/""/g, '"'); };
    var run = function (cmd) {
      var m;
      if ((m = cmd.match(new RegExp('^(?:\\*pl|\\*p|\\*nl|pl|p|nl)?\\s*' + q + '$', 'i')))) { (act ? act.lines : cur.lines).push(val(m, 1)); return; }
      if ((m = cmd.match(new RegExp('^(?:goto|gt|xgoto|xgt)\\s+' + q, 'i')))) { if (act) act.choice.to = val(m, 1); else cur.choices.push({ text: 'Далее', to: val(m, 1) }); return; }
      if ((m = cmd.match(new RegExp('^addobj\\s+' + q, 'i'))) && !act) { cur.give = val(m, 1); return; }
      warn.add('Условия, переменные и часть команд QSP не переносятся');
    };
    var closeAct = function () {
      if (!act) return;
      if (act.lines.length) {
        var mid = b.add('__a' + b.list.length, act.choice.text); mid.lines = act.lines;
        if (act.choice.to) mid.choices.push({ text: 'Далее', to: act.choice.to }); else mid.choices.push({ text: 'Назад', to: cur.key });
        act.choice.to = mid.key;
      } else if (!act.choice.to) act.choice.to = cur.key;
      act = null;
    };
    text.replace(/\r/g, '').split('\n').forEach(function (raw) {
      var l = raw.trim(), m;
      if (!cur) { if (l[0] === '#') { cur = b.add(l.slice(1)); if (!start) start = cur.key; } return; }
      if (/^-{2,}/.test(l) || /^-\s*$/.test(l)) { closeAct(); cur = null; return; }
      if (!l || l[0] === '!') return;
      if ((m = l.match(new RegExp('^act\\s+' + q + '(?:\\s*,\\s*' + q + ')?\\s*:\\s*(.*)$', 'i')))) {
        closeAct();
        act = { choice: { text: val(m, 1), to: '' }, lines: [] }; cur.choices.push(act.choice);
        if (m[5].trim()) { m[5].split('&').forEach(function (c) { run(c.trim()); }); closeAct(); }
        return;
      }
      if (/^end\b/i.test(l)) { closeAct(); return; }
      l.split(/\s*&\s*(?=(?:[^'"]|'[^']*'|"[^"]*")*$)/).forEach(function (c) { if (c) run(c); });
    });
    return b.build(name, start, Array.from(warn));
  }

  /* ---------- ChoiceScript (.txt): *label, *choice, #вариант, *goto, *finish ---------- */
  function choicescript(text, name) {
    var b = Builder(), warn = new Set(), cur = b.add('__start', 'Начало'), choice = null, opt = null, optInd = 0, n = 0;
    var lines = text.replace(/\r/g, '').split('\n');
    lines.forEach(function (raw) {
      if (!raw.trim()) { cur.lines.push(''); return; }
      var ind = raw.match(/^\s*/)[0].length, l = raw.trim(), m;
      if (choice && l[0] === '#') {
        opt = b.add('__o' + (++n), l.slice(1)); optInd = ind; cur = opt;
        choice.scene.choices.push({ text: l.slice(1), to: opt.key }); return;
      }
      if (choice && opt && ind <= choice.ind) { choice = null; opt = null; }
      if ((m = l.match(/^\*label\s+(\S+)/))) {
        var s = b.add(m[1]);
        if (!cur.choices.length && !cur.end) cur.choices.push({ text: 'Далее', to: s.key });
        cur = s; choice = null; return;
      }
      if (/^\*(choice|fake_choice)\b/.test(l)) { choice = { scene: cur, ind: ind }; opt = null; return; }
      if ((m = l.match(/^\*goto\s+(\S+)/))) { cur.choices.push({ text: 'Далее', to: m[1] }); return; }
      if (/^\*(finish|ending)\b/.test(l)) { cur.end = 'win'; return; }
      if (l[0] === '*') { warn.add('Переменные, условия и главы ChoiceScript не переносятся'); return; }
      cur.lines.push(l);
    });
    return b.build(name, '__start', Array.from(warn));
  }

  /* ---------- Обычный текст: «# Сцена», строки «> Выбор -> Сцена» ---------- */
  function plain(text, name) {
    var b = Builder(), cur = null, title = name;
    text.replace(/\r/g, '').split('\n').forEach(function (l) {
      var m;
      if ((m = l.match(/^#\s+(.+)/))) { cur = b.add(m[1]); return; }
      if (!cur) { if (l.trim() && title === name) title = l.trim().slice(0, 100); return; }
      if ((m = l.match(/^\s*>\s*(.*?)\s*->\s*(.+?)\s*$/))) cur.choices.push({ text: m[1] || m[2], to: m[2] });
      else cur.lines.push(l);
    });
    if (!b.list.length) { cur = b.add(title); cur.lines = text.split('\n'); }
    return b.build(title, b.list[0].key, []);
  }

  /* ---------- Скомпилированный .qsp: строки UTF-16, каждый символ сдвинут на 5 ---------- */
  function qspBinary(bytes, name) {
    var lines = new TextDecoder('utf-16le').decode(bytes).split('\r\n');
    if (lines[0] !== 'QSPGAME') throw new Error('Этот .qsp в старом или неизвестном формате');
    var pos = 2;
    var next = function () {
      if (pos >= lines.length) throw new Error('Файл .qsp повреждён');
      return Array.from(lines[pos++], function (ch) { var c = ch.charCodeAt(0); return String.fromCharCode(c === 0xFFFB ? 5 : (c + 5) & 0xFFFF); }).join('');
    };
    var count = function () { var n = parseInt(next(), 10); if (!(n >= 0 && n <= 20000)) throw new Error('Файл .qsp повреждён'); return n; };
    if (next() !== 'No') throw new Error('Автор закрыл этот квест паролем, поэтому он не импортируется');
    var quote = function (s) { return "'" + s.replace(/'/g, "''") + "'"; };
    var src = [], locs = count();
    for (var i = 0; i < locs; i++) {
      var title = next().replace(/\r?\n/g, ' '), desc = next(), code = next(), acts = count();
      src.push('# ' + title);
      if (desc) desc.split(/\r?\n/).forEach(function (l) { src.push('*pl ' + quote(l)); });
      if (code) src.push(code);
      for (var a = 0; a < acts; a++) {
        next();
        var an = next().replace(/\r?\n/g, ' '), ac = next();
        src.push('act ' + quote(an) + ':', ac, 'end');
      }
      src.push('--- ' + title + ' ---');
    }
    return qsps(src.join('\n'), name);
  }

  /* ---------- Архивы: достаём все игры ---------- */
  var STRONG = ['qsp', 'qsps', 'qst', 'twee', 'tw', 'ink', 'json', 'html', 'htm'], WEAK = ['txt', 'md'], NESTED = ['zip', 'qsz', 'rar', '7z'];
  var MAX_FILE = 15 * 1024 * 1024, MAX_INPUT = 40 * 1024 * 1024, MAX_TOTAL = 60 * 1024 * 1024, MAX_GAMES = 30, MAX_ENTRIES = 500, MAX_SCENES = 5000, MAX_CHOICES = 20000;
  var TOO_LARGE = 'Файл больше 40 МБ';
  var TOO_BIG = 'Архив слишком большой после распаковки';
  var extOf = function (n) { return (n.split('.').pop() || '').toLowerCase(); };
  var useful = function (n) { var e = extOf(n); return (STRONG.indexOf(e) >= 0 || WEAK.indexOf(e) >= 0 || NESTED.indexOf(e) >= 0) && !/readme|license|прочти|прохожд|walkthrough|file_id/i.test(n); };
  function kind(b) {
    if (b[0] === 0x50 && b[1] === 0x4B && b[2] === 3 && b[3] === 4) return 'zip';
    if (b[0] === 0x52 && b[1] === 0x61 && b[2] === 0x72 && b[3] === 0x21) return 'rar';
    if (b[0] === 0x37 && b[1] === 0x7A && b[2] === 0xBC && b[3] === 0xAF) return '7z';
    return '';
  }
  function inflate(data, budget) {
    var reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = [], total = 0;
    var pump = function () {
      return reader.read().then(function (x) {
        if (x.done) return new Blob(parts).arrayBuffer().then(function (b) { return new Uint8Array(b); });
        total += x.value.length; budget.used += x.value.length;
        if (total > MAX_FILE) throw new Error('файл в архиве слишком большой');
        if (budget.used > MAX_TOTAL) { reader.cancel(); throw new Error(TOO_BIG); }
        parts.push(x.value); return pump();
      });
    };
    return pump();
  }
  function unzip(bytes) {
    var v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), end = -1;
    for (var i = bytes.length - 22; i >= 0 && i > bytes.length - 66000; i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) throw new Error('Архив повреждён');
    var n = v.getUint16(end + 10, true), p = v.getUint32(end + 16, true), files = [], total = 0;
    var budget = { used: 0 };
    for (var k = 0; k < n; k++) {
      var flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), full = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), off = v.getUint32(p + 42, true);
      var raw = bytes.subarray(p + 46, p + 46 + nl), fn;
      try { fn = new TextDecoder('utf-8', { fatal: true }).decode(raw); } catch (e) { fn = new TextDecoder('ibm866').decode(raw); }
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      var name = fn.split('/').pop();
      if (!name || !useful(name) || full > MAX_FILE || (total += full) > MAX_TOTAL) continue;
      files.push({ name: name, method: method, size: size, off: off, locked: flags & 1 });
    }
    if (files.length > MAX_ENTRIES) throw new Error('В архиве слишком много файлов');
    // по одному, чтобы память не росла от параллельной распаковки
    var out = [];
    return files.reduce(function (chain, f) {
      return chain.then(function () {
        if (f.locked) throw new Error('Архив закрыт паролем');
        var start = f.off + 30 + v.getUint16(f.off + 26, true) + v.getUint16(f.off + 28, true), data = bytes.slice(start, start + f.size);
        if (f.method === 0) {
          if ((budget.used += data.length) > MAX_TOTAL) throw new Error(TOO_BIG);
          out.push({ name: f.name, bytes: data }); return;
        }
        if (f.method !== 8) throw new Error('Такое сжатие архива не поддерживается');
        return inflate(data, budget).then(function (b) { out.push({ name: f.name, bytes: b }); });
      });
    }, Promise.resolve()).then(function () { return out; });
  }

  // RAR и 7z распаковывает 7-Zip, собранный в WebAssembly; всё происходит в памяти
  var sevenLoad;
  function sevenFactory() {
    if (g.SevenZipFactory) return Promise.resolve(g.SevenZipFactory);
    sevenLoad = sevenLoad || new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = '7zz.umd.js';
      s.onload = function () { res(g.SevenZip); }; s.onerror = function () { sevenLoad = null; rej(new Error('Распаковщик не загрузился')); };
      document.head.appendChild(s);
    });
    return sevenLoad;
  }
  function seven(bytes, type, log) {
    return sevenFactory().then(function (F) { return F({ print: function (l) { log.push(l); }, printErr: function (l) { log.push(l); }, stdin: function () { return null; } }); }).then(function (z) {
      z.FS.writeFile('/in.' + type, bytes); z.FS.mkdir('/out'); z.FS.chdir('/out');
      return z;
    });
  }
  var masks = function () { return STRONG.concat(WEAK, NESTED).map(function (e) { return '-ir!*.' + e; }); };
  // размеры из оглавления проверяются до распаковки; не прочиталось оглавление — не распаковываем
  var UNCHECKED = 'Не удалось проверить архив, поэтому он не распакован';
  function checkSizes(bytes, type) {
    var log = [];
    return seven(bytes, type, log).then(function (z) {
      var code;
      try { code = z.callMain(['l', '-slt', '-p-', '/in.' + type].concat(masks())); } catch (e) { code = -1; }
      if (code !== 0) throw new Error(log.some(function (l) { return /wrong password|can ?not open encrypted/i.test(l); }) ? 'Архив закрыт паролем' : UNCHECKED);
      var start = log.indexOf('----------'), total = 0, count = 0, entry = null;
      var close = function () {
        if (!entry || entry.folder) return;
        if (entry.size === null) throw new Error(UNCHECKED);
        total += entry.size; count++;
      };
      // после черты идут записи вида «Path = …», «Size = …»; пустой список (нет подходящих файлов) черты не имеет
      (start < 0 ? [] : log.slice(start + 1)).forEach(function (l) {
        var m;
        if (/^Path = /.test(l)) { close(); entry = { size: null, folder: false }; }
        else if (entry && (m = /^Size = (\d+)$/.exec(l))) entry.size = +m[1];
        else if (entry && (/^Folder = \+/.test(l) || /^Attributes = D/.test(l))) entry.folder = true;
      });
      close();
      if (total > MAX_TOTAL) throw new Error(TOO_BIG);
      if (count > MAX_ENTRIES) throw new Error('В архиве слишком много файлов');
    });
  }
  function un7z(bytes, type) {
    var log = [];
    return checkSizes(bytes, type).then(function () { return seven(bytes, type, log); }).then(function (z) {
      try { z.callMain(['x', '/in.' + type, '-y', '-p-', '-o/out'].concat(masks())); } catch (e) { /* код выхода проверяем по результату */ }
      var files = [], total = 0;
      (function walk(dir) {
        z.FS.readdir(dir).forEach(function (n) {
          if (n === '.' || n === '..') return;
          var path = dir + '/' + n, st = z.FS.lstat(path);
          if (z.FS.isDir(st.mode)) return walk(path);
          if (!z.FS.isFile(st.mode) || !useful(n) || !st.size || st.size > MAX_FILE || (total += st.size) > MAX_TOTAL) return;
          files.push({ name: n, bytes: z.FS.readFile(path) });
        });
      })('/out');
      if (!files.length && log.some(function (l) { return /wrong password|can ?not open encrypted/i.test(l); })) throw new Error('Архив закрыт паролем');
      return files;
    });
  }
  function extract(bytes) { var t = kind(bytes);
    if (g.OLD_WEBVIEW) return Promise.reject(new Error(g.OLD_WEBVIEW)); return t === 'zip' ? unzip(bytes) : un7z(bytes, t); }

  // Возвращает { games: [...], errors: [...] }
  function open(fileName, bytes, depth) {
    return Promise.resolve().then(function () {
      if (bytes.length > MAX_INPUT) throw new Error(TOO_LARGE);
      if (!kind(bytes)) {
        var r = run(fileName, bytes); return { games: [r], errors: [] };
      }
      return extract(bytes).then(function (files) {
        var out = { games: [], errors: [] };
        var nested = files.filter(function (f) { return NESTED.indexOf(extOf(f.name)) >= 0; });
        var main = files.filter(function (f) {
          var e = extOf(f.name);
          if (e === 'html' || e === 'htm') return /<tw-storydata\b/.test(decode(f.bytes));
          return STRONG.indexOf(e) >= 0;
        });
        if (!main.length && !nested.length) {
          var texts = files.filter(function (f) { return WEAK.indexOf(extOf(f.name)) >= 0; }).sort(function (a, b) { return b.bytes.length - a.bytes.length; });
          var marked = texts.filter(function (f) { return /^(#\s|\*(choice|label)|::\s*\S|:\S)/m.test(decode(f.bytes)); });
          main = marked.length ? marked : texts.slice(0, 1);
        }
        main.slice(0, MAX_GAMES).forEach(function (f) {
          try { out.games.push(run(f.name, f.bytes)); } catch (e) { out.errors.push(f.name + ': ' + e.message); }
        });
        var chain = Promise.resolve();
        if (!depth) nested.slice(0, 5).forEach(function (f) {
          chain = chain.then(function () { return open(f.name, f.bytes, 1); }).then(function (r) {
            out.games = out.games.concat(r.games).slice(0, MAX_GAMES); out.errors = out.errors.concat(r.errors);
          }).catch(function (e) { out.errors.push(f.name + ': ' + e.message); });
        });
        return chain.then(function () {
          if (!out.games.length) throw new Error(out.errors[0] || 'В архиве нет квестов в поддерживаемом формате');
          return out;
        });
      });
    });
  }

  // URQ из DOS-времён бывает в кодировке 866: тогда вместо русских слов получается каша из заглавных букв
  function decodeQuest(fileName, bytes) {
    var t = decode(bytes);
    if (/\.qst$/i.test(fileName) && /[\u0400-\u04FF]|Ї|Ў/.test(t) && !/[аеио]/.test(t)) t = new TextDecoder('ibm866').decode(bytes);
    return t;
  }

  // скомпилированный .qsp (новый или старый формат) либо исходник, названный .qsp
  function looksQsp(bytes) {
    if (bytes.length > MAX_FILE) return false;
    var wide = new TextDecoder('utf-16le').decode(bytes.subarray(0, 64));
    return /^QSPGAME\r\n/.test(wide) || /^\d{1,5}\r\n/.test(wide) || /^\d{1,5}\r\n/.test(decode(bytes.subarray(0, 16))) || /^\uFEFF?\s*#/.test(decode(bytes.subarray(0, 200)));
  }

  // Преобразует в сцены для редактора и, если есть родной движок, сохраняет оригинал для игры
  function run(fileName, bytes) {
    var name = fileName.replace(/\.[^.]+$/, '') || 'Импорт', r, failed;
    try { r = convert(fileName, bytes); } catch (e) { failed = e; }
    // слишком большой квест подвесил бы редактор
    if (r && (r.quest.scenes.length > MAX_SCENES || r.quest.scenes.reduce(function (n, s) { return n + s.choices.length; }, 0) > MAX_CHOICES)) { failed = new Error('Квест слишком большой: больше ' + MAX_SCENES + ' сцен или ' + MAX_CHOICES + ' выборов'); r = null; }
    var ext = (fileName.split('.').pop() || '').toLowerCase(), kind = '', head = bytes.length <= MAX_FILE ? decode(bytes) : '';
    if ((ext === 'qsp' && looksQsp(bytes)) || (r && r.format === 'QSP')) kind = 'qsp';
    else if (/<tw-storydata\b/.test(head)) kind = 'twine';
    else if (r && r.format === 'URQ') kind = 'urq';
    else if ((r && r.format === 'Ink') || /^\s*\{\s*"inkVersion"/.test(head)) kind = 'ink';
    if (failed) {
      if (!kind) throw failed;
      var s = g.Model.scene(1, 'Только игра', 'Эту игру нельзя разобрать на сцены для редактора. Нажмите «ИГРАТЬ»: она запустится как в оригинале.');
      s.end = 'win';
      r = { quest: g.Model.normalize({ name: name, updated: Date.now(), start: s.id, scenes: [s] }), warnings: [], format: { qsp: 'QSP', twine: 'Twine', urq: 'URQ', ink: 'Ink' }[kind] };
    }
    if (kind) {
      r.quest.original = kind; r.original = { kind: kind, name: fileName, bytes: bytes.slice() };
      r.warnings = r.warnings.length || failed ? ['Игра запускается как в оригинале, со скриптами. В редактор переносятся только сцены и переходы.'] : [];
    }
    return r;
  }
  function convert(fileName, bytes) {
    if (bytes.length > MAX_FILE) throw new Error('Файл больше 15 МБ');
    var ext = (fileName.match(/\.([^.]+)$/) || [])[1]; ext = (ext || '').toLowerCase();
    var name = fileName.replace(/\.[^.]+$/, '') || 'Импорт';
    if (ext === 'qsp') { var res = qspBinary(bytes, name); res.format = 'QSP'; return res; }
    if (/^qs[123]$/.test(ext)) throw new Error('Зашифрованные квесты URQ (.qs1–.qs3) не поддерживаются.');
    if (ext === 'qm' || ext === 'qmm') throw new Error('Квесты «Космических рейнджеров» пока не поддерживаются.');
    var t = decode(bytes), r, format;
    if (ext === 'qst') t = decodeQuest(fileName, bytes);
    if (/^\s*\{\s*"inkVersion"/.test(t)) throw new Error('Готовая игра Ink');
    if (/<tw-storydata\b/.test(t)) { format = 'Twine (HTML)'; r = twineHtml(t, name); }
    else if (/^\s*\{/.test(t)) {
      var o = JSON.parse(t); format = 'Терминал Квест';
      var q = g.Model.normalize(o.quest || o); r = { quest: q, warnings: [] };
    }
    else if (ext === 'twee' || ext === 'tw' || /^::\s*\S/m.test(t)) { format = 'Twee'; r = twee(t, name); }
    else if (ext === 'ink' || /^={2,}\s*[\p{L}\p{N}_]+/mu.test(t)) { format = 'Ink'; r = ink(t, name); }
    else if (ext === 'qsps' || ext === 'qsrc' || /^#\s*.+\n[\s\S]*?^-{2,}/m.test(t.replace(/\r/g, ''))) { format = 'QSP'; r = qsps(t, name); }
    else if (ext === 'qst' || /^\s*(btn\s+[^,\n]+,|pln\s)/mi.test(t)) { format = 'URQ'; r = urq(t, name); }
    else if (/^\s*\*(choice|label|finish)\b/m.test(t)) { format = 'ChoiceScript'; r = choicescript(t, name); }
    else if (ext === 'txt' || ext === 'md' || ext === '') { format = 'Текст'; r = plain(t, name); }
    else throw new Error('Неизвестный формат: .' + ext);
    r.format = format;
    return r;
  }
  g.Importers = { tooLarge: function (size) { return size > MAX_INPUT ? TOO_LARGE : ''; }, run: run, open: open, decode: decode, decodeQuest: decodeQuest };
})(typeof window !== 'undefined' ? window : globalThis);
