/*
 * Barn 89's service worker, so the game opens with no signal once it has been opened once.
 *
 * Written by hand. The build (scripts/sw-plugin.mjs) fills in VERSION and FILES: the app shell,
 * the hashed JS and CSS, and the icons. Only Barn 89's own files are ever answered or cached;
 * anything from another origin (the Pulse counter's script and its requests) is left alone and
 * goes straight to the network.
 *
 * Updates: a new version installs in the background and waits. The page tells it to take over
 * at the next launch (main.ts), never in the middle of a game.
 */
const VERSION = '__BARN89_VERSION__';
const FILES = ['__BARN89_FILES__'];
const CACHE = `barn89-${VERSION}`;
const SHELL = new URL('./', self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('barn89-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'barn89:update') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/_vercel/')) return;
  if (req.mode === 'navigate') event.respondWith(shell(event));
  else event.respondWith(file(event, req, url));
});

/**
 * The page itself, stale-while-revalidate: straight from the cache, then checked against the
 * network. A fresh copy only replaces the cached one when every file it needs is already cached
 * (a change to the page alone); a copy that needs new files means a new version is out, so the
 * worker fetches that version whole and it waits for the next launch.
 */
async function shell(event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(SHELL);
  const fresh = fetch(SHELL, { cache: 'no-cache' }).then(async (res) => {
    if (!res.ok) return res;
    const html = await res.clone().text();
    const needs = [...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+)"/g)].map((m) => new URL(m[1], SHELL).href);
    const have = await Promise.all(needs.map((u) => cache.match(u)));
    if (have.every(Boolean)) await cache.put(SHELL, res.clone());
    else await self.registration.update();
    return res;
  });
  if (cached) {
    event.waitUntil(fresh.catch(() => undefined));
    return cached;
  }
  return fresh;
}

/** Hashed build files never change, so the cache answers for them; the icons and manifest are refreshed behind the scenes. */
async function file(event, req, url) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req, { ignoreSearch: true });
  const immutable = url.pathname.includes('/assets/');
  if (cached && immutable) return cached;
  const fresh = fetch(req).then(async (res) => {
    if (res.ok && res.type === 'basic') await cache.put(req, res.clone());
    return res;
  });
  if (cached) {
    event.waitUntil(fresh.catch(() => undefined));
    return cached;
  }
  return fresh;
}
