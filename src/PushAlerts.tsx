import { useEffect, useState } from 'react'
import { db, savedTicket, type Ticket } from './queue'
import { alertVisitor, enableSound } from './alerts'

const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const apple = /iPhone|iPod|iPad/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function TestNotification() {
  const [result, setResult] = useState('')
  const [pending, setPending] = useState(false)
  async function test() {
    setPending(true)
    setResult('')
    try {
      enableSound()
      alertVisitor()
      if (!supported) {
        setResult('Sound and vibration requested. This browser cannot show system notifications.')
        return
      }
      if (await Notification.requestPermission() !== 'granted') {
        setResult('Notifications are off. Allow them in your browser settings to try again.')
        return
      }
      await navigator.serviceWorker.register('/push.js')
      const worker = await navigator.serviceWorker.ready
      await worker.showNotification('Queue notification test', {
        body: 'Test only. Your queue position has not changed.',
        tag: 'queue-test', icon: '/queue-192.png',
      })
      setResult('Test sent to this device. Enable background alerts separately for each token.')
    } catch {
      setResult('Test unavailable. Check your browser permissions and try again.')
    } finally { setPending(false) }
  }
  return <div>
    <button className="secondary" disabled={pending} onClick={test}>
      {pending ? 'Testing…' : 'Test notification'}
    </button>
    <p className="text-sm mt-2" role="status">{result || 'Check sound, vibration and notification permission on this device.'}</p>
  </div>
}

async function subscribe() {
  // Ask directly from a tap. Some browsers reject prompts after other async work.
  if (await Notification.requestPermission() !== 'granted') return null
  await navigator.serviceWorker.register('/push.js')
  const worker = await navigator.serviceWorker.ready
  const existing = await worker.pushManager.getSubscription()
  if (existing) return existing
  const { data, error } = await db!.functions.invoke('token-push', { method: 'GET' })
  if (error || !data?.publicKey) throw Error('Push unavailable')
  return worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: data.publicKey })
}

export function PushAlerts({ ticket }: { ticket: Ticket }) {
  const key = 'queue.push.' + ticket.id
  const [enabled, setEnabled] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!supported || Notification.permission !== 'granted' || !localStorage.getItem(key)) return
    navigator.serviceWorker.getRegistration().then(worker => worker?.pushManager.getSubscription())
      .then(sub => setEnabled(!!sub)).catch(() => setEnabled(false))
  }, [key])

  if (apple && !window.matchMedia('(display-mode: standalone)').matches) {
    return <p className="mt-4">For iPhone or iPad alerts, add this site to your Home Screen and
      join from there on iOS 16.4 or later. An existing browser token may not transfer.</p>
  }
  if (!supported) return <p className="mt-4">Background alerts are unavailable in this browser.</p>

  async function toggle() {
    setPending(true)
    setMessage('')
    try {
      const saved = savedTicket(ticket.service_id)
      if (saved?.token_id !== ticket.id) throw Error('Token unavailable')
      const sub = enabled ? null : await subscribe()
      if (!enabled && !sub) {
        setMessage('Allow notifications in your browser settings to enable alerts.')
        return
      }
      // A browser subscription can cover several services. Disable only this ticket.
      await db!.rpc('set_token_push', {
        p_token: ticket.id, p_secret: saved.secret,
        p_subscription: sub ? { ...sub.toJSON(), nextAlert: true } : null,
      }).throwOnError()
      if (sub) localStorage.setItem(key, 'on')
      else localStorage.removeItem(key)
      setEnabled(!!sub)
    } catch {
      setMessage('Could not change background alerts. Check notification permissions and try again.')
    } finally { setPending(false) }
  }

  return <div className="mt-5 border-t border-slate-300 pt-4">
    <button className="secondary w-full" onClick={toggle} disabled={pending}>
      {pending ? 'Updating…' : enabled ? 'Turn off background alerts' : 'Enable background alerts'}
    </button>
    <p className="mt-2 text-sm" role="status">{message || (enabled
      ? 'Background alerts on. Sound and vibration follow your phone settings.'
      : 'Get a reminder at one person ahead and a notification when called, even on the lock screen.')}</p>
  </div>
}
