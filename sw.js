// 圏外でも練習できるようにする。画面とプログラムは通信優先、大きなお手本データと書体は保存優先
const CACHE = "kakeru-v2";
const SHELL = ["./", "index.html", "app.css", "config.js", "words.js", "recog.js", "sync.js", "app.js", "strokes.json", "manifest.webmanifest", "icons/icon-192.png", "icons/apple-touch-icon.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
// 同じ github.io にある他のアプリの保存領域には触れない
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("kakeru-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url); if (r.method !== "GET") return;
  const font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (u.origin !== location.origin && !font) return;
  const keep = res => { if (res.ok) { const c = res.clone(); e.waitUntil(caches.open(CACHE).then(k => k.put(r, c))); } return res; };
  const hit = () => caches.open(CACHE).then(c => c.match(r, { ignoreSearch: true }));
  e.respondWith(font || u.pathname.endsWith("strokes.json")
    ? hit().then(h => h || fetch(r).then(keep))
    : fetch(r).then(keep).catch(() => hit().then(h => h || (r.mode === "navigate" ? caches.match("index.html") : Response.error()))));
});
