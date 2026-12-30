import { useCallback, useEffect, useState } from 'react'
import { Login, useUserId } from './Auth'
import { db } from './queue'
import { useLiveData } from './useLiveData'
import { readSettings, type Editor, type Settings as AdminData } from './adminData'
import { SettingsDialog } from './SettingsDialog'
import { Poster } from './Poster'
import { Brand } from './Brand'
import { OrganisationSettings } from './OrganisationSettings'
import Dashboard from './Dashboard'
import { Icon } from './Icon'
import { tokenLabel } from './counter'
import './admin.css'

const sections = ['Dashboard', 'Services', 'Counters', 'Staff Management', 'QR Poster', 'Organisation Settings'] as const

const sectionIcons = ['dashboard', 'ticket', 'counter', 'people', 'qr', 'settings'] as const

function counterDetails(data: AdminData, counter: AdminData['counters'][number]) {
  const service = data.services.find(s => s.id === counter.service_id)
  const staff = data.staff.filter(a => a.counter_id === counter.id).map(a => a.email)
  const token = data.active.find(t => t.counter_id === counter.id && t.status !== 'waiting')
  const current = token && service
    ? (token.status === 'called' ? 'Called ' : 'Serving ') + tokenLabel(service.prefix, token.number)
    : 'No active token'
  return [service?.name, staff.join(', ') || 'Unassigned', current].join(' \u00b7 ')
}

function Row({ name, description, open, edit, reset, reveal, visible, password, remove }: {
  remove?: () => void
  password?: React.ReactNode
  reveal?: () => void; visible?: boolean
  name: string; description: string; open?: boolean; edit: () => void; reset?: () => void
}) {
  return <li className="setting-row">
    <div><strong>{name}</strong><p>{description}</p>{password}
      {!reset && remove && <button className="link danger" aria-label={'Delete ' + name}
        onClick={remove}>Delete</button>}
      {reset && <div className="flex flex-wrap gap-x-5">
        {reveal && <button className="link" aria-label={(visible ? 'Hide' : 'Show') + ' password for ' + name}
          onClick={reveal}>{visible ? 'Hide password' : 'Show password'}</button>}
        <button className="link" aria-label={'Reset password for ' + name} onClick={reset}>Reset password</button>
        {remove && <button className="link danger" aria-label={'Delete account for ' + name}
          onClick={remove}>Delete account</button>}
      </div>}
    </div>
    {open !== undefined && <span className={open ? 'status' : 'status closed'}>
      {open ? 'Open' : 'Closed'}
    </span>}
    <button className="secondary" aria-label={'Edit ' + name} onClick={edit}>Edit</button>
  </li>
}

function StaffPassword({ id }: { id: string }) {
  const [value, setValue] = useState<string>()
  useEffect(() => {
    let active = true
    db!.rpc('staff_password', { p_user: id }).then(({ data, error }) => {
      if (active) setValue(error ? 'Could not retrieve password.' :
        data ?? 'No saved password. Reset it to save a new one.')
    })
    return () => { active = false }
  }, [id])
  return <code className="staff-secret">{value ?? 'Loading…'}</code>
}

function Settings({ userId }: { userId: string }) {
  const load = useCallback(() => readSettings(userId), [userId])
  const { data, connection, refresh, failed, retry } = useLiveData(load, 'dashboard')
  const [section, setSection] = useState<typeof sections[number]>('Dashboard')
  const [menu, setMenu] = useState(false)
  const [editor, setEditor] = useState<Editor>()
  const [message, setMessage] = useState('')
  const [shown, setShown] = useState('')
  useEffect(() => {
    if (!shown) return
    const hide = () => setShown('')
    const timer = window.setTimeout(hide, 30000)
    document.addEventListener('visibilitychange', hide)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [shown])

  async function signOut() {
    const { error } = await db!.auth.signOut({ scope: 'local' })
    if (error) setMessage('Could not sign out. Please retry.')
  }

  function edit(value: Editor) {
    setShown('')
    setMessage('')
    setEditor(value)
  }

  function close(saved: boolean) {
    setEditor(undefined)
    if (saved) {
      setMessage(editor?.kind === 'delete' ? 'Deleted staff account ' + editor.item.email + '.' :
        editor?.kind === 'archive' ? 'Deleted ' + editor.item.name + '. Token history preserved.' :
        editor?.kind === 'create' ? 'Staff account created and assigned.' :
        editor?.kind === 'reset' ? 'Staff password changed.' : 'Changes saved.')
      void refresh()
    }
  }

  function navigate(name: typeof sections[number]) {
    setSection(name)
    setMessage('')
    setShown('')
    setMenu(false)
    window.scrollTo(0, 0)
  }

  return <div className="admin">
    <aside className="admin-sidebar" onKeyDown={event => {
      if (event.key === 'Escape' && menu) {
        setMenu(false)
        document.getElementById('admin-toggle')?.focus()
      }
    }}>
      <div className="admin-brand">
        <Brand />
        <button id="admin-toggle" className="secondary" aria-expanded={menu}
          aria-controls="admin-nav" onClick={() => setMenu(!menu)}>Menu <Icon name="down" size={16} /></button>
      </div>
      <nav id="admin-nav" className={menu ? 'expanded' : ''} aria-label="Admin">
        {data && sections.map((name, index) => <button key={name}
          aria-current={section === name ? 'page' : undefined} onClick={() => navigate(name)}>
          <Icon name={sectionIcons[index]} />{name}
        </button>)}
        {data && <a href="#display" target="_blank" rel="noopener" onClick={() => setMenu(false)}>
          <Icon name="screen" />Display Screen</a>}
        <button onClick={signOut}><Icon name="logout" />Sign Out</button>
      </nav>
    </aside>
    <div className="admin-content">
      <div className="desk-heading">
        <div><p className="admin-label">Admin</p><h1>{section}</h1></div>
        <span role="status" className={'status ' + (connection === 'Live' && !failed ? '' : 'closed')}>
          {failed ? 'Reconnecting' : connection}
        </span>
      </div>
      {failed && <p role="alert" className="problem">Couldn’t load settings. <button onClick={retry}>Retry</button></p>}
      {message && <p role="status" className="mb-4">{message}</p>}
      {!failed && data === undefined && <p role="status">Checking access…</p>}
      {data === null && <article><h2>Admin access required</h2>
        <p>Sign out and use an administrator account.</p>
        <a className="link mt-4" href="#staff">Go to staff counter</a></article>}
      {data && <>
        {section === 'Dashboard' ? <Dashboard settings={data} /> :
          section === 'Organisation Settings' ? <OrganisationSettings /> :
          section === 'QR Poster' ? <Poster /> : <article>
          <div className="setting-title">
            <h2>{section === 'Staff Management' ? 'Staff accounts' : 'All ' + section.toLowerCase()}</h2>
            {section === 'Services' && <button className="action" onClick={() => edit({ kind: 'service' })}>Add service</button>}
            {section === 'Counters' && <button className="action" disabled={!data.services.length}
              onClick={() => edit({ kind: 'counter' })}>Add counter</button>}
            {section === 'Staff Management' && <button className="action" disabled={!data.counters.length}
              onClick={() => edit({ kind: 'create' })}>Create staff account</button>}
          </div>
          {section === 'Services' && <>
            {!data.services.length && <p>No services yet. Add a service to get started.</p>}
            <ul>{data.services.map(item => <Row key={item.id} name={item.name} open={item.is_open}
              description={item.prefix + ' · ' + item.default_service_minutes + ' min per visitor / ' +
                data.active.filter(t => t.service_id === item.id && t.status === 'waiting').length + ' waiting'}
              remove={failed ? undefined : () => edit({ kind: 'archive', target: 'service', item })}
              edit={() => edit({ kind: 'service', item })} />)}</ul>
          </>}
          {section === 'Counters' && <>
            {!data.counters.length && <p>No counters yet.</p>}
            <ul>{data.counters.map(item => <Row key={item.id} name={item.name} open={item.is_open}
              description={counterDetails(data, item)}
              remove={failed ? undefined : () => edit({ kind: 'archive', target: 'counter', item })}
              edit={() => edit({ kind: 'counter', item })} />)}</ul>
          </>}
          {section === 'Staff Management' && <>
            <p className="mb-4">{data.counters.length ? 'Each staff login operates one assigned counter.' : 'Add a counter before creating staff accounts.'}</p>
            {!data.staff.length && <p>No staff accounts yet.</p>}
            <ul>{data.staff.map(item => <Row key={item.user_id} name={item.email}
              reveal={failed ? undefined : () => setShown(shown === item.user_id ? '' : item.user_id)}
              visible={shown === item.user_id}
              password={!failed && shown === item.user_id && <StaffPassword id={item.user_id} />}
              reset={() => edit({ kind: 'reset', item })}
              remove={failed ? undefined : () => edit({ kind: 'delete', item })}
              description={data.counters.find(c => c.id === item.counter_id)?.name ?? 'Unassigned'}
              edit={() => edit({ kind: 'assignment', item })} />)}</ul>
          </>}
        </article>}
        {editor && <SettingsDialog settings={data} editor={editor} close={close} />}
      </>}
    </div>
  </div>
}

export default function Admin() {
  const userId = useUserId()
  if (!db) return <p role="alert">Supabase is not configured.</p>
  if (userId === undefined) return <p role="status">Checking sign-in…</p>
  return userId ? <Settings key={userId} userId={userId} /> : <Login admin />
}
