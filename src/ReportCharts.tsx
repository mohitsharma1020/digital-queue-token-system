import { BarChart, Bar, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { hourlyCounts, type ReportRow, type Names } from './report'

export function ReportCharts({ rows, services }: { rows: ReportRow[]; services: Names[] }) {
  const hours = hourlyCounts(rows)
  const comparison = services.map(s => ({
    name: s.name, tokens: rows.filter(t => t.service_id === s.id).length,
  }))
  return <div className="report-charts">
    <article>
      <h2>Arrivals by hour</h2>
      <p>Tokens issued · IST</p>
      <ResponsiveContainer width="100%" height={245}>
        <BarChart data={hours} margin={{ top: 20, right: 12, bottom: 4, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#dfe5ef" strokeDasharray="4 4" />
          <XAxis dataKey="hour" tickFormatter={v => v.slice(0, 2)} minTickGap={10} />
          <YAxis width={34} allowDecimals={false} />
          <Tooltip cursor={{ fill: '#edf3ff' }} />
          <Bar dataKey="tokens" name="Tokens" fill="#2159db" radius={[4,4,0,0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </article>
    <article>
      <h2>Service comparison</h2>
      <p>Tokens issued per service</p>
      <ResponsiveContainer width="100%" height={Math.max(245, services.length * 64)}>
        <BarChart layout="vertical" data={comparison} margin={{ right: 40, top: 12 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} width={90}
            interval={0} tickFormatter={v => v.length > 14 ? v.slice(0, 12) + '…' : v} />
          <Tooltip cursor={{ fill: '#eff9f9' }} />
          <Bar dataKey="tokens" name="Tokens" fill="#087e80" radius={[0,5,5,0]} maxBarSize={28} isAnimationActive={false}>
            <LabelList dataKey="tokens" position="right" fill="#14233e" />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </article>
  </div>
}
