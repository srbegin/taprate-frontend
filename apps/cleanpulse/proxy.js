import { auth } from '@/auth'
import { NextResponse } from 'next/server'
import { loginPath } from '@platform/shared/auth/returnPath'

export default auth((req) => {
  const isLoggedIn = !!req.auth
  const isDashboard = req.nextUrl.pathname.startsWith('/dashboard')

  if (isDashboard && !isLoggedIn) {
    return NextResponse.redirect(new URL(loginPath(req.nextUrl.pathname + req.nextUrl.search), req.url))
  }
})

export const config = {
  matcher: ['/dashboard/:path*'],
}