import { useCallback, useState } from 'react'
import type { Settings } from './adminData'
import { indiaDate } from './wait'
import { useLiveData } from './useLiveData'
import { readReport } from './readReport'
import { reportCsv, summarise, type Selection } from './report'
import { ReportCharts } from './ReportCharts'
import { Theory } from './Theory'
import './dashboard.css'

function download(csv: string, filename: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function Overview({ settings, total }: { settings: Settings; total: number }) {
  const { counters, active, completed, missed } = settings
  const open = counters.filter(c => c.is_open).length
  const cards = [
    ['Tokens today', total],
    ['Waiting', active.filter(t => t.status === 'waiting').length],
    ['Being served', active.filter(t => t.status === 'serving').length],
    ['Served today', completed],
    ['No-shows today', missed],
    ['Counters', open + ' open · ' + (counters.length - open) + ' closed'],
  ]
  return <section className="overview" aria-label="Live overview">
    {cards.map(([name, value]) => <div key={name}><p>{name}</p><strong>{value}</strong></div>)}
  </section>
}

function Day({ date, demo, settings }: Selection & { settings: Settings }) {
  const load = useCallback(() => readReport({ date, demo }), [date, demo])
  const { data, failed, retry } = useLiveData(load)
  if (failed) return <p className="problem" role="alert">Couldn’t load report. <button onClick={retry}>Retry</button></p>
  if (!data) return <p role="status">Loading report…</p>
  const { rows, services } = data
  const stats = summarise(rows)
  const mode = demo ? 'Demo' : 'Real'
  const live = !demo && date === settings.today
  const cards = [
    ...(live ? [] : [['Tokens issued', stats.total]]),
    ['Average wait', stats.wait === null ? '—' : stats.wait.toFixed(2) + ' min'],
    ['Average service time', stats.duration === null ? '—' : stats.duration.toFixed(2) + ' min'],
    ['No-show rate', stats.noShow === null ? '—' : stats.noShow.toFixed(1) + '%'],
  ]
  return <>
    {live && <Overview settings={settings} total={stats.total} />}
    <div className="report-caption">
      <p>{mode} data · {date} · {stats.completed} completed · {stats.missed} no-shows</p>
      <button className="secondary" disabled={!rows.length} onClick={() =>
        download(reportCsv(rows, services, { date, demo }), 'queue-' + mode.toLowerCase() + '-' + date + '.csv')
      }>Export CSV</button>
    </div>
    <div className={live ? 'metrics today' : 'metrics'}>
      {cards.map(([title, value]) => <article key={title}><p>{title}</p><strong>{value}</strong></article>)}
    </div>
    <p className="metric-note">Wait runs from arrival to service start. Both averages use completed visits.
      The no-show rate is missed visits divided by completed and missed visits combined.</p>
    {rows.length ? <ReportCharts rows={rows} services={services} /> :
      <article className="text-center mb-5"><h2>No {mode.toLowerCase()} tokens on this date</h2>
        <p>Choose another date to see charts and export tokens.</p></article>}
    <Theory rows={rows} services={services} date={date} />
  </>
}

export default function Dashboard({ settings }: { settings: Settings }) {
  const [demo, setDemo] = useState(false)
  const [realDate, setRealDate] = useState<string>()
  const [demoDate, setDemoDate] = useState<string>()
  const date = demo ? demoDate ?? settings.latestDemo ?? settings.today : realDate ?? settings.today

  return <div className="reports">
    <div className={'report-controls ' + (demo ? 'demo-mode' : '')}>
      <label>Date (IST)<input type="date" max={indiaDate()} value={date}
        onChange={e => (demo ? setDemoDate : setRealDate)(e.target.value)} /></label>
      <button role="switch" aria-checked={demo} onClick={() => setDemo(!demo)}>
        <span aria-hidden="true" />Demo data
      </button>
    </div>
    {/* Remount on filter changes so the previous chart and CSV cannot linger. */}
    {date && date <= indiaDate() ? <Day settings={settings} key={date + demo} date={date} demo={demo} />
      : <p role="alert">Choose today or an earlier date.</p>}
  </div>
}
