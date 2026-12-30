import { useEffect, useRef, useState } from 'react'
import { tokenLabel } from './counter'
import { announcement, readDisplay, type Call } from './displayData'
import { Brand } from './Brand'
import { db, readQueues, type Queue } from './queue'
import { waitRange } from './wait'
import { QRCodeSVG } from 'qrcode.react'
import { useLiveData } from './useLiveData'
import './display.css'

function label(call: Call) {
  return tokenLabel(call.services.prefix, call.number)
}

const canSpeak = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window

function useAnnouncements(active: Call[] | undefined, started: boolean, muted: boolean) {
  const [warning, setWarning] = useState('')
  const [highlight, setHighlight] = useState('')
  const lastCalls = useRef(new Map<string, string>())

  useEffect(() => {
    if (!active) return
    // Call again and Recall both change called_at. Ordinary refreshes do not.
    const previous = lastCalls.current
    lastCalls.current = new Map(active.map(call => [call.id, call.called_at]))
    if (!started) return

    // Speak simultaneous calls oldest first. The browser queues utterances.
    for (const call of [...active].reverse()) {
      if (call.status !== 'called' || previous.get(call.id) === call.called_at) continue
      setHighlight(call.id + call.called_at)
      if (muted || !canSpeak) continue
      const speech = new SpeechSynthesisUtterance(announcement(call))
      speech.lang = 'en-IN'
      speech.rate = 0.9
      speech.onstart = () => setWarning('')
      speech.onerror = event => {
        if (event.error !== 'canceled' && event.error !== 'interrupted')
          setWarning('Speech unavailable. Follow the on-screen calls.')
      }
      window.speechSynthesis.speak(speech)
    }
  }, [active, started, muted])

  useEffect(() => {
    if (!highlight) return
    const timer = setTimeout(() => setHighlight(''), 4500)
    return () => clearTimeout(timer)
  }, [highlight])

  useEffect(() => () => {
    if (canSpeak && started) window.speechSynthesis.cancel()
  }, [started])

  return { highlight, warning: canSpeak ? warning : 'This browser does not support spoken announcements.' }
}

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
})
const timeFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
})

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  return <time dateTime={now.toISOString()}>{dateFormat.format(now)}
    <strong>{timeFormat.format(now)} IST</strong></time>
}

// The TV never needs a visitor's saved ticket. Keep these queries separate from calls.
const loadServices = () => readQueues(false)

type ServiceStatus = { data: Queue[] | undefined; failed: boolean; retry: () => void }

function PublicQueueStatus() {
  const status = useLiveData(loadServices)
  return <QueueStatus {...status} />
}

function QueueStatus({ data, failed, retry }: ServiceStatus) {
  const [page, setPage] = useState(0)
  const pages = Math.max(1, Math.ceil((data?.length ?? 0) / 4))
  useEffect(() => {
    if (pages === 1) return
    const timer = setInterval(() => setPage(n => (n + 1) % pages), 10000)
    return () => clearInterval(timer)
  }, [pages])
  const start = (page % pages) * 4
  return <section className="queue-status">
    <h2>Queue status {pages > 1 && <small>{page % pages + 1} / {pages}</small>}</h2>
    {failed ? <p role="alert">Queue status unavailable. <button onClick={retry}>Retry</button></p>
      : !data ? <p>Loading services…</p> : !data.length ? <p>No services available.</p> :
        <table>
          <thead><tr><th>Service</th><th>Status</th><th>Waiting</th><th>Estimated wait</th></tr></thead>
          <tbody>{data.slice(start, start + 4).map(q => <tr key={q.id}>
            <th scope="row">{q.name}</th>
            <td className={q.is_open ? 'accepting' : ''}>{q.is_open ? 'Open' : 'Closed'}</td>
            <td>{q.waiting}</td>
            <td>{q.is_open ? waitRange(q.waiting + 1, q.minutes, q.open) : '—'}</td>
          </tr>)}</tbody>
        </table>}
  </section>
}

function Controls({ muted, toggle, exit }: { muted: boolean; toggle: () => void; exit: () => void }) {
  const [visible, setVisible] = useState(true)
  const [full, setFull] = useState(!!document.fullscreenElement)
  const [error, setError] = useState(false)
  useEffect(() => {
    let timer: number
    function show() {
      setVisible(true)
      clearTimeout(timer)
      timer = window.setTimeout(() => setVisible(false), 4000)
    }
    function changed() {
      setFull(!!document.fullscreenElement)
      show()
    }
    show()
    window.addEventListener('pointermove', show)
    window.addEventListener('pointerdown', show)
    window.addEventListener('keydown', show)
    document.addEventListener('fullscreenchange', changed)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', show)
      window.removeEventListener('pointerdown', show)
      window.removeEventListener('keydown', show)
      document.removeEventListener('fullscreenchange', changed)
    }
  }, [])
  async function fullscreen() {
    setError(false)
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { setError(true) }
  }
  return <div className={'tv-controls' + (visible ? ' visible' : '')} role="group" aria-label="Display controls">
    {document.fullscreenEnabled && <button onClick={fullscreen}>{full ? 'Exit full screen' : 'Full screen'}</button>}
    {canSpeak && <button onClick={toggle}>{muted ? 'Unmute' : 'Mute'}</button>}
    <button onClick={exit}>Exit display</button>
    {error && <span role="alert">Use browser full screen.</span>}
  </div>
}

export function Display({ customer }: { customer?: ServiceStatus }) {
  const { data, failed, retry, connection } = useLiveData(readDisplay)
  const [started, setStarted] = useState(false)
  const [muted, setMuted] = useState(false)
  const { warning, highlight } = useAnnouncements(data?.active, started, muted)
  const current = data?.active[0]
  const joinUrl = new URL(location.pathname + '#join', location.origin).href
  const live = <span className={'status ' + (connection === 'Live' ? '' : 'closed')} role="status">{connection}</span>
  const error = failed && <p role="alert" className="problem">
    Queue updates unavailable. <button onClick={retry}>Retry</button>
  </p>

  function start() {
    setMuted(false)
    if (canSpeak) window.speechSynthesis.resume()
    setStarted(true)
  }

  if (!db) return <p role="alert">Supabase is not configured.</p>
  if (!started || !data) return <article className="display-start text-center mx-auto max-w-xl">
    <Brand />
    <h1>Queue display</h1>
    <p>Show live calls and announce each token and counter aloud.</p>
    {error}
    {warning && <p role="alert" className="mt-4">{warning}</p>}
    <button className="action mx-auto mt-8 max-w-xs" disabled={!data || failed} onClick={start}>
      {data || failed ? 'Start display' : 'Loading display…'}
    </button>
    <div className="mt-5">{live}</div>
  </article>

  return <div className="board">
    <Controls muted={muted} toggle={() => {
      if (!muted) window.speechSynthesis.cancel()
      else window.speechSynthesis.resume()
      setMuted(!muted)
    }} exit={() => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
      setStarted(false)
    }} />
    <div className="board-bar">
      <div className="brand"><Brand /></div>
      {live}
      <Clock />
    </div>
    {error}
    {!muted && warning && <p role="alert" className="problem">{warning}</p>}
    <div className="board-content">
      <section className={current && highlight === current.id + current.called_at ? 'now new-call' : 'now'}
        aria-live="polite" aria-atomic="true">
        <h1>Now serving</h1>
        {current ? <>
          <strong className={label(current).length > 6 ? 'long-label' : ''}>{label(current)}</strong>
          <h2>{current.counters.name}</h2>
          <p className={current.services.name.length > 26 ? 'long-service' : ''}>{current.services.name}</p>
        </> : <p>Waiting for the next call</p>}
      </section>
      <section className="recent">
        <h2>Recently called</h2>
        {!data.recent.length && <p>No calls yet today.</p>}
        <ol>
          {data.recent.map(call => <li key={call.id}>
            <strong>{label(call)}</strong>
            <span>{call.counters.name}</span>
          </li>)}
        </ol>
      </section>
    </div>
    <div className="board-bottom">
      {customer ? <QueueStatus {...customer} /> : <PublicQueueStatus />}
      <section className="scan">
        <QRCodeSVG value={joinUrl} level="M" marginSize={4} size={300} title="Join Queue" />
        <h2>Scan to join</h2>
      </section>
    </div>
    <footer>Please proceed to your counter when your token is called.</footer>
  </div>
}
