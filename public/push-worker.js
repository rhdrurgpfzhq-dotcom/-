self.addEventListener('push', (event) => {
  let message = {};
  try { message = event.data?.json() || {}; } catch { /* Show a generic notification for malformed payloads. */ }
  const appUrl = new URL('./', self.registration.scope).href;
  const title = typeof message.title === 'string' ? message.title.slice(0, 80) : '설화고 일정 알림';
  const body = typeof message.body === 'string' ? message.body.slice(0, 160) : '새로운 일정을 확인해 주세요.';
  const tag = typeof message.tag === 'string' ? message.tag.slice(0, 100) : undefined;
  event.waitUntil(self.registration.showNotification(title, {
    body,
    tag,
    icon: new URL('seolhwa-symbol.png', appUrl).href,
    badge: new URL('seolhwa-symbol.png', appUrl).href,
    data: { url: appUrl },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destination = new URL('./', self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find((window) => window.url.startsWith(destination));
    if (existing) return existing.focus();
    return self.clients.openWindow(destination);
  })());
});
