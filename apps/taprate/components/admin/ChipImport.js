'use client';

import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import api from '@platform/shared/api/client';
import { Table, fmt } from './ui';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What the file will do (or did), in words. */
function summary({ counts, saved }) {
  return [
    counts.new      && `${plural(counts.new, 'UID')} ${saved ? 'added' : 'to add'}`,
    counts.replaced && `${counts.replaced} ${saved ? 'replaced' : 'to replace'}`,
    counts.same     && `${counts.same} already recorded`,
    counts.blank    && `${plural(counts.blank, 'row')} without a UID`,
  ].filter(Boolean).join(' · ') || 'Nothing to add';
}

const PROBLEM_COLS = [
  { key: 'line',       label: 'Row' },
  { key: 'short_code', label: 'Code', render: v => <span className="font-mono whitespace-nowrap">{v || '—'}</span> },
  { key: 'uid',        label: 'UID',  render: v => <span className="font-mono text-xs">{v || '—'}</span> },
  { key: 'detail',     label: 'Problem' },
];

/** Import the UIDs of a batch's chips from a CSV: choose a file, check the preview, save. */
export default function ChipImport({ batch, onClose, onSaved }) {
  const [csv, setCsv]         = useState('');
  const [replace, setReplace] = useState(false);
  const [result, setResult]   = useState(null);   // the preview, then what was saved
  const [busy, setBusy]       = useState(false);
  const [error, setError]     = useState('');

  const send = async (text, options) => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post(`/admin/placard-batches/${batch.id}/chips/`, { csv: text, ...options });
      setResult(data);
      if (data.saved) onSaved();
    } catch (err) {
      if (!options.save) setResult(null);
      setError(err?.response?.data?.detail || 'That didn’t go through. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const choose = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';          // choosing the same file again, once corrected, still counts
    if (!file) return;
    const text = await file.text();
    setCsv(text);
    setResult(null);
    send(text, { replace });
  };

  const toggleReplace = (e) => {
    setReplace(e.target.checked);
    send(csv, { replace: e.target.checked });
  };

  const toSave = result && !result.saved ? result.counts.new + result.counts.replaced : 0;

  return (
    <Dialog.Root open onOpenChange={open => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[85vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-white/10 bg-[#141418] p-6 text-white">
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="text-base font-medium">Import chip UIDs</Dialog.Title>
            <Dialog.Close aria-label="Close" className="text-white/40 hover:text-white"><X className="h-4 w-4" /></Dialog.Close>
          </div>
          <p className="mt-1 text-xs text-white/40">
            Batch of {batch.quantity}, {fmt(batch.created_at)}{batch.note && ` · ${batch.note}`}
          </p>
          <Dialog.Description className="mt-4 text-sm text-white/60">
            Choose a CSV with a <code className="text-white/80">uid</code> column and
            a <code className="text-white/80">short_code</code> or <code className="text-white/80">url</code> column.
            A copy of the Print CSV with a uid column added works. Nothing is saved until you’ve seen the preview.
          </Dialog.Description>

          <label className="mt-4 inline-block cursor-pointer rounded-lg border border-white/20 px-4 py-2 text-sm text-white/80 focus-within:border-violet-500 hover:border-white/40 hover:text-white">
            {csv ? 'Choose another file' : 'Choose CSV'}
            <input type="file" accept=".csv,.tsv,.txt,text/csv" onChange={choose} className="sr-only" />
          </label>

          <div aria-live="polite">
            {busy && <p className="mt-4 text-sm text-white/40">Checking…</p>}
            {error && <p className="mt-4 text-sm text-red-400">{error}</p>}
            {result && !busy && (
              <p className={`mt-4 text-sm ${result.saved ? 'text-emerald-300' : 'text-white'}`}>
                {result.saved && '✓ Saved. '}{summary(result)}
              </p>
            )}
          </div>

          {result && !busy && result.problems.length > 0 && (
            <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
              <p className="mb-3 text-sm text-amber-200">
                {plural(result.problems.length, 'row')} {result.saved ? 'not saved' : 'can’t be saved'}. Correct the file and import it again; rows already recorded are left as they are.
              </p>
              <Table cols={PROBLEM_COLS} rows={result.problems} />
            </div>
          )}

          {csv && !result?.saved && (
            <label className="mt-4 flex items-center gap-2 text-sm text-white/60">
              <input type="checkbox" checked={replace} onChange={toggleReplace} disabled={busy} className="accent-violet-600" />
              Replace UIDs that are already recorded
            </label>
          )}

          <div className="mt-6 flex justify-end gap-3">
            <Dialog.Close className="rounded-lg px-4 py-2 text-sm text-white/60 hover:text-white">
              {result?.saved ? 'Done' : 'Cancel'}
            </Dialog.Close>
            {toSave > 0 && (
              <button onClick={() => send(csv, { replace, save: true })} disabled={busy}
                className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium hover:bg-violet-500 disabled:opacity-50">
                Save {plural(toSave, 'UID')}
              </button>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
