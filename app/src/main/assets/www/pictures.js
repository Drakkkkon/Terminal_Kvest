/* Картинки квеста. Хранится небольшая серая основа (JPEG), а точки рисуются при показе:
   так картинка занимает мало места, остаётся чёткой и может менять стиль. */
(function (g) {
  'use strict';
  var STYLES = { paper: { n: 'Чёрно-белая', fg: '#0A0A0A', bg: '#FFFFFF', light: false }, green: { n: 'Зелёная', fg: '#50DC6E', bg: '#000000', light: true } };
  var MAX = 560;          // длинная сторона основы
  var DOTS = 268;         // точек по ширине квадратной или широкой картинки

  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // размытие по квадрату радиуса r (по строкам, затем по столбцам)
  function blur(a, w, h, r) {
    function pass(src, n, lines, step, jump) {
      var out = new Float32Array(src.length);
      for (var l = 0; l < lines; l++) {
        var sum = 0, count = 0, base = l * jump, i;
        for (i = 0; i <= r && i < n; i++) { sum += src[base + i * step]; count++; }
        for (i = 0; i < n; i++) {
          out[base + i * step] = sum / count;
          if (i + r + 1 < n) { sum += src[base + (i + r + 1) * step]; count++; }
          if (i - r >= 0) { sum -= src[base + (i - r) * step]; count--; }
        }
      }
      return out;
    }
    return pass(pass(a, w, h, 1, w), h, w, w, 1);
  }

  function gray(data) {
    var out = new Float32Array(data.length / 4);
    for (var i = 0; i < out.length; i++) {
      var k = i * 4, al = data[k + 3] / 255;   // прозрачное считается белым
      out[i] = (0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2]) * al + 255 * (1 - al);
    }
    return out;
  }

  // для фото: растянуть контраст, чуть высветлить и подчеркнуть края
  function enhance(a, w, h) {
    var hist = new Array(256).fill(0), i;
    for (i = 0; i < a.length; i++) hist[Math.round(a[i])]++;
    var cut = a.length * 0.01, lo = 0, hi = 255, s = 0;
    while (lo < 255 && (s += hist[lo]) <= cut) lo++;
    s = 0;
    while (hi > 0 && (s += hist[hi]) <= cut) hi--;
    if (hi - lo < 20) { lo = 0; hi = 255; }
    for (i = 0; i < a.length; i++) a[i] = 255 * Math.pow(Math.min(1, Math.max(0, (a[i] - lo) / (hi - lo))), 0.9);
    [[Math.max(2, Math.round(w / 60)), 0.8], [1, 0.9]].forEach(function (p) {
      var soft = blur(a, w, h, p[0]);
      for (var j = 0; j < a.length; j++) a[j] = Math.min(255, Math.max(0, a[j] + (a[j] - soft[j]) * p[1]));
    });
    return a;
  }

  // источник (фото или холст рисунка) → строка data:image/jpeg
  function pack(source, sw, sh, photo) {
    var k = Math.min(1, MAX / Math.max(sw, sh)), w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
    var c = canvas(w, h), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    x.imageSmoothingQuality = 'high';
    x.drawImage(source, 0, 0, w, h);
    var img = x.getImageData(0, 0, w, h), a = gray(img.data);
    if (photo) a = enhance(a, w, h);
    for (var i = 0; i < a.length; i++) { img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = a[i]; img.data[i * 4 + 3] = 255; }
    x.putImageData(img, 0, 0);
    return c.toDataURL('image/jpeg', 0.72);
  }

  function fromFile(file) {
    if (file.size > 25 * 1024 * 1024) return Promise.reject(new Error('Файл больше 25 МБ'));
    return createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (b) {
      var out = pack(b, b.width, b.height, true); b.close(); return out;
    }, function () { throw new Error('Не получилось открыть это как картинку'); });
  }

  var images = new Map();
  function load(src) {
    if (!images.has(src)) {
      images.set(src, new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = rej; i.src = src; }));
      if (images.size > 40) images.delete(images.keys().next().value);
    }
    return images.get(src);
  }

  function dots(target, img, style, step) {
    var st = STYLES[style] || STYLES.paper, W = target.width, H = target.height;
    var small = canvas(W, H), sx = small.getContext('2d');
    sx.imageSmoothingQuality = 'high'; sx.drawImage(img, 0, 0, W, H);
    var a = blur(gray(sx.getImageData(0, 0, W, H).data), W, H, Math.max(1, Math.round(step / 3)));
    var x = target.getContext('2d');
    x.fillStyle = st.bg; x.fillRect(0, 0, W, H);
    x.fillStyle = st.fg;
    var c = Math.SQRT1_2, n = Math.ceil((W + H) / step) + 2;   // сетка повёрнута на 45°
    x.beginPath();
    for (var i = -n; i < n; i++) for (var j = -n; j < n; j++) {
      var px = (i - j) * step * c, py = (i + j) * step * c;
      if (px < -step || px >= W + step || py < -step || py >= H + step) continue;
      var l = a[Math.min(H - 1, Math.max(0, py | 0)) * W + Math.min(W - 1, Math.max(0, px | 0))] / 255;
      var k = st.light ? Math.pow(Math.min(1, Math.max(0, (l - 0.5) * 1.2 + 0.5)), 1.5) : Math.pow(1 - l, 1.25);
      var r = step * (0.564 * Math.sqrt(k) + 0.14 * k * k * k * k);
      if (r > 0.3) { x.moveTo(px + r, py); x.arc(px, py, r, 0, 2 * Math.PI); }
    }
    x.fill();
  }

  // элемент-картинка, вписанный в maxW × maxH (в пикселях страницы)
  function view(pic, maxW, maxH, label) {
    var c = canvas(1, 1);
    c.className = 'pic'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', label || pic.name);
    c.dataset.style = pic.style;
    load(pic.data).then(function (img) {
      var k = Math.min(maxW / img.width, maxH / img.height), cw = Math.round(img.width * k), ch = Math.round(img.height * k);
      var dpr = Math.min(3, window.devicePixelRatio || 1);
      c.style.width = cw + 'px'; c.style.aspectRatio = img.width + ' / ' + img.height;
      c.width = Math.max(1, Math.round(cw * dpr)); c.height = Math.max(1, Math.round(ch * dpr));
      dots(c, img, pic.style, Math.max(3.5, c.width / DOTS));
      c.dataset.ready = '1';
    }, function () { c.replaceWith(document.createTextNode('[картинка повреждена]')); });
    return c;
  }

  g.Pictures = { STYLES: STYLES, fromFile: fromFile, pack: pack, view: view };
})(window);
