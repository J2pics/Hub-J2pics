/* J2pics_ — service worker de l'appli (v35)
   Juste ce qu'il faut pour que le site s'installe comme une appli :
   - la page vient toujours d'internet (jamais une vieille version du site) ; on en garde une copie ;
   - sans connexion : la dernière page vue (ou un petit message) au lieu de la page d'erreur du navigateur ;
   - rien d'autre n'est touché : photos, Firebase, paiements passent comme avant, sans ce fichier. */
// changer ce numéro quand l'icône change : le nouveau service worker remplace l'ancienne copie
var CACHE = "j2pics-appli-2"; // 2 = icône crème
var HOME = new URL("./", self.registration.scope).pathname; // « /Hub-J2pics/ » en ligne

var HORS_LIGNE =
  '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  "<title>J2pics_ — pas de connexion</title><style>" +
  "html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#f5f4f0;color:#101010;" +
  "font:16px/1.45 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center;padding:24px;box-sizing:border-box}" +
  "img{width:88px;height:88px;border-radius:22px;box-shadow:0 6px 20px rgba(0,0,0,.14)}h1{font-size:1.5rem;letter-spacing:-.02em;margin:18px 0 6px}" +
  "p{margin:0 0 20px;color:#7a7872}button{font:inherit;font-weight:600;border:0;border-radius:99px;background:#101010;color:#fff;padding:13px 26px;cursor:pointer}" +
  "</style></head><body><main><img src=\"" + HOME + 'app/icon-192.png" alt=""><h1>Pas de connexion</h1>' +
  "<p>Le site a besoin d’internet. Réessaie dès que tu es connecté.</p>" +
  '<button type="button" onclick="location.reload()">Réessayer</button></main></body></html>';

self.addEventListener("install", function (e) {
  // l'icône de la page hors connexion, gardée pour qu'elle s'affiche même sans réseau
  e.waitUntil(
    caches
      .open(CACHE)
      .then(function (c) {
        return c.add(new Request(HOME + "app/icon-192.png", { cache: "reload" })); // jamais l'ancienne gardée par le navigateur
      })
      .catch(function () {})
      .then(function () {
        return self.skipWaiting();
      }),
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    (async function () {
      if (self.registration.navigationPreload) {
        try {
          await self.registration.navigationPreload.enable();
        } catch (err) {}
      }
      var keys = await caches.keys();
      await Promise.all(
        keys
          .filter(function (k) {
            return k.indexOf("j2pics-") === 0 && k !== CACHE;
          })
          .map(function (k) {
            return caches.delete(k);
          }),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", function (e) {
  var r = e.request;
  var u = new URL(r.url);
  // l'icône de la page hors connexion
  if (r.method === "GET" && u.origin === location.origin && u.pathname === HOME + "app/icon-192.png") {
    e.respondWith(
      fetch(r).catch(function () {
        return caches.match(HOME + "app/icon-192.png");
      }),
    );
    return;
  }
  // tout le reste (photos, scripts, Firebase, Stripe…) : pas touché
  if (r.mode !== "navigate" || r.method !== "GET" || u.origin !== location.origin || u.pathname.indexOf(HOME) !== 0) return;
  var home = u.pathname === HOME || u.pathname === HOME + "index.html";
  e.respondWith(
    (async function () {
      try {
        var res = (await e.preloadResponse) || (await fetch(r));
        if (home && res && res.ok) {
          var copie = res.clone();
          e.waitUntil(
            caches
              .open(CACHE)
              .then(function (c) {
                return c.put(HOME, copie);
              })
              .catch(function () {}),
          );
        }
        return res;
      } catch (err) {
        var garde = home ? await caches.match(HOME) : null;
        return garde || new Response(HORS_LIGNE, { headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
    })(),
  );
});
