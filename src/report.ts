export type ReportRow = {
  queue_date: string
  is_demo: boolean
  service_id: string
  counter_id: string | null
  number: number
  status: string
  created_at: string
  called_at: string | null
  started_at: string | null
  finished_at: string | null
}

export type Selection = { date: string; demo: boolean }
export type Names = { id: string; name: string; prefix: string }

export function matches(row: ReportRow, selection: Selection) {
  return row.is_demo === selection.demo && row.queue_date === selection.date
}

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

export function hourOf(timestamp: string) {
  return Number(clock.format(new Date(timestamp)).slice(0, 2))
}

export function hourLabel(hour: number) {
  return String(hour).padStart(2, '0') + ':00'
}

function minutes(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / 60000
}

export function summarise(rows: ReportRow[]) {
  const done = rows.filter(t => t.status === 'completed')
  const missed = rows.filter(t => t.status === 'no_show').length
  const resolved = done.length + missed
  // Only completed visits have both a full wait and a full service time.
  const wait = done.reduce((sum, t) => sum + minutes(t.created_at, t.started_at!), 0)
  const duration = done.reduce((sum, t) => sum + minutes(t.started_at!, t.finished_at!), 0)
  return {
    total: rows.length, completed: done.length, missed, resolved,
    wait: done.length ? wait / done.length : null,
    duration: done.length ? duration / done.length : null,
    noShow: resolved ? 100 * missed / resolved : null,
  }
}

export function hourlyCounts(rows: ReportRow[]) {
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour: hourLabel(hour), tokens: 0 }))
  for (const row of rows) hours[hourOf(row.created_at)].tokens++
  return hours
}

export function sample(rows: ReportRow[], service: string, hour: number, date: string, now = Date.now()) {
  const arrivals = rows.filter(t => t.service_id === service && hourOf(t.created_at) === hour)
  const counts = summarise(arrivals)
  const c = new Set(arrivals.map(t => t.counter_id).filter(Boolean)).size
  const end = Date.parse(date + 'T' + hourLabel(hour) + ':00+05:30') + 3600000
  const enough = now >= end && counts.completed >= 5 && c > 0 && (counts.duration ?? 0) > 0
  return { ...counts, c, lambda: arrivals.length, mu: enough ? 60 / counts.duration! : null }
}

// Quote fields and prevent spreadsheet programs from interpreting names as formulas.
function cell(value: string | number | null) {
  let text = String(value ?? '')
  if (/^\s*[=+@-]/.test(text)) text = "'" + text
  return '"' + text.replaceAll('"', '""') + '"'
}

export function reportCsv(rows: ReportRow[], services: Names[], filter: Selection) {
  const lines = ['Dataset,Date (IST),Service,Token,Status,Arrival (IST),Last call (ISO),Start (ISO),Finish (ISO),Wait (min),Service (min)']
  for (const row of rows.filter(t => matches(t, filter))) {
    const service = services.find(s => s.id === row.service_id)!
    const done = row.status === 'completed'
    lines.push([
      row.is_demo ? 'Demo' : 'Real', row.queue_date, service.name,
      service.prefix + '-' + String(row.number).padStart(3, '0'), row.status,
      clock.format(new Date(row.created_at)), row.called_at, row.started_at, row.finished_at,
      done ? minutes(row.created_at, row.started_at!).toFixed(2) : null,
      done ? minutes(row.started_at!, row.finished_at!).toFixed(2) : null,
    ].map(cell).join(','))
  }
  return lines.join('\r\n')
}
