'use client';

import { useEffect, useState } from 'react';
import api from '@platform/shared/api/client';
import { Table, fmt } from './ui';

// Independent filters: a placard at a business is still paired. Keys match the API's params.
const PLACARD_FILTERS = [
  { key: 'paired',  label: 'NFC record', options: [['', 'All'], ['yes', 'Yes'], ['no', 'None']] },
  { key: 'tapped',  label: 'Last tap', options: [['', 'All'], ['yes', 'Tapped'], ['no', 'Not tapped yet']] },
  { key: 'claimed', label: 'Where',    options: [['', 'All'], ['yes', 'At a business'], ['no', 'In stock']] },
  { key: 'retired', label: 'Status',   options: [['', 'All'], ['no', 'In service'], ['yes', 'Retired']] },
];

// What each staff action asks before it runs. (p) => text, or null to skip.
const CONFIRM = {
  release: p => p.retired_at
    ? `Take ${p.short_code} off ${p.org_name}? It stays retired, and any replacement request is dropped.`
    : `Release ${p.short_code} from ${p.org_name}? It goes back to stock and anyone can claim it. If it's lost, retire it instead.`,
  unpair:  p => `Unpair the tag from ${p.short_code}?${p.claimed ? ` It is in use at ${p.org_name}, and taps will stop working there.` : ''}`,
  retire:  p => `Retire ${p.short_code}? Scans and taps will show "no longer in service".${p.claimed ? ` It is in use at ${p.org_name}.` : ''}`,
  restore: p => p.replaced_by
    ? `Put ${p.short_code} back in service at ${p.org_name}? ${p.replaced_by} replaced it, and both will work.`
    : null,
  sent:    p => `Mark the replacement for ${p.short_code} as sent? ${p.org_name} will see that it's on its way.`,
};

const TAG_TYPES = {
  seritag: { label: 'Seritag', cls: 'bg-blue-500/20 text-blue-300' },
  inline:  { label: 'Inline',  cls: 'bg-violet-500/20 text-violet-300' },
};

function fmtTime(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

function PlacardStatus({ placard: p }) {
  const text = p.replaced_by ? `Replaced by ${p.replaced_by}`
    : p.problem ? `${p.problem === 'missing' ? 'Missing' : 'Damaged'}${p.replacement_sent_at ? ', new one sent' : ''}`
    : p.retired_at ? 'Retired' : 'In service';
  return <span className={`whitespace-nowrap ${p.problem && !p.replaced_by ? 'text-amber-300' : p.retired_at ? 'text-white/40' : ''}`}>{text}</span>;
}

// Same rule as REPLACEMENT_NEEDED in the API
const needsReplacement = p => p.org_id && p.problem && !p.replaced_by && !p.replacement_sent_at;

/** Runs a staff action on a placard, asking first where it matters. */
export function usePlacardAction(onDone) {
  const [busy, setBusy]   = useState(null);   // placard id with an action in flight
  const [error, setError] = useState('');

  const act = async (placard, action) => {
    const question = CONFIRM[action](placard);
    if (question && !window.confirm(question)) return;
    setError('');
    setBusy(placard.id);
    try {
      const res = await api.post(`/admin/placards/${placard.id}/${action}/`);
      onDone(res.data);
    } catch (err) {
      setError(`${placard.short_code}: ${err?.response?.data?.detail || 'That didn’t go through. Try again.'}`);
    } finally {
      setBusy(null);
    }
  };

  return { act, busy, error };
}

/**
 * Filters, table and actions for placards: all of them, or one business's (`orgId`).
 * `narrow` is extra filter controls, `version` reloads the list when it changes,
 * `onChanged` runs after an action.
 */
export default function PlacardList({ orgId, filterOrgId = '', batchId = '', narrow, version, onChanged }) {
  const [placards, setPlacards] = useState(null);
  const [failed, setFailed]     = useState(false);
  const [filter, setFilter]     = useState({ paired: '', tapped: '', claimed: '', retired: '' });
  const org = orgId || filterOrgId;

  const { act, busy, error } = usePlacardAction(updated => {
    // Released from the business being shown: it's no longer theirs
    setPlacards(prev => prev.map(p => (p.id === updated.id ? updated : p)).filter(p => !org || p.org_id === org));
    onChanged?.();
  });

  useEffect(() => {
    const params = new URLSearchParams();
    if (org) params.set('org', org);
    if (batchId) params.set('batch', batchId);
    Object.entries(filter).forEach(([k, v]) => v && params.set(k, v));
    let current = true;   // ignore a slow reply to an earlier filter
    api.get(`/admin/placards/?${params}`)
      .then(r => { if (current) { setPlacards(r.data.items ?? []); setFailed(false); } })
      .catch(() => current && setFailed(true));
    return () => { current = false; };
  }, [org, batchId, filter, version]);

  const filtered = Boolean(filterOrgId || batchId || Object.values(filter).some(Boolean));
  // A business's own list has nothing in stock
  const filters  = orgId ? PLACARD_FILTERS.filter(f => f.key !== 'claimed') : PLACARD_FILTERS;

  const placardCols = [
    { key: 'short_code', label: 'Code', render: v => <span className="font-mono whitespace-nowrap text-white">{v}</span> },
    {
      key: 'tag_type',
      label: 'NFC tag',
      render: (v, row) => {
        const type = TAG_TYPES[v];
        if (!type) return <span className="text-white/40">None</span>;
        return (
          <span className="flex items-center gap-2 whitespace-nowrap">
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${type.cls}`}>{type.label}</span>
            {row.nfc_tag_id && <span className="font-mono text-xs text-white/50">{row.nfc_tag_id.slice(0, 8)}…</span>}
            {row.chip_uid && <span className="font-mono text-xs text-white/50">{row.chip_uid}</span>}
          </span>
        );
      },
    },
    {
      key: 'last_nfc_at',
      label: 'Last tap',
      render: v => v
        ? <span className="whitespace-nowrap">{fmtTime(v)}</span>
        : <span className="text-white/40 whitespace-nowrap">Not yet</span>,
    },
    ...(orgId ? [] : [{ key: 'org_name', label: 'Business' }]),
    { key: 'location_name', label: 'Location', render: (v, row) => [v, row.position].filter(Boolean).join(' · ') || '—' },
    { key: 'claimed_at',    label: 'Claimed', render: fmt },
    { key: '_status',       label: 'Status', render: (_, row) => <PlacardStatus placard={row} /> },
    {
      key: '_action',
      label: '',
      render: (_, row) => {
        if (busy === row.id) return <span className="text-xs text-white/30">Working…</span>;
        return (
          <span className="flex gap-3">
            {needsReplacement(row) && (
              <button onClick={() => act(row, 'sent')}
                className="text-xs whitespace-nowrap text-amber-300 hover:text-amber-200">Mark sent</button>
            )}
            {row.nfc_tag_id && (
              <button onClick={() => act(row, 'unpair')}
                className="text-xs text-white/30 hover:text-white/70">Unpair</button>
            )}
            {row.claimed && (
              <button onClick={() => act(row, 'release')}
                className="text-xs text-white/30 hover:text-red-400">{row.retired_at ? 'Remove' : 'Release'}</button>
            )}
            <button onClick={() => act(row, row.retired_at ? 'restore' : 'retire')}
              className="text-xs text-white/30 hover:text-white/70">{row.retired_at ? 'Restore' : 'Retire'}</button>
          </span>
        );
      },
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {narrow}
        {filters.map(({ key, label, options }) => (
          <div key={key} role="group" aria-label={label} className="flex items-center gap-1.5">
            <span className="text-xs text-white/40 mr-1">{label}</span>
            {options.map(([value, text]) => (
              <button key={value} onClick={() => setFilter(f => ({ ...f, [key]: value }))} aria-pressed={filter[key] === value}
                className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${
                  filter[key] === value ? 'bg-violet-600 border-violet-600 text-white' : 'border-white/10 text-white/50 hover:text-white'
                }`}>{text}</button>
            ))}
          </div>
        ))}
        {placards && (
          <span className="ml-auto text-xs text-white/40">{placards.length} {placards.length === 1 ? 'placard' : 'placards'}</span>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {failed && <p role="alert" className="text-sm text-red-400">Couldn’t load placards. Reload the page to try again.</p>}
      {placards
        ? <Table cols={placardCols} rows={placards} empty={filtered ? 'No placards match.' : 'No placards yet.'} />
        : !failed && <p className="text-white/30 text-sm py-8 text-center">Loading…</p>}
    </>
  );
}
