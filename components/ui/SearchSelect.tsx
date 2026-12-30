'use client';

import { useEffect, useId, useRef, useState } from 'react';

type Option = { value: string; label: string; description?: string; initial?: string };
type Props = {
  label: string;
  options: Option[];
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
};

export function SearchSelect({ label, options, value, onChange, disabled, placeholder = 'Search options' }: Props) {
  const id = useId();
  const [filter, setFilter] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [above, setAbove] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const selected = options.find(option => option.value === value);
  const expanded = filter !== null && !disabled;
  const search = filter?.trim().toLowerCase();
  const visible = !search ? options : options.filter(option =>
    [option.label, option.description, option.value].some(field => field?.toLowerCase().includes(search)));
  const current = visible[active];

  useEffect(() => {
    if (expanded) list.current?.children[active]?.scrollIntoView?.({ block: 'nearest' });
  }, [active, expanded, filter]);

  function open() {
    if (expanded) return;
    const bounds = field.current?.getBoundingClientRect();
    // Keep the menu usable when the field sits near the bottom of a phone.
    setAbove(!!bounds && window.innerHeight - bounds.bottom < 340 && bounds.top > 340);
    setFilter('');
    setActive(selected ? options.indexOf(selected) : 0);
  }

  function choose(option: Option) {
    setFilter(null);
    onChange(option.value);
  }

  return <div className="relative min-w-0">
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      className="pointer-events-none absolute left-3 top-3 h-[18px] w-[18px] text-slate-500">
      <circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" />
    </svg>
    <input ref={field} type="text" role="combobox" aria-label={label} autoComplete="off" spellCheck={false}
      aria-controls={id} aria-expanded={expanded} aria-autocomplete="list" disabled={disabled}
      aria-activedescendant={expanded && current ? id + '-' + active : undefined}
      placeholder={placeholder} value={expanded ? filter : selected ? [selected.label, selected.description].filter(Boolean).join(' · ') : value ?? ''}
      onFocus={open} onClick={open} onBlur={() => setFilter(null)}
      onChange={event => { setFilter(event.target.value); setActive(0); }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          if (!expanded) open();
          else setActive(i => Math.max(0, Math.min(visible.length - 1, i + (event.key === 'ArrowDown' ? 1 : -1))));
        } else if (expanded && event.key === 'Enter') {
          event.preventDefault();
          if (current) choose(current);
        } else if (event.key === 'Escape') {
          setFilter(null);
        }
      }}
      className="h-[42px] w-full truncate rounded-lg border border-slate-300 bg-white pl-10 pr-9 text-base font-medium text-slate-900 shadow-sm outline-none placeholder:font-normal placeholder:text-slate-500 hover:border-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 disabled:bg-slate-50 disabled:text-slate-500 sm:text-sm" />
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6"
      className={`pointer-events-none absolute right-3 top-3 h-[18px] w-[18px] text-slate-500 ${expanded ? 'rotate-180' : ''}`}>
      <path d="m5 8 5 5 5-5" />
    </svg>
    {expanded && <div className={`absolute inset-x-0 z-30 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10 ${above ? 'bottom-full mb-1.5' : 'top-full mt-1.5'}`}>
      <ul id={id} ref={list} role="listbox" aria-label={label} className="max-h-[min(18rem,40vh)] overflow-y-auto overscroll-contain">
        {visible.map((option, index) => (
          <li key={option.value} id={id + '-' + index} role="option" aria-selected={option.value === value}
            onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}
            className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-slate-100 ${active === index ? 'bg-brand-50 text-brand-900' : 'text-slate-800'}`}>
            {option.initial && <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-900">{option.initial}</span>}
            <div className="min-w-0 flex-1" title={option.value}>
              <div className="font-medium">{option.label}</div>
              {option.description && <div className="mt-0.5 break-words text-xs text-slate-500">{option.description}</div>}
            </div>
            {option.value === value && <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor"
              strokeWidth="2" className="h-5 w-5 shrink-0 text-brand-600"><path d="m4 10 4 4 8-8" /></svg>}
          </li>
        ))}
      </ul>
      {!visible.length && <p role="status" className="px-3 py-3 text-sm text-slate-500">No matches. Try a different search.</p>}
    </div>}
  </div>;
}
