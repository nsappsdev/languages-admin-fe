import type { ReactNode } from 'react';

type SettingsSectionProps = {
  id: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
};

export function SettingsSection({ id, title, description, children, footer }: SettingsSectionProps) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`}
      className="min-w-0 scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <header className="mb-5">
        <h3 id={`${id}-heading`} className="text-lg font-semibold tracking-tight text-slate-900">{title}</h3>
        {description && <p className="mt-1 text-sm leading-relaxed text-slate-600">{description}</p>}
      </header>
      <div className="space-y-5">{children}</div>
      {footer && <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">{footer}</div>}
    </section>
  );
}
