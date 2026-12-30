import { createClient } from 'npm:@supabase/supabase-js@2.121.0'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
}

function reply(status: number, message: string) {
  return Response.json({ message }, { status, headers })
}

// The function validates the user's bearer token itself, including modern signing keys.
Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers })
  if (request.method !== 'POST') return reply(405, 'POST required.')
  const auth = request.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return reply(401, 'Sign in again.')

  const url = Deno.env.get('SUPABASE_URL')!
  const publicKey = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}').default
    ?? Deno.env.get('SUPABASE_ANON_KEY')!
  const caller = createClient(url, publicKey, { global: { headers: { Authorization: auth } } })
  const { data: { user } } = await caller.auth.getUser(auth.slice(7))
  if (!user) return reply(401, 'Sign in again.')
  const { data: profile } = await caller.from('staff').select('role').eq('user_id', user.id).maybeSingle()
  if (profile?.role !== 'admin') return reply(403, 'Admin access required.')

  const body = await request.json().catch(() => null)
  // Only the server can manage Auth users. The admin stays signed in.
  const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default
    ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const server = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
  if (body?.action === 'delete') {
    if (body.confirmed !== true || typeof body.userId !== 'string' || body.userId === user.id)
      return reply(400, 'Confirm a staff account before deleting.')
    const { data: target } = await caller.from('staff').select('user_id,counter_id')
      .eq('user_id', body.userId).eq('role', 'staff').maybeSingle()
    if (!target) return reply(403, 'Only staff accounts can be deleted.')
    const { data: account } = await server.auth.admin.getUserById(target.user_id)
    if (!account?.user?.email || account.user.email !== body.email || target.counter_id !== body.counterId)
      return reply(409, 'Account details changed. Refresh and review the account again.')
    // Foreign keys remove the assignment and Vault entry. Tokens reference the desk.
    const result = await server.auth.admin.deleteUser(target.user_id)
    if (result.error) return reply(409, 'Could not delete this account. Refresh and try again.')
    return reply(200, 'Staff account deleted.')
  }
  if (typeof body?.password !== 'string' || body.password.length < 8)
    return reply(400, 'Use at least 8 characters for the password.')
  async function savePassword(userId: string, message: string, status: number) {
    const saved = await caller.rpc('staff_password', { p_user: userId, p_password: body.password })
    if (saved.error) return reply(409, 'Login updated but the password could not be saved for display. Reset it to try again.')
    return reply(status, message)
  }
  if (body.action === 'reset') {
    // Never let this endpoint change another administrator's password.
    const { data: target } = await caller.from('staff').select('user_id')
      .eq('user_id', body.userId).eq('role', 'staff').maybeSingle()
    if (!target) return reply(403, 'Select a staff account.')
    const result = await server.auth.admin.updateUserById(target.user_id, { password: body.password })
    if (result.error) return reply(400, 'Could not reset the password. Try a different password.')
    return savePassword(target.user_id, 'Password changed.', 200)
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!/^\S+@\S+\.\S+$/.test(email)) return reply(400, 'Enter a valid email.')
  if (typeof body.counter !== 'string') return reply(400, 'Choose a counter.')
  const { data: desk } = await caller.from('counters').select('id').eq('id', body.counter).maybeSingle()
  if (!desk) return reply(400, 'Choose an existing counter.')
  const { data, error } = await server.auth.admin.createUser({
    email, password: body.password, email_confirm: true,
  })
  if (error || !data.user) {
    if (error?.code === 'email_exists' || error?.status === 422 && error.message.includes('registered'))
      return reply(409, 'That email already has an account. Edit its assignment instead.')
    return reply(400, 'Could not create the account. Check the email and password.')
  }

  // Reuse the admin-only RPC. It grants only the staff role, never admin.
  const assigned = await caller.rpc('assign_staff', { p_user: data.user.id, p_counter: desk.id })
  if (assigned.error) {
    // Keep the account unassigned so the admin can retry without another password.
    return reply(409, 'Account created. Close this form and edit its counter assignment.')
  }
  return savePassword(data.user.id, 'Staff account created.', 201)
})

