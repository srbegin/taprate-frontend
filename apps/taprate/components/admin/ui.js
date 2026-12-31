'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

export function Table({ cols, rows, empty = 'No data yet.', onRowClick }) {
  if (!rows?.length) {
    return <p className="text-white/30 text-sm py-8 text-center">{empty}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/10">
            {cols.map(c => (
              <th key={c.key} className="text-left text-xs text-white/40 uppercase tracking-wider pb-3 pr-6 font-medium">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={i}
              onClick={() => onRowClick?.(row)}
              className={`border-b border-white/5 transition-colors ${
                onRowClick
                  ? 'hover:bg-white/[0.04] cursor-pointer'
                  : 'hover:bg-white/[0.02]'
              }`}
            >
              {cols.map(c => (
                <td key={c.key} className="py-3 pr-6 text-white/70 align-middle">
                  {c.render ? c.render(row[c.key], row) : (row[c.key] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function fmt(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });
}

function savedOpen(id) {
  try {
    return localStorage.getItem(`admin-section-${id}`) !== 'closed';
  } catch {
    return true;
  }
}

/** Open or closed state of one Section, remembered in this browser. */
export function useSection(id) {
  const [open, setOpen] = useState(() => savedOpen(id));   // staff pages only render in the browser
  const change = (next) => {
    setOpen(next);
    try {
      localStorage.setItem(`admin-section-${id}`, next ? 'open' : 'closed');
    } catch { /* private browsing: just not remembered */ }
  };
  return { id, open, setOpen: change };
}

/** Collapsible section of a staff page. The content stays mounted, so filters survive closing it. */
export function Section({ section, title, count, children }) {
  const { id, open, setOpen } = section;
  return (
    <section className="rounded-xl border border-white/10">
      <h2>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={`section-${id}`}
          className="flex w-full items-center gap-2 rounded-xl px-5 py-4 text-left text-sm font-medium text-white/80 hover:text-white">
          <ChevronDown aria-hidden className={`h-4 w-4 text-white/40 transition-transform ${open ? '' : '-rotate-90'}`} />
          {title}
          {count != null && <span className="text-xs font-normal text-white/40">{count}</span>}
        </button>
      </h2>
      <div id={`section-${id}`} hidden={!open}>
        <div className="space-y-5 px-5 pb-5">{children}</div>
      </div>
    </section>
  );
}
