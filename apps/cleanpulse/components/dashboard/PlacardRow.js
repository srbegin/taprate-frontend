'use client'

// One placard on a restroom card: what it covers and asks, whether it's being used, a
// test run, and what to do when it goes missing or gets damaged. Changing it is in
// RestroomEditor.

import { useState } from 'react'
import { stepsLabel } from '@/components/placards/position'
import { timeAgo } from './format'

const LINK  = 'py-1 text-sm text-stone-600 underline underline-offset-2 decoration-stone-300 hover:text-stone-900 hover:decoration-stone-500 transition-colors disabled:opacity-50'
const SMALL = 'rounded-lg border border-stone-300 bg-white hover:border-stone-400 px-3 py-1.5 text-sm text-stone-700 transition-colors disabled:opacity-50'

function problemText(p) {
  const sent = p.replacement_sent_at
  if (p.problem === 'missing') {
    return sent ? `Missing. A new one was sent ${timeAgo(sent)}: scan it to set it up here.`
      : `Reported missing ${timeAgo(p.problem_at)}. It no longer works. We’ll email you about sending a new one.`
  }
  if (p.problem === 'damaged') {
    return sent ? `Damaged. A new one was sent ${timeAgo(sent)}: scan it to set it up here.`
      : `Reported damaged ${timeAgo(p.problem_at)}. It works until its replacement is set up. We’ll email you about sending one.`
  }
  return 'Taken out of service by Cleanpulse.'
}

function Facts({ rows }) {
  return (
    <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {rows.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-stone-500">{term}</dt>
          <dd className="min-w-0 text-stone-900">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** `linkTo`: for a placard with no restroom, the ones it can be put in. */
export default function PlacardRow({ placard, linkTo, onMove, onTest, onReport, onRestore }) {
  const [reporting, setReporting] = useState(false)      // "what happened?" is open
  const [busy, setBusy]           = useState(false)
  const [error, setError]         = useState('')

  const retired = !!placard.retired_at
  const used    = placard.last_used_at && timeAgo(placard.last_used_at)

  const run = async (fn) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      setReporting(false)
    } catch (err) {
      setError(err?.response?.data?.detail || 'Couldn’t save that. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="py-3 text-sm">
      <p className={`font-medium ${placard.position || !placard.location ? 'text-stone-900' : 'text-amber-800'}`}>
        {placard.position || (placard.location ? 'Placement not set' : 'Placard')}
      </p>
      <Facts rows={[
        ['Code', <span key="code" className="font-mono tracking-wide">{placard.short_code}</span>],
        ...(retired ? [] : [
          ['Asks for', stepsLabel(placard)],
          ['Works by', placard.has_nfc ? 'QR scan or tap' : 'QR scan'],
          ['Last used', used || 'Not yet'],
        ]),
      ]} />

      {(retired || placard.problem) && (
        <div data-card-control className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-950">
          <p>{problemText(placard)}</p>
          {placard.problem === 'missing' && placard.last_used_at > placard.retired_at && (
            <p className="mt-1 font-medium">Someone scanned or tapped it {used}.</p>
          )}
          {placard.problem && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button disabled={busy} onClick={() => run(() => onRestore(placard))} className={SMALL}>
                {placard.problem === 'missing' ? 'Found it: put it back' : 'It’s fine after all'}
              </button>
              {!retired && (
                <button disabled={busy} onClick={() => run(() => onReport(placard, 'missing'))} className={SMALL}>
                  Now it’s missing
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {!retired && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
          {placard.location && (
            <button disabled={busy} onClick={() => run(() => onTest(placard))} aria-label={`Test ${placard.short_code}`} className={LINK}>
              Test
            </button>
          )}
          {!placard.problem && (
            <button onClick={() => setReporting(!reporting)} aria-expanded={reporting} className={LINK}>
              Missing or damaged?
            </button>
          )}
          {linkTo?.length > 0 && (
            <select aria-label={`Link ${placard.short_code} to a restroom`} value="" disabled={busy}
              onChange={e => run(() => onMove(placard, e.target.value))}
              className="ml-auto rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm text-stone-700 disabled:opacity-50">
              <option value="" disabled>Link to…</option>
              {linkTo.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          )}
        </div>
      )}

      {reporting && (
        <div data-card-control className="mt-2 cursor-default rounded-lg border border-stone-200 bg-stone-50 p-3">
          <p className="font-medium text-stone-900">What happened to {placard.position ? `the ${placard.position} placard` : placard.short_code}?</p>
          <div className="mt-2 grid gap-2">
            <button disabled={busy} onClick={() => run(() => onReport(placard, 'missing'))} className={`${SMALL} text-left`}>
              <span className="block font-medium text-stone-900">It’s missing</span>
              <span className="block text-xs text-stone-600">{placard.short_code} stops working now, so nobody else can use it.</span>
            </button>
            <button disabled={busy} onClick={() => run(() => onReport(placard, 'damaged'))} className={`${SMALL} text-left`}>
              <span className="block font-medium text-stone-900">It’s damaged</span>
              <span className="block text-xs text-stone-600">It keeps working until the new one is set up.</span>
            </button>
          </div>
          <p className="mt-2 text-xs text-stone-600">Either way, we’ll email you about sending a new one.</p>
          <button type="button" onClick={() => setReporting(false)} className="mt-2 text-sm text-stone-500 hover:text-stone-900">Cancel</button>
        </div>
      )}

      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </li>
  )
}
