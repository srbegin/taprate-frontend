'use client'

import { useState } from 'react'
import Link from 'next/link'
import Shell from '@/components/Shell'
import { timeAgo } from '@/components/dashboard/format'

const BUTTON    = 'w-full rounded-lg px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-50'
const PRIMARY   = `${BUTTON} bg-brand hover:bg-brand-hover text-white`
const SECONDARY = `${BUTTON} border border-stone-300 bg-white text-stone-800 hover:border-stone-400`

const Restrooms = () => (
  <Link href="/dashboard/restrooms" className="text-brand-soft underline underline-offset-2 hover:text-brand-softer">Restrooms</Link>
)

function Message({ eyebrow, title, children }) {
  return (
    <Shell eyebrow={eyebrow}>
      <h1 className="text-lg font-semibold text-stone-900" role="status">{title}</h1>
      <p className="mt-1 text-sm text-stone-600 leading-relaxed">{children}</p>
    </Shell>
  )
}

export default function StillUpCheck({ token, placard, suggested }) {
  const [result, setResult] = useState(placard?.retired ? 'gone' : null)   // null | yes | gone
  const [busy, setBusy]     = useState(false)
  const [error, setError]   = useState('')

  if (!placard) {
    return (
      <Message title="This link didn’t open">
        It may have expired, or the placard has been replaced. You can check your placards in <Restrooms />.
      </Message>
    )
  }

  const eyebrow = `Placard ${placard.short_code}`
  const where   = [placard.location, placard.position].filter(Boolean).join(', ')

  if (result === 'yes') {
    return (
      <Message eyebrow={eyebrow} title="Thanks, good to know">
        Nothing changes. We’ll ask once more in 30 days if it still hasn’t been used.
      </Message>
    )
  }
  if (result === 'gone') {
    return (
      <Message eyebrow={eyebrow} title="It’s out of service">
        {placard.short_code} no longer works, so nobody else can use it. We’ll email you about sending a new one.
        {' '}If it turns up, put it back from <Restrooms />.
      </Message>
    )
  }

  const answer = async (value) => {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/placards/check/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, answer: value }),
      })
      if (res.ok) return setResult(value)
      const data = await res.json().catch(() => ({}))
      setError(data.detail || 'That didn’t go through. Try again.')
    } catch {
      setError('Connection problem. Check your signal and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell eyebrow={eyebrow}>
      <h1 className="text-lg font-semibold text-stone-900">Is the placard in {where} still up?</h1>
      <p className="mt-1 text-sm text-stone-600 leading-relaxed">
        {placard.last_used_at && `It was last scanned or tapped ${timeAgo(placard.last_used_at)}. `}
        If it’s gone, it stops working right away and we’ll email you about sending a new one.
      </p>
      <div className="mt-6 space-y-2">
        <button onClick={() => answer('yes')} disabled={busy} className={suggested === 'yes' ? PRIMARY : SECONDARY}>Yes, it’s up</button>
        <button onClick={() => answer('gone')} disabled={busy} className={suggested === 'gone' ? PRIMARY : SECONDARY}>It’s gone</button>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </Shell>
  )
}
