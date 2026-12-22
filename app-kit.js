/* app-kit.js — عدّة صغيرة مشتركة: إعدادات من جوه الموقع، تنبيهات، نسخة احتياطية، وتثبيت كتطبيق.
   من غير أي مكتبات. الموقع بيعرّف إعداداته بـ Kit.define({...}) وكل ميزة بتقرا قيمتها بـ Kit.get('key').
   الواجهة جوه Shadow DOM علشان ستايل الموقع مايأثرش عليها ولا هي تأثر عليه. */
(function () {
  'use strict';
  if (window.Kit) return;
  var C = window.KIT_CONFIG || {};
  var ID = C.id || (location.pathname.split('/').filter(Boolean)[0] || 'site');
  var AR = String(C.lang || document.documentElement.lang || 'ar').toLowerCase().indexOf('ar') === 0;
  var T = function (ar, en) { return AR ? ar : (en || ar); };
  var KEY = 'kit:' + ID;

  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } },
    raw: function (k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (_) {} }
  };
  var vals = LS.get(KEY, {}) || {};
  var defs = {}, groups = [], listeners = {};
  var host, root, opened = false, deferredInstall = null, lastFocus = null;
  var safe = function (fn) { try { return fn(); } catch (e) { if (window.console) console.warn('[kit]', e); } };
  var ready = function (fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); };

  /* ---------- القيم ---------- */
  function get(key) { return Object.prototype.hasOwnProperty.call(vals, key) ? vals[key] : (defs[key] ? defs[key].default : undefined); }
  function set(key, value, opt) {
    vals[key] = value; LS.set(KEY, vals);
    var d = defs[key];
    if (d && d.apply) safe(function () { d.apply(value, false); });
    (listeners[key] || []).concat(listeners['*'] || []).forEach(function (fn) { safe(function () { fn(value, key); }); });
    safe(function () { window.dispatchEvent(new CustomEvent('kit:change', { detail: { key: key, value: value } })); });
    if (opened && !(opt && opt.quiet)) refresh();
  }
  function on(key, fn) { (listeners[key] = listeners[key] || []).push(fn); return fn; }

  /* ---------- ألوان ---------- */
  function hexToRgb(h) { h = String(h || '').replace('#', ''); if (h.length === 3) h = h.replace(/(.)/g, '$1$1'); var n = parseInt(h, 16); return isNaN(n) ? [0, 0, 0] : [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbToHex(r, g, b) { return '#' + [r, g, b].map(function (x) { return Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0'); }).join(''); }
  // shade(hex, +0.2) يفتّح 20% ناحية الأبيض، shade(hex, -0.2) يغمّق 20% ناحية الأسود
  function shade(hex, amt) { var c = hexToRgb(hex), t = amt < 0 ? 0 : 255, p = Math.abs(amt); return rgbToHex(c[0] + (t - c[0]) * p, c[1] + (t - c[1]) * p, c[2] + (t - c[2]) * p); }
  function readable(hex) { var c = hexToRgb(hex); return (c[0] * 299 + c[1] * 587 + c[2] * 114) / 1000 > 150 ? '#111827' : '#ffffff'; }

  /* ---------- عناصر جاهزة: المظهر ---------- */
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var themeCfg = null;
  function isDark(v) { return v === 'dark' || (v === 'auto' && !!(mq && mq.matches)); }
  function applyTheme(v) {
    var dark = isDark(v), el = document.documentElement, t = themeCfg || {};
    el.classList.toggle('kit-dark', dark);
    el.setAttribute('data-kit-theme', dark ? 'dark' : 'light');
    if (t.type === 'invert') injectCss('kit-invert', dark ? 'html{filter:invert(1) hue-rotate(180deg);background:#fff}html img,html video,html canvas,html iframe,html .kit-keep,html [data-kit-keep]{filter:invert(1) hue-rotate(180deg)}' : '');
    ready(function () {
      if (t.bodyClass) String(t.bodyClass).split(' ').forEach(function (c) { if (c) document.body.classList.toggle(c, dark); });
      if (t.attr) (t.attrOn === 'body' ? document.body : el).setAttribute(t.attr, dark ? (t.darkValue || 'dark') : (t.lightValue || 'light'));
      if (typeof t.apply === 'function') safe(function () { t.apply(dark); });
      var m = document.querySelector('meta[name="theme-color"]'); if (m && t.metaDark) { if (!m.dataset.kitLight) m.dataset.kitLight = m.content; m.content = dark ? t.metaDark : m.dataset.kitLight; }
    });
    paint();
  }
  function injectCss(id, css) { var s = document.getElementById(id); if (!s) { s = document.createElement('style'); s.id = id; (document.head || document.documentElement).appendChild(s); } s.textContent = css; }
  function themeItem(t) {
    themeCfg = t = (t === true ? {} : t) || {};
    return { key: 'theme', type: 'select', label: T('الوضع', 'Theme'), default: t.default || 'light',
      options: [['light', T('فاتح', 'Light')], ['dark', T('ليلي', 'Dark')], ['auto', T('تلقائي', 'Auto')]], hint: T('«تلقائي» بيمشي مع وضع الجهاز', '“Auto” follows your device'), apply: applyTheme };
  }
  function accentItem(a) {
    return { key: 'accent', type: 'color', label: a.label || T('اللون الأساسي', 'Accent color'), default: a.default,
      presets: a.presets || ['#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0d9488', '#475569'],
      apply: function (v) {
        var st = document.documentElement.style, isDef = !v || String(v).toLowerCase() === String(a.default || '').toLowerCase();
        (a.vars || []).forEach(function (n) { if (isDef) st.removeProperty(n); else st.setProperty(n, v); });
        Object.keys(a.derive || {}).forEach(function (n) {
          var d = a.derive[n];
          if (isDef) return st.removeProperty(n);
          st.setProperty(n, typeof d === 'function' ? d(v) : d === 'rgb' ? hexToRgb(v).join(', ') : d === 'text' ? readable(v) : shade(v, d));
        });
        if (a.apply) safe(function () { a.apply(v, isDef); });
        paint();
      } };
  }
  function scaleItem(s) {
    s = s || {};
    return { key: 'scale', type: 'range', label: T('حجم الخط والعناصر', 'Text size'), min: s.min || 85, max: s.max || 130, step: 5, unit: '%', default: 100,
      apply: function (v) { ready(function () { v = +v || 100; if (s.mode === 'rem') document.documentElement.style.fontSize = v === 100 ? '' : v + '%'; else document.body.style.zoom = v === 100 ? '' : String(v / 100); if (s.apply) safe(function () { s.apply(v); }); }); } };
  }
  function motionItem() {
    return { key: 'motion', type: 'toggle', label: T('الحركة والأنيميشن', 'Animations'), default: true,
      apply: function (v) { injectCss('kit-motion', v === false ? '*,*::before,*::after{animation-duration:.001s!important;animation-iteration-count:1!important;transition-duration:.001s!important;scroll-behavior:auto!important}' : ''); } };
  }

  /* ---------- البيانات: نسخة احتياطية / استرجاع / مسح ---------- */
  function resolveKeys(keys) {
    var out = [], all = []; try { for (var i = 0; i < localStorage.length; i++) all.push(localStorage.key(i)); } catch (_) {}
    (typeof keys === 'function' ? keys(all) : keys || []).forEach(function (k) { if (k instanceof RegExp) all.forEach(function (x) { if (k.test(x)) out.push(x); }); else out.push(k); });
    if (out.indexOf(KEY) < 0) out.push(KEY);
    return out.filter(function (k, i) { return out.indexOf(k) === i; });
  }
  function download(name, text, type) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  function backup(keys) {
    var data = {}; resolveKeys(keys).forEach(function (k) { var v = LS.raw(k); if (v !== null) data[k] = v; });
    download(ID + '-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify({ app: ID, at: new Date().toISOString(), data: data }, null, 2));
    LS.set(KEY + ':lastBackup', Date.now()); toast(T('اتنزّلت النسخة الاحتياطية', 'Backup downloaded'), 'ok');
  }
  function restore(file, keys) {
    if (!file) return;
    var r = new FileReader();
    r.onload = function () {
      var j; try { j = JSON.parse(r.result); } catch (_) { return toast(T('الملف ده مش نسخة احتياطية صحيحة', 'Not a valid backup file'), 'err'); }
      if (!j || typeof j.data !== 'object' || !j.data) return toast(T('الملف ده مش نسخة احتياطية صحيحة', 'Not a valid backup file'), 'err');
      if (j.app && j.app !== ID && !confirm(T('النسخة دي من موقع تاني (' + j.app + '). تكمّل؟', 'This backup is from another app (' + j.app + '). Continue?'))) return;
      if (!confirm(T('هيتم استبدال البيانات الحالية بالنسخة دي. متأكد؟', 'Current data will be replaced. Continue?'))) return;
      var allowed = resolveKeys(keys), n = 0;
      Object.keys(j.data).forEach(function (k) { if (allowed.indexOf(k) >= 0 || !keys) { try { localStorage.setItem(k, j.data[k]); n++; } catch (_) {} } });
      toast(T('اتسترجعت النسخة — جاري إعادة التحميل', 'Restored — reloading'), 'ok'); setTimeout(function () { location.reload(); }, 700);
    };
    r.readAsText(file);
  }
  function dataGroup(d) {
    var items = [
      { type: 'action', label: T('تنزيل نسخة احتياطية', 'Download backup'), hint: T('ملف فيه كل بياناتك وإعداداتك على الجهاز ده', 'A file with your data and settings on this device'), icon: 'down', run: function () { backup(d.keys); } },
      { type: 'file', label: T('استرجاع نسخة', 'Restore backup'), accept: '.json,application/json', icon: 'up', run: function (f) { restore(f, d.keys); } }
    ];
    if (d.reset !== false) items.push({ type: 'action', style: 'danger', icon: 'trash', label: d.resetLabel || T('مسح كل البيانات', 'Erase all data'), run: function () {
      if (!confirm(T('هيتمسح كل اللي متسجّل على الجهاز ده ومش هيرجع. متأكد؟', 'Everything stored on this device will be erased. Continue?'))) return;
      resolveKeys(d.keys).forEach(LS.del); location.reload();
    } });
    return { id: 'data', title: T('البيانات', 'Data'), items: items.concat(d.items || []) };
  }

  /* ---------- الإشعارات ---------- */
  function askNotify() {
    if (!('Notification' in window)) { toast(T('المتصفح ده مش بيدعم الإشعارات', 'Notifications are not supported here'), 'err'); return Promise.resolve(false); }
    if (Notification.permission === 'granted') return Promise.resolve(true);
    if (Notification.permission === 'denied') { toast(T('الإشعارات مقفولة من المتصفح — افتحها من أيقونة القفل جنب عنوان الموقع', 'Notifications are blocked in the browser settings'), 'err', 6000); return Promise.resolve(false); }
    try { return Promise.resolve(Notification.requestPermission()).then(function (p) { return p === 'granted'; }, function () { return false; }); } catch (_) { return Promise.resolve(false); }
  }
  function notify(o) {
    o = o || {};
    var title = o.title || C.name || document.title;
    var opt = { body: o.body || '', tag: o.tag, icon: o.icon || C.icon, badge: o.icon || C.icon, lang: AR ? 'ar' : 'en', dir: AR ? 'rtl' : 'ltr', requireInteraction: !!o.sticky, data: { url: o.url || location.href } };
    if (o.toast !== false) toast((o.title ? o.title + ' — ' : '') + (o.body || ''), 'info', 7000);
    if (o.vibrate !== false && navigator.vibrate) safe(function () { navigator.vibrate([200, 100, 200]); });
    if (!('Notification' in window) || Notification.permission !== 'granted') return false;
    var direct = function () { try { var n = new Notification(title, opt); n.onclick = function () { window.focus(); if (o.onclick) safe(o.onclick); n.close(); }; } catch (_) {} };
    if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(function (r) { return r.showNotification(title, opt); }).catch(direct); else direct();
    return true;
  }
  function beep(freq, ms) {
    try { var A = window.AudioContext || window.webkitAudioContext; if (!A) return; var ctx = beep.ctx || (beep.ctx = new A()), o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq || 880; g.gain.setValueAtTime(.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(.12, ctx.currentTime + .02); g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + (ms || 200) / 1000);
      o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + (ms || 200) / 1000 + .02); } catch (_) {}
  }

  /* ---------- التثبيت كتطبيق ---------- */
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; if (opened) refresh(); });
  window.addEventListener('appinstalled', function () { deferredInstall = null; if (opened) refresh(); });
  function pwa(sw) {
    if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) window.addEventListener('load', function () { navigator.serviceWorker.register(sw || 'sw.js').catch(function () {}); });
  }
  function installItem() {
    return { type: 'action', icon: 'phone', label: T('ثبّت الموقع كتطبيق', 'Install as an app'),
      hint: function () { var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone; return standalone ? T('متثبّت بالفعل ✓', 'Already installed ✓') : deferredInstall ? T('يفتح من الشاشة الرئيسية ومن غير نت', 'Opens from your home screen, works offline') : T('من قائمة المتصفح ← «إضافة إلى الشاشة الرئيسية»', 'Browser menu → “Add to Home screen”'); },
      disabled: function () { return !deferredInstall; },
      run: function () { if (!deferredInstall) return; deferredInstall.prompt(); deferredInstall.userChoice.then(function () { deferredInstall = null; refresh(); }); } };
  }

  /* ---------- تعريف الإعدادات ---------- */
  function define(schema) {
    schema = schema || {};
    var add = [];
    if (schema.look) {
      var L = schema.look, li = [];
      if (L.theme) li.push(themeItem(L.theme));
      if (L.accent) li.push(accentItem(L.accent));
      li = li.concat(L.items || []);
      if (L.scale !== false) li.push(scaleItem(L.scale));
      if (L.motion !== false) li.push(motionItem());
      add.push({ id: 'look', title: T('المظهر', 'Appearance'), items: li });
    }
    (schema.groups || []).forEach(function (g) { add.push(g); });
    if (schema.install) add.push({ id: 'app', title: T('التطبيق', 'App'), items: [installItem()] });
    if (schema.data) add.push(dataGroup(schema.data));
    add.forEach(function (g) {
      var G = groups.filter(function (x) { return x.id === g.id; })[0];
      if (!G) { G = { id: g.id, title: g.title, hint: g.hint, items: [] }; groups.push(G); }
      (g.items || []).forEach(function (it) { G.items.push(it); if (it.key) defs[it.key] = it; });
    });
    if (schema.title) C.title = schema.title;
    add.forEach(function (g) { (g.items || []).forEach(function (it) { if (it.key && it.apply) safe(function () { it.apply(get(it.key), true); }); }); });
    ready(function () { mount(); if (C.fab !== false && groups.length) addFab(); if (opened) refresh(); });
    return api;
  }

  /* ---------- الواجهة ---------- */
  var ICON = {
    gear: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    down: '⬇', up: '⬆', trash: '🗑', phone: '📲', bell: '🔔'
  };
  var CSS = [
    ':host{all:initial}',
    '*{box-sizing:border-box;margin:0;padding:0;font-family:inherit}',
    '.w{--a:#2563eb;--at:#fff;--bg:#ffffff;--card:#f4f6fa;--tx:#111827;--mu:#6b7280;--bd:#e5e7eb;--sh:0 20px 60px rgba(0,0,0,.28);font:15px/1.5 var(--kit-font,system-ui,"Segoe UI",Tahoma,Arial,sans-serif);color:var(--tx)}',
    '.w.dk{--bg:#171a21;--card:#20242d;--tx:#eef0f4;--mu:#9aa3b2;--bd:#2f3541}',
    '.fab{position:fixed;width:46px;height:46px;border-radius:50%;border:0;cursor:pointer;background:var(--a);color:var(--at);box-shadow:0 6px 18px rgba(0,0,0,.28);display:grid;place-items:center;z-index:2147482000;transition:transform .2s,opacity .2s;opacity:.92}',
    '.fab:hover{transform:rotate(40deg) scale(1.06);opacity:1}.fab:focus-visible{outline:3px solid var(--tx);outline-offset:2px}',
    '.ov{position:fixed;inset:0;background:rgba(10,14,22,.5);z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;opacity:0;transition:opacity .18s}',
    '.ov.in{opacity:1}',
    '.sh{background:var(--bg);width:min(440px,100%);max-height:min(88vh,760px);border-radius:20px;box-shadow:var(--sh);display:flex;flex-direction:column;overflow:hidden;transform:translateY(14px) scale(.98);transition:transform .2s}',
    '.ov.in .sh{transform:none}',
    '.hd{display:flex;align-items:center;gap:10px;padding:16px 18px 12px;border-bottom:1px solid var(--bd)}',
    '.hd b{font-size:18px;flex:1}.hd .ic{width:34px;height:34px;border-radius:10px;background:var(--a);color:var(--at);display:grid;place-items:center}',
    '.cl{width:36px;height:36px;border-radius:10px;border:0;background:var(--card);color:var(--tx);cursor:pointer;display:grid;place-items:center}',
    '.bd{overflow:auto;padding:6px 18px 18px;overscroll-behavior:contain}',
    '.gt{font-size:13px;font-weight:700;color:var(--mu);margin:16px 4px 8px;letter-spacing:.2px}.gh{font-size:12.5px;color:var(--mu);margin:-4px 4px 8px}',
    '.cd{background:var(--card);border-radius:14px;overflow:hidden}',
    '.rw{display:flex;align-items:center;gap:12px;padding:12px 14px;min-height:52px}.rw+.rw{border-top:1px solid var(--bd)}',
    '.rw.col{flex-direction:column;align-items:stretch;gap:8px}',
    '.lb{flex:1;min-width:0}.lb span{display:block;font-weight:600}.lb small{display:block;color:var(--mu);font-size:12.5px;margin-top:1px}',
    '.sw{position:relative;width:46px;height:27px;flex:none}.sw input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;height:100%;z-index:1}',
    '.sw i{position:absolute;inset:0;border-radius:20px;background:#c3c8d2;transition:background .18s}.sw i::after{content:"";position:absolute;top:3px;inset-inline-start:3px;width:21px;height:21px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .18s}',
    '.sw input:checked+i{background:var(--a)}.sw input:checked+i::after{transform:translateX(19px)}[dir=rtl] .sw input:checked+i::after{transform:translateX(-19px)}',
    '.sw input:focus-visible+i{outline:2px solid var(--tx);outline-offset:2px}',
    'select,input[type=text],input[type=number],input[type=time],input[type=date],textarea{font:inherit;color:var(--tx);background:var(--bg);border:1px solid var(--bd);border-radius:10px;padding:8px 10px;max-width:58%;min-width:92px}',
    'textarea{max-width:100%;width:100%;min-height:74px;resize:vertical}.rw.col input[type=text]{max-width:100%;width:100%}',
    'select:focus,input:focus,textarea:focus{outline:2px solid var(--a);outline-offset:1px}',
    '.rg{display:flex;align-items:center;gap:10px}.rg input{flex:1;accent-color:var(--a);min-width:0}.rg output{min-width:48px;text-align:center;font-weight:700;background:var(--bg);border-radius:8px;padding:2px 6px;font-variant-numeric:tabular-nums}',
    '.cs{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.cs button{width:30px;height:30px;border-radius:50%;border:2px solid transparent;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}',
    '.cs button.on{border-color:var(--tx);transform:scale(1.12)}.cs label{width:30px;height:30px;border-radius:50%;overflow:hidden;cursor:pointer;display:grid;place-items:center;background:conic-gradient(red,orange,yellow,lime,cyan,blue,magenta,red);position:relative}',
    '.cs label input{position:absolute;inset:-6px;opacity:0;cursor:pointer;width:200%;height:200%}',
    '.sg{display:flex;background:var(--bg);border-radius:10px;padding:3px;gap:3px;flex-wrap:wrap}.sg button{flex:1;border:0;background:transparent;color:var(--tx);padding:7px 10px;border-radius:8px;cursor:pointer;font-weight:600;white-space:nowrap}.sg button.on{background:var(--a);color:var(--at)}',
    '.bt{display:flex;align-items:center;gap:10px;width:100%;text-align:start;border:0;background:transparent;color:var(--tx);cursor:pointer;padding:12px 14px;min-height:52px;font-weight:600}',
    '.bt:hover{background:rgba(127,127,127,.1)}.bt:disabled{opacity:.55;cursor:default}.bt.dg{color:#dc2626}.bt em{font-style:normal;width:26px;text-align:center;font-size:17px}.bt small{display:block;font-weight:400;color:var(--mu);font-size:12.5px}',
    '.ft{padding:10px 18px 14px;border-top:1px solid var(--bd);display:flex;justify-content:space-between;align-items:center;gap:10px}',
    '.ft button{border:0;background:transparent;color:var(--mu);cursor:pointer;text-decoration:underline;font-size:13px}.ft .ok{background:var(--a);color:var(--at);text-decoration:none;font-weight:700;padding:9px 22px;border-radius:10px;font-size:15px}',
    '.ts{position:fixed;inset-inline:0;bottom:22px;display:flex;flex-direction:column;align-items:center;gap:8px;z-index:2147483600;pointer-events:none;padding:0 14px}',
    '.t{background:#1f2937;color:#fff;padding:11px 18px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.3);font-weight:600;max-width:min(92vw,460px);text-align:center;opacity:0;transform:translateY(10px);transition:all .22s;pointer-events:auto}',
    '.t.in{opacity:1;transform:none}.t.ok{background:#15803d}.t.err{background:#b91c1c}.t.info{background:#1d4ed8}',
    '@media (max-width:560px){.ov{align-items:flex-end;padding:0}.sh{width:100%;border-radius:20px 20px 0 0;max-height:90vh}.ov .sh{transform:translateY(40px)}}',
    '@media (prefers-reduced-motion:reduce){.ov,.sh,.t,.fab{transition:none}}'
  ].join('\n');

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function val(x) { return typeof x === 'function' ? x(vals) : x; }

  function mount() {
    if (host) return;
    host = document.createElement('div'); host.id = 'kit-host';
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<style>' + CSS + '</style><div class="w" dir="' + (AR ? 'rtl' : 'ltr') + '"><div class="ts" aria-live="polite"></div></div>';
    document.body.appendChild(host);
    paint();
  }
  function wrap() { return root.querySelector('.w'); }
  function addFab() {
    if (root.querySelector('.fab')) return;
    var f = C.fab || {}, b = el('button', 'fab', ICON.gear), pos = f.pos || (AR ? 'bl' : 'br'), x = (f.x == null ? 16 : f.x) + 'px', y = (f.y == null ? 16 : f.y) + 'px';
    b.type = 'button'; b.title = C.title || T('الإعدادات', 'Settings'); b.setAttribute('aria-label', b.title);
    b.style[pos[0] === 't' ? 'top' : 'bottom'] = y; b.style[pos[1] === 'l' ? 'left' : 'right'] = x;
    if (f.size) { b.style.width = b.style.height = f.size + 'px'; }
    b.onclick = function () { open(); };
    wrap().appendChild(b);
  }
  function paint() {
    if (!root) return;
    var w = wrap(), a = get('accent') || C.accent || '#2563eb';
    w.style.setProperty('--a', a); w.style.setProperty('--at', readable(a));
    var inverted = themeCfg && themeCfg.type === 'invert';
    w.classList.toggle('dk', !inverted && document.documentElement.classList.contains('kit-dark') || (!themeCfg && !!C.dark && !!safe(C.dark)));
    safe(function () { host.style.setProperty('--kit-font', getComputedStyle(document.body).fontFamily); });
  }

  function control(it) {
    var v = it.key ? get(it.key) : undefined, row = el('div', 'rw'), lab = '<div class="lb"><span>' + esc(val(it.label)) + '</span>' + (it.hint ? '<small>' + esc(val(it.hint)) + '</small>' : '') + '</div>';
    var change = function (nv) {
      var go = function (okv) { if (okv === false) return refresh(); set(it.key, nv); if (it.onChange) safe(function () { it.onChange(nv); }); };
      if (it.guard) Promise.resolve(safe(function () { return it.guard(nv); })).then(go); else go(true);
    };
    if (it.type === 'toggle') {
      row.innerHTML = lab + '<label class="sw"><input type="checkbox" role="switch" ' + (v ? 'checked' : '') + ' aria-label="' + esc(val(it.label)) + '"><i></i></label>';
      row.querySelector('input').onchange = function (e) { change(e.target.checked); };
    } else if (it.type === 'select') {
      var opts = val(it.options) || [];
      if (it.segmented || (opts.length <= 3 && opts.every(function (o) { return String(o[1]).length <= 8; }))) {
        row.className = 'rw col'; row.innerHTML = lab + '<div class="sg" role="radiogroup">' + opts.map(function (o) { return '<button type="button" role="radio" aria-checked="' + (o[0] === v) + '" class="' + (o[0] === v ? 'on' : '') + '" data-v="' + esc(o[0]) + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>';
        row.querySelectorAll('.sg button').forEach(function (b, i) { b.onclick = function () { change(opts[i][0]); }; });
      } else {
        row.innerHTML = lab + '<select aria-label="' + esc(val(it.label)) + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>';
        row.querySelector('select').onchange = function (e) { var raw = e.target.value, m = opts.filter(function (o) { return String(o[0]) === raw; })[0]; change(m ? m[0] : raw); };
      }
    } else if (it.type === 'range') {
      row.className = 'rw col'; row.innerHTML = lab + '<div class="rg"><input type="range" min="' + it.min + '" max="' + it.max + '" step="' + (it.step || 1) + '" value="' + esc(v) + '" aria-label="' + esc(val(it.label)) + '"><output>' + esc(v) + (it.unit || '') + '</output></div>';
      var rg = row.querySelector('input'), out = row.querySelector('output');
      rg.oninput = function () { out.textContent = rg.value + (it.unit || ''); if (it.live !== false) set(it.key, +rg.value, { quiet: true }); };
      rg.onchange = function () { set(it.key, +rg.value, { quiet: true }); if (it.onChange) safe(function () { it.onChange(+rg.value); }); };
    } else if (it.type === 'color') {
      row.className = 'rw col';
      row.innerHTML = lab + '<div class="cs">' + (it.presets || []).map(function (c) { return '<button type="button" title="' + c + '" style="background:' + c + '" class="' + (String(v).toLowerCase() === c.toLowerCase() ? 'on' : '') + '" data-c="' + c + '"></button>'; }).join('') + '<label title="' + T('لون تاني', 'Custom') + '"><input type="color" value="' + esc(/^#[0-9a-f]{6}$/i.test(v) ? v : '#2563eb') + '"></label></div>';
      row.querySelectorAll('.cs button').forEach(function (b) { b.onclick = function () { change(b.dataset.c); }; });
      var ci = row.querySelector('input[type=color]'); ci.oninput = function () { set(it.key, ci.value, { quiet: true }); }; ci.onchange = function () { change(ci.value); };
    } else if (it.type === 'number' || it.type === 'text' || it.type === 'time' || it.type === 'date') {
      if (it.wide) row.className = 'rw col';
      row.innerHTML = lab + '<input type="' + it.type + '"' + (it.min != null ? ' min="' + it.min + '"' : '') + (it.max != null ? ' max="' + it.max + '"' : '') + (it.step ? ' step="' + it.step + '"' : '') + (it.placeholder ? ' placeholder="' + esc(it.placeholder) + '"' : '') + ' value="' + esc(v == null ? '' : v) + '" aria-label="' + esc(val(it.label)) + '"' + (it.type === 'number' ? ' inputmode="decimal" style="max-width:110px"' : '') + '>';
      row.querySelector('input').onchange = function (e) {
        var nv = e.target.value;
        if (it.type === 'number') { nv = parseFloat(nv); if (isNaN(nv)) nv = it.default; if (it.min != null) nv = Math.max(it.min, nv); if (it.max != null) nv = Math.min(it.max, nv); }
        change(nv);
      };
    } else if (it.type === 'textarea') {
      row.className = 'rw col'; row.innerHTML = lab + '<textarea' + (it.placeholder ? ' placeholder="' + esc(it.placeholder) + '"' : '') + ' aria-label="' + esc(val(it.label)) + '">' + esc(v == null ? '' : v) + '</textarea>';
      row.querySelector('textarea').onchange = function (e) { change(e.target.value); };
    } else if (it.type === 'action' || it.type === 'file') {
      var dis = !!val(it.disabled);
      row = el(it.type === 'file' ? 'label' : 'button', 'bt' + (it.style === 'danger' ? ' dg' : ''), '<em>' + (ICON[it.icon] || it.icon || '›') + '</em><div><span>' + esc(val(it.label)) + '</span>' + (it.hint ? '<small>' + esc(val(it.hint)) + '</small>' : '') + '</div>');
      if (it.type === 'file') { var fi = el('input'); fi.type = 'file'; fi.hidden = true; if (it.accept) fi.accept = it.accept; fi.onchange = function () { var f = fi.files[0]; fi.value = ''; if (f) safe(function () { it.run(f); }); }; row.appendChild(fi); row.style.cursor = 'pointer'; }
      else { row.type = 'button'; row.disabled = dis; row.onclick = function () { safe(function () { it.run(api); }); if (it.close) close(); else refresh(); }; }
    } else if (it.type === 'info') {
      row.innerHTML = '<div class="lb"><small style="font-size:13.5px">' + (it.html ? val(it.html) : esc(val(it.text))) + '</small></div>';
    } else if (it.type === 'custom') {
      row.className = 'rw col'; if (it.label) row.innerHTML = lab; var slot = el('div'); row.appendChild(slot); safe(function () { it.render(slot, api); });
    }
    return row;
  }
  function refresh() {
    if (!opened) return;
    var body = root.querySelector('.bd'), top = body.scrollTop, act = root.activeElement, idx = act ? Array.prototype.indexOf.call(body.querySelectorAll('input,select,button,textarea'), act) : -1;
    body.innerHTML = '';
    groups.forEach(function (g) {
      var items = g.items.filter(function (it) { return !it.showIf || safe(function () { return it.showIf(get); }); });
      if (!items.length) return;
      body.appendChild(el('div', 'gt', esc(val(g.title))));
      if (g.hint) body.appendChild(el('div', 'gh', esc(val(g.hint))));
      var card = el('div', 'cd'); card.dataset.g = g.id; items.forEach(function (it) { var r = control(it); if (it.key) r.dataset.key = it.key; card.appendChild(r); }); body.appendChild(card);
    });
    body.scrollTop = top;
    if (idx >= 0) { var again = body.querySelectorAll('input,select,button,textarea')[idx]; if (again) safe(function () { again.focus({ preventScroll: true }); }); }
  }
  function open(groupId) {
    ready(function () {
      mount(); if (opened) return;
      opened = true; lastFocus = document.activeElement;
      var ov = el('div', 'ov'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', C.title || T('الإعدادات', 'Settings'));
      ov.innerHTML = '<div class="sh"><div class="hd"><div class="ic">' + ICON.gear + '</div><b>' + esc(C.title || T('الإعدادات', 'Settings')) + '</b><button class="cl" type="button" aria-label="' + T('قفل', 'Close') + '">' + ICON.x + '</button></div><div class="bd"></div><div class="ft"><button type="button" class="rs">' + T('رجّع الإعدادات الافتراضية', 'Reset to defaults') + '</button><button type="button" class="ok">' + T('تمام', 'Done') + '</button></div></div>';
      wrap().appendChild(ov);
      ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(); });
      ov.querySelector('.cl').onclick = close; ov.querySelector('.ok').onclick = close;
      ov.querySelector('.rs').onclick = function () {
        if (!confirm(T('ترجّع كل الإعدادات لحالتها الأولى؟ (بياناتك مش هتتمسح)', 'Reset all settings to defaults? (your data stays)'))) return;
        Object.keys(defs).forEach(function (k) { if (defs[k].noReset) return; delete vals[k]; });
        LS.set(KEY, vals); Object.keys(defs).forEach(function (k) { var d = defs[k]; if (d.apply && !d.noReset) safe(function () { d.apply(get(k), false); }); (listeners[k] || []).forEach(function (fn) { safe(function () { fn(get(k), k); }); }); });
        refresh(); toast(T('رجعت الإعدادات الافتراضية', 'Defaults restored'), 'ok');
      };
      refresh(); paint();
      requestAnimationFrame(function () { ov.classList.add('in'); });
      if (groupId) { var g = root.querySelector('.cd[data-g="' + groupId + '"]'); if (g) g.scrollIntoView({ block: 'center' }); }
      safe(function () { ov.querySelector('.cl').focus({ preventScroll: true }); });
      document.addEventListener('keydown', onKey, true);
    });
  }
  function onKey(e) {
    if (!opened) return;
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key === 'Tab') { var f = root.querySelectorAll('.ov button:not(:disabled),.ov input:not([hidden]),.ov select,.ov textarea'); if (!f.length) return; var first = f[0], last = f[f.length - 1], a = root.activeElement;
      if (e.shiftKey && (a === first || !a)) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); } }
  }
  function close() {
    if (!opened) return; opened = false;
    document.removeEventListener('keydown', onKey, true);
    var ov = root.querySelector('.ov'); if (ov) { ov.classList.remove('in'); setTimeout(function () { ov.remove(); }, 200); }
    if (lastFocus && lastFocus.focus) safe(function () { lastFocus.focus({ preventScroll: true }); });
    safe(function () { window.dispatchEvent(new CustomEvent('kit:close')); });
  }
  function toast(msg, type, ms) {
    ready(function () {
      mount(); var box = root.querySelector('.ts'), t = el('div', 't ' + (type || ''), esc(msg)); t.setAttribute('role', 'status');
      box.appendChild(t); requestAnimationFrame(function () { t.classList.add('in'); });
      var kill = function () { t.classList.remove('in'); setTimeout(function () { t.remove(); }, 250); };
      t.onclick = kill; setTimeout(kill, ms || 3200);
      while (box.children.length > 3) box.firstChild.remove();
    });
  }
  function attach(sel) {
    ready(function () { (typeof sel === 'string' ? document.querySelectorAll(sel) : [sel]).forEach(function (b) { if (b) b.addEventListener('click', function (e) { e.preventDefault(); open(); }); }); });
  }

  // نطبّق الوضع الليلي المحفوظ بدري قبل ما الصفحة تترسم (علشان مايحصلش وميض)
  if (isDark(vals.theme)) document.documentElement.classList.add('kit-dark');
  if (mq) { var mqFn = function () { if (defs.theme && get('theme') === 'auto') applyTheme('auto'); }; if (mq.addEventListener) mq.addEventListener('change', mqFn); else if (mq.addListener) mq.addListener(mqFn); }

  var api = window.Kit = { id: ID, define: define, get: get, set: set, on: on, open: open, close: close, attach: attach, toast: toast,
    notify: notify, askNotify: askNotify, beep: beep, pwa: pwa, backup: backup, restore: restore, download: download,
    shade: shade, hexToRgb: hexToRgb, readable: readable, esc: esc, T: T, isDark: function () { return document.documentElement.classList.contains('kit-dark'); },
    storage: LS, version: '1.0.0' };
})();
