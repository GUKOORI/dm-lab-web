/**
 * @fileoverview Lightweight Network-First Offline Service Worker for DM-Lab Web
 * Always fetches fresh static assets when online (preventing stale deploys on GitHub/Cloudflare Pages),
 * while falling back to local cache when completely offline (subway, airplane, exam hall prep).
 */

const CACHE_NAME = 'dm-lab-web-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/tokens.css',
  './css/layout.css',
  './css/components.css',
  './css/print.css',
  './js/app.js',
  './js/core/poset.js',
  './js/core/relation.js',
  './js/core/logic.js',
  './js/core/graph.js',
  './js/canvas/canvas-base.js',
  './js/canvas/poset-canvas.js',
  './js/canvas/relation-canvas.js',
  './js/canvas/graph-canvas.js',
  './js/exam/templates.js',
  './js/exam/extra-templates.js',
  './js/exam/exam-engine.js',
  './js/exam/wrong-book.js',
  './js/exam/cheatsheet-data.js',
  './js/ui/common.js',
  './js/ui/poset-ui.js',
  './js/ui/relation-ui.js',
  './js/ui/logic-ui.js',
  './js/ui/graph-ui.js',
  './js/ui/exam-ui.js',
  './js/ui/cheatsheet-ui.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first strategy: fresh updates online, seamless offline fallback
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
