// 現況野帳：電波がなくても開けるように、アプリの画面をタブレットに保存しておく
// （測量の記録はここでは扱わない。記録は index.html がタブレット内とドライブに保存する）
const CACHE = 'yacho-app-v12';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;   // ドライブへの送信などは素通し
  const isPage = e.request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
  e.respondWith(isPage ? networkFirst(e.request) : cacheFirst(e.request));
});

// アプリの画面：電波があれば必ず最新版を取りにいく（GitHubの10分キャッシュも通さない）。
// 4秒で取れなければ（電波なし・弱い）保存してある画面を出す
async function networkFirst(req) {
  const c = await caches.open(CACHE);
  try {
    const r = await Promise.race([
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000)),
    ]);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    c.put(req, r.clone());
    return r;
  } catch (err) {
    const hit = await c.match(req, { ignoreSearch: true }) || await c.match('./index.html') || await c.match('./');
    if (hit) return hit;
    throw err;
  }
}

// アイコンなど：保存してあるものを出し、裏で新しくする
async function cacheFirst(req) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req, { ignoreSearch: true });
  const net = fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
  return hit || net;
}
