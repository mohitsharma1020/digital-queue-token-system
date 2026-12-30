import { db, type Ticket } from './queue'
import { indiaDate } from './wait'

export function tokenLabel(prefix: string, number: number) {
  return prefix + '-' + String(number).padStart(3, '0')
}

export async function readCounter(userId: string) {
  const { data: assignment } = await db!.from('staff').select('role,counter_id')
    .eq('user_id', userId).maybeSingle().throwOnError()
  if (assignment?.role !== 'staff' || !assignment.counter_id) return null

  const { data: counter } = await db!.from('counters').select('id,name,is_open,service_id')
    .eq('id', assignment.counter_id).single().throwOnError()

  const tokens = () => db!.from('tokens').select('*')
    .eq('service_id', counter.service_id).eq('is_demo', false)
  const today = indiaDate()
  // Count completions by finish time, including visitors who joined yesterday.
  const midnight = Date.parse(today + 'T00:00:00+05:30')
  const [service, current, waiting, missed, served] = await Promise.all([
    db!.from('services').select('name,prefix,is_open')
      .eq('id', counter.service_id).single().throwOnError(),
    tokens().eq('counter_id', counter.id).in('status', ['called','serving'])
      .maybeSingle<Ticket & { started_at: string | null }>().throwOnError(),
    db!.from('tokens').select('id', { count: 'exact', head: true })
      .eq('service_id', counter.service_id).eq('is_demo', false).eq('status', 'waiting').throwOnError(),
    tokens().eq('queue_date', today).eq('status', 'no_show')
      .order('called_at', { ascending: false }).returns<Ticket[]>().throwOnError(),
    db!.from('tokens').select('id', { count: 'exact', head: true })
      .eq('counter_id', counter.id).eq('is_demo', false).eq('status', 'completed')
      .gte('finished_at', new Date(midnight).toISOString())
      .lt('finished_at', new Date(midnight + 86400000).toISOString()).throwOnError(),
  ])
  return { counter, service: service.data, current: current.data,
    waiting: waiting.count ?? 0, missed: missed.data, served: served.count ?? 0 }
}

export type Desk = NonNullable<Awaited<ReturnType<typeof readCounter>>>
export type Action = 'next' | 'again' | 'start' | 'complete' | 'no_show' | 'recall' | 'toggle' | 'issue'

export async function runAction(desk: Desk, action: Action, tokenId?: string) {
  const client = db!
  switch (action) {
    case 'next': {
      const { data } = await client.rpc('call_next').throwOnError()
      return data?.id ? '' : 'No one is waiting.'
    }
    case 'toggle':
      await client.rpc('set_counter_open', { p_open: !desk.counter.is_open }).throwOnError()
      return ''
    case 'issue': {
      // Only assigned staff may issue a walk-in ticket without a device.
      const { data } = await client.rpc('issue_token', {
        p_service: desk.counter.service_id, p_device: null,
      }).single<{ number: number }>().throwOnError()
      return 'Issued ' + tokenLabel(desk.service.prefix, data.number)
    }
    default:
      await client.rpc('token_action', {
        p_token: tokenId ?? desk.current?.id, p_action: action,
      }).throwOnError()
      return action === 'again' ? 'Called again.' : ''
  }
}
