'use client'

// Staff-only: link a pre-encoded NFC tag to the decal it's stuck on, from a phone.
// Always tag first: tap the tag (opens /t/<uid>, which holds it for 10 minutes),
// then scan the decal's QR (opens /p/<id>) or type its short code here.
//   tagId   → a tag that isn't paired yet
//   placard → a scanned decal; pairs it with the held tag, if there is one
//   placard + tapped → its own chip was tapped: just show which decal it opens

import { useCallback, useEffect, useRef, useState } from 'react'
import { useApi } from '@platform/shared/hooks/useApi'
import Shell from '@/components/Shell'

const POLL_MS = 2500
const LINK = 'text-stone-500 hover:text-stone-800 transition-colors'

const shortTag = (id) => `${String(id).slice(0, 8)}…`

export default function PairingPanel({ placard: initialPlacard, tagId, tapped = false }) {
  const { ready, get, post, delete: del } = useApi()
  // loading | waiting | paired | already | tapped | no_tag | conflict | error
  const [phase, setPhase]       = useState('loading')
  const [placard, setPlacard]   = useState(initialPlacard || null)
  const [conflict, setConflict] = useState(null)      // { detail, can_repair, placard, tag_id }
  const [message, setMessage]   = useState('')
  const [code, setCode]         = useState('')
  const [codeError, setCodeError] = useState('')
  const [busy, setBusy]         = useState(false)
  const [failed, setFailed]     = useState(false)     // the page's own first request failed
  const started = useRef(false)

  const placardId = initialPlacard?.id

  // Returns the promise so callers can wait; state is set in the callbacks.
  const send = useCallback((body) => (
    post('/admin/pairing/', body).then(
      (res) => {
        if (res.placard) setPlacard(res.placard)
        setPhase({ waiting: 'waiting', paired: 'paired', already_paired: 'already', no_tag: 'no_tag' }[res.status])
      },
      (e) => {
        const data = e?.response?.data || {}
        if (e?.response?.status === 409 && data.placard) {
          setConflict(data)
          setPhase('conflict')
        } else if (body.code) {
          setCodeError(data.detail || 'Something went wrong. Try again.')
        } else {
          setMessage(data.detail || 'Something went wrong.')
          setFailed(true)
          setPhase('error')
        }
      },
    )
  ), [post])

  const start = useCallback(() => {
    if (!tapped) return send(placardId ? { placard_id: placardId } : { tag_id: tagId })
    return get(`/admin/placards/${placardId}/`).then(
      (res) => { setPlacard(res); setPhase('tapped') },
      (e) => {
        setMessage(e?.response?.data?.detail || 'Could not load this decal.')
        setFailed(true)
        setPhase('error')
      },
    )
  }, [tapped, placardId, tagId, send, get])

  useEffect(() => {
    if (!ready || started.current) return
    started.current = true
    start()
  }, [ready, start])

  const retry = () => {
    setPhase('loading')
    setMessage('')
    setFailed(false)
    setConflict(null)
    start()
  }

  // Tag page: scanning the QR finishes the pairing in another tab, so watch for it.
  useEffect(() => {
    if (phase !== 'waiting') return
    const timer = setInterval(async () => {
      try {
        const { waiting } = await get('/admin/pairing/')
        if (waiting?.tag_id === tagId) return
        const tag = await get(`/tags/${tagId}/`)
        if (tag.placard_id) {
          setPlacard(await get(`/admin/placards/${tag.placard_id}/`))
          setPhase('paired')
          return
        }
        setMessage(waiting ? 'You tapped another tag, so this one was put aside.' : 'This tag is no longer waiting to be paired.')
        setPhase('error')
      } catch {
        // keep polling
      }
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [phase, tagId, get])

  const run = async (fn) => {
    setBusy(true)
    try { await fn() } finally { setBusy(false) }
  }

  const submitCode = (e) => {
    e.preventDefault()
    setCodeError('')
    if (!code.trim()) return setCodeError('Type the code printed on the decal.')
    run(() => send({ tag_id: tagId, code: code.trim() }))
  }

  const repair = () => run(() => send({ tag_id: conflict.tag_id, placard_id: conflict.placard.id, repair: true }))

  const cancel = () => run(async () => {
    await del('/admin/pairing/').catch(() => {})
    setMessage('Pairing cancelled. Nothing was changed.')
    setPhase('error')
  })

  const unpair = () => {
    const where = placard.claimed ? ` It is in use at ${placard.org_name}, and taps will stop working there.` : ''
    if (!window.confirm(`Unpair the tag from ${placard.short_code}?${where}`)) return
    run(() => post(`/admin/placards/${placard.id}/unpair/`).then(
      () => { setMessage(`Tag removed from ${placard.short_code}. Tap a tag to pair it again.`); setPhase('error') },
      () => { setMessage('Could not unpair. Try again.'); setPhase('error') },
    ))
  }

  const linked = ['paired', 'already', 'tapped'].includes(phase)
  // On a tag's page the big code only appears once the pairing is real.
  const title = placardId || linked ? placard?.short_code : 'NFC tag'

  return (
    <Shell eyebrow="Staff · Decal pairing">
      <p className="font-mono text-3xl font-semibold text-stone-900 tracking-wider">{title}</p>
      {tagId && !linked && <p className="mt-1 font-mono text-xs text-stone-500 break-all">{tagId}</p>}

      <div className="mt-5 text-sm leading-relaxed" aria-live="polite">
        {phase === 'loading' && <p className="text-stone-500">Checking…</p>}

        {phase === 'waiting' && (
          <>
            <p className="text-stone-900">Scan the QR code on this tag’s decal, or type its code.</p>
            <form onSubmit={submitCode} className="mt-4">
              <label htmlFor="code" className="block text-xs text-stone-500 mb-1.5">Decal code</label>
              <div className="flex gap-2">
                <input
                  id="code"
                  value={code}
                  onChange={e => setCode(e.target.value)}
                  placeholder="CP-7K3Q"
                  maxLength={12}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                  className="min-w-0 flex-1 rounded-lg bg-white border border-stone-300 px-3 py-2.5 font-mono text-base uppercase text-stone-900 placeholder-stone-400 outline-none focus:border-brand-ring focus:ring-1 focus:ring-brand-ring"
                />
                <button type="submit" disabled={busy}
                  className="bg-brand hover:bg-brand-hover text-white rounded-lg px-5 text-sm font-medium transition-colors disabled:opacity-50">
                  {busy ? 'Pairing…' : 'Pair'}
                </button>
              </div>
              {codeError && <p className="mt-2 text-xs text-red-600">{codeError}</p>}
            </form>
            <button onClick={cancel} disabled={busy} className={`mt-5 text-xs ${LINK}`}>Cancel</button>
          </>
        )}

        {phase === 'no_tag' && (
          <>
            <p className="text-stone-900">No tag is paired with this decal yet.</p>
            <p className="mt-1 text-stone-600">Tap its NFC tag first, then scan this code again.</p>
          </>
        )}

        {phase === 'conflict' && (
          <>
            <p className="text-red-700 font-medium">Not paired</p>
            <p className="mt-1 text-stone-700">{conflict.detail}</p>
            <p className="mt-3 text-xs text-stone-500">
              Tag you tapped: <span className="font-mono">{shortTag(conflict.tag_id)}</span>
              {conflict.placard.nfc_tag_id && (
                <><br />Tag on {conflict.placard.short_code}: <span className="font-mono">{shortTag(conflict.placard.nfc_tag_id)}</span></>
              )}
              {conflict.placard.claimed && (
                <><br />{conflict.placard.short_code} is in use at {conflict.placard.org_name}.</>
              )}
            </p>
            {conflict.can_repair && (
              <button onClick={repair} disabled={busy}
                className="mt-5 w-full border border-red-300 text-red-700 hover:bg-red-50 rounded-lg py-2.5 text-sm font-medium transition-colors disabled:opacity-50">
                {busy ? 'Re-pairing…' : `Re-pair ${conflict.placard.short_code} with the tag you tapped`}
              </button>
            )}
            <button onClick={cancel} disabled={busy} className={`mt-4 text-xs ${LINK}`}>Leave it as it is</button>
          </>
        )}

        {linked && (
          <>
            <p className="text-brand-soft font-medium">
              {{ paired: '✓ Paired', already: 'Already paired', tapped: '✓ Tap works' }[phase]}
            </p>
            {phase === 'paired' && (
              <p className="mt-1 text-stone-700">Now tap the tag again and check that this code matches the decal.</p>
            )}
            {phase === 'tapped' && <p className="mt-1 text-stone-700">Check that this code matches the decal.</p>}
            <p className="mt-3 text-xs text-stone-500">
              {placard.nfc_tag_id
                ? <>Tag <span className="font-mono">{shortTag(placard.nfc_tag_id)}</span></>
                : 'Chip encoded with this decal’s own link'}
              {placard.claimed && ` · in use at ${placard.org_name}`}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4 text-xs">
              {placard.nfc_tag_id && (
                <button onClick={unpair} disabled={busy} className="text-stone-500 hover:text-red-600 transition-colors">Unpair</button>
              )}
              {!placard.claimed && (
                <a href={`/p/${placard.id}?claim=1`} className="text-brand-soft hover:text-brand-softer transition-colors">
                  Claim it for your own business →
                </a>
              )}
            </div>
          </>
        )}

        {phase === 'error' && (
          <>
            <p className="text-stone-700">{message}</p>
            {(tagId || failed) && (
              <button onClick={retry} className="mt-4 text-xs text-brand-soft hover:text-brand-softer transition-colors">
                {failed ? 'Try again' : 'Pair this tag'}
              </button>
            )}
          </>
        )}
      </div>
    </Shell>
  )
}
