/* منطق المؤقّت والخريطة بدون واجهة (يشتغل في المتصفح وفي node للاختبار) */
(function (root) {
  'use strict';
  var p2 = function (n) { return String(n).padStart(2, '0'); };
  function dayKey(d) { d = new Date(d); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }

  /* ---------- المؤقّت ----------
     الحالة: { phase:'study'|'break'|'long', running, endAt, left(ث), total(ث), done } — وقت النهاية هو الحقيقة، مش عدد الدقّات،
     فالتاب النايم أو الصفحة المقفولة مايأثروش على الحساب. */
  var GRACE = 90;   // ثواني: لو رجعنا بعد نهاية المرحلة بأكتر من كده يبقى الجهاز كان نايم → مانبدأش المرحلة الجاية لوحدنا
  function durOf(phase, cfg) { return Math.max(1, phase === 'study' ? cfg.study : phase === 'long' ? cfg.longBreak : cfg.brk) * 60; }
  function fresh(phase, cfg, done) { var t = durOf(phase, cfg); return { phase: phase, running: false, endAt: 0, left: t, total: t, done: done || 0 }; }
  function left(s, now) { return s.running ? Math.max(0, Math.ceil((s.endAt - now) / 1000)) : s.left; }
  function start(s, now) { return s.running ? s : Object.assign({}, s, { running: true, endAt: now + s.left * 1000 }); }
  function pause(s, now) { return s.running ? Object.assign({}, s, { running: false, left: left(s, now), endAt: 0 }) : s; }
  /** يرجّع { state, finished: null | { phase, at, minutes, late } } */
  function advance(s, now, cfg) {
    if (!s.running || now < s.endAt) return { state: s, finished: null };
    var at = s.endAt, late = Math.round((now - at) / 1000), done = s.done + (s.phase === 'study' ? 1 : 0);
    var next = s.phase !== 'study' ? 'study' : cfg.longEvery > 0 && done % cfg.longEvery === 0 ? 'long' : 'break';
    var n = fresh(next, cfg, done);
    if (cfg.autoNext && late <= GRACE) { n.running = true; n.endAt = at + n.total * 1000; }
    return { state: n, finished: { phase: s.phase, at: at, minutes: Math.round(s.total / 60), late: late } };
  }
  function validTimer(s) { return !!s && ['study', 'break', 'long'].indexOf(s.phase) >= 0 && isFinite(s.left) && isFinite(s.total) && s.total > 0 && isFinite(s.endAt) && s.left >= 0 && s.endAt - Date.now() < 4 * 36e5; }

  /* ---------- الخريطة: [{ id, x, y, text, parentId, color? }] نفس شكل savedMindMap القديم ---------- */
  function clean(list) {
    var seen = {}, out = [];
    (Array.isArray(list) ? list : []).slice(0, 1000).forEach(function (n) {
      if (!n || n.id == null || !isFinite(n.x) || !isFinite(n.y) || seen[n.id]) return; seen[n.id] = 1;
      out.push({ id: String(n.id), x: Math.round(+n.x), y: Math.round(+n.y), text: String(n.text == null ? '' : n.text).slice(0, 2000), parentId: n.parentId == null ? null : String(n.parentId), color: /^[0-5]$/.test(n.color) ? +n.color : 0 });
    });
    out.forEach(function (n) { if (n.parentId && (!seen[n.parentId] || isUnder(out, n.parentId, n.id))) n.parentId = null; });   // أب مفقود أو دايرة
    return out;
  }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function kids(list, id) { return list.filter(function (n) { return n.parentId === id; }); }
  /** هل id جوه فرع rootId (أو هو نفسه)؟ */
  function isUnder(list, id, rootId) { var n = find(list, id), i = 0; while (n && i++ < 1100) { if (n.id === rootId) return true; n = n.parentId ? find(list, n.parentId) : null; } return false; }
  function branch(list, id) { return list.filter(function (n) { return isUnder(list, n.id, id); }); }
  function setParent(list, id, pid) { if (pid && isUnder(list, pid, id)) return false; find(list, id).parentId = pid; return true; }
  /** ترتيب شجري: الفرع الأول يمين/شمال بالتبادل، من غير تداخل. size(node) → {w,h} */
  function layout(list, size, gapX, gapY) {
    gapX = gapX || 60; gapY = gapY || 18; var top = null;
    var H = function (n) { var k = kids(list, n.id), own = size(n).h; return k.length ? Math.max(own, k.reduce(function (a, c) { return a + H(c) + gapY; }, -gapY)) : own; };
    var place = function (n, x, cy, dir) {
      var s = size(n); n.x = Math.round(dir > 0 ? x : x - s.w); n.y = Math.round(cy - s.h / 2);
      col(kids(list, n.id), dir > 0 ? x + s.w + gapX : x - s.w - gapX, cy, dir);
    };
    var col = function (k, x, cy, dir) { var tot = k.reduce(function (a, c) { return a + H(c) + gapY; }, -gapY), y = cy - tot / 2; k.forEach(function (c) { var h = H(c); place(c, x, y + h / 2, dir); y += h + gapY; }); };
    list.filter(function (n) { return !n.parentId; }).forEach(function (r) {
      var s = size(r), k = kids(list, r.id), a = [], b = [], ha = 0, hb = 0;
      k.forEach(function (c) { var h = H(c); if (ha <= hb) { a.push(c); ha += h + gapY; } else { b.push(c); hb += h + gapY; } });
      var h = Math.max(ha, hb, s.h), cy = top == null ? r.y + s.h / 2 : top + h / 2 + 60, cx = r.x + s.w / 2;
      r.y = Math.round(cy - s.h / 2); col(a, cx - s.w / 2 - gapX, cy, -1); col(b, cx + s.w / 2 + gapX, cy, 1); top = cy + h / 2;
    });
    return list;
  }
  /** نص متداخل يتلصق في Word أو أي ملاحظات */
  function outline(list) { var out = []; var walk = function (n, d) { out.push(Array(d + 1).join('  ') + '- ' + (n.text.replace(/\s*\n\s*/g, ' ').trim() || '…')); kids(list, n.id).sort(function (a, b) { return a.y - b.y; }).forEach(function (c) { walk(c, d + 1); }); }; list.filter(function (n) { return !n.parentId; }).forEach(function (r) { walk(r, 0); }); return out.join('\n'); }

  /** ملف PDF من صفحة واحدة فيها صورة JPEG — من غير مكتبات. jpeg: Uint8Array */
  function pdf(jpeg, w, h) {
    var enc = new TextEncoder(), parts = [], off = [], len = 0, push = function (x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    var land = w >= h, PW = land ? 842 : 595, PH = land ? 595 : 842, k = Math.min((PW - 40) / w, (PH - 40) / h), iw = w * k, ih = h * k, c = 'q ' + iw.toFixed(2) + ' 0 0 ' + ih.toFixed(2) + ' ' + ((PW - iw) / 2).toFixed(2) + ' ' + ((PH - ih) / 2).toFixed(2) + ' cm /I Do Q';
    var obj = function (n, body) { off[n] = len; push(n + ' 0 obj\n' + body + '\nendobj\n'); };
    push('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>'); obj(3, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + PW + ' ' + PH + ']/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>');
    off[4] = len; push('4 0 obj\n<</Type/XObject/Subtype/Image/Width ' + w + '/Height ' + h + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + jpeg.length + '>>stream\n'); push(jpeg); push('\nendstream\nendobj\n'); obj(5, '<</Length ' + c.length + '>>stream\n' + c + '\nendstream');
    var x = len; push('xref\n0 6\n0000000000 65535 f \n' + [1, 2, 3, 4, 5].map(function (n) { return String(off[n]).padStart(10, '0') + ' 00000 n \n'; }).join('') + 'trailer<</Size 6/Root 1 0 R>>\nstartxref\n' + x + '\n%%EOF');
    var out = new Uint8Array(len), at = 0; parts.forEach(function (b) { out.set(b, at); at += b.length; }); return out;
  }
  var api = { p2: p2, dayKey: dayKey, fresh: fresh, left: left, start: start, pause: pause, advance: advance, validTimer: validTimer, clean: clean, find: find, kids: kids, branch: branch, isUnder: isUnder, setParent: setParent, layout: layout, outline: outline, pdf: pdf, GRACE: GRACE };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
