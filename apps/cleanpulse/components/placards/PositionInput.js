'use client'

import { POSITIONS } from './position'

export default function PositionInput({ id, value, onChange, autoFocus }) {
  return (
    <>
      <input
        id={id}
        type="text"
        value={value}
        maxLength={40}
        autoFocus={autoFocus}
        onChange={e => onChange(e.target.value)}
        placeholder="e.g. Stall 2"
        className="w-full rounded-lg bg-white border border-stone-300 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 outline-none focus:border-brand-ring focus:ring-1 focus:ring-brand-ring"
      />
      <div className="mt-2 flex flex-wrap gap-1.5">
        {POSITIONS.map(p => (
          <button key={p} type="button" onClick={() => onChange(p)} aria-pressed={value === p}
            className={`px-2.5 py-1 rounded-full border text-xs transition-colors ${
              value === p ? 'border-brand-ring bg-brand-ring/10 text-stone-900' : 'border-stone-200 text-stone-600 hover:border-stone-400 hover:text-stone-900'
            }`}>
            {p}
          </button>
        ))}
      </div>
    </>
  )
}
