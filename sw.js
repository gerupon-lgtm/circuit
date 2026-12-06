// Each deployment has its own complete offline copy.
const release = '20261206-191';
const version = '0.19.1';
const scope = self.registration.scope;
const cachePrefix = 'diode-circuit-lab:' + scope + ':';
const cacheName = cachePrefix + release;
const url = path => new URL(path, scope).href;
const page = url('index.html');
const assets = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png'].map(url);
const versioned = path => path + '?v=' + release;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([page, ...assets].map(path =>
      new Request(versioned(path), {cache: 'reload'})));
    const html = await cache.match(versioned(page));
    if (!(await html.text()).includes('name="cache-version" content="' + release + '"')) {
      throw new Error('The offline page and worker versions differ');
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(cachePrefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'get-release' && event.ports[0]) {
    event.ports[0].postMessage({release, version});
  }
});

async function loadPage(request) {
  const cachedPage = () => caches.match(versioned(page), {cacheName});
  if (new URL(request.url).searchParams.get('v') === release) {
    const verified = await cachedPage();
    if (verified) return verified;
  }
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 4500);
  let response;
  try {
    response = await fetch(request, {cache: 'no-store', signal: abort.signal});
    if (response.ok) {
      const html = await response.clone().text();
      const served = /name="cache-version" content="([^"]+)"/.exec(html)?.[1];
      if (served && served.localeCompare(release, 'en', {numeric:true}) >= 0) return response;
    }
  } catch {
    // A disconnected launch uses the last completely installed release.
  } finally {
    clearTimeout(timer);
  }
  return await cachedPage() || response || Response.error();
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const address = new URL(request.url);
  address.search = '';
  address.hash = '';
  if (request.mode === 'navigate' && (address.href === scope || address.href === page)) {
    event.respondWith(loadPage(request));
  } else if (assets.includes(address.href) && request.url === versioned(address.href)) {
    event.respondWith(caches.match(request, {cacheName}).then(hit => hit || fetch(request)));
  }
});
