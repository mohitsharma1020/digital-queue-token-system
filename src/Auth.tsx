import { useEffect, useState, type FormEvent } from 'react'
import { db } from './queue'
import { Brand } from './Brand'
import type { User } from '@supabase/supabase-js'

export function Login({ admin = false }: { admin?: boolean }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    setPending(true)
    setError('')
    try {
      const { error } = await db!.auth.signInWithPassword({
        email: String(fields.get('email')).trim(), password: String(fields.get('password')),
      })
      if (error) setError(error.code === 'invalid_credentials'
        ? 'Check your email and password.' : 'Sign-in failed. Please try again.')
    } catch {
      setError('Cannot reach Supabase. Check your connection.')
    } finally {
      setPending(false)
    }
  }

  return <article className="login mx-auto max-w-md">
    <Brand />
    <h1>{admin ? 'Admin sign in' : 'Staff sign in'}</h1>
    <p>{admin ? 'Manage services, counters and staff assignments.' : 'Sign in to manage your assigned counter.'}</p>
    <form onSubmit={signIn} className="grid gap-5 mt-6">
      <label>Email<input type="email" name="email" autoComplete="username" required /></label>
      <label>Password<input type="password" name="password" autoComplete="current-password" required /></label>
      {error && <p role="alert" className="problem">{error}</p>}
      <button className="action" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
    </form>
  </article>
}

export function useUser() {
  const [user, setUser] = useState<User | null>()
  useEffect(() => {
    if (!db) return
    const { data } = db.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  return user
}

export function useUserId() {
  const user = useUser()
  return user === undefined ? undefined : user?.id ?? null
}
