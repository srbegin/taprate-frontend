'use client'

// "Are you sure?" with a list of what will change. Escape or a click outside = go back.

import { useEffect, useRef } from 'react'

export default function ConfirmDialog({ title, items, confirmLabel, cancelLabel, onConfirm, onCancel }) {
  const ref     = useRef(null)
  const confirm = useRef(null)
  useEffect(() => { ref.current?.showModal(); confirm.current?.focus() }, [])

  return (
    <dialog ref={ref} aria-labelledby="confirm-title" onCancel={e => { e.preventDefault(); onCancel() }}
      onClick={e => { e.stopPropagation(); if (e.target === ref.current) onCancel() }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl bg-white p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/40">
      <div className="p-5">
        <h2 id="confirm-title" className="font-semibold">{title}</h2>
        <ul className="mt-2 max-h-[50vh] list-disc space-y-1 overflow-y-auto pl-5 text-sm text-stone-700">
          {items.map(item => <li key={item}>{item}</li>)}
        </ul>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel}
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm text-stone-700 transition-colors hover:border-stone-400">
            {cancelLabel}
          </button>
          <button type="button" ref={confirm} onClick={onConfirm}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-hover">
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}
