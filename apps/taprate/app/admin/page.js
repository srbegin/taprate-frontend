'use client';

import { Suspense, useEffect, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '@platform/shared/api/client';
import ChipImport from '@/components/admin/ChipImport';
import PlacardList, { usePlacardAction } from '@/components/admin/PlacardList';
import { Section, Table, fmt, useSection } from '@/components/admin/ui';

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
        sub={`${data?.placards_paired ?? '…'} with an NFC record · ${data?.placards_claimed ?? '…'} claimed${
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

// Same values as PlacardBatch.FORM_FACTORS in the API
const FORM_FACTORS = [['decal', 'Decal'], ['placard', 'Placard']];

function PlacardsTab() {
  const [batches, setBatches]   = useState(null);
  const [orgs, setOrgs]         = useState([]);
  const [batchId, setBatchId]   = useState('');
  const [orgId, setOrgId]       = useState('');
  const [version, setVersion]   = useState(0);      // bump to reload the placard list
  const [queue, setQueue]       = useState([]);     // placards waiting for a replacement to be sent
  const [quantity, setQuantity] = useState('');
  const [note, setNote]         = useState('');
  const [formFactor, setFormFactor] = useState('decal');
  const [importing, setImporting]   = useState(null);   // batch whose chip UIDs are being imported
  const [creating, setCreating] = useState(false);
  const [error, setError]       = useState('');
  const batchSection   = useSection('batches');
  const placardSection = useSection('placards');

  const loadBatches = useCallback(() => {
    api.get('/admin/placard-batches/').then(r => setBatches(r.data.items ?? []));
    api.get('/admin/placards/?replacement=needed').then(r => setQueue(r.data.items ?? []));
  }, []);

  useEffect(() => { loadBatches(); }, [loadBatches]);
  useEffect(() => {
    api.get('/admin/organizations/').then(r => setOrgs(
      (r.data.items ?? []).sort((a, b) => a.name.localeCompare(b.name))
    ));
  }, []);

  const { act, busy, error: actionError } = usePlacardAction(() => {
    loadBatches();
    setVersion(v => v + 1);
  });

  const showBatch = (id) => {
    setBatchId(id);
    placardSection.setOpen(true);
  };

  const createBatch = async (e) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const res = await api.post('/admin/placard-batches/', { quantity: Number(quantity), note, form_factor: formFactor });
      setQuantity('');
      setNote('');
      loadBatches();
      showBatch(res.data.id);
    } catch (err) {
      setError(err?.response?.data?.detail || 'Could not create batch.');
    } finally {
      setCreating(false);
    }
  };

  const changeFormFactor = async (id, value) => {
    const show = v => setBatches(prev => prev.map(b => (b.id === id ? { ...b, form_factor: v } : b)));
    const before = batches.find(b => b.id === id).form_factor;
    setError('');
    show(value);
    try {
      await api.patch(`/admin/placard-batches/${id}/`, { form_factor: value });
    } catch (err) {
      show(before);
      setError(err?.response?.data?.detail || 'Could not change the form factor.');
    }
  };

  const batchCols = [
    { key: 'created_at', label: 'Created', render: v => <span className="whitespace-nowrap">{fmt(v)}</span> },
    {
      key: 'form_factor',
      label: 'Form factor',
      render: (v, row) => (
        <select value={v || ''} aria-label={`Form factor of the ${fmt(row.created_at)} batch`}
          onClick={e => e.stopPropagation()} onChange={e => changeFormFactor(row.id, e.target.value)}
          className="rounded-lg border border-white/10 bg-[#1a1a1f] px-2 py-1 text-xs text-white outline-none focus:border-violet-500">
          <option value="">Not set</option>
          {FORM_FACTORS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      ),
    },
    { key: 'note',       label: 'Note', render: v => v || '—' },
    { key: 'quantity',   label: 'Qty' },
    { key: 'paired',     label: 'NFC record', render: (v, row) => `${v} / ${row.quantity}` },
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
            <button onClick={e => { e.stopPropagation(); setImporting(row); }}
              className="text-xs whitespace-nowrap text-violet-400 hover:text-violet-300">Import UIDs</button>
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
    <div className="space-y-6">
      {queue.length > 0 && (
        <section className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5">
          <h2 className="text-sm font-medium text-amber-200">Replacements to send ({queue.length})</h2>
          <p className="mt-1 mb-4 text-xs text-white/50">
            Ask the owner where to post it, and send any decal from stock. When they scan it, setup offers to replace this one.
          </p>
          <Table cols={queueCols} rows={queue} />
          {actionError && <p role="alert" className="mt-3 text-sm text-red-400">{actionError}</p>}
        </section>
      )}

      <Section section={batchSection} title="Batches" count={batches?.length}>
        <form onSubmit={createBatch} className="bg-[#1a1a1f] rounded-xl p-5 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs text-white/40 mb-1">New batch — quantity</label>
            <input type="number" min="1" max="500" required value={quantity} onChange={e => setQuantity(e.target.value)}
              className="w-28 rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white outline-none focus:border-violet-500" />
          </div>
          <div>
            <label htmlFor="form-factor" className="block text-xs text-white/40 mb-1">Form factor</label>
            <select id="form-factor" value={formFactor} onChange={e => setFormFactor(e.target.value)}
              className="rounded-lg bg-[#1a1a1f] border border-white/10 px-3 py-2 text-sm text-white outline-none focus:border-violet-500">
              {FORM_FACTORS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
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
            Chips we encode with a decal’s own link (nfc_url in the Print CSV) need no pairing. Keep a list of each chip’s UID
            as you encode, then use Import UIDs. Tap each one once to check: the code on screen should match the decal.
          </p>
          <p className="w-full text-xs text-white/30">
            To pair a Seritag tag: sign in at cleanpulse.app on your phone as staff, tap the tag, then scan the decal’s QR
            code or type its code. Tap once more to check, and Last tap fills in below.
          </p>
        </form>
        {!batches
          ? <p className="text-white/30 text-sm py-8 text-center">Loading…</p>
          : <Table cols={batchCols} rows={batches} empty="No placard batches yet." onRowClick={row => showBatch(row.id)} />}
      </Section>

      {importing && (
        <ChipImport batch={importing} onClose={() => setImporting(null)}
          onSaved={() => { loadBatches(); setVersion(v => v + 1); }} />
      )}

      <Section section={placardSection} title="Placards">
        <PlacardList
          filterOrgId={orgId} batchId={batchId} version={version} onChanged={loadBatches}
          narrow={<>
            <label className="flex items-center gap-2 text-xs text-white/40">
              Organization
              <select value={orgId} onChange={e => setOrgId(e.target.value)}
                className="max-w-56 rounded-lg border border-white/10 bg-[#1a1a1f] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-500">
                <option value="">All</option>
                {orgs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </label>
            {batchId && (
              <button onClick={() => setBatchId('')} className="text-xs text-white/50 underline underline-offset-2 hover:text-white">
                Showing one batch · show all
              </button>
            )}
          </>}
        />
      </Section>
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
  return (
    <Suspense>
      <AdminTabs />
    </Suspense>
  );
}

// The open tab lives in the URL (?tab=organizations), so links and Back can return to it.
function AdminTabs() {
  const param     = useSearchParams().get('tab');
  const activeTab = TABS.find(t => t.toLowerCase() === param) ?? TABS[0];
  const setActiveTab = tab =>
    window.history.replaceState(null, '', tab === TABS[0] ? '/admin' : `/admin?tab=${tab.toLowerCase()}`);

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