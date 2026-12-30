import { useState } from 'react'
import { erlangC } from './erlang'
import { hourLabel, sample, type Names, type ReportRow } from './report'

type Props = { rows: ReportRow[]; services: Names[]; date: string }

function Prediction({ lambda, mu, count }: { lambda: number; mu: number; count: number }) {
  const result = erlangC(lambda, mu, count)!
  if (result.wait === null) return <strong className="unstable">Queue is unstable: more counters needed</strong>
  return <strong>{result.wait.toFixed(2)} min</strong>
}

function WhatIf({ lambda, mu, c }: { lambda: number; mu: number; c: number }) {
  const [count, setCount] = useState(c)
  return <div className="scenario">
    <label htmlFor="capacity">What if we change the number of counters?</label>
    <div className="stepper">
      <button className="secondary" aria-label="Remove one counter" disabled={count <= 1}
        onClick={() => setCount(count - 1)}>−</button>
      <output id="capacity">{count}</output>
      <button className="secondary" aria-label="Add one counter" onClick={() => setCount(count + 1)}>+</button>
    </div>
    <div aria-live="polite"><p>Predicted wait</p>
      <Prediction lambda={lambda} mu={mu} count={count} />
    </div>
  </div>
}

export function Theory({ rows, services, date }: Props) {
  const [id, setId] = useState('')
  const [hour, setHour] = useState(9)
  const service = services.find(s => s.id === id) ?? services.find(s => s.prefix === 'F') ?? services[0]
  if (!service) return <article><h2>Queueing theory · M/M/c</h2><p>Not enough data</p></article>

  const group = sample(rows, service.id, hour, date)
  const { lambda, mu, c } = group
  return <article className="theory">
    <div className="theory-head">
      <div><h2>Queueing theory · M/M/c</h2><p>Erlang C model</p></div>
      <div className="choices">
        <label>Service<select value={service.id} onChange={e => setId(e.target.value)}>
          {services.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}
        </select></label>
        <label>Arrival hour (IST)<select value={hour} onChange={e => setHour(Number(e.target.value))}>
          {Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{hourLabel(i)} – {hourLabel(i + 1)}</option>)}
        </select></label>
      </div>
    </div>
    <p className="mt-5">{lambda} arrivals · {group.completed} completed · {c} counters observed</p>
    {mu === null ? <div className="model-empty">
      <strong>Not enough data</strong>
      <p>Select a full hour with at least five completed visits and a positive average service time.</p>
    </div> : <>
      <dl className="rates">
        <div><dt>Arrival rate (λ)</dt><dd>{lambda}/hr</dd></div>
        <div><dt>Service rate per counter (μ)</dt><dd>{mu.toFixed(2)}/hr</dd></div>
        <div><dt>Counters (c)</dt><dd>{c}</dd></div>
        <div><dt>Utilisation (ρ)</dt><dd>{(100 * lambda / (c * mu)).toFixed(1)}%</dd></div>
      </dl>
      <div className="wait-compare">
        <div><p>Predicted average wait</p><Prediction lambda={lambda} mu={mu} count={c} /></div>
        <div><p>Measured average wait</p><strong>{group.wait!.toFixed(2)} min</strong></div>
      </div>
      <WhatIf key={service.id + hour} lambda={lambda} mu={mu} c={c} />
    </>}
    <p className="assumptions">The model assumes random arrivals, exponential service times
      (many short visits and a few long ones) and steady state, meaning rates stay constant over time.
      Each counter works at the same average rate. We estimate c from distinct counters recorded for
      this hour’s arrivals because opening hours aren’t logged.</p>
  </article>
}
