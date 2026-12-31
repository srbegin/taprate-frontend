import { CredentialsSignin } from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import brand from '../brand'

// Each app builds its NextAuth instance from this config (app/auth.js).
// Login and refresh send X-Product so the stored organization (billing,
// location counts) describes this app's product.
const headers = { 'Content-Type': 'application/json', 'X-Product': brand.product }

// 55 min buffer — access token lives 60 min, so we refresh 5 min early
const ACCESS_TOKEN_TTL = 55 * 60 * 1000
const REFRESH_GRACE    = 4 * 60 * 1000   // the old token still works this long past that

// Sign-in failures the login page explains (result.code); anything else = wrong email or password
class LoginThrottled   extends CredentialsSignin { code = 'throttled' }
class LoginUnavailable extends CredentialsSignin { code = 'unavailable' }

// token.error:
//   RefreshAccessTokenError — the API refused the refresh token: the session is over
//   RefreshUnavailable      — the API couldn't be reached: still signed in, try again
// Every success clears it; leaving it in place signed people out after one blip.
async function refreshAccessToken(token) {
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL}/auth/token/refresh/`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ refresh: token.refresh }),
        signal: AbortSignal.timeout(6000),
      }
    )
    if (res.status === 400 || res.status === 401) {
      return { ...token, error: 'RefreshAccessTokenError' }
    }
    if (!res.ok) throw new Error('Refresh failed')
    const data = await res.json()
    return {
      ...token,
      access: data.access,
      accessTokenExpires: Date.now() + ACCESS_TOKEN_TTL,
      // refresh token rotates if your backend sends a new one, otherwise keep existing
      refresh: data.refresh ?? token.refresh,
      error: undefined,
    }
  } catch {
    const stillValid = Date.now() < token.accessTokenExpires + REFRESH_GRACE
    return { ...token, error: stillValid ? undefined : 'RefreshUnavailable' }
  }
}

export const authConfig = {
  providers: [
    Credentials({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials, request) {
        // Sign-ins reach the API from our server, so pass on whose they are:
        // the API limits attempts per person, not for everyone at once.
        const clientIp = request?.headers?.get('x-forwarded-for')?.split(',')[0].trim()
        let res
        try {
          res = await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/auth/login/`,
            {
              method: 'POST',
              headers: { ...headers, ...(clientIp && { 'X-Forwarded-For': clientIp }) },
              body: JSON.stringify({
                email: credentials.email,
                password: credentials.password,
              }),
            }
          )
        } catch {
          throw new LoginUnavailable()
        }
        if (res.status === 429) throw new LoginThrottled()
        if (res.status >= 500) throw new LoginUnavailable()
        if (!res.ok) return null
        try {
          const data = await res.json()
          return {
            id: data.user.id,
            email: data.user.email,
            name: `${data.user.first_name} ${data.user.last_name}`,
            role: data.user.role,
            is_staff: data.user.is_staff,
            organization: data.user.organization,
            access: data.tokens.access,
            refresh: data.tokens.refresh,
          }
        } catch {
          throw new LoginUnavailable()
        }
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user, trigger, session }) {
      // Session update triggered by client-side update() call
      if (trigger === 'update' && session?.organization) {
        token.organization = session.organization
        return token
      }
 
      // First sign-in — store tokens and set expiry
      if (user) {
        return {
          ...token,
          id: user.id,
          role: user.role,
          is_staff: user.is_staff,
          organization: user.organization,
          access: user.access,
          refresh: user.refresh,
          accessTokenExpires: Date.now() + ACCESS_TOKEN_TTL,
        }
      }
 
      // Access token still valid — return as-is
      if (Date.now() < token.accessTokenExpires) {
        return token.error ? { ...token, error: undefined } : token
      }
 
      // Token expired — attempt refresh
      return refreshAccessToken(token)
    },

    async session({ session, token }) {
      session.user.id = token.id
      session.user.role = token.role
      session.user.is_staff = token.is_staff
      session.user.organization = token.organization
      session.access = token.access
      session.refresh = token.refresh
      session.error = token.error // surface RefreshAccessTokenError to client if needed
      return session
    },
  },

  pages: {
    signIn: '/auth/login',
    error: '/auth/login',
  },

  session: { strategy: 'jwt' },
}