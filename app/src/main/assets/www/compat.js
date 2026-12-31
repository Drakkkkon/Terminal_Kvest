/* Старые версии Android System WebView: чего не хватает и чего не получится. */
(function () {
  'use strict';
  if (!Element.prototype.replaceChildren) Element.prototype.replaceChildren = function () { this.textContent = ''; this.append.apply(this, arguments); };
  // до Chrome 84 нет отступов gap у flex: их заменяют поля (класс nogap в style.css)
  var probe = document.createElement('div'); probe.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute';
  probe.append(document.createElement('i'), document.createElement('i')); document.documentElement.append(probe);
  if (probe.scrollHeight !== 1) document.documentElement.classList.add('nogap');
  probe.remove();
  var full = true;
  try { new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])); new DecompressionStream('deflate-raw'); } catch (e) { full = false; }
  window.OLD_WEBVIEW = full ? '' : 'Старая версия Android System WebView: архивы и игры QSP не откроются. Обновите «Android System WebView» в Play Маркете.';
})();
