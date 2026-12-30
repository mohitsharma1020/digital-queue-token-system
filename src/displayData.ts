import { db } from './queue'
import { indiaDate } from './wait'

export type Call = {
  id: string
  number: number
  status: 'called' | 'serving' | 'completed' | 'no_show'
  called_at: string
  services: { name: string; prefix: string }
  counters: { name: string }
}

export async function readDisplay() {
  const calls = () => db!.from('tokens')
    .select('id,number,status,called_at,services(name,prefix),counters(name)')
    .eq('is_demo', false).not('called_at', 'is', null)
    .order('called_at', { ascending: false })

  // Include active counters across midnight, but reset the history at midnight IST.
  const [active, recent] = await Promise.all([
    calls().in('status', ['called','serving']).returns<Call[]>().throwOnError(),
    calls().gte('called_at', indiaDate() + 'T00:00:00+05:30').limit(5).returns<Call[]>().throwOnError(),
  ])
  return { active: active.data, recent: recent.data }
}

export function announcement(call: Call) {
  // Separate digits so speech engines read leading zeroes.
  const prefix = call.services.prefix.split('').join(' ')
  const digits = String(call.number).padStart(3, '0').split('').join(' ')
  return 'Token ' + prefix + ', ' + digits + '. Please go to ' + call.counters.name + '.'
}
