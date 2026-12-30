// Activate the new notification format even when the customer keeps a tab open.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
// Runs independently of React, even when the queue tab is suspended.
self.addEventListener('push', event => {
  const call = event.data.json()
  event.waitUntil(showCall(call))
})

async function showCall(call) {
  const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  // Avoid a second sound when the customer page already plays the live alert.
  const foreground = tabs.some(tab => tab.visibilityState === 'visible' &&
    ['', '#join', '#token', '#display'].includes(new URL(tab.url).hash))
  const next = call.kind === 'next'
  const title = next ? 'You’re next! ' + call.token : 'Token ' + call.token + ' called'
  await self.registration.showNotification(title, {
    body: next ? 'One person is ahead. Please be ready and wait for your call.' : 'Please go to ' + call.counter + '.',
    icon: '/queue-192.png',
    tag: 'queue-' + call.id,
    renotify: true,
    ...(foreground ? { silent: true } : { vibrate: next ? [180] : [300, 150, 300] }),
  })
}

self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(openTicket())
})

async function openTicket() {
  const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const ticket = tabs.find(tab => new URL(tab.url).hash === '#token')
  if (ticket) return ticket.focus()
  return self.clients.openWindow('/#token')
}
