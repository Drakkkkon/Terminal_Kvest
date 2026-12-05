/* Общий аккаунт Firebase (проект money99774, тот же, что на моих сайтах) через REST, без SDK.
   Данные: users/<uid>/apps/terminalkvest = { json, updatedAt, v } */
(function (g) {
  'use strict';
  var KEY = 'AIzaSyB27Rqisiz2OyavjImphW-M0PBg5hbIdiE';
  var DB = 'https://money99774-default-rtdb.firebaseio.com';
  var ID = 'https://identitytoolkit.googleapis.com/v1/accounts:';
  var STORE = 'tk.user';
  var user = null, token = '', exp = 0;
  try { user = JSON.parse(localStorage.getItem(STORE)); } catch (e) {}

  var ERR = {
    EMAIL_EXISTS: 'Аккаунт с этой почтой уже есть. Нажмите «Войти».',
    INVALID_EMAIL: 'Почта записана неправильно.',
    WEAK_PASSWORD: 'Слишком простой пароль: нужно не меньше 6 символов.',
    MISSING_PASSWORD: 'Введите пароль.', MISSING_EMAIL: 'Введите почту.',
    INVALID_LOGIN_CREDENTIALS: 'Неверная почта или пароль.', INVALID_PASSWORD: 'Неверная почта или пароль.', EMAIL_NOT_FOUND: 'Неверная почта или пароль.',
    USER_DISABLED: 'Этот аккаунт отключён.',
    TOO_MANY_ATTEMPTS_TRY_LATER: 'Слишком много попыток. Подождите несколько минут.',
    TOKEN_EXPIRED: 'Войдите в аккаунт заново.', USER_NOT_FOUND: 'Войдите в аккаунт заново.', INVALID_REFRESH_TOKEN: 'Войдите в аккаунт заново.'
  };
  function call(url, opt) {
    return fetch(url, opt).catch(function () { throw new Error('Нет связи с сервером. Проверьте интернет.'); }).then(function (res) {
      return res.json().then(function (j) {
        if (!res.ok) {
          var code = String((j.error && j.error.message) || j.error || res.status).split(' ')[0];
          var e = new Error(ERR[code] || 'Ошибка: ' + code); e.status = res.status; throw e;
        }
        return { body: j, res: res };
      });
    });
  }
  function post(url, body) { return call(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.body; }); }
  function remember(uid, email, refresh, idToken, ttl) {
    user = { uid: uid, email: email, refresh: refresh }; token = idToken; exp = Date.now() + (Number(ttl) - 60) * 1000;
    localStorage.setItem(STORE, JSON.stringify(user));
  }
  function auth(kind, email, password) {
    return post(ID + kind + '?key=' + KEY, { email: email, password: password, returnSecureToken: true })
      .then(function (j) { remember(j.localId, j.email, j.refreshToken, j.idToken, j.expiresIn); });
  }
  function fresh() {
    if (!user) return Promise.reject(new Error('Вы не вошли в аккаунт.'));
    if (token && Date.now() < exp) return Promise.resolve(token);
    var mine = user;
    return call('https://securetoken.googleapis.com/v1/token?key=' + KEY, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(user.refresh) })
      .then(function (r) { var j = r.body;
        // пока ждали ответ, вышли или вошли в другой аккаунт
        if (user !== mine) throw new Error('Вы вышли из аккаунта.');
        remember(mine.uid, mine.email, j.refresh_token, j.id_token, j.expires_in); return token; });
  }

  // квест из старой версии приложения ничего не знает о картинках: берём их из другой копии
  function keepPictures(to, from) {
    if (!from.pictures || !from.pictures.length) return;
    var byId = new Map(from.scenes.map(function (s) { return [s.id, s]; }));
    to.pictures = from.pictures;
    to.scenes.forEach(function (s) { var o = byId.get(s.id); if (o) { s.bg = o.bg; s.who = o.who; } });
    delete to.legacy;
  }

  // Слияние: по каждому квесту побеждает более свежая правка; удаление помнится
  function merge(a, b) {
    var quests = new Map(), del = new Map();
    [a, b].forEach(function (side) {
      Object.keys(side.del || {}).forEach(function (id) { del.set(id, Math.max(del.get(id) || 0, Number(side.del[id]) || 0)); });
      (side.quests || []).forEach(function (q) {
        var o = quests.get(q.id);
        if (!o) return quests.set(q.id, q);
        var win = q.updated > o.updated ? q : o, lose = win === q ? o : q;
        if (win.legacy) keepPictures(win, lose);
        quests.set(q.id, win);
      });
    });
    return {
      quests: Array.from(quests.values()).filter(function (q) { return !del.has(q.id) || q.updated > del.get(q.id); }).sort(function (x, y) { return y.updated - x.updated; }),
      del: Object.fromEntries(del)
    };
  }

  // getLocal вызывается после скачивания, чтобы не потерять правки, сделанные во время запроса
  function sync(getLocal, apply, attempt) {
    return fresh().then(function (t) {
      var url = DB + '/users/' + user.uid + '/apps/terminalkvest.json?auth=' + encodeURIComponent(t);
      var uid = user.uid;
      return call(url, { headers: { 'X-Firebase-ETag': 'true' } }).then(function (r) {
        if (!user || user.uid !== uid) return;
        var remote = { quests: [], del: {} }, stored = new Map(), broken = [];
        if (r.body && r.body.json) {
          var p = JSON.parse(r.body.json);
          remote.del = p.del || {};
          remote.quests = (p.quests || []).map(function (raw) {
            var q;
            try { q = g.Model.normalize(raw); } catch (e) { broken.push(raw); return null; }
            stored.set(q.id, raw);
            // пометка не сохраняется и не отправляется
            if (!Array.isArray(raw.pictures)) Object.defineProperty(q, 'legacy', { value: true, configurable: true, writable: false });
            return q;
          }).filter(Boolean);
        }
        var merged = merge(getLocal(), remote);
        apply(merged);
        // квесты больше 500 КБ не отправляются (объём общей базы ограничен), но прежняя копия в облаке остаётся
        var upload = merged.quests.map(function (q) { return JSON.stringify(q).length <= 500000 ? q : stored.get(q.id); }).filter(Boolean).concat(broken);   // нечитаемые остаются в облаке как есть
        var json = JSON.stringify({ quests: upload, del: merged.del });
        if (r.body && r.body.json === json) return;
        var etag = r.res.headers.get('ETag');
        var headers = { 'Content-Type': 'application/json' }; if (etag) headers['if-match'] = etag;
        return call(url, { method: 'PUT', headers: headers, body: JSON.stringify({ json: json, updatedAt: { '.sv': 'timestamp' }, v: 1 }) })
          .catch(function (e) { if (e.status === 412 && !attempt) return sync(getLocal, apply, 1); throw e; });
      });
    });
  }

  g.Cloud = {
    user: function () { return user; },
    login: function (e, p) { return auth('signInWithPassword', e, p); },
    register: function (e, p) { return auth('signUp', e, p); },
    reset: function (e) { return post(ID + 'sendOobCode?key=' + KEY, { requestType: 'PASSWORD_RESET', email: e }); },
    logout: function () { user = null; token = ''; localStorage.removeItem(STORE); },
    merge: merge, sync: sync
  };
})(typeof window !== 'undefined' ? window : globalThis);
