import { test } from 'node:test'
import assert from 'node:assert/strict'
import { erlangC } from '../src/erlang.ts'
import { sample, summarise, hourlyCounts, matches, reportCsv } from '../src/report.ts'

test('M/M/1 with 6 arrivals and 12 completions per hour', () => {
  assert.deepEqual(erlangC(6, 12, 1), { rho: 0.5, wait: 5 })
})
test('M/M/2 has delay probability 1/3 when offered load is one', () => {
  const model = erlangC(10, 10, 2)
  assert.ok(Math.abs(model.wait - 2) < 1e-10)
  assert.ok(erlangC(10, 10, 3).wait < model.wait)
})
test('unstable, zero and invalid rates', () => {
  assert.equal(erlangC(20, 10, 2).wait, null)
  assert.equal(erlangC(21, 10, 2).wait, null)
  assert.equal(erlangC(0, 10, 1).wait, 0)
  assert.equal(erlangC(10, 0, 2), null)
  assert.equal(erlangC(10, 10, 0), null)
})

const date = '2026-01-02'
const row = {
  queue_date: date, is_demo: true, service_id: 'f', counter_id: 'desk', status: 'completed', number: 1,
  created_at: '2026-01-02T03:35:00Z', started_at: '2026-01-02T03:37:00Z',
  called_at: '2026-01-02T03:36:00Z', finished_at: '2026-01-02T03:42:00Z',
}
test('only completed visits contribute to averages and only resolved visits to no-show rate', () => {
  const rows = [row, ...['waiting','cancelled','no_show'].map(status => ({...row,status}))]
  assert.deepEqual(summarise(rows), { total: 4, completed: 1, wait: 2, duration: 5,
    missed: 1, resolved: 2, noShow: 50 })
  assert.equal(summarise([]).wait, null)
  assert.equal(summarise([]).noShow, null)
  assert.equal(hourlyCounts(rows)[9].tokens, 4)
})
test('sample only a complete IST hour with at least five completed visits', () => {
  const now = Date.parse('2026-01-02T04:30:00Z')
  const rows = Array(4).fill(row)
  assert.equal(sample(rows, 'f', 9, date, now).mu, null)
  rows.push({...row,counter_id:'desk2'}, {...row,service_id:'c'})
  assert.equal(sample(rows, 'f', 9, date, now-1).mu, null)
  const result = sample(rows, 'f', 9, date, now)
  assert.equal(result.mu, 12)
  assert.equal(result.lambda, 5)
  assert.equal(result.c, 2)
  assert.equal(sample(rows, 'f', 8, date, now).mu, null)
})
test('date and dataset are isolated in charts, totals and CSV', () => {
  const rows = [row, {...row,is_demo:false,number:2}, {...row,queue_date:'2026-01-01',number:3}]
  for (const demo of [true,false]) {
    const selected = rows.filter(t => matches(t, {date,demo}))
    assert.equal(summarise(selected).total, 1)
    assert.equal(hourlyCounts(selected)[9].tokens, 1)
    const csv = reportCsv(rows, [{id:'f',name:'=Fees, "A"',prefix:'F'}], {date,demo})
    assert.equal(csv.split('\r\n').length, 2)
    assert.ok(csv.includes(demo ? 'F-001' : 'F-002'))
    assert.ok(csv.includes(`"'=Fees, ""A"""`))
    assert.ok(!csv.includes('F-003'))
  }
})
