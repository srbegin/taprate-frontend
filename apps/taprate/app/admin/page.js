'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import api from '@platform/shared/api/client';

const TABS = ['Overview', 'Organizations', 'Placards', 'Tags', 'Signups', 'Contacts'];

function StatCard({ label, value, sub }) {
  return (
    <div className="bg-[#1a1a1f] border border-white/10 rounded-xl p-5">
      <p className="text-xs text-white/40 uppercase tracking-widest mb-1">{label}</p>
      <p className="text-3xl font-semibold text-white">{value ?? '—'}</p>
      {sub && <p className="text-xs text-white/40 mt-1">{sub}</p>}
    </div>
  );
}

function Badge({ value }) {
  const colours = {
    free:    'bg-white/10 text-white/50',
    starter: 'bg-blue-500/20 text-blue-300',
    growth:  'bg-violet-500/20 text-violet-300',
    pro:     'bg-emerald-500/20 text-emerald-300',
  };
  const cls = colours[value] ?? colours.free;
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${cls}`}>
      {value}
    </span>
  );
}

function Table({ cols, rows, empty = 'No data yet.', onRowClick }) {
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

function fmt(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });
}

// ── Tab panels ───────────────────────────────────────────────────────────────

function OverviewTab() {
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/admin/overview/').then(r => setData(r.data));
  }, []);

  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
      <StatCard label="Organizations"   value={data?.orgs} />
      <StatCard label="Locations"       value={data?.locations} />
      <StatCard
        label="Responses"
        value={data?.responses_total?.toLocaleString()}
        sub={`${data?.responses_30d ?? '…'} in last 30 days`}
      />
      <StatCard
        label="NFC Tags"
        value={data?.tags_total}
        sub={`${data?.tags_claimed ?? '…'} claimed · ${data?.tags_unclaimed ?? '…'} unclaimed`}
      />
      <StatCard
        label="Placards"
        value={data?.placards_total}
        sub={`${data?.placards_paired ?? '…'} paired · ${data?.placards_claimed ?? '…'} claimed${
          data?.replacements_needed ? ` · ${data.replacements_needed} to replace` : ''}`}
      />
    </div>
  );
}

function OrganizationsTab() {
  const router = useRouter();
  const [rows, setRows] = useState(null);

  useEffect(() => {
    api.get('/admin/organizations/').then(r => setRows(r.data.items ?? []));
  }, []);

  const cols = [
    {
      key: 'name',
      label: 'Organization',
      render: (v) => (
        <span className="text-white font-medium group-hover:text-violet-300 transition-colors">
          {v}
        </span>
      ),
    },
    { key: 'plan',           label: 'Plan',      render: v => <Badge value={v} /> },
    { key: 'location_count', label: 'Locations' },
    { key: 'response_count', label: 'Responses' },
    { key: 'user_count',     label: 'Users' },
    { key: 'created_at',     label: 'Created',   render: fmt },
    {
      key: '_arrow',
      label: '',
      render: () => <span className="text-white/20 text-xs">→</span>,
    },
  ];

  if (!rows) return <p className="text-white/30 text-sm py-8 text-center">Loading…</p>;
  return (
    <Table
      cols={cols}
      rows={rows}
      empty="No organizations yet."
      onRowClick={row => router.push(`/admin/orgs/${row.id}`)}
    />
  );
}

async function downloadFile(path, filename) {
  const res = await api.get(path, { responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// Independent filters: a placard at a business is still paired. Keys match the API's params.
const PLACARD_FILTERS = [
  { key: 'paired',  label: 'Tag',      options: [['', 'All'], ['yes', 'Paired'], ['no', 'Unpaired']] },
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

function PlacardsTab() {
  const [batches, setBatches]   = useState(null);
  const [placards, setPlacards] = useState(null);
  const [batchId, setBatchId]   = useState('');
  const [filter, setFilter]     = useState({ paired: '', tapped: '', claimed: '', retired: '' });
  const [queue, setQueue]       = useState([]);     // placards waiting for a replacement to be sent
  const [quantity, setQuantity] = useState('');
  const [note, setNote]         = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError]       = useState('');
  const [busy, setBusy]         = useState(null);   // placard id with an action in flight
  const [actionError, setActionError] = useState('');

  const loadBatches = useCallback(() => {
    api.get('/admin/placard-batches/').then(r => setBatches(r.data.items ?? []));
    api.get('/admin/placards/?replacement=needed').then(r => setQueue(r.data.items ?? []));
  }, []);

  const loadPlacards = useCallback(() => {
    const params = new URLSearchParams();
    if (batchId) params.set('batch', batchId);
    Object.entries(filter).forEach(([k, v]) => v && params.set(k, v));
    let current = true;   // ignore a slow reply to an earlier filter
    api.get(`/admin/placards/?${params}`).then(r => current && setPlacards(r.data.items ?? []));
    return () => { current = false; };
  }, [batchId, filter]);

  useEffect(() => { loadBatches(); }, [loadBatches]);
  useEffect(() => loadPlacards(), [loadPlacards]);

  const createBatch = async (e) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const res = await api.post('/admin/placard-batches/', { quantity: Number(quantity), note });
      setQuantity('');
      setNote('');
      loadBatches();
      setBatchId(res.data.id);
    } catch (err) {
      setError(err?.response?.data?.detail || 'Could not create batch.');
    } finally {
      setCreating(false);
    }
  };

  const act = async (placard, action) => {
    const question = CONFIRM[action](placard);
    if (question && !window.confirm(question)) return;
    setActionError('');
    setBusy(placard.id);
    try {
      const res = await api.post(`/admin/placards/${placard.id}/${action}/`);
      setPlacards(prev => prev.map(p => (p.id === placard.id ? res.data : p)));
      loadBatches();
    } catch (err) {
      setActionError(`${placard.short_code}: ${err?.response?.data?.detail || 'That didn’t go through. Try again.'}`);
    } finally {
      setBusy(null);
    }
  };

  const batchCols = [
    { key: 'created_at', label: 'Created', render: fmt },
    { key: 'note',       label: 'Note', render: v => v || '—' },
    { key: 'quantity',   label: 'Qty' },
    { key: 'paired',     label: 'Paired',  render: (v, row) => `${v} / ${row.quantity}` },
    { key: 'tapped',     label: 'Tapped',  render: (v, row) => `${v} / ${row.quantity}` },
    { key: 'claimed',    label: 'At a business', render: (v, row) => `${v} / ${row.quantity}` },
    { key: 'retired',    label: 'Retired', render: v => v || '—' },
    {
      key: '_files',
      label: 'Files',
      render: (_, row) => {
        const stamp = row.created_at.slice(0, 10);
        return (
          <span className="flex gap-3">
            <button onClick={e => { e.stopPropagation(); downloadFile(`/admin/placard-batches/${row.id}/export.csv`, `placards-${stamp}.csv`); }}
              className="text-xs text-violet-400 hover:text-violet-300">Print CSV</button>
            <button onClick={e => { e.stopPropagation(); downloadFile(`/admin/placard-batches/${row.id}/qr.zip`, `placard-qr-${stamp}.zip`); }}
              className="text-xs text-violet-400 hover:text-violet-300">QR ZIP</button>
            <button onClick={e => { e.stopPropagation(); downloadFile(`/admin/placard-batches/${row.id}/audit.csv`, `placard-audit-${stamp}.csv`); }}
              className="text-xs text-violet-400 hover:text-violet-300">Audit CSV</button>
          </span>
        );
      },
    },
  ];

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
    { key: 'org_name',      label: 'Business' },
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
            {row.nfc_tag_id && (
              <button onClick={e => { e.stopPropagation(); act(row, 'unpair'); }}
                className="text-xs text-white/30 hover:text-white/70">Unpair</button>
            )}
            {row.claimed && (
              <button onClick={e => { e.stopPropagation(); act(row, 'release'); }}
                className="text-xs text-white/30 hover:text-red-400">{row.retired_at ? 'Remove' : 'Release'}</button>
            )}
            <button onClick={e => { e.stopPropagation(); act(row, row.retired_at ? 'restore' : 'retire'); }}
              className="text-xs text-white/30 hover:text-white/70">{row.retired_at ? 'Restore' : 'Retire'}</button>
          </span>
        );
      },
    },
  ];

  const queueCols = [
    { key: 'org_name',    label: 'Business', render: v => <span className="text-white">{v}</span> },
    { key: 'owner_email', label: 'Owner', render: v => v ? <a href={`mailto:${v}`} className="text-violet-400 hover:text-violet-300">{v}</a> : '—' },
    { key: 'short_code',  label: 'Replaces', render: v => <span className="font-mono text-white">{v}</span> },
    { key: 'location_name', label: 'Where', render: (v, row) => [v, row.position].filter(Boolean).join(' · ') || '—' },
    { key: 'problem',     label: 'Problem', render: (v, row) => `${v === 'missing' ? 'Missing' : 'Damaged'}, ${fmt(row.problem_at)}` },
    {
      key: '_sent',
      label: '',
      render: (_, row) => busy === row.id
        ? <span className="text-xs text-white/30">Working…</span>
        : <button onClick={() => act(row, 'sent')}
            className="text-xs whitespace-nowrap rounded-lg border border-white/20 px-3 py-1.5 text-white/80 hover:text-white hover:border-white/40">Mark sent</button>,
    },
  ];

  return (
    <div className="space-y-8">
      {queue.length > 0 && (
        <section className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5">
          <h2 className="text-sm font-medium text-amber-200">Replacements to send ({queue.length})</h2>
          <p className="mt-1 mb-4 text-xs text-white/50">
            Ask the owner where to post it, and send any decal from stock. When they scan it, setup offers to replace this one.
          </p>
          <Table cols={queueCols} rows={queue} />
          {actionError && <p className="mt-3 text-sm text-red-400">{actionError}</p>}
        </section>
      )}

      <form onSubmit={createBatch} className="bg-[#1a1a1f] border border-white/10 rounded-xl p-5 flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs text-white/40 mb-1">New batch — quantity</label>
          <input type="number" min="1" max="500" required value={quantity} onChange={e => setQuantity(e.target.value)}
            className="w-28 rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white outline-none focus:border-violet-500" />
        </div>
        <div className="flex-1 min-w-48">
          <label className="block text-xs text-white/40 mb-1">Note (optional)</label>
          <input type="text" maxLength={200} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Vinyl test run"
            className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder-white/20 outline-none focus:border-violet-500" />
        </div>
        <button type="submit" disabled={creating}
          className="bg-violet-600 hover:bg-violet-500 text-white rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50">
          {creating ? 'Creating…' : 'Create Cleanpulse placards'}
        </button>
        {error && <p className="w-full text-xs text-red-400">{error}</p>}
        <p className="w-full text-xs text-white/30">
          To pair: sign in at cleanpulse.app on your phone as staff, tap the NFC tag, then scan the decal’s QR code or
          type its code. Tap once more to check: the code on screen should match the decal, and Last tap fills in below.
        </p>
      </form>

      <section>
        <h2 className="text-sm font-medium text-white/70 mb-3">Batches</h2>
        {!batches
          ? <p className="text-white/30 text-sm py-8 text-center">Loading…</p>
          : <Table cols={batchCols} rows={batches} empty="No placard batches yet." onRowClick={row => setBatchId(row.id)} />}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-medium text-white/70 mr-2">Placards</h2>
          {batchId && (
            <button onClick={() => setBatchId('')} className="text-xs text-white/40 hover:text-white/70 ml-2">
              Showing one batch · show all
            </button>
          )}
          {placards && <span className="ml-auto text-xs text-white/30">{placards.length} placards</span>}
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          {PLACARD_FILTERS.map(({ key, label, options }) => (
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
        </div>
        {actionError && <p role="alert" className="text-sm text-red-400">{actionError}</p>}
        {!placards
          ? <p className="text-white/30 text-sm py-8 text-center">Loading…</p>
          : <Table cols={placardCols} rows={placards} empty="No placards match." />}
      </section>
    </div>
  );
}

function TagsTab() {
  const [rows, setRows]             = useState(null);
  const [filter, setFilter]         = useState('all');
  const [confirming, setConfirming] = useState(new Set());
  const [releasing, setReleasing]   = useState(new Set());

  useEffect(() => {
    api.get('/admin/tags/').then(r => setRows(r.data.items ?? []));
  }, []);

  const handleRelease = (tagId) => {
    setConfirming(prev => new Set(prev).add(tagId));
  };

  const handleCancel = (tagId) => {
    setConfirming(prev => { const s = new Set(prev); s.delete(tagId); return s; });
  };

  const handleConfirm = async (tagId) => {
    setConfirming(prev => { const s = new Set(prev); s.delete(tagId); return s; });
    setReleasing(prev => new Set(prev).add(tagId));
    try {
      await api.post(`/admin/tags/${tagId}/release/`);
      setRows(prev => {
        if (filter === 'claimed') return prev.filter(r => r.id !== tagId);
        return prev.map(r => r.id === tagId
          ? { ...r, claimed: false, org_name: null, location_name: null, claimed_at: null }
          : r
        );
      });
    } catch {
      // silently restore
    } finally {
      setReleasing(prev => { const s = new Set(prev); s.delete(tagId); return s; });
    }
  };

  const visible = rows?.filter(r => {
    if (filter === 'claimed')   return r.claimed;
    if (filter === 'unclaimed') return !r.claimed;
    return true;
  });

  const cols = [
    {
      key: 'id',
      label: 'Tag UUID',
      render: v => <span className="font-mono text-xs text-white/50">{v}</span>,
    },
    {
      key: 'claimed',
      label: 'Status',
      render: v => (
        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
          v ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/40'
        }`}>
          {v ? 'Claimed' : 'Unclaimed'}
        </span>
      ),
    },
    { key: 'product',       label: 'Product' },
    {
      key: 'placard_code',
      label: 'Placard',
      render: v => v ? <span className="font-mono text-xs text-white/70">{v}</span> : '—',
    },
    { key: 'org_name',      label: 'Organization' },
    { key: 'location_name', label: 'Location' },
    { key: 'claimed_at',    label: 'Claimed',  render: fmt },
    { key: 'created_at',    label: 'Imported', render: fmt },
    {
      key: '_action',
      label: '',
      render: (_, row) => {
        const tagId = row.id;
        if (!row.claimed || row.placard_code) return null;   // placard tags: use the Placards tab
        if (releasing.has(tagId)) {
          return <span className="text-xs text-white/30">Releasing…</span>;
        }
        if (confirming.has(tagId)) {
          return (
            <span className="flex items-center gap-2">
              <button
                onClick={e => { e.stopPropagation(); handleConfirm(tagId); }}
                className="text-xs text-red-400 hover:text-red-300 font-medium transition-colors"
              >
                Confirm
              </button>
              <button
                onClick={e => { e.stopPropagation(); handleCancel(tagId); }}
                className="text-xs text-white/30 hover:text-white/60 transition-colors"
              >
                Cancel
              </button>
            </span>
          );
        }
        return (
          <button
            onClick={e => { e.stopPropagation(); handleRelease(tagId); }}
            className="text-xs text-white/30 hover:text-red-400 transition-colors"
          >
            Release
          </button>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {['all', 'claimed', 'unclaimed'].map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`text-xs px-3 py-1.5 rounded-lg border transition-colors capitalize ${
              filter === f
                ? 'bg-violet-600 border-violet-600 text-white'
                : 'border-white/10 text-white/50 hover:text-white'
            }`}
          >
            {f}
          </button>
        ))}
        {rows && (
          <span className="ml-auto text-xs text-white/30 self-center">
            {visible?.length} of {rows.length} tags
          </span>
        )}
      </div>
      {!rows
        ? <p className="text-white/30 text-sm py-8 text-center">Loading…</p>
        : <Table cols={cols} rows={visible} empty="No tags imported yet." />
      }
    </div>
  );
}

function SignupsTab() {
  const [data, setData] = useState(null);
  const [view, setView] = useState('orgs');

  useEffect(() => {
    // AdminRecentSignupsView is intentionally not converted to {items, meta} —
    // it returns a compound object with two named lists.
    api.get('/admin/signups/').then(r => setData(r.data));
  }, []);

  const orgCols = [
    { key: 'name',       label: 'Organization' },
    { key: 'plan',       label: 'Plan',      render: v => <Badge value={v} /> },
    { key: 'created_at', label: 'Signed up', render: fmt },
  ];

  const userCols = [
    { key: 'email',    label: 'Email' },
    { key: 'name',     label: 'Name' },
    { key: 'org_name', label: 'Organization' },
    { key: 'role',     label: 'Role' },
    { key: 'joined',   label: 'Joined', render: fmt },
  ];

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {[['orgs', 'Organizations'], ['users', 'Users']].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setView(key)}
            className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${
              view === key
                ? 'bg-violet-600 border-violet-600 text-white'
                : 'border-white/10 text-white/50 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {!data
        ? <p className="text-white/30 text-sm py-8 text-center">Loading…</p>
        : view === 'orgs'
          ? <Table cols={orgCols}  rows={data.recent_orgs}  empty="No organizations yet." />
          : <Table cols={userCols} rows={data.recent_users} empty="No users yet." />
      }
    </div>
  );
}

// ── Contacts tab ─────────────────────────────────────────────────────────────

const CONTACT_STATUS_COLOURS = {
  new:       'bg-violet-500/20 text-violet-300',
  contacted: 'bg-blue-500/20 text-blue-300',
  converted: 'bg-emerald-500/20 text-emerald-300',
  declined:  'bg-white/10 text-white/40',
  spam:      'bg-red-500/20 text-red-300',
};

function ContactBadge({ value }) {
  const cls = CONTACT_STATUS_COLOURS[value] ?? CONTACT_STATUS_COLOURS.new;
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full capitalize ${cls}`}>
      {value}
    </span>
  );
}

function ContactsTab() {
  const [rows, setRows]                     = useState(null);
  const [total, setTotal]                   = useState(0);
  const [statusFilter, setStatusFilter]     = useState('');
  const [selected, setSelected]             = useState(null);
  const [editStatus, setEditStatus]         = useState('');
  const [editNotes, setEditNotes]           = useState('');
  const [saving, setSaving]                 = useState(false);

  const load = useCallback(() => {
    const qs = statusFilter ? `?status=${statusFilter}` : '';
    api.get(`/admin/contacts/${qs}`).then(r => {
      setRows(r.data.results ?? []);
      setTotal(r.data.total ?? 0);
    });
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);

  const openDetail = (row) => {
    setSelected(row);
    setEditStatus(row.status);
    setEditNotes(row.notes ?? '');
  };

  const saveDetail = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const { data } = await api.patch(`/admin/contacts/${selected.id}/`, {
        status: editStatus,
        notes:  editNotes,
      });
      setSelected(data);
      setRows(prev => prev.map(r => r.id === data.id ? data : r));
    } finally {
      setSaving(false);
    }
  };

  const cols = [
    {
      key: 'status',
      label: 'Status',
      render: v => <ContactBadge value={v} />,
    },
    {
      key: 'business_name',
      label: 'Business',
      render: v => <span className="text-white font-medium">{v}</span>,
    },
    { key: 'name',           label: 'Contact' },
    { key: 'email',          label: 'Email' },
    { key: 'location_count', label: 'Locations' },
    { key: 'submitted_at',   label: 'Submitted', render: fmt },
    {
      key: '_arrow',
      label: '',
      render: () => <span className="text-white/20 text-xs">→</span>,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Filter bar */}
      <div className="flex items-center gap-2">
        {['', 'new', 'contacted', 'converted', 'declined', 'spam'].map(s => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`text-xs px-3 py-1.5 rounded-lg border transition-colors capitalize ${
              statusFilter === s
                ? 'bg-violet-600 border-violet-600 text-white'
                : 'border-white/10 text-white/50 hover:text-white'
            }`}
          >
            {s || 'All'}
          </button>
        ))}
        {rows && (
          <span className="ml-auto text-xs text-white/30 self-center">
            {total} total
          </span>
        )}
      </div>

      {!rows
        ? <p className="text-white/30 text-sm py-8 text-center">Loading…</p>
        : <Table
            cols={cols}
            rows={rows}
            empty="No contact submissions yet."
            onRowClick={openDetail}
          />
      }

      {/* Detail modal */}
      {selected && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-4"
          onClick={e => { if (e.target === e.currentTarget) setSelected(null); }}
        >
          <div className="bg-[#1a1a1f] border border-white/10 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
              <div>
                <p className="text-base font-semibold text-white">{selected.business_name}</p>
                <p className="text-xs text-white/40 mt-0.5">{selected.name} · {selected.email}</p>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="text-white/30 hover:text-white/70 text-xl leading-none transition-colors"
              >
                ×
              </button>
            </div>

            <div className="px-6 py-5 space-y-5">
              {/* Meta grid */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                {[
                  ['Phone',     selected.phone || '—'],
                  ['Locations', selected.location_count],
                  ['Submitted', fmt(selected.submitted_at)],
                  ['Contacted', fmt(selected.contacted_at)],
                  ['IP',        selected.ip_address || '—'],
                ].map(([label, val]) => (
                  <div key={label}>
                    <p className="text-xs text-white/35 mb-0.5">{label}</p>
                    <p className="text-white/75">{val}</p>
                  </div>
                ))}
              </div>

              {/* Message */}
              {selected.message && (
                <div>
                  <p className="text-xs text-white/35 mb-1.5">Message</p>
                  <p className="text-sm text-white/65 leading-relaxed bg-white/[0.03] border border-white/[0.07] rounded-xl px-4 py-3">
                    {selected.message}
                  </p>
                </div>
              )}

              {/* Status */}
              <div>
                <label className="block text-xs text-white/35 mb-1.5">Status</label>
                <select
                  value={editStatus}
                  onChange={e => setEditStatus(e.target.value)}
                  className="w-full bg-white/[0.05] border border-white/10 text-sm text-white/80 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-violet-500/40"
                >
                  {['new', 'contacted', 'converted', 'declined', 'spam'].map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs text-white/35 mb-1.5">Internal notes</label>
                <textarea
                  value={editNotes}
                  onChange={e => setEditNotes(e.target.value)}
                  rows={3}
                  placeholder="Add notes…"
                  className="w-full bg-white/[0.05] border border-white/10 text-sm text-white/80 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-violet-500/40 resize-none placeholder:text-white/20"
                />
              </div>

              <button
                onClick={saveDetail}
                disabled={saving}
                className="w-full bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-xl transition-colors"
              >
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState('Overview');

  return (
    <div className="min-h-screen bg-[#0e0e11] text-white">
      <div className="max-w-6xl mx-auto px-6 py-10">

        {/* Header */}
        <div className="mb-8">
          <p className="text-xs text-violet-400 font-medium tracking-widest uppercase mb-1">
            Platform
          </p>
          <h1 className="text-2xl font-semibold">Admin</h1>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-8 border-b border-white/10 pb-0">
          {TABS.map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
                activeTab === tab
                  ? 'border-violet-500 text-white'
                  : 'border-transparent text-white/40 hover:text-white/70'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Panel */}
        <div>
          {activeTab === 'Overview'      && <OverviewTab />}
          {activeTab === 'Organizations' && <OrganizationsTab />}
          {activeTab === 'Placards'      && <PlacardsTab />}
          {activeTab === 'Tags'          && <TagsTab />}
          {activeTab === 'Signups'       && <SignupsTab />}
          {activeTab === 'Contacts'      && <ContactsTab />}
        </div>

      </div>
    </div>
  );
}