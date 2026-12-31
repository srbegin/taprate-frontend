import { signOut } from 'next-auth/react'
import { loadSession } from './session'

/**
 * Sign out on request: blacklist the refresh token on the server, then clear the
 * session here. The blacklist call is best-effort. Clearing the session isn't:
 * if that fails the person is still signed in, so say so.
 */
export async function logout() {
  try {
    const session = await loadSession()
    if (session?.refresh) {
      await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/logout/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session.access ? { Authorization: `Bearer ${session.access}` } : {}),
        },
        body: JSON.stringify({ refresh: session.refresh }),
      })
    }
  } catch {
    // Best-effort — always proceed to local sign-out
  }

  try {
    await signOut({ callbackUrl: '/auth/login' })
  } catch {
    window.alert('You’re still signed in: we couldn’t reach the server. Check your connection and sign out again.')
  }
}
