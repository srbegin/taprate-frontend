'use client'

// Replaces next-auth's SessionProvider, which reports "unauthenticated" whenever
// a session lookup fails. This one keeps the last known session until the server
// says it's gone, and stays "loading" while a first lookup can't get through.
// It feeds next-auth's own context, so useSession() works as usual.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { SessionContext, getCsrfToken } from 'next-auth/react'
import { loadSession } from './session'

const RETRY_MS = 4000

export default function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined)   // undefined = not known yet
  const known   = useRef(false)
  const running = useRef(null)
  const channel = useRef(null)

  const accept = useCallback((next) => {
    known.current = true
    // Same content → same object, so a routine re-check doesn't re-run effects
    setSession(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [])

  const refresh = useCallback(() => {
    running.current ??= loadSession()
      .then(accept, () => {})
      .finally(() => { running.current = null })
    return running.current
  }, [accept])

  useEffect(() => {
    refresh()
    const retry = setInterval(() => { if (!known.current) refresh() }, RETRY_MS)
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', refresh)
    // next-auth's channel: signOut() in any tab posts here
    if (typeof BroadcastChannel !== 'undefined') {
      channel.current = new BroadcastChannel('next-auth')
      channel.current.onmessage = refresh
    }
    return () => {
      clearInterval(retry)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', refresh)
      channel.current?.close()
      channel.current = null
    }
  }, [refresh])

  // Same contract as next-auth's update(): merges `data` in the jwt callback (auth/config.js)
  const update = useCallback(async (data) => {
    try {
      const res = await fetch('/api/auth/session', data === undefined ? undefined : {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csrfToken: await getCsrfToken(), data }),
      })
      const next = res.ok ? await res.json() : null
      if (!next) return null
      accept(next)
      channel.current?.postMessage({ event: 'session', data: { trigger: 'getSession' } })
      return next
    } catch {
      return null
    }
  }, [accept])

  const value = useMemo(() => ({
    data: session,
    status: session === undefined ? 'loading' : session ? 'authenticated' : 'unauthenticated',
    update,
  }), [session, update])

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
