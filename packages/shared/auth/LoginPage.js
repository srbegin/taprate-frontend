'use client'
import { useEffect, useState } from 'react'
import { getProviders, signIn } from 'next-auth/react'
import Link from 'next/link'
import brand from '../brand'
import Wordmark from '../ui/Wordmark'
import U from '../ui/theme'
import { safeReturnUrl } from './returnPath'
import { CONNECTION_MESSAGE } from './session'

const ERRORS = {
  throttled:   'Too many sign-in attempts. Wait a minute, then try again.',
  unavailable: 'We couldn’t sign you in right now. Try again in a moment.',
}

export default function LoginPage() {
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [ended, setEnded] = useState(false)

  useEffect(() => {
    // Read after mount: the page is prerendered without a query string
    queueMicrotask(() => setEnded(new URLSearchParams(window.location.search).has('ended')))
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    let problem = CONNECTION_MESSAGE
    try {
      // Offline, signIn() would navigate away to an error page; this check fails first
      if (await getProviders()) {
        const result = await signIn('credentials', {
          email: form.email,
          password: form.password,
          redirect: false,
        })
        problem = result?.error ? ERRORS[result.code] || 'Invalid email or password.' : ''
      }
    } catch {
      // network error — keep the connection message
    }
    if (problem) {
      setError(problem)
      setLoading(false)
      return
    }
    const params = new URLSearchParams(window.location.search)
    window.location.href = safeReturnUrl(params.get('callbackUrl') || '/dashboard', window.location.origin)
  }

  return (
    <div className={`min-h-screen flex items-center justify-center ${U.page} px-4`}>
      <div className="w-full max-w-sm">

        {/* Logo / wordmark */}
        <div className="mb-8 text-center">
          <Wordmark />
        </div>

        <div className={`${U.card} rounded-2xl p-8`}>
          <h1 className={`text-lg font-semibold ${U.title} mb-1`}>Welcome back</h1>
          <p className={`text-sm ${U.sub} mb-6`}>
            {ended ? 'Your session ended. Sign in to pick up where you left off.' : 'Sign in to your account'}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className={`block text-xs font-medium ${U.label} mb-1.5`}>Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={`w-full rounded-lg ${U.input} px-3 py-2.5 text-sm ${U.inputText} outline-none focus:border-brand-ring focus:ring-1 focus:ring-brand-ring transition-colors`}
                placeholder="you@company.com"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className={`block text-xs font-medium ${U.label}`}>Password</label>
                <Link
                  href="/auth/forgot-password"
                  className="text-xs text-brand-soft hover:text-brand-softer transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
              <input
                type="password"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className={`w-full rounded-lg ${U.input} px-3 py-2.5 text-sm ${U.inputText} outline-none focus:border-brand-ring focus:ring-1 focus:ring-brand-ring transition-colors`}
                placeholder="••••••••"
              />
            </div>

            {error && (
              <p className={`text-xs ${U.error} rounded-lg px-3 py-2`}>
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-brand hover:bg-brand-hover text-white rounded-lg py-2.5 text-sm font-medium transition-colors disabled:opacity-50 mt-2"
            >
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>

        <p className={`mt-4 text-center text-xs ${U.footer}`}>
          No account?{' '}
          <Link href="/auth/signup" className="text-brand-soft hover:text-brand-softer transition-colors">
            Sign up
          </Link>
        </p>
        {brand.hasLegalPages && (
          <div className={`text-xs ${U.legal} text-center mt-6 flex justify-center gap-4`}>
            <a href="/terms" className={`${U.legalHover}`}>Terms</a>
            <a href="/privacy" className={`${U.legalHover}`}>Privacy</a>
          </div>
        )}

      </div>
    </div>
  )
}