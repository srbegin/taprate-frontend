'use client'

// Edit state of a restroom card: its name, and for each placard which restroom it's
// in, whole room or stall, and what it asks. One Save for all of it, after a prompt
// that lists the changes.

import { useState } from 'react'
import PlacardOptions from '@/components/placards/PlacardOptions'
import { changedFields, fromOptions, optionsError, stepsLabel, toOptions } from '@/components/placards/position'
import ConfirmDialog from './ConfirmDialog'

const inputClass =
  'w-full min-w-0 rounded-lg bg-white border border-stone-300 px-3 py-2 text-base sm:text-sm text-stone-900 placeholder-stone-400 outline-none focus:border-brand-ring focus:ring-1 focus:ring-brand-ring'

/** onSave({ name, placards: [{ placard, locationId, fields, after }] }) — only what changed. */
export default function RestroomEditor({ location, placards, locations, onSave, onClose }) {
  const [name, setName]       = useState(location.name)
  const [drafts, setDrafts]   = useState(() => Object.fromEntries(
    placards.map(p => [p.id, { options: toOptions(p), locationId: location.id }])
  ))
  const [asking, setAsking]   = useState(false)     // the "are you sure" prompt is open
  const [saving, setSaving]   = useState(false)
  const [error, setError]     = useState('')

  const setDraft = (id, fields) => { setError(''); setDrafts(d => ({ ...d, [id]: { ...d[id], ...fields } })) }

  // Compared with what's saved now, so a retry after a half-finished save sends only the rest
  const newName = name.trim() !== location.name ? name.trim() : null
  const edits = placards.filter(p => drafts[p.id]).map(p => {
    const { options, locationId } = drafts[p.id]
    return { placard: p, fields: changedFields(p, options), after: fromOptions(options),
             locationId: locationId !== location.id ? locationId : null }
  }).filter(e => e.locationId || Object.keys(e.fields).length)

  const changes = [
    ...(newName ? [`Rename to “${newName}”`] : []),
    ...edits.flatMap(({ placard, fields, after, locationId }) => {
      const code = placard.short_code
      return [
        ...(locationId ? [`${code} moves to ${locations.find(l => l.id === locationId)?.name}`] : []),
        ...('position' in fields ? [`${code} covers ${after.position || 'the whole room'}`] : []),
        ...(Object.keys(fields).some(f => f.startsWith('ask_')) ? [`${code} asks for ${stepsLabel(after).toLowerCase()}`] : []),
      ]
    }),
  ]

  const submit = (e) => {
    e.preventDefault()
    if (!name.trim()) return setError('Enter a name.')
    const wrong = placards.find(p => drafts[p.id] && optionsError(drafts[p.id].options))
    if (wrong) return setError(`${wrong.short_code}: ${optionsError(drafts[wrong.id].options)}`)
    if (!changes.length) return onClose()
    setError('')
    setAsking(true)
  }

  const save = async () => {
    setAsking(false)
    setSaving(true)
    try {
      await onSave({ name: newName, placards: edits })
      onClose()
    } catch (err) {
      setError(err?.response?.data?.detail || err?.response?.data?.name?.[0] || 'Couldn’t save everything. Try again.')
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" aria-label={`Edit ${location.name}`}>
      <div>
        <label htmlFor={`name-${location.id}`} className="block text-sm text-stone-900 mb-1.5">Restroom name</label>
        <input id={`name-${location.id}`} value={name} maxLength={200} onChange={e => { setError(''); setName(e.target.value) }}
          placeholder="e.g. Women’s Room" className={inputClass} />
      </div>

      {placards.filter(p => drafts[p.id]).map(p => (
        <fieldset key={p.id} className="rounded-lg border border-stone-200 bg-stone-50 p-3">
          <legend className="sr-only">Placard {p.short_code}</legend>
          <p className="mb-3 text-sm font-medium text-stone-900">
            Placard <span className="font-mono tracking-wide">{p.short_code}</span>
          </p>
          <PlacardOptions id={`edit-${p.id}`} value={drafts[p.id].options} onChange={options => setDraft(p.id, { options })} />
          {locations.length > 1 && (
            <div className="mt-4">
              <label htmlFor={`move-${p.id}`} className="block text-sm text-stone-900 mb-1.5">Which restroom is it in?</label>
              <select id={`move-${p.id}`} value={drafts[p.id].locationId}
                onChange={e => setDraft(p.id, { locationId: e.target.value })} className={inputClass}>
                {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
          )}
        </fieldset>
      ))}

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      <div className="flex items-center gap-2">
        <button type="submit" disabled={saving}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-hover disabled:opacity-50">
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" disabled={saving} onClick={onClose}
          className="rounded-lg border border-stone-300 px-4 py-2 text-sm text-stone-700 transition-colors hover:border-stone-400 disabled:opacity-50">
          Cancel
        </button>
      </div>

      {asking && (
        <ConfirmDialog title={`Save these changes to ${location.name}?`} items={changes}
          confirmLabel="Save changes" cancelLabel="Keep editing" onConfirm={save} onCancel={() => setAsking(false)} />
      )}
    </form>
  )
}
