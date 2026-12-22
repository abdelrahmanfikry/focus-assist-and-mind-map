/* واجهة المؤقّت + الإحصائيات + الإعدادات. مفاتيح التخزين القديمة كما هي:
   kit:<id> (الإعدادات) · studySessions-YYYY-MM-DD (عدد الجلسات) · <id>:stats {يوم:{min}} */
(function () {
  'use strict';
  var C = window.Core, G = Kit.get, NS = Kit.id + ':', $ = function (id) { return document.getElementById(id); };
  var db = { get: function (k, d) { try { var v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: function (k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) { Kit.toast('مساحة المتصفح مليانة، التغيير ماتحفظش', 'err'); } } };
  var count = function (k) { try { return +localStorage.getItem('studySessions-' + k) || 0; } catch (e) { return 0; } };
  var NAME = { study: 'وقت المذاكرة', break: 'راحة', long: 'راحة طويلة' }, base = document.title, st, lastPhase = '', lock = null, noise = null;
  var cfg = function () { return { study: +G('study') || 25, brk: +G('brk') || 5, longBreak: +G('longBreak') || 15, longEvery: +G('longEvery') || 0, autoNext: G('autoNext') !== false }; };

  /* ---------- الصوت ---------- */
  function noiseOn() { try { var A = window.AudioContext || window.webkitAudioContext; if (!noise) { var x = new A(), len = x.sampleRate * 6, b = x.createBuffer(1, len, x.sampleRate), d = b.getChannelData(0), l = 0; for (var i = 0; i < len; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3; } for (var j = 0; j < 4000; j++) { var k = j / 4000; d[j] = d[j] * k + d[len - 4000 + j] * (1 - k); } var s = x.createBufferSource(), g = x.createGain(); s.buffer = b; s.loop = true; s.loopEnd = (len - 4000) / x.sampleRate; g.gain.value = 0.22; s.connect(g); g.connect(x.destination); s.start(); noise = x; } noise.resume(); } catch (e) { /* المتصفح من غير صوت */ } }
  function kind() { var v = G('soundKind'); return v || 'off'; }
  function sound() {
    var on = st.running && st.phase === 'study', a = $('focus-sound'), k = kind();
    if (on && k === 'noise') noiseOn(); else if (noise) noise.suspend();
    if (on && k === 'music') { if (a.paused) a.play().catch(function (e) { if (e.name !== 'AbortError') Kit.toast('الموسيقى ماشتغلتش — جرّب «ضوضاء هادية»، بتشتغل من غير نت', 'info'); }); } else if (!a.paused) a.pause();
  }
  function wake() { var want = st.running && G('wake'); if (want && !lock && navigator.wakeLock && !document.hidden) navigator.wakeLock.request('screen').then(function (l) { lock = l; l.addEventListener('release', function () { lock = null; }); if (!st.running) l.release(); }).catch(function () {}); else if (!want && lock) lock.release(); }

  /* ---------- الدورة ---------- */
  function save() { db.set('timer', st); }
  function tick() {
    var r = C.advance(st, Date.now(), cfg());
    if (r.finished) { st = r.state; save(); finished(r.finished); sound(); wake(); stats(); }
    paint();
  }
  function finished(f) {
    var away = f.late > C.GRACE, msg;
    if (f.phase === 'study') {
      var k = C.dayKey(f.at), n = count(k) + 1, s = db.get('stats', {}), o = s[k] || { min: 0 }, sub = (db.get('subject', '') || '').trim();   // على يوم نهاية الجلسة، مش يوم فتح الجهاز
      try { localStorage.setItem('studySessions-' + k, n); } catch (e) { /* مليان */ } o.min = (o.min || 0) + f.minutes; if (sub) { o.sub = o.sub || {}; o.sub[sub] = (o.sub[sub] || 0) + f.minutes; } s[k] = o; db.set('stats', s);
      msg = away ? 'جلستك خلصت من ' + Math.round(f.late / 60) + ' دقيقة واتحسبت. ابدأ الراحة لما تكون جاهز.' : st.phase === 'long' ? 'خلّصت ' + cfg().longEvery + ' جلسات. خد راحة طويلة.' : 'خلّصت جلسة. خد راحة.';
      if (+G('goal') && n === +G('goal')) Kit.toast('حققت هدف النهارده: ' + n + ' جلسات', 'ok', 5000);
    } else msg = away ? 'الراحة خلصت من ' + Math.round(f.late / 60) + ' دقيقة. ابدأ لما تكون جاهز.' : 'الراحة خلصت. يلا نرجع.';
    if (G('beep') !== false) { Kit.beep(880, 160); setTimeout(function () { Kit.beep(1175, 220); }, 220); }
    if (G('notify') !== false && document.hidden) Kit.notify({ title: 'مود الدراسة', body: msg, tag: 'study-phase', vibrate: G('vibrate') !== false, toast: false }); else if (G('vibrate') !== false && navigator.vibrate) navigator.vibrate([200, 100, 200]);
    Kit.toast(msg, 'info', away ? 9000 : 4500);
  }
  function toggle() {
    if (st.running) st = C.pause(st, Date.now()); else { st = C.start(st, Date.now()); if (G('notify') !== false && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(function () {}); }
    save(); paint(); sound(); wake();
  }
  function goto(phase) { var run = st.running; st = C.fresh(phase, cfg(), st.done); if (run && G('autoNext') !== false) st = C.start(st, Date.now()); save(); paint(); sound(); wake(); }
  function reset() { st = C.fresh('study', cfg(), 0); save(); paint(); sound(); wake(); }
  function retime() { if (!st.running && st.left === st.total) { st = C.fresh(st.phase, cfg(), st.done); save(); } paint(); }

  function paint() {
    var l = C.left(st, Date.now()), txt = C.p2(Math.floor(l / 60)) + ':' + C.p2(l % 60); $('timer').textContent = txt;
    if (lastPhase !== st.phase) { lastPhase = st.phase; $('phase').textContent = NAME[st.phase]; }
    $('go').textContent = st.running ? 'وقّف شوية' : st.left < st.total ? 'كمّل' : st.phase === 'study' ? 'ابدأ المذاكرة' : 'ابدأ الراحة'; $('skip').textContent = st.phase === 'study' ? 'روح للراحة' : 'ارجع للمذاكرة';
    var n = Math.round(st.total / 60), gone = Math.floor((st.total - l) / 60), box = $('ticks'); if (box.childElementCount !== n) box.innerHTML = Array(n + 1).join('<i></i>');
    for (var i = 0; i < n; i++) box.children[i].className = i < gone ? 'on' : i === gone && st.running ? 'now' : '';
    document.title = st.running && G('titleTimer') !== false ? txt + ' · ' + NAME[st.phase] : base;
  }

  /* ---------- الإحصائيات ---------- */
  function streak() { var n = 0, d = new Date(); if (!count(C.dayKey(d))) d.setDate(d.getDate() - 1); while (count(C.dayKey(d)) && n < 4000) { n++; d.setDate(d.getDate() - 1); } return n; }
  function stats() {
    var box = $('stats'); box.hidden = G('stats') === false; if (box.hidden) return; var s = db.get('stats', {}), k = C.dayKey(new Date()), goal = +G('goal') || 0, days = [], subs = {}, mx = 1;
    for (var i = 6; i >= 0; i--) { var d = new Date(); d.setDate(d.getDate() - i); var o = s[C.dayKey(d)] || {}, c = count(C.dayKey(d)); days.push({ d: d, c: c, m: o.min || 0 }); mx = Math.max(mx, c); Object.keys(o.sub || {}).forEach(function (x) { subs[x] = (subs[x] || 0) + o.sub[x]; }); }
    var top = Object.keys(subs).sort(function (a, b) { return subs[b] - subs[a]; });
    box.innerHTML = '<h2>أسبوعك</h2><div class="nums"><span><b>' + count(k) + (goal ? ' من ' + goal : '') + '</b>جلسات النهارده</span><span><b>' + ((s[k] || {}).min || 0) + ' د</b>تركيز النهارده</span><span><b>' + streak() + '</b>أيام متتالية</span></div><div class="week" role="img" aria-label="عدد الجلسات في آخر 7 أيام: ' + days.map(function (x) { return x.c; }).join('، ') + '">' +
      days.map(function (x) { return '<div title="' + x.c + ' جلسة · ' + x.m + ' دقيقة"><b>' + (x.c || '') + '</b><i style="height:' + (x.c / mx * 72).toFixed(0) + '%"></i>' + x.d.toLocaleDateString('ar-EG', { weekday: 'short' }) + '</div>'; }).join('') + '</div>' + (top.length ? '<ul class="subs">' + top.slice(0, 6).map(function (x) { return '<li><span>' + Kit.esc(x) + '</span><b>' + subs[x] + ' د</b></li>'; }).join('') + '</ul>' : '');
    $('subjects').innerHTML = Object.keys(Object.keys(s).reduce(function (a, d) { Object.keys((s[d] || {}).sub || {}).forEach(function (x) { a[x] = 1; }); return a; }, {})).map(function (x) { return '<option value="' + Kit.esc(x) + '">'; }).join('');
  }
  function sync() { $('study-time').value = G('study'); $('break-time').value = G('brk'); $('sound').value = kind(); $('wake').checked = !!G('wake'); }

  Kit.define({
    title: 'الإعدادات', look: { theme: { default: 'auto', attr: 'data-theme' }, scale: { mode: 'rem' }, motion: true },
    groups: [
      { id: 'timer', title: 'المؤقّت', items: [
        { key: 'study', type: 'number', default: 25, min: 1, max: 90, label: 'مدة جلسة المذاكرة' }, { key: 'brk', type: 'number', default: 5, min: 1, max: 30, label: 'مدة الراحة' },
        { key: 'longEvery', type: 'select', default: '4', label: 'راحة طويلة كل', options: [['0', 'بدون'], ['2', 'جلستين'], ['3', '3 جلسات'], ['4', '4 جلسات']] }, { key: 'longBreak', type: 'number', default: 15, min: 5, max: 60, label: 'مدة الراحة الطويلة', showIf: function (g) { return +g('longEvery') > 0; } },
        { key: 'autoNext', type: 'toggle', default: true, label: 'ابدأ المرحلة الجاية تلقائي', hint: 'لو الجهاز كان نايم وقت ما المرحلة خلصت، المؤقّت بيستناك' }, { key: 'goal', type: 'number', default: 0, min: 0, max: 20, label: 'هدف اليوم (جلسات)', hint: '0 = من غير هدف' }] },
      { id: 'alerts', title: 'لما جلسة أو راحة تخلص', items: [{ key: 'notify', type: 'toggle', default: true, label: 'إشعار على الجهاز', guard: function (v) { return v ? Kit.askNotify() : true; } }, { key: 'beep', type: 'toggle', default: true, label: 'صوت تنبيه قصير' }, { key: 'vibrate', type: 'toggle', default: true, label: 'اهتزاز (موبايل)' }, { key: 'titleTimer', type: 'toggle', default: true, label: 'الوقت الباقي في عنوان التاب' }] },
      { id: 'more', title: 'تحكم', items: [{ key: 'stats', type: 'toggle', default: true, label: 'لوحة الإحصائيات' }, { key: 'keys', type: 'toggle', default: true, label: 'اختصارات الكيبورد', hint: 'مسافة = ابدأ/وقّف · R = من الأول' }, { key: 'soundKind', type: 'select', default: 'off', label: 'صوت وقت المذاكرة', options: [['off', 'من غير صوت'], ['noise', 'ضوضاء هادية'], ['music', 'موسيقى']] }, { key: 'wake', type: 'toggle', default: false, label: 'الشاشة منوّرة والمؤقّت شغّال' }] }
    ],
    install: true, data: { keys: [NS + 'stats', NS + 'draft', NS + 'maps', NS + 'timer', NS + 'subject', 'savedMindMap', /^studySessions-/] }
  });

  st = db.get('timer', null); if (!C.validTimer(st)) st = C.fresh('study', cfg(), 0);
  $('subject').value = db.get('subject', ''); sync(); tick(); stats(); sound(); wake();
  Kit.on('*', function (v, k) { sync(); if (/study|brk|longBreak/.test(k)) retime(); stats(); sound(); wake(); paint(); });
  $('go').onclick = toggle; $('reset').onclick = reset; $('skip').onclick = function () { goto(st.phase === 'study' ? 'break' : 'study'); }; $('settings').onclick = function () { Kit.open(); };
  $('subject').onchange = function (e) { db.set('subject', e.target.value.trim()); };
  [['study-time', 'study', 1, 90, 25], ['break-time', 'brk', 1, 30, 5]].forEach(function (x) { $(x[0]).onchange = function (e) { Kit.set(x[1], Math.min(x[3], Math.max(x[2], parseInt(e.target.value, 10) || x[4]))); }; });
  $('sound').onchange = function (e) { Kit.set('soundKind', e.target.value); }; $('wake').onchange = function (e) { Kit.set('wake', e.target.checked); };
  document.querySelectorAll('.tab-btn').forEach(function (b) { b.onclick = function () { document.querySelectorAll('.tab-btn').forEach(function (x) { var on = x === b; x.classList.toggle('active', on); x.setAttribute('aria-selected', on); $(x.dataset.tab).hidden = !on; }); window.dispatchEvent(new CustomEvent('tab', { detail: b.dataset.tab })); }; });
  document.addEventListener('keydown', function (e) { if (G('keys') === false || e.ctrlKey || e.metaKey || e.altKey || $('study-timer').hidden || e.target.closest('input,textarea,select,button,a,dialog,#kit-host')) return; if (e.code === 'Space') { e.preventDefault(); toggle(); } else if (e.code === 'KeyR') reset(); });
  // المتصفح بيبطّأ setInterval في التاب المخفي لمرة كل دقيقة؛ الـ Worker مابيتبطّأش فالتنبيه يوصل في وقته
  try { var w = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(1)},1000)'], { type: 'text/javascript' }))); w.onmessage = tick; w.onerror = function () { setInterval(tick, 1000); }; } catch (e) { setInterval(tick, 1000); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { tick(); wake(); stats(); } });
  window.addEventListener('storage', function (e) { if (e.key === NS + 'timer') { var x = db.get('timer', null); if (C.validTimer(x)) { st = x; paint(); sound(); } } });
  Kit.pwa('sw.js'); window.FocusDB = db;
})();
