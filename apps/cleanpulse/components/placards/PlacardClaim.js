'use client'

// A business scanned/tapped one of its new placards: link it to a room
// (an existing location, or a new one — which gets the default Restroom Check
// survey) and say where in the room it is and what it asks,
// or let it take over from a missing or damaged placard. Then offer a test run.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { signIn, useSession } from 'next-auth/react'
import { useApi } from '@platform/shared/hooks/useApi'
import Shell from '@/components/Shell'
import PlacardOptions from './PlacardOptions'
import { fromOptions, optionsError, placardLabel, sameName, toOptions } from './position'

const SUGGESTIONS = ['Men’s Room', 'Women’s Room', 'Family Restroom', 'All-Gender Restroom', 'Staff Restroom']

export default function PlacardClaim({ placard }) {
  const { status } = useSession()
  const { ready, get, post } = useApi()
  const router = useRouter()

  const [locations, setLocations] = useState(null)
  const [placards, setPlacards]   = useState([])        // the business's others
  const [choice, setChoice]       = useState('new')     // 'new' | location id | 'replace:<placard id>'
  const [options, setOptions]     = useState(() => toOptions())   // place in the room, and what it asks
  const [swap, setSwap]           = useState(false)     // replaces the one already in this place
  const [name, setName]           = useState('')
  const [saving, setSaving]       = useState(false)
  const [error, setError]         = useState('')
  const [done, setDone]           = useState(null)      // { location }
  const [testing, setTesting]     = useState(false)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt]     = useState(0)

  useEffect(() => {
    if (!ready) return
    // Make sure the business has Cleanpulse (starts a trial the first time; no-op after).
    post('/billing/trial/')
      .catch(() => {})
      .then(() => Promise.all([get('/dashboard/locations/'), get('/dashboard/placards/')]))
      .then(([locs, plcs]) => {
        const items  = (locs?.items ?? []).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
        const others = (plcs?.items ?? []).filter(p => p.id !== placard.id && p.location)
        const broken = others.filter(p => p.problem)
        setLocations(items)
        setPlacards(others)
        if (broken.length === 1) setChoice(`replace:${broken[0].id}`)
        else if (items.length) setChoice(items[0].id)
      })
      // Not an empty list: that would invite creating a restroom they already have
      .catch((err) => setLoadError(err?.response?.data?.detail || 'Couldn’t load your restrooms.'))
  }, [ready, attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  const broken   = placards.filter(p => p.problem)
  const occupant = placards.find(p => !p.retired_at && p.location.id === choice && sameName(p.position, fromOptions(options).position))
  const replaces = choice.startsWith('replace:') ? choice.slice(8) : (swap && occupant?.id)

  const claim = async (e) => {
    e.preventDefault()
    setError('')
    if (choice === 'new' && !name.trim()) return setError('Give the room a name.')
    if (!replaces && optionsError(options)) return setError(optionsError(options))
    setSaving(true)
    try {
      const body = replaces ? { replaces }
        : { ...fromOptions(options), ...(choice === 'new' ? { location_name: name.trim() } : { location_id: choice }) }
      const res = await post(`/placards/${placard.id}/claim/`, body)
      setDone(res)
    } catch (err) {
      setError(err?.response?.data?.detail || 'Could not set up this placard.')
    } finally {
      setSaving(false)
    }
  }

  const tryIt = async () => {
    setTesting(true)
    try {
      const res = await post(`/dashboard/locations/${done.location.id}/preview/`, { placard_id: placard.id })
      router.push(`/s/${res.token}`)
    } catch {
      setTesting(false)
    }
  }

  const eyebrow = `Placard ${placard.short_code}`

  if (status === 'loading') {
    return <Shell eyebrow={eyebrow}><p className="text-sm text-stone-500">Loading…</p></Shell>
  }

  if (status === 'unauthenticated') {
    return (
      <Shell eyebrow={eyebrow}>
        <h1 className="text-lg font-semibold text-stone-900">Set up this placard</h1>
        <p className="mt-1 text-sm text-stone-500 leading-relaxed">
          Sign in to link it to your business. It takes a few seconds.
        </p>
        <button
          onClick={() => signIn(undefined, { callbackUrl: `/p/${placard.id}` })}
          className="mt-6 w-full bg-brand hover:bg-brand-hover text-white rounded-lg py-2.5 text-sm font-medium transition-colors"
        >
          Sign in
        </button>
        <p className="mt-4 text-center text-xs text-stone-500">
          New to Cleanpulse?{' '}
          <Link href="/auth/signup" className="text-brand-soft hover:text-brand-softer">Create an account</Link>
          , then scan this placard again.
        </p>
      </Shell>
    )
  }

  if (done) {
    return (
      <Shell eyebrow={eyebrow}>
        <p className="text-2xl">✓</p>
        <h1 className="mt-2 text-lg font-semibold text-stone-900">You’re all set</h1>
        <p className="mt-1 text-sm text-stone-600 leading-relaxed">
          This placard now reports to{' '}
          <span className="text-stone-900">{[done.location.name, done.position].filter(Boolean).join(' · ')}</span>.
          Customers can tap or scan it right away.
          {done.replaced && ` ${done.replaced}, the one it replaces, no longer works.`}
        </p>
        <button
          onClick={tryIt}
          disabled={testing}
          className="mt-6 w-full bg-brand hover:bg-brand-hover text-white rounded-lg py-2.5 text-sm font-medium transition-colors disabled:opacity-50"
        >
          {testing ? 'Opening…' : 'Try it (test — no alerts)'}
        </button>
        <p className="mt-4 text-xs text-stone-500 leading-relaxed text-center">
          More placards? Just scan each one. ·{' '}
          <Link href="/dashboard" className="text-brand-soft hover:text-brand-softer">Dashboard</Link>
        </p>
      </Shell>
    )
  }

  return (
    <Shell eyebrow={eyebrow}>
      <h1 className="text-lg font-semibold text-stone-900">Where is this placard?</h1>
      <p className="mt-1 text-sm text-stone-500">Pick the room, then where in it the placard is.</p>

      {loadError ? (
        <div className="mt-6">
          <p className="text-sm text-red-600">{loadError}</p>
          <button onClick={() => { setLoadError(''); setAttempt(n => n + 1) }}
            className="mt-3 text-sm text-brand-soft hover:text-brand-softer transition-colors">
            Try again
          </button>
        </div>
      ) : locations === null ? (
        <p className="mt-6 text-sm text-stone-500">Loading your restrooms…</p>
      ) : (
        <form onSubmit={claim} className="mt-5 space-y-2.5">
          {broken.map(p => (
            <label key={p.id} className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
              choice === `replace:${p.id}` ? 'border-brand-ring bg-brand-ring/10' : 'border-stone-200 hover:border-stone-400'
            }`}>
              <input type="radio" name="spot" checked={choice === `replace:${p.id}`}
                onChange={() => setChoice(`replace:${p.id}`)} className="mt-0.5 accent-teal-700" />
              <span className="text-sm text-stone-900">
                Replace the {p.problem} one in {p.location.name}
                <span className="block text-xs text-stone-600">
                  {placardLabel(p)}{p.retired_at ? '' : ' · it stops working when you do this'}
                </span>
              </span>
            </label>
          ))}

          {locations.map(loc => (
            <label key={loc.id} className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
              choice === loc.id ? 'border-brand-ring bg-brand-ring/10' : 'border-stone-200 hover:border-stone-400'
            }`}>
              <input type="radio" name="spot" checked={choice === loc.id} onChange={() => setChoice(loc.id)} className="accent-teal-700" />
              <span className="text-sm text-stone-900">{loc.name}</span>
            </label>
          ))}

          <label className={`block rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
            choice === 'new' ? 'border-brand-ring bg-brand-ring/10' : 'border-stone-200 hover:border-stone-400'
          }`}>
            <span className="flex items-center gap-3">
              <input type="radio" name="spot" checked={choice === 'new'} onChange={() => setChoice('new')} className="accent-teal-700" />
              <span className="text-sm text-stone-900">{locations.length ? 'A new room' : 'Name the room'}</span>
            </span>
            {choice === 'new' && (
              <>
                <input
                  type="text"
                  value={name}
                  maxLength={200}
                  autoFocus
                  onChange={e => { setName(e.target.value); setError('') }}
                  placeholder="e.g. Men’s Room"
                  className="mt-2.5 w-full rounded-lg bg-white border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 outline-none focus:border-brand-ring focus:ring-1 focus:ring-brand-ring"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SUGGESTIONS.map(s => (
                    <button key={s} type="button" onClick={() => { setName(s); setError('') }}
                      className="px-2.5 py-1 rounded-full border border-stone-200 text-xs text-stone-600 hover:border-stone-400 hover:text-stone-900 transition-colors">
                      {s}
                    </button>
                  ))}
                </div>
              </>
            )}
          </label>

          {!choice.startsWith('replace:') && (
            <div className="pt-2">
              <PlacardOptions id="new" value={options} onChange={v => { setOptions(v); setSwap(false); setError('') }} />
              {occupant && (
                <label className="mt-3 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-950 cursor-pointer">
                  <input type="checkbox" checked={swap} onChange={e => setSwap(e.target.checked)} className="mt-0.5 accent-teal-700" />
                  <span>
                    {occupant.short_code} is already there. Tick this if the new one replaces it: {occupant.short_code} will
                    stop working. Otherwise both stay in use.
                  </span>
                </label>
              )}
            </div>
          )}

          {error && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
          )}

          <div className="pt-2.5">
            <button
              type="submit"
              disabled={saving}
              className="w-full bg-brand hover:bg-brand-hover text-white rounded-lg py-2.5 text-sm font-medium transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving…' : replaces ? 'Replace it' : 'Link placard'}
            </button>
          </div>
        </form>
      )}
    </Shell>
  )
}
