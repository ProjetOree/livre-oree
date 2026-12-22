/* Service Worker vanille d'Orée : pré-cache atomique par édition, sans skipWaiting brutal. */
const CACHE_PREFIX = "oree-livre-";
const MANIFEST_URL = "/livre/precache-manifest.json";

async function loadManifest() {
  const res = await fetch(MANIFEST_URL, { cache: "no-store" });
  if (!res.ok) throw new Error("manifest unreachable");
  return res.json();
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const manifest = await loadManifest();
      const cacheName = `${CACHE_PREFIX}${manifest.version}`;
      const cache = await caches.open(cacheName);
      // Téléchargement atomique : si un fichier échoue, le cache actif précédent reste intact.
      try {
        await cache.addAll(manifest.files);
      } catch (err) {
        await caches.delete(cacheName);
        throw err;
      }
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const manifest = await loadManifest().catch(() => null);
      if (manifest && manifest.version) {
        const keep = `${CACHE_PREFIX}${manifest.version}`;
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.startsWith(CACHE_PREFIX) && k !== keep)
            .map((k) => caches.delete(k)),
        );
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith("/livre/")) return;

  // Les téléchargements liseuses (EPUB, KePub, PDF) restent toujours servis depuis le réseau.
  if (url.pathname.startsWith("/livre/downloads/")) return;
  // Le manifeste et le SW ne doivent jamais rester figés en cache.
  if (url.pathname === MANIFEST_URL || url.pathname === "/livre/sw.js") return;

  event.respondWith(
    (async () => {
      const cachedExact = await caches.match(req);
      if (cachedExact) return cachedExact;

      if (req.mode === "navigate") {
        // Permet d'ouvrir les pages hors ligne même avec ?reprise=1 ou ?annoter=1.
        const cachedClean = await caches.match(url.pathname);
        if (cachedClean) return cachedClean;
        const cachedSlash = await caches.match(
          url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`,
        );
        if (cachedSlash) return cachedSlash;
      }

      try {
        const net = await fetch(req);
        return net;
      } catch {
        if (req.mode === "navigate") {
          const home = await caches.match("/livre/");
          if (home) return home;
        }
        return new Response("Contenu indisponible hors ligne.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    })(),
  );
});
