import { Login, useUser } from './Auth'
import { useCallback, useEffect, useState } from 'react'
import { db } from './queue'
import { useLiveData } from './useLiveData'
import { readCounter, runAction, tokenLabel, type Action } from './counter'
import { Icon } from './Icon'
import { Brand } from './Brand'

const callTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true,
})

function ServiceTimer({ start }: { start: string }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.floor((now - Date.parse(start)) / 1000))
  return <p className="mt-2 tabular-nums" role="timer">Service time · <strong>
    {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
  </strong></p>
}

function Counter({ userId, email }: { userId: string; email?: string }) {
  const load = useCallback(() => readCounter(userId), [userId])
  const { data, connection, failed, retry, refresh } = useLiveData(load, 'staff')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ action: Action; text: string }>()
  const [error, setError] = useState('')

  async function signOut() {
    setBusy(true)
    const { error } = await db!.auth.signOut({ scope: 'local' })
    if (error) setError('Could not sign out. Check your connection and retry.')
    setBusy(false)
  }

  async function act(action: Action, id?: string) {
    if (!data || busy) return
    setBusy(true)
    setError('')
    setMessage(undefined)
    let result = ''
    try {
      result = await runAction(data, action, id)
    } catch (reason) {
      const detail = (reason as Error).message
      setError(detail?.includes('Device already') ? 'This visitor already has another active token.'
        : 'Could not confirm the action. Check the latest queue before trying again.')
    } finally {
      await refresh()
      if (result) setMessage({ action, text: result })
      setBusy(false)
    }
  }

  const current = data?.current
  const called = current?.status === 'called'
  const disabled = busy || failed
  const canCall = !disabled && data?.counter.is_open && !current

  return <>
    <header><div className="wrap top">
      <div className="brand"><Brand /></div>
      <nav aria-label="Staff" className="staff-nav">
        <a href="#staff" aria-current="page">My Counter</a>
        <a href="#display" target="_blank" rel="noopener" title="Opens in a new tab">
          <Icon name="screen" />Display Screen
        </a>
        <button className="secondary" disabled={busy} onClick={signOut}>Sign Out</button>
      </nav>
    </div></header>
    <main className="wrap">
    <div className="desk-heading">
      <div>
        <h1 className="mt-0! wrap-anywhere">{data ? data.counter.name + ' · ' + data.service.name : 'My Counter'}</h1>
        <p className="wrap-anywhere">{email}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className={'status ' + (connection === 'Live' ? '' : 'closed')} role="status">{connection}</span>
        {data && <>
          <span className={data.counter.is_open ? 'status' : 'status closed'}>
            {data.counter.is_open ? 'Open' : 'Closed'}
          </span>
          <button className="secondary" disabled={disabled} onClick={() => act('toggle')}>
            {data.counter.is_open ? 'Close counter' : 'Open counter'}
          </button>
        </>}
      </div>
    </div>
    {failed && <p role="alert" className="problem">Couldn’t update the counter. <button onClick={retry}>Retry</button></p>}
    {error && <p role="alert" className="problem">{error}</p>}
    {!failed && data === undefined && <p role="status">Loading your counter…</p>}
    {data === null && <article><h2>No counter assigned</h2><p>Ask your administrator for a staff assignment.</p></article>}
    {data && <dl className="desk-summary" aria-label="Queue summary">
      <div><dt>Waiting</dt><dd>{data.waiting}</dd></div>
      <div><dt>Served today</dt><dd>{data.served}</dd></div>
      <div><dt>No-shows today</dt><dd>{data.missed.length}</dd></div>
    </dl>}
    {data && <div className="grid lg:grid-cols-5 gap-5 items-start">
      <article className="lg:col-span-3 text-center">
        <h2>Current token</h2>
        <div aria-live="polite">
          <strong className="number wrap-anywhere">{current ? tokenLabel(data.service.prefix, current.number) : '—'}</strong>
          <p>{current ? (called ? 'Called' : 'Being served') : 'No active token'}</p>
        </div>
        {current?.status === 'serving' && current.started_at && <ServiceTimer start={current.started_at} />}
        <button className="action mt-6 text-lg min-h-16!" disabled={!canCall || !data.waiting}
          onClick={() => act('next')}>Call next <Icon name="arrow" /></button>
        {called && <div className="grid gap-3 mt-3 sm:grid-cols-3">
          <button className="secondary" disabled={disabled} onClick={() => act('again')}>Call again</button>
          <button className="action" disabled={disabled} onClick={() => act('start')}>Start service</button>
          <button className="secondary" disabled={disabled} onClick={() => act('no_show')}>No-show</button>
        </div>}
        {current?.status === 'serving' &&
          <button className="action mt-3" disabled={disabled} onClick={() => act('complete')}>Complete</button>}
        {message && message.action !== 'issue' && <p role="status" className="mt-4 font-semibold">{message.text}</p>}
      </article>
      <div className="grid gap-5 lg:col-span-2">
        <article>
          <h2>Walk-in token</h2>
          {!data.service.is_open && <p className="mt-3">Service closed to new arrivals.</p>}
          <button className="secondary w-full" disabled={disabled || !data.service.is_open}
            onClick={() => act('issue')}><Icon name="ticket" />Issue token</button>
          {message?.action === 'issue' && <p role="status" className="mt-4 font-semibold text-center text-xl">{message.text}</p>}
        </article>
        <article><h2>Today’s no-shows</h2>
          {!data.missed.length && <p>No missed calls today.</p>}
          {data.missed.map(ticket => <div className="missed" key={ticket.id}>
            <strong>{tokenLabel(data.service.prefix, ticket.number)}</strong>
            {ticket.called_at && <time dateTime={ticket.called_at}>{callTime.format(new Date(ticket.called_at))} IST</time>}
            <button className="secondary" disabled={!canCall} onClick={() => act('recall', ticket.id)}>Recall</button>
          </div>)}
        </article>
      </div>
    </div>}
    </main>
  </>
}

export function Staff() {
  const user = useUser()
  if (!db) return <p role="alert">Supabase is not configured.</p>
  if (user === undefined) return <p role="status">Checking sign-in…</p>
  return user ? <Counter key={user.id} userId={user.id} email={user.email} /> : <main className="wrap"><Login /></main>
}

