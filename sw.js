/* KadiPrep Service Worker — Offline-First (ออนไลน์: โหลดของใหม่ก่อน / ออฟไลน์: ใช้ของที่เก็บไว้) */
const CACHE = 'kadiprep-v1';
const CORE = ['./', './index.html', './style.css', './app.js', './manifest.json', './content.json', './icon.svg', './icon-192.png', './icon-512.png'];
const NETWORK_TIMEOUT = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.allSettled(CORE.map(u => cache.add(new Request(u, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('kadiprep-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
  });
}
function cacheKey(req) { const u = new URL(req.url); u.search = ''; u.hash = ''; return u.href; }

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await withTimeout(fetch(req), NETWORK_TIMEOUT);
    if (res && res.ok && res.type !== 'opaque') cache.put(cacheKey(req), res.clone()).catch(() => {});
    return res;
  } catch (e) {
    const hit = (await cache.match(cacheKey(req))) || (await cache.match(req, { ignoreSearch: true }));
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const shell = (await cache.match(new URL('./index.html', self.registration.scope).href)) || (await cache.match(new URL('./', self.registration.scope).href));
      if (shell) return shell;
    }
    return new Response('ออฟไลน์ และยังไม่มีไฟล์นี้ในเครื่อง', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()).catch(() => {});
    return res;
  } catch (e) { return new Response('', { status: 503 }); }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') { event.respondWith(cacheFirst(req)); return; }
  if (url.origin === self.location.origin || url.hostname === 'raw.githubusercontent.com') event.respondWith(networkFirst(req));
});

/* แตะการแจ้งเตือน → เปิดแอปและเด้งคำถาม */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || './index.html#/review?popup=1';
  const hash = url.includes('#') ? url.slice(url.indexOf('#')) : '#/review?popup=1';
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url.startsWith(self.registration.scope)) { await c.focus(); c.postMessage({ type: 'navigate', hash }); return; }
    }
    await self.clients.openWindow(new URL(url, self.registration.scope).href);
  })());
});

/* แจ้งเตือนเบื้องหลัง (Android + Chrome ที่ติดตั้งแอปแล้ว) */
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'kadi-review') event.waitUntil(notifyDue());
});
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('kadiprep-db');
    req.onupgradeneeded = () => { req.transaction.abort(); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function notifyDue() {
  let db;
  try { db = await openDB(); } catch (e) { return; }
  try {
    if (!db.objectStoreNames.contains('cards')) return;
    const cards = await new Promise((res, rej) => {
      const r = db.transaction('cards').objectStore('cards').getAll();
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    const now = Date.now();
    const due = cards.filter(c => c.due <= now).sort((a, b) => (Number(b.flagged) - Number(a.flagged)) || (a.due - b.due));
    if (!due.length) return;
    await self.registration.showNotification(`⚡ ถึงเวลาทบทวน (${due.length} ข้อ)`, {
      body: String(due[0].question).slice(0, 140), icon: 'icon-192.png', badge: 'icon-192.png',
      tag: 'kadi-review', renotify: true, data: { url: './index.html#/review?popup=1' }
    });
  } finally { db.close(); }
}
