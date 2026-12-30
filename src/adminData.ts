import { db, type Counter, type Service, type Ticket } from './queue'
import { indiaDate } from './wait'

type Account = { user_id: string; email: string; counter_id: string | null }

async function activeTokens() {
  // Include unfinished queues from earlier days and page past the API row limit.
  const rows: Pick<Ticket, 'service_id' | 'counter_id' | 'status' | 'number'>[] = []
  for (let offset = 0; ; offset += 500) {
    const { data } = await db!.from('tokens').select('service_id,counter_id,status,number')
      .eq('is_demo', false).in('status', ['waiting', 'called', 'serving'])
      .order('id').range(offset, offset + 499).throwOnError()
    rows.push(...data)
    if (data.length < 500) return rows
  }
}

export async function readSettings(userId: string) {
  const client = db!
  const { data: profile } = await client.from('staff').select('role')
    .eq('user_id', userId).maybeSingle().throwOnError()
  if (profile?.role !== 'admin') return null

  const today = indiaDate()
  const finished = (status: string) => client.from('tokens').select('id', { count: 'exact', head: true })
    .eq('is_demo', false).eq('status', status).gte('finished_at', today + 'T00:00:00+05:30').throwOnError()
  const [services, counters, staff, active, completed, missed, latest] = await Promise.all([
    client.from('services').select('*').eq('archived', false).order('name').returns<Service[]>().throwOnError(),
    client.from('counters').select('*').eq('archived', false).order('name').returns<Counter[]>().throwOnError(),
    client.rpc('list_staff_accounts').throwOnError(),
    activeTokens(), finished('completed'), finished('no_show'),
    client.from('tokens').select('queue_date').eq('is_demo', true)
      .order('queue_date', { ascending: false }).limit(1).maybeSingle().throwOnError(),
  ])
  return { services: services.data, counters: counters.data, staff: staff.data as Account[],
    active, today, completed: completed.count ?? 0, missed: missed.count ?? 0,
    latestDemo: latest.data?.queue_date as string | undefined }
}

export type Settings = NonNullable<Awaited<ReturnType<typeof readSettings>>>
export type Editor =
  | { kind: 'create' }
  | { kind: 'reset'; item: Account }
  | { kind: 'delete'; item: Account }
  | { kind: 'archive'; target: 'service' | 'counter'; item: Service | Counter }
  | { kind: 'service'; item?: Service }
  | { kind: 'counter'; item?: Counter }
  | { kind: 'assignment'; item: Account }

export async function saveSettings(editor: Editor, form: FormData) {
  const client = db!
  if (editor.kind === 'archive') {
    await client.rpc('archive_setting', {
      p_kind: editor.target, p_id: editor.item.id, p_name: editor.item.name,
    }).throwOnError()
    return
  }
  if (editor.kind === 'create' || editor.kind === 'reset' || editor.kind === 'delete') {
    const { error } = await client.functions.invoke('create-staff', {
      body: editor.kind === 'delete'
        ? { action: 'delete', confirmed: true, userId: editor.item.user_id,
            email: editor.item.email, counterId: editor.item.counter_id }
        : editor.kind === 'reset'
        ? { action: 'reset', userId: editor.item.user_id, password: form.get('password') }
        : { email: form.get('email'), password: form.get('password'), counter: form.get('counter') },
    })
    if (error) {
      const body = await error.context?.json?.().catch(() => null)
      throw new Error(body?.message || 'Could not confirm the change. Check your connection.')
    }
    return
  }
  if (editor.kind === 'assignment') {
    await client.rpc('assign_staff', {
      p_user: editor.item.user_id, p_counter: form.get('counter') || null,
    }).throwOnError()
    return
  }
  const common = {
    p_id: editor.item?.id ?? null,
    p_name: String(form.get('name')).trim(),
    p_open: form.has('open'),
  }
  if (editor.kind === 'service') {
    await client.rpc('save_service', {
      ...common, p_prefix: form.get('prefix'), p_minutes: Number(form.get('minutes')),
    }).throwOnError()
  } else {
    await client.rpc('save_counter', { ...common, p_service: form.get('service') }).throwOnError()
  }
}
