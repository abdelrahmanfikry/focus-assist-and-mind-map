/* الخريطة الذهنية: لمس وماوس وكيبورد، تراجع، ترتيب، وتصدير من غير مكتبات */
(function () {
  'use strict';
  var C = window.Core, db = window.FocusDB, $ = function (id) { return document.getElementById(id); }, map = $('map'), world = $('world'), NSVG = 'http://www.w3.org/2000/svg';
  var nodes = [], els = {}, sel = null, V = { x: 0, y: 0, z: 1 }, past = [], future = [], editing = null, seq = 0, shown = false;
  var COLORS = ['#f3efe2', '#f5d76e', '#f2a7a0', '#9fd3f0', '#b7e0a5', '#d6b8ee'];
  var uid = function () { return Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 5); };
  var snap = function () { return JSON.stringify(nodes); };
  var starter = function () { return [{ id: uid(), x: 0, y: 0, text: 'الفكرة الرئيسية', parentId: null, color: 0 }]; };
  var untouched = function () { return nodes.length === 1 && nodes[0].text === 'الفكرة الرئيسية'; };

  function commit(fn) { var before = snap(); fn(); if (snap() === before) return render(); past.push(before); if (past.length > 80) past.shift(); future = []; persist(); render(); }
  function persist() { if (!nodes.length) db.set('draft', null); else if (!untouched()) db.set('draft', { at: Date.now(), nodes: nodes }); }
  function step(from, to) { if (!from.length) return; stopEdit(); to.push(snap()); nodes = JSON.parse(from.pop()); if (!C.find(nodes, sel)) sel = null; persist(); render(); }

  /* ---------- الرسم ---------- */
  var size = function (n) { var e = els[n.id]; return e ? { w: e.offsetWidth, h: e.offsetHeight } : { w: 120, h: 44 }; };
  function render() {
    var keep = {};
    nodes.forEach(function (n) {
      var e = els[n.id]; if (!e) { e = els[n.id] = document.createElement('div'); e.dataset.id = n.id; world.appendChild(e); } keep[n.id] = 1;
      e.className = 'node c' + n.color + (n.parentId ? '' : ' root') + (n.id === sel ? ' sel' : ''); if (editing !== n.id && e.textContent !== n.text) e.textContent = n.text || '…'; e.style.left = n.x + 'px'; e.style.top = n.y + 'px';
    });
    Object.keys(els).forEach(function (id) { if (!keep[id]) { els[id].remove(); delete els[id]; } });
    lines(); $('nodebar').hidden = !sel; $('undo').disabled = !past.length; $('redo').disabled = !future.length; var s = C.find(nodes, sel); if (s) { $('cdot').style.background = COLORS[(s.color + 1) % 6]; document.querySelector('[data-a=free]').hidden = !s.parentId; }
  }
  function curve(a, b) { var A = size(a), B = size(b), right = b.x + B.w / 2 >= a.x + A.w / 2, x1 = right ? a.x + A.w : a.x, x2 = right ? b.x : b.x + B.w, y1 = a.y + A.h / 2, y2 = b.y + B.h / 2; if (right ? x2 < x1 : x2 > x1) { x1 = a.x + A.w / 2; x2 = b.x + B.w / 2; } var d = Math.max(24, Math.abs(x2 - x1) / 2) * (right ? 1 : -1); return [x1, y1, x1 + d, y1, x2 - d, y2, x2, y2]; }
  function lines() { var g = $('links'), list = nodes.filter(function (n) { return n.parentId; }); while (g.childElementCount > list.length) g.lastChild.remove(); list.forEach(function (n, i) { var p = g.children[i] || g.appendChild(document.createElementNS(NSVG, 'path')), c = curve(C.find(nodes, n.parentId), n); p.setAttribute('d', 'M' + c[0] + ' ' + c[1] + 'C' + c.slice(2).join(' ')); p.style.stroke = n.color ? COLORS[n.color] : ''; }); }
  function view() { world.style.transform = 'translate(' + V.x + 'px,' + V.y + 'px) scale(' + V.z + ')'; }
  function box() { var x = 1e9, y = 1e9, X = -1e9, Y = -1e9; nodes.forEach(function (n) { var s = size(n); x = Math.min(x, n.x); y = Math.min(y, n.y); X = Math.max(X, n.x + s.w); Y = Math.max(Y, n.y + s.h); }); return { x: x, y: y, w: X - x, h: Y - y }; }
  function fit() { if (!nodes.length) return; var b = box(), W = map.clientWidth, H = map.clientHeight; V.z = Math.min(1.15, Math.max(.2, Math.min((W - 60) / b.w, (H - 130) / b.h))); V.x = (W - b.w * V.z) / 2 - b.x * V.z; V.y = (H - 50 - b.h * V.z) / 2 - b.y * V.z; view(); }
  function zoom(k, cx, cy) { if (cx == null) { cx = map.clientWidth / 2; cy = map.clientHeight / 2; } var z = Math.min(3, Math.max(.2, V.z * k)); V.x = cx - (cx - V.x) * z / V.z; V.y = cy - (cy - V.y) * z / V.z; V.z = z; view(); }
  function reveal(id) { var n = C.find(nodes, id); if (!n) return; var s = size(n), l = n.x * V.z + V.x, t = n.y * V.z + V.y, r = l + s.w * V.z, b = t + s.h * V.z; if (l < 16) V.x += 16 - l; else if (r > map.clientWidth - 16) V.x -= r - map.clientWidth + 16; if (t < 16) V.y += 16 - t; else if (b > map.clientHeight - 80) V.y -= b - map.clientHeight + 80; view(); }

  /* ---------- التعديل ---------- */
  function select(id) { sel = id; render(); }
  function edit(id, all) {
    stopEdit(); var n = C.find(nodes, id), e = els[id]; if (!n) return; sel = id; editing = id; render(); e.textContent = n.text; e.contentEditable = 'plaintext-only'; if (e.contentEditable !== 'plaintext-only') e.contentEditable = 'true'; e.setAttribute('role', 'textbox'); e.setAttribute('aria-label', 'نص الفكرة'); e.focus({ preventScroll: true });
    var r = document.createRange(); r.selectNodeContents(e); if (!all) r.collapse(false); var s = getSelection(); s.removeAllRanges(); s.addRange(r); e.oninput = lines; e.onblur = stopEdit; reveal(id);
  }
  function stopEdit() { if (!editing) return; var id = editing, e = els[id], n = C.find(nodes, id), v = e ? e.innerText.replace(/\u00a0/g, ' ').trim().slice(0, 2000) : ''; editing = null; if (e) { e.onblur = e.oninput = null; e.contentEditable = 'false'; e.removeAttribute('role'); } if (n && v !== n.text) commit(function () { n.text = v; }); else render(); }
  function add(pid, near) {
    stopEdit(); var id = uid(), p = pid && C.find(nodes, pid);
    commit(function () {
      var x, y; if (p) { var s = size(p), k = C.kids(nodes, pid), g = p.parentId && C.find(nodes, p.parentId), dir = g ? (p.x + s.w / 2 >= g.x + size(g).w / 2 ? 1 : -1) : (k.length % 2 ? 1 : -1), same = k.filter(function (c) { return (c.x + size(c).w / 2 >= p.x + s.w / 2) === (dir > 0); }); x = dir > 0 ? p.x + s.w + 60 : p.x - 60 - 120; y = same.length ? Math.max.apply(0, same.map(function (c) { return c.y + size(c).h; })) + 18 : p.y; }
      else { x = (map.clientWidth / 2 - V.x) / V.z - 60 + (near ? 40 : 0); y = (map.clientHeight / 2 - V.y) / V.z - 22; }
      while (nodes.some(function (c) { var s = size(c); return x < c.x + s.w && x + 120 > c.x && y < c.y + s.h + 6 && y + 44 > c.y - 6; })) y += 24;
      nodes.push({ id: id, x: Math.round(x), y: Math.round(y), text: p ? '' : 'فكرة', parentId: pid || null, color: p ? p.color : 0 });
    }); edit(id, true);
  }
  function sibling(id) { var n = C.find(nodes, id); add(n && n.parentId ? n.parentId : null, true); }
  function remove(id) { var n = C.find(nodes, id), b = C.branch(nodes, id); if (!n) return; commit(function () { nodes = nodes.filter(function (x) { return b.indexOf(x) < 0; }); sel = n.parentId; }); if (b.length > 1) Kit.toast('اتمسحت ' + b.length + ' أفكار — «تراجع» يرجّعهم', 'info'); }
  function act(a) { var n = C.find(nodes, sel); if (!n) return; if (a === 'child') add(sel); if (a === 'sib') sibling(sel); if (a === 'edit') edit(sel); if (a === 'del') remove(sel); if (a === 'free') commit(function () { n.parentId = null; }); if (a === 'color') { var c = (n.color + 1) % 6; commit(function () { C.branch(nodes, n.id).forEach(function (x) { x.color = c; }); }); } }
  function arrow(dx, dy) { var a = C.find(nodes, sel); if (!a) { if (nodes[0]) select(nodes[0].id); return; } var A = size(a), best = null, bd = 1e9; nodes.forEach(function (n) { if (n === a) return; var s = size(n), x = n.x + s.w / 2 - a.x - A.w / 2, y = n.y + s.h / 2 - a.y - A.h / 2, along = x * dx + y * dy, off = Math.abs(x * dy) + Math.abs(y * dx); if (along > 4 && along + off * 2 < bd) { bd = along + off * 2; best = n; } }); if (best) { select(best.id); reveal(best.id); } }

  /* ---------- اللمس والماوس ---------- */
  var ptr = {}, drag = null, pinch = null, lastTap = { t: 0 };
  var at = function (e) { var r = map.getBoundingClientRect(); return { x: e.clientX - r.left - map.clientLeft, y: e.clientY - r.top - map.clientTop }; };
  map.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.nodebar,.zoom') || (e.pointerType === 'mouse' && e.button)) return; var ne = e.target.closest('.node'); if (ne && ne.dataset.id === editing) return;
    stopEdit(); var p = at(e); ptr[e.pointerId] = p; try { map.setPointerCapture(e.pointerId); } catch (x) { /* مؤشر صناعي */ }
    var ids = Object.keys(ptr); if (ids.length === 2) { if (drag && drag.moved && drag.id) { nodes = JSON.parse(drag.before); render(); } drag = null; var a = ptr[ids[0]], b = ptr[ids[1]]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; return; }
    var id = ne ? ne.dataset.id : null; drag = { id: id, x: p.x, y: p.y, moved: false, before: snap(), V: { x: V.x, y: V.y }, set: id ? C.branch(nodes, id).map(function (n) { return { n: n, x: n.x, y: n.y }; }) : null }; if (id !== sel) select(id); map.focus({ preventScroll: true });
  });
  map.addEventListener('pointermove', function (e) {
    if (!ptr[e.pointerId]) return; var p = at(e); ptr[e.pointerId] = p; var ids = Object.keys(ptr);
    if (pinch && ids.length >= 2) { var a = ptr[ids[0]], b = ptr[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y); if (d > 10) { zoom(d / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2); pinch.d = d; } return; }
    if (!drag) return; var dx = p.x - drag.x, dy = p.y - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 6) return; drag.moved = true;
    if (!drag.id) { map.classList.add('pan'); V.x = drag.V.x + dx; V.y = drag.V.y + dy; return view(); }
    drag.set.forEach(function (o) { o.n.x = Math.round(o.x + dx / V.z); o.n.y = Math.round(o.y + dy / V.z); var el = els[o.n.id]; el.style.left = o.n.x + 'px'; el.style.top = o.n.y + 'px'; }); lines();
    var wx = (p.x - V.x) / V.z, wy = (p.y - V.y) / V.z, over = nodes.filter(function (n) { var s = size(n); return wx >= n.x && wx <= n.x + s.w && wy >= n.y && wy <= n.y + s.h && !C.isUnder(nodes, n.id, drag.id); })[0]; if (drag.over && els[drag.over]) els[drag.over].classList.remove('drop'); drag.over = over && over.id !== C.find(nodes, drag.id).parentId ? over.id : null; if (drag.over) els[drag.over].classList.add('drop');
  });
  function up(e) {
    if (!ptr[e.pointerId]) return; delete ptr[e.pointerId]; map.classList.remove('pan'); if (pinch) { if (Object.keys(ptr).length < 2) pinch = null; drag = null; return; } var d = drag; drag = null; if (!d) return;
    if (d.moved && d.id) { var after = snap(), over = d.over; nodes = JSON.parse(d.before); commit(function () { nodes = JSON.parse(after); if (over) { C.setParent(nodes, d.id, over); var n = C.find(nodes, d.id), p = C.find(nodes, over); var dx = p.x + size(p).w + 60 - n.x, dy = p.y + 30 - n.y; C.branch(nodes, d.id).forEach(function (x) { x.x += dx; x.y += dy; }); } }); if (over) Kit.toast('اتنقلت تحت الفكرة دي', 'ok'); return; }
    if (!d.moved && d.id) { var now = Date.now(); if (lastTap.id === d.id && now - lastTap.t < 400) { lastTap = { t: 0 }; edit(d.id); } else lastTap = { id: d.id, t: now }; }
  }
  map.addEventListener('pointerup', up); map.addEventListener('pointercancel', up);
  map.addEventListener('wheel', function (e) { e.preventDefault(); if (e.ctrlKey || e.metaKey) { var p = at(e); zoom(Math.exp(-e.deltaY / 240), p.x, p.y); } else { V.x -= e.shiftKey ? e.deltaY : e.deltaX; V.y -= e.shiftKey ? 0 : e.deltaY; view(); } }, { passive: false });
  map.addEventListener('keydown', function (e) {
    if (editing) { if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey && !e.isComposing)) { e.preventDefault(); stopEdit(); map.focus(); } else if (e.key === 'Tab') { e.preventDefault(); var id = editing; stopEdit(); add(id); } e.stopPropagation(); return; }
    if (e.target !== map) return; var k = e.key, c = e.ctrlKey || e.metaKey;
    if (c && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? step(future, past) : step(past, future); return; } if (c && e.code === 'KeyY') { e.preventDefault(); return step(future, past); } if (c && e.code === 'KeyS') { e.preventDefault(); return save(); } if (c || e.altKey) return;
    if (k === 'ArrowRight') arrow(1, 0); else if (k === 'ArrowLeft') arrow(-1, 0); else if (k === 'ArrowUp') arrow(0, -1); else if (k === 'ArrowDown') arrow(0, 1);
    else if (sel && (k === 'Tab' && !e.shiftKey)) add(sel); else if (sel && k === 'Enter') sibling(sel); else if (sel && (k === 'F2' || k === ' ')) edit(sel); else if (sel && (k === 'Delete' || k === 'Backspace')) remove(sel); else if (k === 'Escape') select(null); else return; e.preventDefault();
  });

  /* ---------- الحفظ والملفات ---------- */
  var lib = function () { return (db.get('maps', []) || []).filter(function (m) { return m && Array.isArray(m.nodes); }); };
  function old() { try { return C.clean(JSON.parse(localStorage.getItem('savedMindMap'))); } catch (e) { return []; } }
  function save() { stopEdit(); if (!nodes.length) return; try { localStorage.setItem('savedMindMap', snap()); Kit.toast('اتحفظت الخريطة', 'ok'); } catch (e) { Kit.toast('مساحة المتصفح مليانة، الخريطة ماتحفظتش', 'err'); } }
  function open(list, msg) { var c = C.clean(list); if (!c.length) return Kit.toast('مفيش خريطة صالحة هنا', 'err'); stopEdit(); commit(function () { nodes = c; sel = null; }); fit(); Kit.toast(msg + ' — «تراجع» يرجّع اللي كان على اللوحة', 'ok'); }
  function library() {
    var l = lib(), o = old(), h = l.map(function (m, i) { return '<li><button class="o" data-i="' + i + '">' + Kit.esc(m.name) + '<small>' + m.nodes.length + ' فكرة · ' + new Date(m.at).toLocaleDateString('ar-EG') + '</small></button><button class="mb" data-d="' + i + '">امسح</button></li>'; }); if (o.length) h.unshift('<li><button class="o" data-i="old">آخر حفظ<small>' + o.length + ' فكرة</small></button></li>');
    $('libList').innerHTML = h.join('') || '<li><small style="padding:14px 0">لسه ماحفظتش خرايط.</small></li>'; if (!$('libDlg').open) $('libDlg').showModal();
  }
  $('libList').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; var l = lib(); if (b.dataset.d) { if (confirm('تمسح «' + l[b.dataset.d].name + '»؟')) { l.splice(b.dataset.d, 1); db.set('maps', l); library(); } } else { $('libDlg').close(); open(b.dataset.i === 'old' ? old() : l[b.dataset.i].nodes, 'اتفتحت الخريطة'); } };
  $('libForm').onsubmit = function (e) { e.preventDefault(); var name = $('libName').value.trim(); if (!name || !nodes.length) return; stopEdit(); var l = lib().filter(function (m) { return m.name !== name; }); l.unshift({ id: uid(), name: name, at: Date.now(), nodes: JSON.parse(snap()) }); db.set('maps', l); save(); $('libName').value = ''; library(); };

  function wrapText(g, text, max) { var out = []; text.split('\n').forEach(function (p) { var line = ''; p.split(' ').forEach(function (w) { while (g.measureText(w).width > max) { var k = w.length; while (k > 1 && g.measureText(w.slice(0, k)).width > max) k--; if (line) { out.push(line); line = ''; } out.push(w.slice(0, k)); w = w.slice(k); } var t = line ? line + ' ' + w : w; if (g.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; }); out.push(line); }); return out; }
  /** يرسم الخريطة كلها (مش اللي ظاهر بس) على خلفية بيضا مناسبة للطباعة */
  function canvas() {
    var b = box(), pad = 40, k = Math.min(3, 6000 / Math.max(b.w, b.h)), c = document.createElement('canvas'), g; c.width = Math.ceil((b.w + pad * 2) * k); c.height = Math.ceil((b.h + pad * 2) * k); g = c.getContext('2d'); g.scale(k, k); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.translate(pad - b.x, pad - b.y); var ink = ['#1f3a31', '#a37a00', '#b0443a', '#1f6d99', '#3f7d2a', '#7a479c'];
    g.lineWidth = 2; g.lineCap = 'round'; nodes.forEach(function (n) { if (!n.parentId) return; var q = curve(C.find(nodes, n.parentId), n); g.strokeStyle = ink[n.color]; g.beginPath(); g.moveTo(q[0], q[1]); g.bezierCurveTo(q[2], q[3], q[4], q[5], q[6], q[7]); g.stroke(); });
    nodes.forEach(function (n) { var s = size(n), root = !n.parentId, fs = root ? 18 : 16, lh = fs * 1.5; g.beginPath(); if (g.roundRect) g.roundRect(n.x, n.y, s.w, s.h, 12); else g.rect(n.x, n.y, s.w, s.h); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = ink[n.color]; g.lineWidth = root ? 3 : 2; g.stroke(); g.fillStyle = '#1d2a24'; g.font = (root ? '700 ' : '400 ') + fs + 'px Readex, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = /[\u0600-\u06ff]/.test(n.text) ? 'rtl' : 'ltr'; var L = wrapText(g, n.text, s.w - (root ? 40 : 30)); L.forEach(function (t, i) { g.fillText(t, n.x + s.w / 2, n.y + s.h / 2 + (i - (L.length - 1) / 2) * lh); }); }); return c;
  }
  function dl(name, blob) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000); }
  function exp(x) {
    stopEdit(); if (!nodes.length) return Kit.toast('اللوحة فاضية', 'info'); var name = 'mindmap-' + C.dayKey(new Date());
    if (x === 'png') canvas().toBlob(function (b) { dl(name + '.png', b); }, 'image/png');
    if (x === 'pdf') { var c = canvas(); c.toBlob(function (b) { b.arrayBuffer().then(function (a) { dl(name + '.pdf', new Blob([C.pdf(new Uint8Array(a), c.width, c.height)], { type: 'application/pdf' })); }); }, 'image/jpeg', .92); }
    if (x === 'json') dl(name + '.json', new Blob([JSON.stringify({ app: 'mindmap', version: 1, nodes: nodes }, null, 2)], { type: 'application/json' }));
    if (x === 'txt') { var t = C.outline(nodes); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { Kit.toast('اتنسخت كنقاط، الصقها في أي مكان', 'ok'); }, function () { dl(name + '.txt', new Blob(['\ufeff' + t], { type: 'text/plain;charset=utf-8' })); }); }
    $('expDlg').close();
  }
  $('imp').onchange = function (e) { var f = e.target.files[0]; e.target.value = ''; if (!f) return; f.text().then(function (t) { var d; try { d = JSON.parse(t); } catch (x) { return Kit.toast('الملف مش صالح', 'err'); } $('expDlg').close(); open(Array.isArray(d) ? d : d && d.nodes, 'اتفتح الملف'); }); };

  document.querySelectorAll('[data-x]').forEach(function (b) { b.onclick = function () { exp(b.dataset.x); }; }); document.querySelectorAll('[data-close]').forEach(function (b) { b.onclick = function (e) { e.preventDefault(); b.closest('dialog').close(); }; });
  $('nodebar').onclick = function (e) { var b = e.target.closest('[data-a]'); if (b) act(b.dataset.a); }; $('nodebar').addEventListener('pointerdown', function (e) { if (editing) e.preventDefault(); });
  $('addRoot').onclick = function () { add(null); }; $('undo').onclick = function () { step(past, future); }; $('redo').onclick = function () { step(future, past); }; $('tidy').onclick = function () { stopEdit(); commit(function () { C.layout(nodes, size); }); fit(); };
  $('save').onclick = save; $('lib').onclick = library; $('export').onclick = function () { stopEdit(); $('expDlg').showModal(); }; $('clear').onclick = function () { if (!untouched() && nodes.length && !confirm('تبدأ خريطة جديدة؟ لو عايز القديمة احفظها باسم الأول (وزرار «تراجع» يرجّعها طول ما الصفحة مفتوحة).')) return; stopEdit(); commit(function () { nodes = starter(); sel = null; }); fit(); };
  $('zin').onclick = function () { zoom(1.25); }; $('zout').onclick = function () { zoom(.8); }; $('fit').onclick = fit;
  $('tip').textContent = matchMedia('(pointer: coarse)').matches ? 'دوسة تختار، دوستين يكتبوا، اسحب الفكرة تتحرك، وسيبها فوق فكرة تانية تبقى تحتها. بصباعين تكبّر.' : 'Tab = فرع جديد · Enter = فكرة جنبها · مسافة أو F2 = كتابة · Delete = مسح · الأسهم = تنقّل · Ctrl+Z = تراجع · اسحب فكرة فوق فكرة تبقى تحتها.';
  var d = db.get('draft', null); nodes = d && d.nodes ? C.clean(d.nodes) : []; if (!nodes.length) nodes = old(); if (!nodes.length) nodes = starter();
  window.addEventListener('tab', function (e) { if (e.detail !== 'mind-map') return stopEdit(); render(); if (!shown) { shown = true; (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { lines(); fit(); }); } });
  window.addEventListener('pagehide', stopEdit); window.MindMap = { nodes: function () { return nodes; } };
})();
