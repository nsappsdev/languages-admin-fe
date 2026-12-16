'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useApiClient } from '../../../../hooks/useApiClient';
import { useToast } from '../../../../components/providers/ToastProvider';
import { effectTypesEndpoint, effectTypesQueryKey, useEffectTypes, type EffectType } from '../../../../hooks/useEffectTypes';

export default function EffectTypesPage() {
  const [name, setName] = useState('');
  const { request } = useApiClient();
  const { notify } = useToast();
  const client = useQueryClient();
  const list = useEffectTypes();
  const add = useMutation({
    mutationFn: (name: string) => request<{ effectType: EffectType }>(effectTypesEndpoint, {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
    onSuccess: ({ effectType }) => {
      setName('');
      notify(`Added ${effectType.name}.`);
      return client.invalidateQueries({ queryKey: effectTypesQueryKey });
    },
  });

  return (
    <section aria-labelledby="effect-types-title" className="mx-auto max-w-3xl space-y-5 pb-8">
      <h1 id="effect-types-title" className="text-2xl font-semibold text-slate-900">Effect types</h1>
      <form
        className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
        onSubmit={event => {
          event.preventDefault();
          if (name.trim() && !add.isPending) add.mutate(name.trim());
        }}
      >
        <label htmlFor="effect-name" className="block text-sm font-medium text-slate-700">
          New effect name
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="effect-name"
            value={name}
            onChange={event => {
              setName(event.target.value);
              if (add.isError) add.reset();
            }}
            required
            maxLength={100}
            disabled={add.isPending}
            aria-invalid={add.isError || undefined}
            aria-describedby={add.isError ? 'effect-error' : undefined}
            className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 focus-visible:outline-brand-500"
          />
          <button
            type="submit"
            disabled={!name.trim() || add.isPending}
            className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-900 disabled:opacity-50"
          >
            {add.isPending ? 'Adding…' : 'Add effect type'}
          </button>
        </div>
        {add.isError && <p id="effect-error" role="alert" className="text-sm text-rose-700">{add.error.message}</p>}
      </form>

      {list.isPending && <p role="status" className="text-sm text-slate-600">Loading effect types…</p>}
      {list.isError && (
        <div role="alert" className="flex items-center gap-3 text-sm text-rose-700">
          <p>Unable to load effect types.</p>
          <button onClick={() => void list.refetch()} className="rounded border px-3 py-2">Try again</button>
        </div>
      )}
      {list.data && (
        <ul aria-label="Saved effect types" className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
          {list.data.effectTypes.map(effect => (
            <li key={effect.id} className="break-words px-4 py-3 text-sm font-medium text-slate-900">{effect.name}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
