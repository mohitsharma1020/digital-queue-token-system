import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Icon } from './Icon'
import { Brand, BrandProvider } from './Brand'
import { Visitor } from './Visitor'
import { Display } from './Display'
import './style.css'

// Visitors don't need to download admin forms or the QR generator.
const Admin = lazy(() => import('./Admin'))
const Staff = lazy(() => import('./Staff').then(module => ({ default: module.Staff })))


const publicLinks = [
  ['join', 'Join Queue', 'people'],
  ['token', 'My Token', 'ticket'],
  ['display', 'Display Screen', 'screen'],
] as const

function Header({ page }: { page: string }) {
  const active = (id: string) => page === id ? 'page' : undefined

  return <header>
    <div className="wrap top">
      <a href="#join" className="brand">
        <Brand />
      </a>
      <nav className="customer-nav" aria-label="Public">
        {publicLinks.map(([id, label, icon]) =>
          <a key={id} href={'#' + id} aria-current={active(id)}><Icon name={icon} />{label}</a>
        )}
      </nav>
    </div>
  </header>
}

function App() {
  const [route, setRoute] = useState(location.hash)
  const [customerDisplay, setCustomerDisplay] = useState(() =>
    location.hash === '#display' && history.state?.customerDisplay === true)
  const [page] = route.slice(1).split('/')
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    function navigate(event: HashChangeEvent) {
      // Direct TV links stay standalone. Customers can switch back after Exit display.
      const previous = new URL(event.oldURL).hash
      const personal = location.hash === '#display' && ['', '#join', '#token'].includes(previous)
      if (personal) history.replaceState({ customerDisplay: true }, '')
      setCustomerDisplay(personal)
      setRoute(location.hash)
      main.current?.focus()
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])

  if (page === 'staff') return <Suspense fallback={<p role="status">Loading page…</p>}><Staff /></Suspense>
  const pages: Record<string, React.ReactElement> = {
    join: <Visitor mine={false} />, token: <Visitor mine />,
    display: customerDisplay ? <Visitor mine={false} display /> : <Display />,
    admin: <Admin />, dashboard: <Admin />,
  }
  const current = Object.hasOwn(pages, page) ? page : 'join'
  return <>
    {(current === 'join' || current === 'token' || customerDisplay) && <Header page={current} />}
    <main className="wrap" tabIndex={-1} ref={main}>
      <Suspense fallback={<p role="status">Loading page…</p>}>{pages[current]}</Suspense>
    </main>
  </>
}

createRoot(document.getElementById('root')!).render(<BrandProvider><App /></BrandProvider>)

