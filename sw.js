/**
 * Service Worker von KaPlan.
 *
 * Die Anwendung arbeitet vollständig lokal, daher genügt ein schlanker Cache:
 * - Navigationen: zuerst Netz, bei fehlender Verbindung die zwischengespeicherte Startseite.
 * - Programmdateien (gehashte Dateinamen unter assets/): zuerst Cache.
 * - Logos, Symbole und Manifest: zuerst Netz, damit ausgetauschte Dateien gleichen
 *   Namens sofort erscheinen; offline aus dem Cache.
 *
 * Offline-Start schon nach dem ersten Aufruf: Beim allerersten Aufruf lädt die
 * Seite ihre Programmdateien, bevor der Service Worker sie sieht. Er legt sie
 * deshalb selbst ab (`vorhalten`) – beim Installieren und bei jedem Start der
 * Anwendung (Nachricht „vorhalten“ aus src/shared/pwa.ts), nach der Liste
 * `dateien.json`, die der Build schreibt (vite.config.ts, Plugin
 * „kaplan-dateien“).
 */
// Die Fassung hochzählen, sobald sich Symbole oder die Hülle ändern – beim
// Aktivieren werden alle älteren Caches gelöscht.
const CACHE = 'mc-plan-v20';
// Die Hülle und die Bilder, die die Oberfläche lädt (Wortmarke, Logos der Druckfassungen)
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/favicon.svg',
  './icons/favicon.ico',
  './icons/app-192.png',
  './mailaender-consult.svg',
  './logos/Druck_Mailaender_Consult.png',
  './logos/Druck_DB_InfraGO.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(vorhalten().finally(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((namen) => Promise.all(namen.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
  if (event.data === 'vorhalten') event.waitUntil(vorhalten());
});

/**
 * Legt die Hülle und die Programmdateien des veröffentlichten Builds ab, die
 * noch nicht im Cache liegen – jede Datei für sich, damit eine fehlende nicht
 * alle anderen verhindert. Was schon dort liegt, bleibt: Programmdateien
 * ändern mit dem Inhalt ihren Namen, Startseite und Bilder erneuert der Abruf
 * aus dem Netz. Ohne Netz geschieht nichts.
 */
async function vorhalten() {
  const cache = await caches.open(CACHE);
  let dateien = [];
  try {
    const antwort = await fetch('./dateien.json', { cache: 'no-store' });
    if (antwort.ok) dateien = (await antwort.json()).dateien ?? [];
  } catch {
    // ohne Netz oder ohne Liste (Entwicklung): nur die Hülle
  }
  const pfade = [...SHELL, ...dateien.filter((pfad) => typeof pfad === 'string' && pfad.startsWith('assets/'))];
  await Promise.allSettled(
    pfade.map(async (pfad) => {
      const url = new URL(pfad, self.location.href).href;
      if (await cache.match(url, { ignoreVary: true })) return;
      await cache.add(url);
    }),
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Seitenaufrufe: aktuelle Fassung bevorzugen, offline aus dem Cache liefern
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((antwort) => {
          // Nur eine gültige Startseite ablegen – eine Fehlerseite darf die
          // zwischengespeicherte Fassung für den Offline-Start nicht ersetzen.
          if (antwort.ok && antwort.type === 'basic') {
            const kopie = antwort.clone();
            caches.open(CACHE).then((cache) => cache.put('./index.html', kopie));
          }
          return antwort;
        })
        .catch(() => caches.match('./index.html', { ignoreVary: true }).then((treffer) => treffer ?? Response.error())),
    );
    return;
  }

  // Programmdateien unter assets/ tragen einen Prüfwert im Namen und ändern
  // sich nie – sie kommen zuerst aus dem Cache. `ignoreVary`: Die Seite lädt sie
  // mit „crossorigin“ (Kopfzeile Origin), `vorhalten` ohne – antwortet der
  // Server mit „Vary: Origin“, fände der Cache sie sonst nicht.
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.match(request, { ignoreVary: true }).then((treffer) => {
        if (treffer) return treffer;
        return fetch(request).then((antwort) => {
          ablegen(request, antwort);
          return antwort;
        });
      }),
    );
    return;
  }

  // Übrige Dateien (Logos, Symbole, Manifest) behalten ihren Namen, wenn sie
  // ausgetauscht werden: zuerst aus dem Netz, offline aus dem Cache.
  event.respondWith(
    fetch(request)
      .then((antwort) => {
        ablegen(request, antwort);
        return antwort;
      })
      .catch(() => caches.match(request, { ignoreVary: true }).then((treffer) => treffer ?? Response.error())),
  );
});

/** Legt eine gültige Antwort im Cache ab. */
function ablegen(request, antwort) {
  if (antwort.ok && antwort.type === 'basic') {
    const kopie = antwort.clone();
    caches.open(CACHE).then((cache) => cache.put(request, kopie));
  }
}
