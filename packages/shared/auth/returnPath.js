// Where to go after signing in. Kept free of client-only imports: proxy.js uses it too.

/** /auth/login URL that returns to `path`. ended: explain that the session ran out. */
export function loginPath(path, { ended = false } = {}) {
  const params = new URLSearchParams({ callbackUrl: path })
  if (ended) params.set('ended', '1')
  return `/auth/login?${params}`
}

/** A same-site URL from a callbackUrl. Anything else (other sites, javascript:) → the dashboard. */
export function safeReturnUrl(raw, origin) {
  try {
    const url = new URL(raw, origin)
    if (url.origin === origin && !url.pathname.startsWith('/auth/') && !url.pathname.startsWith('/api/')) {
      return url.href     // absolute: a bare path like "//evil.com" would leave the site
    }
  } catch {
    // missing or malformed
  }
  return '/dashboard'
}
