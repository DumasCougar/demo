// Aísla la demo: comparte dirección con las apps oficiales, así que todo lo que guarda lleva el prefijo «demo:».
// construir.py lo mete al principio de cada página y de cada sw.js. No va en la app oficial.
(function () {
  'use strict';
  const G = self, P = /[?&]demo\b/.test(G.location.search) ? 'demo-inventados:' : 'demo:';   // «Datos inventados» no comparte sesión con la demo real
  if (G.Storage) {
    const S = G.Storage.prototype, local = G.localStorage;
    for (const m of ['getItem', 'setItem', 'removeItem']) {
      const f = S[m]; S[m] = function (k, ...r) { return f.call(this, this === local ? P + k : k, ...r); };
    }
  }
  if (G.CacheStorage) {
    const C = G.CacheStorage.prototype, open = C.open, keys = C.keys, del = C.delete, has = C.has;
    C.open = function (k) { return open.call(this, P + k); };
    C.delete = function (k) { return del.call(this, P + k); };
    C.has = function (k) { return has.call(this, P + k); };
    C.keys = async function () { return (await keys.call(this)).filter(k => k.startsWith(P)).map(k => k.slice(P.length)); };
    C.match = async function (req, o) { for (const k of await this.keys()) { const r = await (await this.open(k)).match(req, o); if (r) return r; } };
  }
  if (G.IDBFactory) { const I = G.IDBFactory.prototype, open = I.open; I.open = function (k, ...r) { return open.call(this, P + k, ...r); }; }
  if (G.ServiceWorkerContainer) {   // «Actualizar» en Rancho da de baja los sw: que solo toque los de la demo
    const W = G.ServiceWorkerContainer.prototype, all = W.getRegistrations;
    W.getRegistrations = async function () { return (await all.call(this)).filter(r => new URL(r.scope).pathname.startsWith('/demo/')); };
  }

  const D = G.__DEMO__;
  if (!G.document || !D || G.top !== G) return;
  // «Actualizar» en la portada también recarga la demo si ya estaba abierta en otra ventana
  try { new BroadcastChannel('demo-actualiza').onmessage = e => { if (e.data === D.app) location.reload(); }; } catch {}
  const pinta = () => {
    const a = document.createElement('a');
    a.id = 'demoTab'; a.href = '../'; a.textContent = 'DEMO ' + D.version; a.setAttribute('aria-label', 'Versión demo ' + D.version + '. Volver a la portada de demos');
    a.style.cssText = 'position:fixed;left:0;top:50%;z-index:99999;transform:translateY(-50%);writing-mode:vertical-rl;padding:10px 1px;background:#FFC93C;color:#071230;font:700 11px/1.3 system-ui,sans-serif;letter-spacing:.04em;text-decoration:none;border-radius:0 8px 8px 0;box-shadow:0 1px 5px rgba(7,18,48,.35)';
    document.body.appendChild(a);
    const mira = async () => {
      try {
        const n = (await (await fetch('../demo.json?t=' + Date.now(), { cache: 'no-store' })).json()).construccion;
        if (n <= D.construccion) return;
        a.textContent = 'ACTUALIZAR DEMO'; a.style.background = '#C8553D'; a.style.color = '#fff'; a.setAttribute('aria-label', 'Hay una demo más nueva. Actualizar');
        a.onclick = async e => {
          e.preventDefault(); a.textContent = 'ACTUALIZANDO…';
          const us = ['./', ...[...document.querySelectorAll('script[src],link[rel=stylesheet]')].map(x => x.src || x.href)].filter(u => new URL(u, location.href).origin === location.origin);
          await Promise.all(us.map(u => fetch(u, { cache: 'reload' }).catch(() => {})));
          location.reload();
        };
      } catch {}
    };
    mira(); document.addEventListener('visibilitychange', () => { if (!document.hidden) mira(); });
  };
  document.body ? pinta() : document.addEventListener('DOMContentLoaded', pinta);
})();
