import { createClient } from '@supabase/supabase-js'
import { averageMinutes, indiaDate } from './wait'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const db = url && key ? createClient(url, key) : null

export type Ticket = {
  id: string
  service_id: string
  counter_id: string | null
  number: number
  queue_date: string
  called_at: string | null
  status: 'waiting' | 'called' | 'serving' | 'no_show' | 'completed' | 'cancelled'
}
export type Service = { archived: boolean; id: string; name: string; prefix: string; is_open: boolean; default_service_minutes: number }
export type Counter = { id: string; name: string; service_id: string; is_open: boolean }

const storageKey = (service: string) => 'queue.ticket.' + service

export function savedTicket(service: string) {
  const value = localStorage.getItem(storageKey(service))
  return value ? JSON.parse(value) as { token_id: string; secret: string; initialAhead?: number; warned?: boolean } : null
}

// Never overwrite a newer ticket if another tab has just joined.
export function rememberProgress(ticket: Ticket, ahead: number, warned = false) {
  const saved = savedTicket(ticket.service_id)
  if (saved?.token_id !== ticket.id) return
  if (saved.initialAhead !== undefined && (!warned || saved.warned)) return
  saved.initialAhead ??= ahead
  if (warned) saved.warned = true
  localStorage.setItem(storageKey(ticket.service_id), JSON.stringify(saved))
}

export async function join(service: string) {
  const device = localStorage.getItem('queue.device') ?? crypto.randomUUID()
  localStorage.setItem('queue.device', device)
  const { data, error } = await db!.rpc('issue_token', { p_service: service, p_device: device }).single()
  if (error) throw error
  // The secret is returned only once. Never put it in a URL.
  localStorage.setItem(storageKey(service), JSON.stringify(data))
}

export async function leave(ticket: Ticket) {
  const saved = savedTicket(ticket.service_id)
  if (saved?.token_id !== ticket.id) throw Error('Missing ticket')
  const { error } = await db!.rpc('cancel_token', { p_token: ticket.id, p_secret: saved.secret })
  if (error) throw error
}

async function readService(service: Service, counters: Counter[], today: string, personal: boolean) {
  const saved = personal ? savedTicket(service.id) : null
  const real = () => db!.from('tokens').select('id,service_id,counter_id,number,queue_date,called_at,status')
    .eq('is_demo', false).eq('service_id', service.id)
  const [mine, waiting, completed] = await Promise.all([
    saved ? real().eq('id', saved.token_id).maybeSingle<Ticket>().throwOnError() : null,
    db!.from('tokens').select('id', { count: 'exact', head: true }).eq('is_demo', false)
      .eq('service_id', service.id).eq('status', 'waiting').throwOnError(),
    db!.from('tokens').select('started_at,finished_at').eq('is_demo', false)
      .eq('service_id', service.id).eq('queue_date', today).eq('status', 'completed')
      .order('finished_at', { ascending: false }).limit(20).throwOnError(),
  ])
  const ticket = mine?.data
  let ahead = 0
  if (ticket?.status === 'waiting') {
    // Match the database call order, including anyone still waiting from yesterday.
    const result = await db!.from('tokens').select('id', { count: 'exact', head: true })
      .eq('service_id', service.id).eq('is_demo', false).eq('status', 'waiting')
      .or(`queue_date.lt.${ticket.queue_date},and(queue_date.eq.${ticket.queue_date},number.lt.${ticket.number})`)
      .throwOnError()
    ahead = result.count ?? 0
    rememberProgress(ticket, ahead)
  }
  return {
    ...service, ticket, ahead, initialAhead: saved?.initialAhead ?? ahead, waiting: waiting.count ?? 0,
    counter: counters.find(c => c.id === ticket?.counter_id)?.name,
    open: counters.filter(c => c.service_id === service.id && c.is_open).length,
    minutes: averageMinutes(completed.data, service.default_service_minutes),
  }
}

export async function readQueues(personal = true) {
  const [services, counters] = await Promise.all([
    db!.from('services').select('*').returns<Service[]>().throwOnError(),
    db!.from('counters').select('*').returns<Counter[]>().throwOnError(),
  ])
  const today = indiaDate()
  const order = ['F','C','E']
  services.data.sort((a,b) => order.indexOf(a.prefix) - order.indexOf(b.prefix))
  // Keep the visitor's own old tickets readable after an admin removes a service.
  const relevant = services.data.filter(s => !s.archived || (personal && savedTicket(s.id)))
  return Promise.all(relevant.map(s => readService(s, counters.data, today, personal)))
}

export type Queue = Awaited<ReturnType<typeof readService>>

