import { db } from './queue'
import { matches, type Names, type ReportRow, type Selection } from './report'

export async function readReport(filter: Selection) {
  const { data: all } = await db!.from('services').select('id,name,prefix,archived')
    .order('name').returns<(Names & { archived: boolean })[]>().throwOnError()
  const rows: ReportRow[] = []
  // A busy day can exceed the Supabase response limit. Read it in stable pages.
  const size = 500
  for (let offset = 0; ; offset += size) {
    const { data } = await db!.from('tokens')
      .select('queue_date,is_demo,service_id,counter_id,number,status,created_at,called_at,started_at,finished_at')
      .eq('queue_date', filter.date).eq('is_demo', filter.demo)
      .order('created_at').order('id').range(offset, offset + size - 1)
      .returns<ReportRow[]>().throwOnError()
    rows.push(...data.filter(row => matches(row, filter)))
    if (data.length < size) break
  }
  const used = new Set(rows.map(row => row.service_id))
  const services = all.filter(s => !s.archived || used.has(s.id))
  return { services, rows }
}
