import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { SyncStatus } from '../storage/sync.ts'
import { classNames } from './utils.ts'

export function Button({
  children,
  variant = 'primary',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
}) {
  const variants = {
    primary: 'bg-teal-700 text-white hover:bg-teal-800 shadow-sm',
    secondary: 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
    ghost: 'text-slate-600 hover:bg-slate-100',
    danger: 'bg-red-50 text-red-700 hover:bg-red-100',
  }

  return (
    <button
      className={classNames(
        'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

export function SyncBadge({ status }: { status: SyncStatus }) {
  const style = {
    local: 'bg-slate-100 text-slate-600',
    offline: 'bg-amber-100 text-amber-800',
    idle: 'bg-slate-100 text-slate-600',
    syncing: 'bg-sky-100 text-sky-800',
    synced: 'bg-emerald-100 text-emerald-800',
    error: 'bg-red-100 text-red-800',
  }[status.state]
  const symbol = {
    local: '○',
    offline: '●',
    idle: '○',
    syncing: '◌',
    synced: '✓',
    error: '!',
  }[status.state]

  return (
    <span
      className={classNames(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
        style,
      )}
      title={status.message}
      aria-live="polite"
    >
      <span className={status.state === 'syncing' ? 'animate-pulse' : ''}>{symbol}</span>
      {status.message}
    </span>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-xl text-teal-700">
        +
      </div>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-500">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Modal({
  title,
  children,
  onClose,
}: {
  title: string
  children: ReactNode
  onClose: () => void
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="max-h-[94svh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:max-w-2xl sm:rounded-3xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full text-xl text-slate-500 hover:bg-slate-100"
            aria-label="Fechar"
          >
            ×
          </button>
        </div>
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>
  )
}

export function Field({
  label,
  children,
  full = false,
  hint,
}: {
  label: string
  children: ReactNode
  full?: boolean
  hint?: string
}) {
  return (
    <label className={classNames('block', full && 'sm:col-span-2')}>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

export const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-100'

export function FormActions({
  onCancel,
  busy,
  label = 'Guardar',
}: {
  onCancel: () => void
  busy: boolean
  label?: string
}) {
  return (
    <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-5">
      <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
        Cancelar
      </Button>
      <Button type="submit" disabled={busy}>
        {busy ? 'A guardar…' : label}
      </Button>
    </div>
  )
}
