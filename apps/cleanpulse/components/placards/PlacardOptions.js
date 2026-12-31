'use client'

// Where in the room the placard is, and which steps it asks (the rating or the issues
// always stays on; comments are extra). Used at setup and when editing on Restrooms. State shape: position.js toOptions().

import { useState } from 'react'
import Toggle from '@platform/shared/ui/Toggle'
import { PLACES, STALLS, choosePlace } from './position'

const STEPS = [
  { field: 'ask_rating', label: 'Rating', hint: 'How clean is it?' },
  { field: 'ask_issues', label: 'Issues', hint: 'What needs attention?' },
  { field: 'ask_comments', label: 'Comments', hint: 'An optional written note' },
]

export default function PlacardOptions({ id, value, onChange }) {
  const [blocked, setBlocked] = useState(false)      // tried to turn off both the rating and the issues
  const place = PLACES.find(p => p.kind === value.kind)
  const set = (fields) => { setBlocked(false); onChange({ ...value, ...fields }) }

  const toggle = (field, on) => {
    const other = { ask_rating: 'ask_issues', ask_issues: 'ask_rating' }[field]
    if (!on && other && !value[other]) return setBlocked(true)
    set({ [field]: on })
  }

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="block text-sm text-stone-900 mb-1.5">Where in the room is it?</legend>
        <div className="grid grid-cols-2 gap-2">
          {PLACES.map(p => (
            <label key={p.kind} className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm text-stone-900 cursor-pointer transition-colors ${
              value.kind === p.kind ? 'border-brand-ring bg-brand-ring/10' : 'border-stone-200 bg-white hover:border-stone-400'
            }`}>
              <input type="radio" name={`${id}-place`} checked={value.kind === p.kind} className="accent-teal-700"
                onChange={() => set(choosePlace(value, p.kind))} />
              {p.label}
            </label>
          ))}
        </div>
        {place?.ask && (
          <div className="mt-3">
            <label htmlFor={`${id}-where`} className="block text-sm text-stone-900 mb-1.5">{place.ask}</label>
            <input
              id={`${id}-where`}
              type="text"
              value={value.position}
              maxLength={34}
              onChange={e => set({ position: e.target.value })}
              placeholder={place.placeholder}
              className="w-full rounded-lg bg-white border border-stone-300 px-3 py-2 text-base sm:text-sm text-stone-900 placeholder-stone-400 outline-none focus:border-brand-ring focus:ring-1 focus:ring-brand-ring"
            />
            {place.kind === 'stall' && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {STALLS.map(s => (
                  <button key={s} type="button" onClick={() => set({ position: s })} aria-pressed={value.position === s}
                    className={`px-3 py-1.5 rounded-full border text-xs transition-colors ${
                      value.position === s ? 'border-brand-ring bg-brand-ring/10 text-stone-900' : 'border-stone-200 text-stone-600 hover:border-stone-400 hover:text-stone-900'
                    }`}>
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </fieldset>

      <div>
        <p className="text-sm text-stone-900 mb-1.5">What should it ask?</p>
        <div className="rounded-lg border border-stone-200 bg-white divide-y divide-stone-100">
          {STEPS.map(s => (
            <div key={s.field} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <p className="text-sm text-stone-900">
                {s.label} <span className="block text-xs text-stone-500">{s.hint}</span>
              </p>
              <Toggle enabled={value[s.field]} onChange={on => toggle(s.field, on)} accent="brand" label={`Ask for: ${s.label}`} />
            </div>
          ))}
        </div>
        <p role="status" className={`mt-1.5 text-xs ${blocked ? 'text-amber-800 font-medium' : 'text-stone-500'}`}>
          {blocked ? 'The rating or the issues has to stay on. Turn the other on first.' : 'The rating or the issues always stays on.'}
        </p>
      </div>
    </div>
  )
}
