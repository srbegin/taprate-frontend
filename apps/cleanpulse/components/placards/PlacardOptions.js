'use client'

// Whole room or a stall, and which steps the placard asks (the rating or the issues
// always stays on; comments are extra). Used at setup and when editing on Restrooms. State shape: position.js toOptions().

import { useState } from 'react'
import Toggle from '@platform/shared/ui/Toggle'
import { STALLS, STARTING_STEPS } from './position'

const KINDS = [
  { value: 'room',  label: 'Whole room' },
  { value: 'stall', label: 'A stall' },
]

const STEPS = [
  { field: 'ask_rating', label: 'Rating', hint: 'How clean is it?' },
  { field: 'ask_issues', label: 'Issues', hint: 'What needs attention?' },
  { field: 'ask_comments', label: 'Comments', hint: 'An optional written note' },
]

export default function PlacardOptions({ id, value, onChange }) {
  const [blocked, setBlocked] = useState(false)      // tried to turn off both the rating and the issues
  const set = (fields) => { setBlocked(false); onChange({ ...value, ...fields }) }

  const toggle = (field, on) => {
    const other = { ask_rating: 'ask_issues', ask_issues: 'ask_rating' }[field]
    if (!on && other && !value[other]) return setBlocked(true)
    set({ [field]: on })
  }

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="block text-sm text-stone-900 mb-1.5">What does it cover?</legend>
        <div className="grid grid-cols-2 gap-2">
          {KINDS.map(k => (
            <label key={k.value} className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm text-stone-900 cursor-pointer transition-colors ${
              value.kind === k.value ? 'border-brand-ring bg-brand-ring/10' : 'border-stone-200 bg-white hover:border-stone-400'
            }`}>
              <input type="radio" name={`${id}-kind`} checked={value.kind === k.value} className="accent-teal-700"
                onChange={() => set({ kind: k.value, ...STARTING_STEPS[k.value] })} />
              {k.label}
            </label>
          ))}
        </div>
        {value.kind === 'stall' && (
          <div className="mt-3">
            <label htmlFor={`${id}-stall`} className="block text-sm text-stone-900 mb-1.5">Which stall?</label>
            <input
              id={`${id}-stall`}
              type="text"
              value={value.position}
              maxLength={34}
              onChange={e => set({ position: e.target.value })}
              placeholder="e.g. Stall 2 or Accessible stall"
              className="w-full rounded-lg bg-white border border-stone-300 px-3 py-2 text-base sm:text-sm text-stone-900 placeholder-stone-400 outline-none focus:border-brand-ring focus:ring-1 focus:ring-brand-ring"
            />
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
