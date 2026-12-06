// Keeps Pangti on the iPad so it opens without internet. Gurbani text files are kept as they are read
// (or all at once with Settings > Save all Gurbani). Raise the number when the app's own files change.
const CACHE = 'pangti-v1';
const CORE = [
  './', './index.html', './style.css', './app.js', './manifest.json', './vendor/pako_inflate.min.js',
  './fonts/NotoSerifGurmukhi.ttf', './fonts/NotoSansGurmukhi.ttf', './fonts/MuktaMahee-Regular.ttf', './fonts/MuktaMahee-Bold.ttf',
  './img/onkar.png', './img/home-light.jpg', './img/home-dark.jpg', './img/apple-touch-icon.png',
  './data/core.json.gz', './data/index.json.gz', './data/banis.json.gz',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== 'pangti-text').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const text = e.request.url.indexOf('/data/t/') >= 0;   // Gurbani text: kept across app updates
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(text ? 'pangti-text' : CACHE).then(c => c.put(e.request, copy));
    }
    return res;
  })));
});
