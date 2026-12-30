import clsx from 'clsx';
import { forwardRef, type ComponentPropsWithoutRef } from 'react';

const control = [
  'block w-full min-w-0 rounded-lg border border-slate-300 bg-white text-base font-normal text-slate-900 shadow-sm sm:text-sm',
  'placeholder:text-slate-400 enabled:hover:border-slate-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100',
  'aria-[invalid=true]:border-rose-500 aria-[invalid=true]:bg-rose-50/50 aria-[invalid=true]:focus:ring-rose-100',
  'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 motion-safe:transition-colors',
].join(' ');

export const primaryButtonClass = [
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm',
  'enabled:hover:bg-brand-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500',
  'disabled:cursor-not-allowed disabled:opacity-50 motion-safe:transition-colors',
].join(' ');

type InputProps = ComponentPropsWithoutRef<'input'>;

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ className, type, ...props }, ref) {
  return <input {...props} ref={ref} type={type} className={clsx(control,
    type === 'file'
      ? 'min-h-[42px] cursor-pointer overflow-hidden p-1 text-sm file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-brand-600'
      : 'h-[42px] px-3',
    type === 'number' && 'tabular-nums', className)} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, ComponentPropsWithoutRef<'textarea'>>(
  function Textarea({ className, ...props }, ref) {
    return <textarea {...props} ref={ref} className={clsx(control, 'resize-y px-3 py-2.5', className)} />;
  },
);

export const Select = forwardRef<HTMLSelectElement, ComponentPropsWithoutRef<'select'>>(
  function Select({ className, ...props }, ref) {
    return (
      <span className="relative block min-w-0">
        <select {...props} ref={ref} className={clsx(control, 'h-[42px] appearance-none truncate pl-3 pr-10 enabled:cursor-pointer', className)} />
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500">
          <path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  },
);

const check = 'shrink-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-60';

export const Checkbox = forwardRef<HTMLInputElement, Omit<InputProps, 'type'>>(function Checkbox({ className, ...props }, ref) {
  return <input {...props} ref={ref} type="checkbox" className={clsx(check, 'h-4 w-4 accent-brand-600', className)} />;
});

export const Toggle = forwardRef<HTMLInputElement, Omit<InputProps, 'type'>>(function Toggle({ className, ...props }, ref) {
  return <input {...props} ref={ref} type="checkbox" className={clsx(check,
    'h-6 w-11 appearance-none rounded-full bg-slate-400 p-0.5 checked:bg-brand-600 motion-safe:transition-colors',
    'before:block before:h-5 before:w-5 before:rounded-full before:bg-white before:shadow-sm checked:before:translate-x-5 motion-safe:before:transition-transform',
    'forced-colors:appearance-auto forced-colors:before:hidden', className)} />;
});
