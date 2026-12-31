/* Звуки создаются на лету: чужих записей и лицензий нет. */
(function (g) {
  'use strict';
  var ctx = null, out = null, level = 0;
  var LEVELS = { off: 0, low: .25, mid: .55, high: 1 };
  function ready() {
    if (!level || document.hidden) return false;
    if (!ctx) {
      var C = g.AudioContext || g.webkitAudioContext; if (!C) return false;
      try { ctx = new C(); out = ctx.createGain(); out.gain.value = level; out.connect(ctx.destination); } catch (e) { ctx = null; return false; }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    return true;
  }
  function tone(type, from, to, at, len, vol) {
    var o = ctx.createOscillator(), v = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + .008); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(v); v.connect(out); o.start(t); o.stop(t + len + .02);
  }
  function noise(len, vol, freq) {
    var n = Math.floor(ctx.sampleRate * len), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .8; v.gain.value = vol; s.connect(f); f.connect(v); v.connect(out); s.start();
  }
  var PLAY = {
    key: function () { noise(.05, .5, 1900); tone('triangle', 170, 90, 0, .06, .12); },
    scene: function () { tone('sine', 392, 392, 0, .16, .05); },
    item: function () { tone('triangle', 523, 523, 0, .12, .09); tone('triangle', 784, 784, .1, .2, .09); },
    error: function () { tone('square', 150, 118, 0, .2, .05); },
    win: function () { [392, 494, 587, 784].forEach(function (f, i) { tone('triangle', f, f, i * .13, .32, .09); }); },
    lose: function () { [294, 233, 175].forEach(function (f, i) { tone('triangle', f, f * .97, i * .2, .42, .09); }); }
  };
  g.Sound = {
    level: function (name) { level = LEVELS[name] == null ? LEVELS.low : LEVELS[name]; if (out) out.gain.value = level; },
    play: function (name) { try { if (ready()) PLAY[name](); } catch (e) { /* без звука игра остаётся понятной */ } }
  };
  document.addEventListener('visibilitychange', function () { if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(function () {}); });
})(window);
