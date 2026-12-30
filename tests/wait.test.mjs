import { test } from 'node:test'
import assert from 'node:assert/strict'
import { averageMinutes, waitRange, indiaDate, queueProgress } from '../src/wait.ts'

test('progress tracks places advanced and reaches 100 only at the front', () => {
  assert.equal(queueProgress(0, 0), 100)
  assert.equal(queueProgress(4, 4), 0)
  assert.equal(queueProgress(4, 1), 75)
  assert.equal(queueProgress(4, 0), 100)
  assert.equal(queueProgress(1000, 1), 99)
})

const sample = { started_at: '2026-12-28T10:00:00Z', finished_at: '2026-12-28T10:03:30Z' }
test('use the default until five completions', () => {
  assert.equal(averageMinutes([], 6), 6)
  assert.equal(averageMinutes(Array(4).fill(sample), 6), 6)
  assert.equal(averageMinutes(Array(5).fill(sample), 6), 3.5)
})
test('ignore the 21st completion', () => {
  const long = { ...sample, finished_at: '2026-12-28T10:13:30Z' }
  assert.equal(averageMinutes([long, ...Array(19).fill(sample), long], 6), 4)
})
test('position starts at one and estimates are ranges', () => {
  assert.equal(waitRange(1, 4, 1), '0 to 5 min')
  assert.equal(waitRange(5, 4, 2), '10 to 15 min')
  assert.equal(waitRange(6, 4, 2), '10 to 15 min')
  assert.equal(waitRange(1, 4, 0), 'Waiting for a counter to open')
})
test('date rolls over at midnight in India', () => {
  assert.equal(indiaDate(new Date('2026-12-28T18:29:59Z')), '2026-12-28')
  assert.equal(indiaDate(new Date('2026-12-28T18:30:00Z')), '2026-12-29')
})
