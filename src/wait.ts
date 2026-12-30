type Completion = { started_at: string; finished_at: string }

// Progress measures places advanced, not elapsed time. New arrivals join behind us.
export function queueProgress(initialAhead: number, ahead: number) {
  if (ahead === 0) return 100
  if (initialAhead <= ahead) return 0
  return Math.floor(100 * (initialAhead - ahead) / initialAhead)
}

// Input is today's real completions for one service, newest first.
export function averageMinutes(completions: Completion[], fallback: number) {
  const recent = completions.slice(0, 20)
  if (recent.length < 5) return fallback
  const totalMs = recent.reduce((sum, row) =>
    sum + Date.parse(row.finished_at) - Date.parse(row.started_at), 0)
  return totalMs / 60000 / recent.length
}

export function waitRange(position: number, minutes: number, counters: number) {
  if (!counters) return 'Waiting for a counter to open'
  const estimate = position * minutes / counters
  const low = Math.floor(estimate / 5) * 5
  return low + ' to ' + (low + 5) + ' min'
}

export function indiaDate(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(now)
}
