'use client';

import { useState } from 'react';
import type { OccurrencesResponse } from '../../lib/textAuthoringTypes';
import { vocabularyCsv } from '../../lib/vocabularyImport';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const button = 'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';

function exportCsv(data: OccurrencesResponse) {
  const url = URL.createObjectURL(new Blob([vocabularyCsv(data)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'lesson-vocabulary.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function VocabularyTools({ data, version, busy, importOpen, onImport, onRestore, pending }: {
  data?: OccurrencesResponse; version: number; busy: boolean; importOpen: boolean;
  onImport: () => void; onRestore: (version: number) => Promise<{ restoredCount: number }>; pending: boolean;
}) {
  const [confirmVersion, setConfirmVersion] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const restore = async () => {
    if (confirmVersion === null) return;
    setError('');
    try {
      const { restoredCount } = await onRestore(confirmVersion);
      setMessage(`Restored ${restoredCount} ${restoredCount === 1 ? 'entry' : 'entries'}. Review the translations and clips before publishing.`);
      setConfirmVersion(null);
    } catch (error) { setError(error instanceof Error ? error.message : 'Unable to restore vocabulary.'); }
  };
  return <>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} disabled={!data || busy || importOpen} onClick={onImport}>Import words &amp; translations</button>
      <button type="button" className={button} disabled={!data?.occurrences.some(word => word.selected)}
        onClick={() => data && exportCsv(data)}>Export saved CSV</button>
      <button type="button" className={button} disabled={!data || busy || importOpen}
        onClick={() => { setError(''); setMessage(''); setConfirmVersion(version); }}>Restore missing words</button>
    </div>
    {confirmVersion !== null && <ConfirmDialog title="Restore missing words and phrases?"
      description="Recover matching selections, translations and available clips from an earlier saved version. Current selections stay unchanged. Words you explicitly removed stay removed."
      confirmLabel="Restore vocabulary" isPending={pending} onCancel={() => setConfirmVersion(null)}
      error={error} onConfirm={() => void restore()} />}
    {message && <p role="status" className="w-full text-sm text-emerald-800">{message}</p>}
  </>;
}
