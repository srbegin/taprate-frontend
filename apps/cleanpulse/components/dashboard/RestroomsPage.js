'use client'

// Restrooms: a card per spot the business has, with the placards reporting to it.
// Cards are read-only until edited (RestroomEditor: rename, where in the room each
// placard is, what it asks, move it). Test and missing/damaged are on the read-only side (PlacardRow).
// No delete yet (soft-delete session).

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Plus } from 'lucide-react'
import { useApi } from '@platform/shared/hooks/useApi'
import { sameName } from '@/components/placards/position'
import AddPlacardForm from './AddPlacardForm'
import PlacardRow from './PlacardRow'
import RestroomEditor from './RestroomEditor'

const inputClass =
  'w-full min-w-0 rounded-lg bg-white border border-stone-300 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 outline-none focus:border-brand-ring focus:ring-1 focus:ring-brand-ring'
const primaryButton =
  'bg-brand hover:bg-brand-hover text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50'
const quietButton =
  'rounded-lg border border-stone-300 hover:border-stone-400 px-3 py-1.5 text-sm text-stone-700 transition-colors disabled:opacity-50'

function NameForm({ initial = '', submitLabel, onSubmit, onCancel }) {
  const [name, setName]     = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState('')

  const submit = async (e) => {
    e.preventDefault()
    if (!name.trim()) return setError('Enter a name.')
    setSaving(true)
    setError('')
    try {
      await onSubmit(name.trim())
    } catch (err) {
      setError(err?.response?.data?.detail || err?.response?.data?.name?.[0] || 'Couldn’t save. Try again.')
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex gap-2">
        <input value={name} onChange={e => setName(e.target.value)} maxLength={200} autoFocus
          onFocus={e => e.target.select()} placeholder="e.g. Women’s Room" className={inputClass} />
        <button type="submit" disabled={saving} className={primaryButton}>{saving ? 'Saving…' : submitLabel}</button>
        <button type="button" onClick={onCancel} className="px-2 text-sm text-stone-500 hover:text-stone-900">Cancel</button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </form>
  )
}

// View until "Edit" or a click anywhere on it; then RestroomEditor until Save or Cancel.
function RestroomCard({ location, placards, locations, actions, onSave, onTest, testing }) {
  const [editing, setEditing] = useState(false)

  if (editing) {
    return (
      <div className="min-w-0 rounded-xl border border-brand-ring bg-white p-4">
        <RestroomEditor location={location} placards={placards.filter(p => !p.retired_at)} locations={locations}
          onSave={changes => onSave(location, changes)} onClose={() => setEditing(false)} />
      </div>
    )
  }

  const openFromCard = (e) => {
    if (e.target.closest('button, a, select, [data-card-control]')) return
    if (window.getSelection()?.toString()) return      // selecting text, e.g. copying a code
    setEditing(true)
  }

  return (
    <div onClick={openFromCard}
      className="min-w-0 cursor-pointer rounded-xl border border-stone-200 bg-white p-4 transition-colors hover:border-stone-400">
      <div className="flex items-center gap-3">
        <h2 className="min-w-0 font-semibold truncate">{location.name}</h2>
        <button onClick={() => setEditing(true)} aria-label={`Edit ${location.name}`}
          className={`ml-auto shrink-0 inline-flex items-center gap-1.5 ${quietButton}`}>
          <Pencil className="w-3.5 h-3.5" aria-hidden /> Edit
        </button>
      </div>

      {placards.length ? (
        <ul className="mt-1 divide-y divide-stone-100">
          {placards.map(p => <PlacardRow key={p.id} placard={p} {...actions} />)}
        </ul>
      ) : (
        <>
          <p className="mt-2 text-sm text-stone-500">
            No placard yet — scan one and choose this restroom.
          </p>
          <button onClick={() => onTest(location)} disabled={testing}
            className="mt-2 py-1 text-sm text-stone-600 underline underline-offset-2 decoration-stone-300 hover:text-stone-900 hover:decoration-stone-500 disabled:opacity-50">
            {testing ? 'Opening…' : 'Test'}
          </button>
        </>
      )}
    </div>
  )
}

export default function RestroomsPage() {
  const { ready, get, post, patch } = useApi()
  const router = useRouter()
  const [locations, setLocations] = useState(null)
  const [placards, setPlacards]   = useState([])
  const [error, setError]         = useState('')
  const [adding, setAdding]       = useState(false)
  const [testing, setTesting]     = useState(null)

  const load = () => Promise.all([get('/dashboard/locations/'), get('/dashboard/placards/')]).then(
    ([locs, plcs]) => {
      setLocations((locs.items ?? []).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })))
      setPlacards(plcs.items ?? [])
      setError('')
    },
    () => setError('Couldn’t load your restrooms. Refresh to try again.'),
  )

  useEffect(() => {
    if (ready) load()
  }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (location, { name, placards: edits }) => {
    try {
      if (name) await patch(`/dashboard/locations/${location.id}/`, { name })
      const made = []      // rooms created by this save: two placards can move to the same new one
      for (const { placard, locationId, roomName, after, fields } of edits) {
        // Moving is a claim. It takes the place and steps along in one go.
        const room = locationId || made.find(m => sameName(m.name, roomName))?.id
        if (room) await post(`/placards/${placard.id}/claim/`, { location_id: room, ...after })
        else if (roomName) made.push((await post(`/placards/${placard.id}/claim/`, { location_name: roomName, ...after })).location)
        else await patch(`/dashboard/placards/${placard.id}/`, fields)
      }
    } finally {
      await load()      // even after an error: part of it may be saved
    }
  }

  const add = async (name) => {
    await post('/dashboard/locations/', { name })
    setAdding(false)
    await load()
  }

  const preview = async (location, placardId) => {
    const res = await post(`/dashboard/locations/${location.id}/preview/`, placardId ? { placard_id: placardId } : {})
    router.push(`/s/${res.token}`)
  }

  // Each row shows its own errors, so these just throw
  const actions = {
    onMove:     (p, locationId) => post(`/placards/${p.id}/claim/`, { location_id: locationId }).then(load),
    onTest:     (p)             => preview(p.location, p.id),
    onReport:   (p, problem)    => post(`/dashboard/placards/${p.id}/report/`, { problem }).then(load),
    onRestore:  (p)             => post(`/dashboard/placards/${p.id}/restore/`).then(load),
  }

  const test = async (location) => {
    setTesting(location.id)
    try {
      await preview(location)
    } catch {
      setTesting(null)
      setError('Couldn’t open a test survey.')
    }
  }

  if (!locations) return <p className="text-stone-500">{error || 'Loading…'}</p>

  const unlinked  = placards.filter(p => !p.location)
  const inService = placards.filter(p => !p.retired_at).length

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Restrooms</h1>
          <p className="mt-1 text-sm text-stone-500">
            {locations.length} restroom{locations.length !== 1 ? 's' : ''} · {inService} placard
            {inService !== 1 ? 's' : ''}
          </p>
        </div>
        {!adding && (
          <button onClick={() => setAdding(true)} className={`ml-auto inline-flex items-center gap-1.5 ${quietButton}`}>
            <Plus className="w-4 h-4" /> Add restroom
          </button>
        )}
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}

      {adding && (
        <div className="rounded-xl border border-brand-ring bg-white p-4">
          <p className="text-sm font-medium mb-2">New restroom</p>
          <NameForm submitLabel="Add" onSubmit={add} onCancel={() => setAdding(false)} />
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
        {locations.map(location => (
          <RestroomCard
            key={location.id}
            location={location}
            placards={placards.filter(p => p.location?.id === location.id)}
            locations={locations}
            onSave={save}
            actions={actions}
            onTest={test}
            testing={testing === location.id}
          />
        ))}
      </div>

      {unlinked.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-amber-950">Not linked to a restroom</p>
          <ul className="mt-1 divide-y divide-amber-100">
            {unlinked.map(p => <PlacardRow key={p.id} placard={p} linkTo={locations} {...actions} />)}
          </ul>
        </div>
      )}

      <div className="rounded-xl border border-stone-200 bg-white p-4 max-w-lg">
        <p className="font-medium">Add a placard</p>
        <p className="mt-1 mb-3 text-sm text-stone-600">
          Scan or tap it with your phone — or type the code printed on it.
        </p>
        <AddPlacardForm compact />
      </div>
    </div>
  )
}
