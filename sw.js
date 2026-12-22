// sw.js — يخلي الموقع يفتح من غير نت بعد أول زيارة. الشبكة أولًا (علشان التحديثات توصل)، ولو مفيش نت ← النسخة المحفوظة.
// كل مواقعي على نفس الدومين (github.io) والكاش مشترك بينها — فاسم الكاش بمسار الموقع علشان مفيش موقع يمسح كاش موقع تاني
const PREFIX = 'pwa:' + self.location.pathname.replace(/[^/]*$/, '') + ':';
const CACHE = PREFIX + 'v9';
const FILES = ['./', 'index.html', 'style.css', 'core.js', 'timer.js', 'mind.js', 'app-kit.js', 'icon.svg', 'manifest.webmanifest', 'fonts/readex-ar-400.woff2', 'fonts/readex-ar-700.woff2', 'fonts/readex-lat-400.woff2', 'fonts/readex-lat-700.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// ملفات الـ CDN (الخطوط، الأيقونات، المكتبات) بتتحفظ هي كمان علشان الموقع يشتغل كامل من غير نت
const CDN = /(^|\.)(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|www\.gstatic\.com|cdn\.sheetjs\.com|code\.jquery\.com)$/;
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const same = u.origin === location.origin;
  if (!same && !CDN.test(u.hostname)) return;
  e.respondWith(fetch(e.request).then(r => { if (r && (r.ok || r.type === 'opaque')) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return r; }).catch(() => caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: same })).then(m => m || (e.request.mode === 'navigate' ? caches.open(CACHE).then(c => c.match('./')) : Response.error()))));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { for (const c of cs) if ('focus' in c) return c.focus(); return self.clients.openWindow(url); }));
});
