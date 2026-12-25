import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Search,
  X,
} from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '../../store';
import { dismissToast } from '../../store/uiSlice';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  size?: 'md' | 'lg';
  loading?: boolean;
}

export function PrimaryButton({
  children,
  className = '',
  size = 'md',
  loading = false,
  disabled,
  ...props
}: ButtonProps) {
  const pad = size === 'lg' ? 'px-6 py-3.5 text-base' : 'px-4 py-2.5 text-sm';
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed shadow-sm cursor-pointer ${pad} ${className}`}
      style={{ backgroundColor: 'var(--brand-primary)' }}
      {...props}
    >
      {loading && (
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  className = '',
  size = 'md',
  ...props
}: ButtonProps) {
  const pad = size === 'lg' ? 'px-6 py-3.5 text-base' : 'px-4 py-2.5 text-sm';
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${pad} ${className}`}
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-strong)',
        color: 'var(--text-primary)',
      }}
      {...props}
    >
      {children}
    </button>
  );
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
}

export function InputField({ label, error, hint, id, className = '', ...props }: InputProps) {
  const inputId = id || `field-${label.toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={inputId}
        className="text-sm font-semibold"
        style={{ color: 'var(--text-primary)' }}
      >
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${inputId}-err` : hint ? `${inputId}-hint` : undefined}
        className={`w-full rounded-xl border px-4 py-3 text-base transition-colors ${className}`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: error ? '#dc2626' : 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
        {...props}
      />
      {hint && !error && (
        <span id={`${inputId}-hint`} className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {hint}
        </span>
      )}
      {error && (
        <span id={`${inputId}-err`} role="alert" className="text-xs font-medium text-red-600">
          {error}
        </span>
      )}
    </div>
  );
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel = 'Search',
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}) {
  return (
    <div className="relative flex items-center">
      <Search
        className="pointer-events-none absolute left-3.5 h-4 w-4"
        style={{ color: 'var(--text-muted)' }}
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="w-full rounded-xl border py-2.5 pl-10 pr-4 text-sm"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      />
    </div>
  );
}

export function SelectDropdown({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  options: { value: string; label: string }[];
}) {
  const selectId = `select-${label.toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={selectId} className="text-sm font-semibold">
        {label}
      </label>
      <select
        id={selectId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-xl border px-3.5 py-2.5 text-sm"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function StatusBadge({
  status,
  label,
}: {
  status: 'normal' | 'attention' | 'urgent' | 'info';
  label: string;
}) {
  const config = {
    normal: {
      bg: 'var(--status-normal-bg)',
      text: 'var(--status-normal-text)',
      Icon: CheckCircle2,
    },
    attention: {
      bg: 'var(--status-attention-bg)',
      text: 'var(--status-attention-text)',
      Icon: AlertTriangle,
    },
    urgent: {
      bg: 'var(--status-urgent-bg)',
      text: 'var(--status-urgent-text)',
      Icon: AlertCircle,
    },
    info: {
      bg: 'var(--status-info-bg)',
      text: 'var(--status-info-text)',
      Icon: Info,
    },
  }[status];

  const { Icon } = config;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
      style={{ backgroundColor: config.bg, color: config.text }}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function DashboardCard({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={`surface-card p-5 sm:p-6 ${className}`}
    >
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            {title && (
              <h2 className="text-lg font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
                {subtitle}
              </p>
            )}
          </div>
          {action}
        </div>
      )}
      {children}
    </motion.section>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className="surface-card max-h-[90vh] w-full max-w-xl overflow-y-auto p-6"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-bold">{title}</h3>
              <button
                onClick={onClose}
                aria-label="Close modal"
                className="rounded-lg p-2 hover:opacity-80 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function ToastViewport() {
  const toasts = useSelector((s: RootState) => s.ui.toasts);
  const dispatch = useDispatch();

  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = setTimeout(() => {
      dispatch(dismissToast(toasts[0].id));
    }, 4500);
    return () => clearTimeout(timer);
  }, [toasts, dispatch]);

  return (
    <div
      className="fixed right-4 top-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            className="pointer-events-auto flex items-center justify-between gap-3 rounded-xl border p-4 shadow-lg"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <span className="text-sm font-medium">{toast.message}</span>
            <button
              onClick={() => dispatch(dismissToast(toast.id))}
              aria-label="Dismiss notification"
              className="p-1 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-14 animate-pulse rounded-xl"
          style={{ backgroundColor: 'var(--bg-surface-alt)' }}
        />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed p-8 text-center"
      style={{ borderColor: 'var(--border-strong)' }}
    >
      <Info className="mb-3 h-10 w-10" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
      <h3 className="text-base font-bold">{title}</h3>
      <p className="mt-1 max-w-md text-sm" style={{ color: 'var(--text-secondary)' }}>
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border p-6 text-center"
      style={{
        backgroundColor: 'var(--status-urgent-bg)',
        borderColor: 'var(--status-urgent-text)',
        color: 'var(--status-urgent-text)',
      }}
    >
      <AlertCircle className="mb-2 h-8 w-8" aria-hidden="true" />
      <p className="text-sm font-semibold">{message}</p>
      {onRetry && (
        <SecondaryButton onClick={onRetry} className="mt-3">
          Try Again
        </SecondaryButton>
      )}
    </div>
  );
}

export function DataTable<T>({
  columns,
  rows,
  keyExtractor,
}: {
  columns: { header: string; render: (row: T) => React.ReactNode }[];
  rows: T[];
  keyExtractor: (row: T) => string;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
      <table className="min-w-full text-left text-sm">
        <thead style={{ backgroundColor: 'var(--bg-surface-alt)' }}>
          <tr>
            {columns.map((col) => (
              <th key={col.header} className="px-4 py-3 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
          {rows.map((row) => (
            <tr key={keyExtractor(row)} className="hover:opacity-95">
              {columns.map((col) => (
                <td key={col.header} className="px-4 py-3 align-top">
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

