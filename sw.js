// Service worker de Costos Tejidos.
//
// Estrategia:
//  - Navegación: primero la red, y si no hay, el index cacheado. Así un deploy
//    nuevo se ve apenas hay señal, en vez de quedar congelado en la versión vieja.
//  - Resto (JS, fuentes, íconos): primero el cache. Los assets salen con hash en
//    el nombre, así que si cambian cambia la URL y no hay riesgo de servir viejo.
//
// Al cambiar CACHE se borran los caches anteriores.

const CACHE = 'costos-tejidos-v1';
// El sitio cuelga de un subdirectorio en GitHub Pages; si cambia el hosting,
// esto y las rutas de index.html y manifest.json van juntos.
const BASE = '/costos-tejidos/';
const INDEX = BASE;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll([INDEX, BASE + 'manifest.json', BASE + 'icon-192.png', BASE + 'icon-512.png'])
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // Una ruta como /insumos no existe como archivo: si el hosting no
          // reescribe a index.html, devuelve 404 y hay que servir el shell igual.
          if (!res.ok) throw new Error('respuesta ' + res.status);
          const copia = res.clone();
          caches.open(CACHE).then((cache) => cache.put(INDEX, copia));
          return res;
        })
        .catch(() => caches.match(INDEX).then((r) => r ?? Response.error()))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cacheado) => {
      if (cacheado) return cacheado;
      return fetch(req).then((res) => {
        // Las respuestas parciales u opacas no se pueden cachear de forma útil.
        if (res.ok && res.status === 200) {
          const copia = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copia));
        }
        return res;
      });
    })
  );
});
