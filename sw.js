// Service worker: deixa o app abrir rápido e instalar na tela inicial.
// Sempre tenta a versão mais nova pela internet; sem internet, usa a cópia guardada.
// Este site também tem outros apps (cabeleireira/ e allset/): este arquivo só cuida da agenda.
const CACHE = 'fabi-tsunemi-v5';
const PREFIX = 'fabi-tsunemi-';
const OUTROS_APPS = ['cabeleireira/', 'allset/'];
const SHELL = ['./', 'index.html', 'css/styles.css', 'js/app.js', 'js/logic.js', 'js/db.js', 'js/config.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

const base = () => new URL(self.registration.scope).pathname; // ex.: /Anne-Rankel-Lopes-/
const ehDeOutroApp = (url) => OUTROS_APPS.some((p) => url.pathname.startsWith(base() + p));

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Apaga só as cópias antigas da agenda (nunca as dos outros apps do mesmo site).
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // banco de dados: sempre pela internet
  if (ehDeOutroApp(url)) return; // páginas e arquivos dos outros apps: cada um cuida dos seus
  e.respondWith(caches.open(CACHE).then((c) =>
    fetch(e.request)
      .then((res) => { if (res.ok) c.put(e.request, res.clone()); return res; })
      .catch(() => c.match(e.request).then((r) => r || c.match('index.html')))));
});
