import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { db, join, leave, readQueues, rememberProgress, savedTicket, type Queue } from './queue'
import { useLiveData } from './useLiveData'
import { indiaDate, queueProgress, waitRange } from './wait'
import { alertVisitor, enableSound, soundReady } from './alerts'
import { Display } from './Display'
import { tokenLabel } from './counter'
import { PushAlerts, TestNotification } from './PushAlerts'

function nextUp(q: Queue) {
  return q.ticket?.status === 'waiting' && q.ahead === 1
}

function Progress({ queue }: { queue: Queue }) {
  const percent = queueProgress(queue.initialAhead, queue.ahead)
  return <div className="queue-progress">
    <div className="flex justify-between gap-2">
      <strong>{queue.ahead ? 'Position ' + (queue.ahead + 1) : 'Front of the queue'}</strong>
      <span>{percent}%</span>
    </div>
    <progress aria-label="Progress to the front of the queue" max={100} value={percent} />
    {nextUp(queue) && <p role="alert">You’re next! One person is ahead. Please be ready.</p>}
    {!queue.ahead && <p role="status">Wait for your token to be called before going to a counter.</p>}
  </div>
}

function Stats({ queue, mine = false }: { queue: Queue; mine?: boolean }) {
  const count = mine ? queue.ahead : queue.waiting
  return <dl className="stats">
    <div><dt><Icon name="people" size={17} />{mine ? 'People ahead' : 'Waiting'}</dt><dd>{count}</dd></div>
    <div><dt><Icon name="clock" size={17} />Est. wait</dt>
      <dd className={queue.open ? '' : 'no-counter'}>{waitRange(count + 1, queue.minutes, queue.open)}</dd>
    </div>
  </dl>
}

function hasActiveToken(queue: Queue) {
  return ['waiting', 'called', 'serving'].includes(queue.ticket?.status ?? '')
}

function ServiceCard({ queue, busy, onJoin }: { queue: Queue; busy: string; onJoin: () => void }) {
  const icon = queue.prefix === 'F' ? 'fees' : queue.prefix === 'C' ? 'certificate' : 'chat'
  const active = hasActiveToken(queue)
  return <article className="flex flex-col">
    <div className="flex items-center justify-between">
      <span className={'symbol ' + icon}><Icon name={icon} size={30} /></span>
      <span className={queue.is_open ? 'status' : 'status closed'}>{queue.is_open ? 'Open' : 'Closed'}</span>
    </div>
    <h3>{queue.name}</h3>
    <Stats queue={queue} />
    {active ? <a className="action mt-auto" href="#token" onClick={enableSound}>View my token <Icon name="arrow" /></a>
      : <button className="action mt-auto" disabled={!!busy || !queue.is_open} onClick={onJoin}>
        {!queue.is_open ? 'Queue closed' : busy === queue.id ? 'Joining…' : <>Get token <Icon name="arrow" /></>}
      </button>}
  </article>
}

const labels = {
  waiting: 'Waiting', called: 'Called', serving: 'Being served',
  completed: 'Completed', cancelled: 'Cancelled', no_show: 'Missed call',
}

function TicketCard({ queue, onLeave, busy }: { queue: Queue; onLeave: () => void; busy: boolean }) {
  const ticket = queue.ticket!
  const called = ticket.status === 'called'

  return <article className={'ticket text-center ' + (called ? 'called' : '')}>
    <h2>{queue.name}</h2>
    <span className="ticket-state">{labels[ticket.status]}</span>
    <strong className="number">{queue.prefix}-{String(ticket.number).padStart(3,'0')}</strong>
    {called && <p className="direction" role="alert">Go to {queue.counter}</p>}
    {ticket.status === 'serving' && <p className="direction">{queue.counter}</p>}
    {ticket.status === 'no_show' && <p>Ask staff to recall your token.</p>}
    {ticket.status === 'waiting' && <>
      <Progress queue={queue} />
      <Stats queue={queue} mine />
      <button className="leave" disabled={busy} onClick={onLeave}>Leave queue</button>
    </>}
    {(ticket.status === 'waiting' || (ticket.status === 'no_show' && ticket.queue_date === indiaDate())) &&
      <PushAlerts key={ticket.id} ticket={ticket} />}
  </article>
}

export function Visitor({ mine, display = false }: { mine: boolean; display?: boolean }) {
  const { data: queues, connection, failed, retry, refresh } = useLiveData(readQueues)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [sound, setSound] = useState(soundReady)
  // Only redirect on entry. A customer can still choose Join Queue for another service.
  const checkOnEntry = useRef(!mine && !display)
  useEffect(() => {
    if (!checkOnEntry.current || !queues) return
    checkOnEntry.current = false
    if (!mine && !display && queues.some(hasActiveToken)) location.replace('#token')
  }, [mine, display, queues])

  // Visitor stays mounted across all three customer pages. Only a new call time
  // (including Call again or Recall) should ring, never a redraw or a page switch.
  const lastCalls = useRef(new Map<string, string>())
  useEffect(() => {
    for (const queue of queues ?? []) {
      const { ticket } = queue
      if (ticket && nextUp(queue) && !document.hidden) {
        const saved = savedTicket(ticket.service_id)
        if (saved?.token_id === ticket.id && !saved.warned) {
          rememberProgress(ticket, queue.ahead, true)
          alertVisitor(true)
        }
      }
      if (ticket?.status !== 'called' || !ticket.called_at) continue
      if (lastCalls.current.get(ticket.id) === ticket.called_at) continue
      lastCalls.current.set(ticket.id, ticket.called_at)
      if (!document.hidden) alertVisitor()
    }
  }, [queues])

  const available = queues?.filter(q => !q.archived)
  const tickets = queues?.filter(q => q.ticket).sort((a,b) =>
    Number(b.ticket?.status === 'called') - Number(a.ticket?.status === 'called') ||
    Number(hasActiveToken(b)) - Number(hasActiveToken(a)))
  const live = <span className={'status ' + (connection === 'Live' ? '' : 'closed')} role="status">{connection}</span>
  const needsAlerts = tickets?.some(q => ['waiting','called','no_show'].includes(q.ticket!.status))
  useEffect(() => {
    if (!needsAlerts) return
    // Navigation taps and Start display can unlock audio after a refresh.
    function unlock() {
      if (soundReady()) {
        setSound(true)
        return
      }
      enableSound()
      window.setTimeout(() => setSound(soundReady()), 300)
    }
    window.addEventListener('click', unlock)
    return () => window.removeEventListener('click', unlock)
  }, [needsAlerts])

  const alerts = <>
    {!mine && tickets?.filter(q => q.ticket?.status === 'called' || nextUp(q)).map(q =>
      <a key={q.id} href="#token" className={'personal-call' + (nextUp(q) ? ' next-up' : '')}>
        <span role="alert">{tokenLabel(q.prefix, q.ticket!.number)} · {nextUp(q) ? 'You’re next! One person ahead.' : 'Go to ' + q.counter}</span>
        <Icon name="arrow" />
      </a>)}
    {!sound && needsAlerts && window.AudioContext &&
      <button className="link mx-auto" onClick={enableSound}>Enable sound alerts</button>}
  </>

  async function change(queue: Queue) {
    if (busy) return
    if (mine && !window.confirm('Leave the ' + queue.name + ' queue? You will lose your place.')) return
    setBusy(queue.id)
    setError('')
    try {
      if (mine) {
        await leave(queue.ticket!)
        await refresh()
      }
      else {
        enableSound()
        await join(queue.id)
        await refresh()
        setSound(soundReady())
        location.hash = 'token'
      }
    } catch (reason) {
      const message = (reason as Error).message
      if (message?.includes('Device already')) setError('This browser already has an active token for this service.')
      else if (message?.includes('Service closed')) setError('This service has closed.')
      else setError(mine ? 'Could not leave. Check the latest token status.' :
        'Could not confirm your token. Check your connection and allow browser storage.')
      void refresh()
    } finally {
      setBusy('')
    }
  }

  if (!db) return <p role="alert">Supabase is not configured. Check the project environment variables.</p>
  if (display) return <>
    <div className="display-alerts">{alerts}</div>
    <Display customer={{ data: available, failed, retry }} />
  </>
  return <>
    {alerts}
    {mine ? <div className="text-center mb-6">{live}<h1>My token</h1></div> :
      <section className="hero">
        {live}
        <h1>Join a queue</h1>
        <p>Choose a service to get your digital token.</p>
        {/iPhone|iPad|iPod/.test(navigator.userAgent) && !window.matchMedia('(display-mode: standalone)').matches &&
          <p className="mt-3">For lock-screen alerts, add this site to your Home Screen and open it there before joining.</p>}
      </section>}
    {failed && <p role="alert" className="problem">Couldn’t update the queue. <button onClick={retry}>Retry</button></p>}
    {error && <p role="alert" className="problem">{error}</p>}
    {!queues && !failed && <p className="mt-8 text-center" role="status">Loading queues…</p>}
    {available && !mine && <>
      <h2 className="section-title">Available services</h2>
      {!available.length && <p>No services available.</p>}
      <div className="grid gap-5 md:grid-cols-3">
        {available.map(q => <ServiceCard key={q.id} queue={q} busy={busy} onJoin={() => change(q)} />)}
      </div>
    </>}
    {mine && tickets && <div className="mx-auto max-w-md grid gap-5 text-center">
      {!tickets.length && <article>You have no active tokens.</article>}
      {tickets.map(q => <TicketCard key={q.id} queue={q} busy={!!busy} onLeave={() => change(q)} />)}
      <TestNotification />
      <a href="#join" className="link">Back to services</a>
    </div>}
    {(!mine || tickets?.some(q => q.ticket?.status === 'waiting')) &&
      <p className="notice"><Icon name="bell" size={18} />Keep this tab visible or enable background alerts in My Token.</p>}
  </>
}
