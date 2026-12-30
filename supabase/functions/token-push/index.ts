import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import webpush from 'npm:web-push@3.6.7'

const key = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default
  ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const server = createClient(Deno.env.get('SUPABASE_URL')!, key, {
  auth: { persistSession: false, autoRefreshToken: false },
})

function reply(status: number, body = {}) {
  return Response.json(body, { status, headers: {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  } })
}

// Browser subscriptions are untrusted. Only contact push providers, never follow redirects.
function allowed(endpoint: string) {
  const url = new URL(endpoint)
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return false
  return ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com',
    'push.services.mozilla.com'].includes(url.hostname) ||
    url.hostname.endsWith('.notify.windows.com') || url.hostname.endsWith('.push.apple.com')
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return reply(200)
  try {
    if (req.method === 'GET') {
      let { data } = await server.rpc('push_keys', { p_initial: null }).throwOnError()
      if (!data) {
        const initial = webpush.generateVAPIDKeys()
        data = (await server.rpc('push_keys', { p_initial: initial }).throwOnError()).data
      }
      return reply(200, { publicKey: data.publicKey })
    }
    if (req.method !== 'POST') return reply(405)
    const body = await req.json().catch(() => null)
    if (!/^[0-9a-f-]{36}$/.test(body?.job)) return reply(403)
    // Only the database chooses the destination and message.
    const { data } = await server.rpc('claim_push', { p_job: body.job }).throwOnError()
    if (!data) return reply(403)
    const { subscription, ...message } = data
    if (!allowed(subscription.endpoint)) return reply(400)
    const { data: keys } = await server.rpc('push_keys', { p_initial: null }).throwOnError()
    const push = webpush.generateRequestDetails(subscription, JSON.stringify(message), {
      vapidDetails: { ...keys, subject: 'https://myqueuetoken.web.app/' },
      TTL: 60, urgency: 'high',
    })
    const sent = await fetch(push.endpoint, {
      method: 'POST', headers: push.headers, body: push.body, redirect: 'error',
    })
    return reply(sent.ok ? 200 : 502, { providerStatus: sent.status })
  } catch {
    return reply(500)
  }
})
