/**
 * Client-side session lookups that tell "signed out" apart from "couldn't check".
 *
 * next-auth's own getSession() returns null for both, so one dropped request on
 * a phone looked like being signed out (seen 2026-12-31 while pairing a tag).
 * Don't import getSession or SessionProvider from next-auth/react — use this
 * and auth/AuthProvider. (useSession is fine: AuthProvider feeds it.)
 */
import { signOut } from 'next-auth/react'
import { loginPath } from './returnPath'

export const CONNECTION_MESSAGE = 'Connection problem. Check your signal and try again.'
export const ENDED_MESSAGE      = 'You’ve been signed out. Taking you to sign in…'

/** The session couldn't be checked. Says nothing about whether the person is signed in. */
export class ConnectionError extends Error {
  constructor() {
    super(CONNECTION_MESSAGE)
    this.name = 'ConnectionError'
  }
}

const RETRY_DELAYS = [0, 400, 1200]
const TIMEOUT_MS   = 8000

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** The session, or null when definitely signed out. Throws ConnectionError if it can't tell. */
export async function loadSession() {
  for (const delay of RETRY_DELAYS) {
    if (delay) await pause(delay)
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) })
      if (!res.ok) continue
      const session = await res.json()
      // Our server couldn't reach the API to renew the token — still signed in
      if (session?.error === 'RefreshUnavailable') continue
      return session
    } catch {
      // network error, timeout or a non-JSON error page
    }
  }
  throw new ConnectionError()
}

/** True when this session can make API calls. */
export const isUsable = (session) => !!session?.access && session.error !== 'RefreshAccessTokenError'

let ending = null

/** The session is really over: sign out once, and come back to this page after signing in. */
export function endSession() {
  if (!ending) {
    const here = window.location.pathname + window.location.search
    ending = signOut({ callbackUrl: loginPath(here, { ended: true }) }).catch(() => {})
    ending.then(() => setTimeout(() => { ending = null }, 5000))
  }
  return ending
}
