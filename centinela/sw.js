/* Avisos de Centinela en este móvil. No guarda nada ni toca la red: solo enseña lo que llega. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.t || 'Centinela', { body: d.s || 'Está sonando un aviso', tag: d.id || 'centinela', renotify: true, icon: 'icono-192.png', badge: 'aviso-96.png', lang: 'es', vibrate: [300, 150, 300, 150, 300], requireInteraction: true }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => l[0] ? l[0].focus() : self.clients.openWindow('./')));
});
