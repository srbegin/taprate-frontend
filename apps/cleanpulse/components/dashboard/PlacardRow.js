'use client'

// One placard on the Restrooms page: whole room or a stall, what it asks, whether
// it's being used, a test run, and what to do when it goes missing or gets damaged.

import { useState } from 'react'
import { Nfc, Pencil, QrCode } from 'lucide-react'
import PlacardOptions from '@/components/placards/PlacardOptions'
import { fromOptions, optionsError, stepsLabel, toOptions } from '@/components/placards/position'
import { timeAgo } from './format'

const LINK  = 'text-xs text-stone-600 underline underline-offset-2 decoration-stone-300 hover:text-stone-900 hover:decoration-stone-500 transition-colors disabled:opacity-50'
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

export default function PlacardRow({ placard, locations, onMove, onEdit, onTest, onReport, onRestore }) {
  const [open, setOpen]         = useState(null)          // null | 'edit' | 'problem'
  const [options, setOptions]   = useState(() => toOptions(placard))
  const [busy, setBusy]         = useState(false)
  const [error, setError]       = useState('')

  const retired = !!placard.retired_at
  const others  = locations.filter(l => l.id !== placard.location?.id)
  const Icon    = placard.has_nfc ? Nfc : QrCode
  const used    = placard.last_used_at && timeAgo(placard.last_used_at)

  const run = async (fn) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      setOpen(null)
    } catch (err) {
      setError(err?.response?.data?.detail || 'Couldn’t save that. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const save = (e) => {
    e.preventDefault()
    if (optionsError(options)) return setError(optionsError(options))
    run(() => onEdit(placard, fromOptions(options)))
  }

  return (
    <li className="py-3 text-sm">
      <div className="flex items-center gap-2">
        <Icon className="w-4 h-4 text-stone-400 shrink-0" aria-hidden />
        {placard.location && (
          <span className="min-w-0 truncate font-medium text-stone-900">{placard.position || 'Whole room'}</span>
        )}
        {/* In service with a restroom, the code sits on the line below: no room for both on a phone */}
        {(!placard.location || retired || placard.problem) && (
          <span className="shrink-0 font-mono tracking-wide text-xs text-stone-500">{placard.short_code}</span>
        )}
        {!retired && (
          <button onClick={() => { setOptions(toOptions(placard)); setError(''); setOpen(open === 'edit' ? null : 'edit') }}
            aria-label={`Change what ${placard.short_code} covers and asks`} aria-expanded={open === 'edit'}
            className="shrink-0 p-1 rounded text-stone-400 hover:text-stone-800">
            <Pencil className="w-3.5 h-3.5" />
          </button>
        )}
        {!retired && others.length > 0 && (
          <select
            aria-label={`Move ${placard.short_code}`}
            value=""
            disabled={busy}
            onChange={e => run(() => onMove(placard, e.target.value))}
            className="ml-auto min-w-0 max-w-[40%] rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs text-stone-700 disabled:opacity-50"
          >
            <option value="" disabled>Move to…</option>
            {others.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        )}
      </div>

      {(retired || placard.problem) ? (
        <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-950">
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
      ) : (
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-xs text-stone-500">
            {placard.location && <><span className="font-mono tracking-wide">{placard.short_code}</span> · </>}
            {stepsLabel(placard)} · {placard.has_nfc ? 'QR + tap' : 'QR only'} · {used ? `last used ${used}` : 'not used yet'}
          </span>
          {placard.location && (
            <button disabled={busy} onClick={() => run(() => onTest(placard))} aria-label={`Test ${placard.short_code}`} className={LINK}>
              Test
            </button>
          )}
          <button onClick={() => setOpen(open === 'problem' ? null : 'problem')} aria-expanded={open === 'problem'} className={LINK}>
            Missing or damaged?
          </button>
        </div>
      )}

      {open === 'edit' && (
        <form onSubmit={save}
          className="mt-2 rounded-lg border border-stone-200 bg-stone-50 p-3">
          <PlacardOptions id={`edit-${placard.id}`} value={options} onChange={setOptions} />
          <div className="mt-3 flex gap-2">
            <button type="submit" disabled={busy}
              className="bg-brand hover:bg-brand-hover text-white rounded-lg px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50">
              {busy ? 'Saving…' : 'Save'}
            </button>
            <button type="button" onClick={() => setOpen(null)} className="px-2 text-sm text-stone-500 hover:text-stone-900">Cancel</button>
          </div>
        </form>
      )}

      {open === 'problem' && (
        <div className="mt-2 rounded-lg border border-stone-200 bg-stone-50 p-3">
          <p className="font-medium text-stone-900">What happened to {placard.position || placard.short_code}?</p>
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
          <button type="button" onClick={() => setOpen(null)} className="mt-2 text-sm text-stone-500 hover:text-stone-900">Cancel</button>
        </div>
      )}

      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </li>
  )
}
