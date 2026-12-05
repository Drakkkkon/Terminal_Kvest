/* Списки игр и ссылки на файлы с сайтов квестов. Страницы разбираются без выполнения их скриптов. */
(function (g) {
  'use strict';
  var FILE = /\.(zip|qsz|rar|7z|qsp|qsps|qst|twee|tw|ink|html?|txt)(\?|$)/i;
  var clean = function (s) { return String(s || '').replace(/\s+/g, ' ').trim(); };
  var all = function (d, sel) { return Array.prototype.slice.call(d.querySelectorAll(sel)); };
  var abs = function (href, base) { try { var u = new URL(href, base); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch (e) { return ''; } };
  var html = function (t) { return new DOMParser().parseFromString(t, 'text/html'); };
  var uniq = function (list, key) { var seen = new Set(); return list.filter(function (x) { if (!x[key] || seen.has(x[key])) return false; seen.add(x[key]); return true; }); };
  var fileName = function (u) { try { return decodeURIComponent(u.split('?')[0].split('/').pop()); } catch (e) { return u.split('/').pop(); } };

  // Код поискового запроса базы crem (тот же, что строит сам сайт)
  var DICT = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ~-_.!*'(),$";
  function varint(x) {
    var head = Math.floor(DICT.length / 2), trunk = DICT.length - head, r = '';
    while (x >= head) { x -= head; r += DICT[head + x % trunk]; x = Math.floor(x / trunk); }
    return r + DICT[x];
  }
  function cremQuery(platform, text) {
    var q = '02';                                   // сначала новые
    if (text) q += varint(1) + varint(1) + varint(text.length) + Array.from(text, function (c) { return varint(c.charCodeAt(0)); }).join('');
    if (platform) q += varint(66) + varint(1) + varint(platform);   // метка «Платформа»
    return q + '3g';                                // «можно скачать»
  }

  var SOURCES = [
    { id: 'qsp', group: 'ru', name: 'QSP', about: 'Игры с qsp.org',
      list: function (s) { return 'https://qsp.org/games?page=' + (s.page + 1); },
      parse: function (t, url, s) {
        var d = html(t);
        var items = uniq(all(d, 'a[href*="/games/"]').map(function (a) {
          var u = abs(a.getAttribute('href'), url);
          return { title: clean(a.textContent), url: /\/games\/\d+[^\/?#]*$/.test(u) ? u : '' };
        }).filter(function (x) { return x.title; }), 'url');
        return { items: items, more: !!d.querySelector('a[href*="page=' + (s.page + 2) + '"]') };
      },
      direct: function (item) { return [{ label: 'Скачать', url: item.url + '/download' }]; } },
    { id: 'urq', group: 'ru', name: 'URQ', about: 'Квесты с urq.plut.info',
      list: function (s) { return 'https://urq.plut.info/games?page=' + s.page; },
      parse: function (t, url, s) {
        var d = html(t);
        var items = uniq(all(d, 'td.views-field-title a').map(function (a) { return { title: clean(a.textContent), url: abs(a.getAttribute('href'), url) }; }), 'url');
        return { items: items, more: !!d.querySelector('a[href*="page=' + (s.page + 1) + '"]') };
      },
      files: function (t, url) {
        return uniq(all(html(t), 'a[href]').map(function (a) { var u = abs(a.getAttribute('href'), url); return { url: /\/system\/files\//.test(u) && FILE.test(u) ? u : '', label: fileName(u) }; }), 'url');
      } },
    { id: 'crem', group: 'ru', name: 'База игр crem', about: 'db.crem.xyz: QSP, URQ и Twine', search: true, platforms: [['QSP', 44], ['URQ', 54], ['Twine', 92]],
      list: function (s) { return 'https://db.crem.xyz/json/search/?q=' + encodeURIComponent(cremQuery(s.platform || 44, s.query)) + (s.next ? '&start=' + s.next : ''); },
      parse: function (t, url) {
        var d = html(t), more = d.querySelector('#load-more');
        var items = all(d, 'a.gamegallery-card').map(function (a) {
          var title = a.querySelector('.gamegallery-title'), au = a.querySelector('.gamegallery-author');
          return { title: clean(title && title.textContent), info: clean(au && au.textContent), url: abs(a.getAttribute('href'), url) };
        });
        return { items: items, next: more ? more.getAttribute('data-start') : '', more: !!more };
      },
      files: function (t, url) {
        return uniq(all(html(t), '.game--buttons-panel a.button-gray, a.download-dropdown-subitem').map(function (a) {
          var u = abs(a.getAttribute('href'), url); return { url: FILE.test(u) ? u : '', label: clean(a.textContent) + ' · ' + fileName(u) };
        }), 'url');
      } },
    { id: 'ifiction', group: 'ru', name: 'iFiction.Ru', about: 'Каталог форума, игр немного',
      list: function () { return 'https://forum.ifiction.ru/viewforum.php?id=36'; },
      parse: function (t, url) {
        var items = uniq(all(html(t), 'a[href*="viewtopic.php?id="]').map(function (a) {
          var u = abs(a.getAttribute('href'), url); return { title: clean(a.textContent), url: /[?&]lid=/.test(u) ? u : '' };
        }), 'url');
        return { items: items, more: false };
      },
      files: function (t, url) {
        return uniq(all(html(t), 'a[href*="attachment.php?item="]').map(function (a) { var label = clean(a.textContent); if (/^https?:/.test(label) || /\uFFFD/.test(label)) label = 'Вложение';
          return { url: /\.(png|jpe?g|gif|bmp)$/i.test(clean(a.textContent)) ? '' : abs(a.getAttribute('href'), url), label: label };
        }), 'url');
      } },
    { id: 'ifdb', group: 'en', name: 'IFDB', about: 'ifdb.org: Twine, Ink, QSP, ChoiceScript', search: true, platforms: [['Twine', 'twine'], ['Ink', 'ink'], ['ChoiceScript', 'choicescript'], ['QSP', 'qsp']],
      list: function (s) { return 'https://ifdb.org/search?json&searchfor=' + encodeURIComponent('system:' + (s.platform || 'twine') + (s.query ? ' ' + s.query : '')) + '&pg=' + (s.page + 1); },
      parse: function (t) {
        var j = JSON.parse(t);
        var items = (j.games || []).map(function (x) { return { title: clean(x.title), info: clean(x.author), url: /^\w+$/.test(x.tuid) ? 'https://ifdb.org/viewgame?json&id=' + x.tuid : '' }; });
        return { items: items, more: items.length >= 100 };
      },
      files: function (t, url) {
        var dl = ((JSON.parse(t).ifdb || {}).downloads || {}).links || [];
        return uniq(dl.map(function (l) { var u = abs(l.url, url); return { url: FILE.test(u) && (l.isGame || !/\.(html?|txt)(\?|$)/i.test(u)) ? u : '', label: clean(l.title) || fileName(u) }; }), 'url');
      } },
    { id: 'ifarchive', group: 'en', name: 'IF Archive', about: 'ifarchive.org: Twine и Ink', search: true, local: true, platforms: [['Twine', 'twine'], ['Ink', 'ink']],
      list: function (s) { return 'https://ifarchive.org/indexes/if-archive/games/' + (s.platform || 'twine') + '/'; },
      parse: function (t, url) {
        var items = all(html(t), 'dt > a[href*="/if-archive/games/"]').map(function (a) {
          var u = abs(a.getAttribute('href'), url), n = a.parentNode.nextElementSibling, info = '';
          while (n && n.tagName === 'DD') { var p = n.querySelector('p'); if (p) { info = clean(p.textContent).slice(0, 160); break; } n = n.nextElementSibling; }
          return { title: clean(a.textContent), info: info, url: FILE.test(u) ? u : '' };
        });
        return { items: uniq(items, 'url'), more: false };
      },
      direct: function (item) { return [{ label: 'Скачать', url: item.url }]; } }
  ];
  g.Catalog = { sources: SOURCES, cremQuery: cremQuery };
})(typeof window !== 'undefined' ? window : globalThis);
