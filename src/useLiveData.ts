import { useEffect, useRef, useState } from 'react'
import { db } from './queue'

export function useLiveData<T>(load: () => Promise<T>, page: 'public' | 'staff' | 'organisation' | 'dashboard' = 'public') {
  const [data, setData] = useState<T>()
  const [failed, setFailed] = useState(false)
  const [connection, setConnection] = useState('Connecting')
  const [version, setVersion] = useState(0)
  const retry = () => setVersion(n => n + 1)
  const refreshNow = useRef(async () => {})

  useEffect(() => {
    if (!db) return
    const client = db
    let disposed = false
    let loading: Promise<void> | undefined
    let pending = false
    let connected = false
    let needsRetry = false

    // A single change can arrive during a fetch. Run one more read after it finishes.
    function refresh(): Promise<void> {
      if (disposed) return Promise.resolve()
      if (loading) { pending = true; return loading }
      loading = read().finally(() => {
        loading = undefined
        if (pending) { pending = false; return refresh() }
      })
      return loading
    }
    refreshNow.current = refresh

    async function read() {
      try {
        const result = await load()
        if (!disposed) {
          setData(result)
          setFailed(false)
          needsRetry = false
          if (connected) setConnection('Live')
        }
      } catch {
        if (!disposed) {
          needsRetry = true
          setFailed(true)
          setConnection('Reconnecting')
        }
      }
    }

    function offline() { setConnection('Reconnecting') }
    function resume() { if (!document.hidden) void refresh() }
    const channel = client.channel('queue-' + crypto.randomUUID())
    const tables = page === 'organisation' ? ['organisation'] : ['services', 'counters', 'tokens']
    if (page === 'staff' || page === 'dashboard') tables.push('staff')
    for (const table of tables) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, refresh)
    }
    channel.subscribe(status => {
      if (disposed) return
      connected = status === 'SUBSCRIBED'
      if (connected) void refresh()
      else offline()
    })
    void refresh()
    window.addEventListener('storage', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', offline)
    document.addEventListener('visibilitychange', resume)
    // Fall back to polling during socket outages and periodically reconcile missed events.
    let ticks = 0
    const timer = window.setInterval(() => {
      ticks++
      if (!connected || needsRetry || ticks % 12 === 0) void refresh()
    }, 5000)
    return () => {
      disposed = true
      clearInterval(timer)
      window.removeEventListener('storage', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', offline)
      document.removeEventListener('visibilitychange', resume)
      void client.removeChannel(channel)
    }
  }, [version, load, page])
  return { data, connection, failed, retry, refresh: () => refreshNow.current() }
}
